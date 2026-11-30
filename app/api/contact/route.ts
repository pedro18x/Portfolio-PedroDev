import { Resend } from "resend";
import { ContactEmail } from "@/emails/contact-email";
import { NextResponse } from "next/server";
import { CONTACT_LIMITS, HONEYPOT_FIELD, cleanContactField } from "@/lib/contact-rules";
import { limited, record, refund } from "@/lib/contact-limit";

/**
 * The Resend client is created per request, never at module load: a missing
 * key must produce a clear 503 from this route, not a crashed module and a
 * generic 500 page for every request (including invalid ones).
 */
function mailer(): Resend | null {
  const key = process.env.RESEND_API_KEY;
  return key ? new Resend(key) : null;
}

const GENERIC = "Not sent. Try again, or email me.";

/**
 * Only the site's own form may send: it posts JSON from the same origin.
 * Another site can make its visitors' browsers post here, but only as a
 * "simple" request (a text/plain body, no preflight), and a modern browser
 * labels it cross-site (Sec-Fetch-Site). Tools that send no Sec-Fetch-Site
 * pass on to the other checks and the rate limit.
 */
function foreign(request: Request): number | null {
  const type = request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
  if (type !== "application/json") return 415;
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return 403;
  return null;
}

/**
 * POST /api/contact: validates the body (the form's checks are a courtesy;
 * the real ones live here, since the route is reachable without the form),
 * sends through Resend with the visitor as reply-to, and answers WITHOUT
 * internal details (raw integration errors stay in the server log, never in
 * the response).
 */
export async function POST(request: Request): Promise<NextResponse> {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  let counted = false;
  try {
    const refused = foreign(request);
    if (refused) return NextResponse.json({ error: GENERIC }, { status: refused });

    if (limited(ip)) {
      return NextResponse.json(
        { error: "Not sent. Too many messages; try again in 10 minutes." },
        { status: 429 },
      );
    }

    const body = await request.json().catch(() => null);
    // A bot filled the field people never see: it hears "sent", nothing is.
    const trap = body?.[HONEYPOT_FIELD];
    if (typeof trap === "string" && trap.trim()) {
      // One line, no contents: a visitor whose autofill ever fills it shows up here.
      console.warn("Contact route: hidden field filled; nothing sent.");
      return NextResponse.json({ message: "Email sent successfully!" });
    }

    const name = cleanContactField(body?.name, "name");
    const email = cleanContactField(body?.email, "email");
    const message = cleanContactField(body?.message, "message");

    if (!name || !email || !message) {
      // The form runs the same checks before it sends; this answers a request
      // that skipped them, naming the one limit a visitor can actually hit.
      const long =
        typeof body?.message === "string" && body.message.trim().length > CONTACT_LIMITS.message;
      return NextResponse.json(
        {
          error: long
            ? "Not sent. Messages can be up to 5,000 characters."
            : "Not sent. Check the fields and try again.",
        },
        { status: 400 },
      );
    }

    record(ip);
    counted = true;
    const resend = mailer();
    if (!resend) {
      refund(ip);
      console.error("Contact route: RESEND_API_KEY is not set.");
      return NextResponse.json(
        { error: "Not sent. Sending is off right now; email me instead." },
        { status: 503 },
      );
    }

    const { error } = await resend.emails.send({
      from: "Pedro Ernesto <onboarding@resend.dev>",
      to: ["pedroernestovogado@gmail.com"],
      // A reply from Gmail goes to the visitor, not to Resend's sender.
      replyTo: email,
      subject: `New message from ${name} via Portfolio`,
      react: ContactEmail({
        senderName: name,
        senderEmail: email,
        message,
      }),
    });

    if (error) {
      refund(ip);
      console.error("Resend API Error:", error);
      return NextResponse.json({ error: GENERIC }, { status: 500 });
    }

    return NextResponse.json({ message: "Email sent successfully!" });
  } catch (error) {
    if (counted) refund(ip);
    console.error("Internal Server Error:", error);
    return NextResponse.json({ error: GENERIC }, { status: 500 });
  }
}
