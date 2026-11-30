import { expect, test } from "@playwright/test";
import { POST } from "../../app/api/contact/route";
import {
  CONTACT_LIMITS,
  HONEYPOT_FIELD,
  cleanContactField,
  normalizeContactInput,
} from "../../lib/contact-rules";
import {
  LIMIT_PER_WINDOW,
  LIMIT_WINDOW_MS,
  limited,
  refund,
  refundable,
  take,
} from "../../lib/contact-limit";

// No key: the route can never send from a test; a valid request answers 503.
delete process.env.RESEND_API_KEY;

let ipCounter = 0;
/** A request as the site's own form makes it, from a fresh address each time (the limiter is module state). */
function post(
  body: unknown,
  headers: Record<string, string> = {},
  ip = `203.0.113.${++ipCounter}`,
): Request {
  return new Request("http://localhost/api/contact", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "sec-fetch-site": "same-origin",
      "x-forwarded-for": ip,
      ...headers,
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}
const valid = { name: "Ada Lovelace", email: "ada@example.com", message: "Hello there." };

/**
 * Sending switched on against a stand-in for Resend's API: a dummy key, and
 * the global fetch (which the Resend SDK sends through) answering `status`.
 * Returns the requests it saw; `restore` puts both back.
 */
function fakeResend(status = 200) {
  const seen: { url: string; body: Record<string, unknown> }[] = [];
  const original = globalThis.fetch;
  process.env.RESEND_API_KEY = "re_test_key";
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    seen.push({ url: String(input), body: JSON.parse(String(init?.body ?? "{}")) });
    const payload = status < 400 ? { id: "test" } : { name: "application_error", message: "down" };
    return new Response(JSON.stringify(payload), {
      status,
      headers: { "content-type": "application/json" },
    });
  }) as typeof fetch;
  return {
    seen,
    restore() {
      globalThis.fetch = original;
      delete process.env.RESEND_API_KEY;
    },
  };
}

test.describe("contact route", () => {
  test("a valid request from the form reaches the sender (off without a key: 503)", async () => {
    const res = await POST(post(valid));
    expect(res.status).toBe(503);
    expect((await res.json()).error).toContain("Sending is off");
  });

  test("a body that is not JSON is refused before anything else", async () => {
    const res = await POST(post(JSON.stringify(valid), { "content-type": "text/plain" }));
    expect(res.status).toBe(415);
    const withCharset = await POST(
      post(valid, { "content-type": "application/json; charset=utf-8" }),
    );
    expect(withCharset.status).toBe(503);
  });

  test("a cross-site browser request is refused; a tool without the header is not", async () => {
    expect((await POST(post(valid, { "sec-fetch-site": "cross-site" }))).status).toBe(403);
    expect((await POST(post(valid, { "sec-fetch-site": "same-site" }))).status).toBe(403);
    // A tool's request, built without the header from the start.
    const tool = new Request("http://localhost/api/contact", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.250" },
      body: JSON.stringify(valid),
    });
    expect(tool.headers.has("sec-fetch-site")).toBe(false);
    expect((await POST(tool)).status).toBe(503);
  });

  test("a filled honeypot hears 'sent', nothing is sent, and one line is logged", async () => {
    const resend = fakeResend();
    const warn = console.warn;
    const warnings: unknown[][] = [];
    console.warn = (...args: unknown[]) => void warnings.push(args);
    try {
      const res = await POST(post({ ...valid, [HONEYPOT_FIELD]: "https://spam.example" }));
      expect(res.status).toBe(200);
      expect((await res.json()).message).toBe("Email sent successfully!");
      expect(resend.seen).toHaveLength(0);
      expect(warnings).toHaveLength(1);
      expect(JSON.stringify(warnings)).not.toContain("spam.example");
    } finally {
      console.warn = warn;
      resend.restore();
    }
  });

  test("a name with a line break, or fields past their limits, are refused", async () => {
    expect((await POST(post({ ...valid, name: "Ada\nBcc: x@example.com" }))).status).toBe(400);
    expect((await POST(post({ ...valid, name: "a".repeat(201) }))).status).toBe(400);
    const long = await POST(post({ ...valid, message: "a".repeat(5001) }));
    expect(long.status).toBe(400);
    expect((await long.json()).error).toContain("5,000");
  });

  test("sends never tried do not count", async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) statuses.push((await POST(post(valid, {}, "198.51.100.8"))).status);
    expect(statuses).toEqual([503, 503, 503, 503, 503, 503]);
    // Invalid requests never count either.
    const invalid = { ...valid, email: "nope" };
    for (let i = 0; i < 6; i++)
      expect((await POST(post(invalid, {}, "198.51.100.9"))).status).toBe(400);
  });
});

// The send itself is not run here: Playwright's runner rewrites JSX in every
// file a test imports, so the email template cannot render under it. The
// limiter is driven directly instead.
test.describe("contact limit", () => {
  test("the sixth send from one address within the window is held", () => {
    const ip = "198.51.100.20";
    const t0 = 1_000_000;
    for (let i = 0; i < LIMIT_PER_WINDOW; i++) expect(take(ip, t0 + i)).toBe(true);
    expect(take(ip, t0 + 10)).toBe(false);
    expect(limited(ip, t0 + 10)).toBe(true);
    // Ten minutes after the first, its slot frees up.
    expect(limited(ip, t0 + LIMIT_WINDOW_MS + 1)).toBe(false);
  });

  test("a refunded send does not count", () => {
    const ip = "198.51.100.21";
    const t0 = 2_000_000;
    for (let i = 0; i < LIMIT_PER_WINDOW; i++) take(ip, t0 + i);
    expect(limited(ip, t0 + 10)).toBe(true);
    refund(ip);
    expect(limited(ip, t0 + 10)).toBe(false);
  });

  test("only a failure no sender can cause is given back", () => {
    expect(["application_error", "internal_server_error"].every(refundable)).toBe(true);
    expect(["validation_error", "rate_limit_exceeded", "invalid_parameter"].some(refundable)).toBe(
      false,
    );
  });

  test("requests that arrive together cannot pass the limit together", async () => {
    const resend = fakeResend();
    const error = console.error;
    console.error = () => {};
    try {
      const answers = await Promise.all(
        Array.from({ length: 12 }, () => POST(post(valid, {}, "198.51.100.22"))),
      );
      // Each one let through fails at the template (see above); the rest are held.
      const held = answers.filter((r) => r.status === 429).length;
      expect(held).toBe(12 - LIMIT_PER_WINDOW);
    } finally {
      console.error = error;
      resend.restore();
    }
  });
});

test.describe("contact rules", () => {
  test("fields are trimmed, the name's spaces collapse, the message keeps its lines", () => {
    expect(cleanContactField("  Ada   Lovelace ", "name")).toBe("Ada Lovelace");
    expect(cleanContactField("line one\nline two", "message")).toBe("line one\nline two");
    expect(cleanContactField("ada@example.com", "email")).toBe("ada@example.com");
  });

  test("a pasted tab or line break in a name becomes a space before the check", () => {
    expect(cleanContactField(normalizeContactInput("Ada\tLovelace", "name"), "name")).toBe(
      "Ada Lovelace",
    );
    expect(cleanContactField(normalizeContactInput("Ada\r\nLovelace", "name"), "name")).toBe(
      "Ada Lovelace",
    );
    expect(normalizeContactInput("line one\nline two", "message")).toBe("line one\nline two");
  });

  test("control characters never reach the name or the address", () => {
    expect(cleanContactField("Ada\r\nLovelace", "name")).toBeNull();
    expect(cleanContactField("Ada\u0000", "name")).toBeNull();
    expect(cleanContactField("ada@example.com\n", "email")).toBe("ada@example.com");
    expect(cleanContactField("ada@exa\tmple.com", "email")).toBeNull();
  });

  test("empty, non-string, malformed and over-long values are refused", () => {
    expect(cleanContactField("   ", "name")).toBeNull();
    expect(cleanContactField(42, "name")).toBeNull();
    expect(cleanContactField("not-an-address", "email")).toBeNull();
    expect(cleanContactField("a".repeat(CONTACT_LIMITS.name + 1), "name")).toBeNull();
    expect(cleanContactField("a".repeat(CONTACT_LIMITS.name), "name")).not.toBeNull();
  });
});
