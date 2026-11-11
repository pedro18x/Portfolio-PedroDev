"use client";

import { FormEvent, KeyboardEvent, ReactNode, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";
import { useMorphedValue, useMorphingText } from "./use-morphing-text";
import { playSound } from "@/lib/pack/sound";

type FieldName = "name" | "email" | "message";
type Phase = "idle" | "sending" | "sent";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** A message the contact route chose to show the visitor. */
class ServerMessage extends Error {}

const MESSAGES: Record<FieldName, string> = {
  name: "Enter your name.",
  email: "Enter a valid email address.",
  message: "Write a message.",
};

/** The route's own cap (app/api/contact/route.ts), checked here first so a long paste keeps its text. */
const MESSAGE_MAX = 5000;

function validate(field: FieldName, value: string): string | undefined {
  const v = value.trim();
  if (field === "email") return EMAIL_RE.test(v) ? undefined : MESSAGES.email;
  if (field === "message" && v.length > MESSAGE_MAX) return "Keep it to 5,000 characters.";
  return v ? undefined : MESSAGES[field];
}

/** Check desenhado por traço (stroke-dashoffset), ver .check-draw em globals.css */
function CheckDraw() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="check-draw size-4"
      aria-hidden="true"
    >
      <path d="M4.5 12.5l5 5 10.5-11.5" pathLength={1} />
    </svg>
  );
}

const inputClasses =
  "field-input text-base focus-visible:ring-0 aria-invalid:ring-0 md:text-[0.9375rem]";

interface ContactFieldProps {
  id: string;
  name: FieldName;
  label: string;
  error?: string;
  children: ReactNode;
}

/**
 * Campo no padrão shadcn (Field + data-invalid/aria-invalid) mantendo a
 * linguagem do site: rótulo mono em caixa alta, hairline inferior e o
 * sublinhado de foco que cresce da esquerda (.focus-line).
 */
function ContactField({ id, label, error, children }: ContactFieldProps) {
  // The line blurs across a change of message and fades out when it clears.
  // A new one is drawn from `error` until the hook takes it over, so it is on
  // screen in the same render that marks the field invalid (aria-describedby).
  const shown = useMorphedValue(error ?? "");
  const line = shown.text || error;
  return (
    <Field
      className="field gap-1.5 data-[invalid=true]:text-foreground"
      data-invalid={error ? true : undefined}
    >
      {/* Vermelho só na borda do campo e no texto de ajuda; rótulo fica em ink */}
      <FieldLabel
        htmlFor={id}
        className="font-mono text-[0.6875rem] font-normal uppercase tracking-[0.08em] text-faint transition-colors duration-150 [.field:focus-within_&]:text-foreground"
      >
        {label}
      </FieldLabel>
      {children}
      {/* `block` over .morphable's inline-block, which would set the line in
          the page's taller line box and grow this row as it appears. */}
      <div className="min-h-[1.1rem]">
        {line && (
          <FieldError
            id={`${id}-error`}
            className={cn(
              "pack-fade-in morphable block text-[0.8125rem] leading-tight",
              shown.morphing && "morphing",
              shown.leaving && "leaving",
            )}
          >
            {line}
          </FieldError>
        )}
      </div>
    </Field>
  );
}

/**
 * Formulário de contato: validação inline (após blur, depois em tempo real),
 * envio via /api/contact (Resend), botão que morfa para spinner e depois
 * desenha um check no sucesso — sem toasts. One press sends.
 */
export function ContactForm() {
  const [phase, setPhase] = useState<Phase>("idle");
  const [status, setStatus] = useState("");
  const [errors, setErrors] = useState<Partial<Record<FieldName, string>>>({});
  const [touched, setTouched] = useState<Partial<Record<FieldName, boolean>>>({});
  const { text: buttonText, morphing, morph } = useMorphingText("Send message");
  const statusM = useMorphedValue(status);
  // A press clears the last line, and the next one goes up only once the
  // hook has dropped it, however slow the page is: a fast answer never brings
  // the old line back. With nothing on screen it goes up at once.
  const [nextStatus, setNextStatus] = useState<string | null>(null);
  useEffect(() => {
    if (nextStatus === null || statusM.text) return;
    setStatus(nextStatus);
    setNextStatus(null);
  }, [nextStatus, statusM.text]);

  const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const request = useRef<AbortController | null>(null);

  useEffect(
    () => () => {
      if (resetTimer.current) clearTimeout(resetTimer.current);
      request.current?.abort();
    },
    [],
  );

  // "Recompensa cedo, cobra tarde": sair de um campo VAZIO não gera erro
  // (obrigatoriedade só é cobrada no envio); sair com conteúdo inválido
  // (ex. email malformado) mostra o erro na hora.
  function handleBlur(field: FieldName, value: string) {
    if (!value.trim()) return;
    setTouched((t) => ({ ...t, [field]: true }));
    setErrors((e) => ({ ...e, [field]: validate(field, value) }));
  }

  // While typing, an error already shown keeps up with the value (it clears,
  // or names the new problem); a new one waits for the field to be left or sent.
  function handleChange(field: FieldName, value: string) {
    if (!touched[field]) return;
    setErrors((e) => (e[field] ? { ...e, [field]: validate(field, value) } : e));
  }

  // Enter num campo de linha única avança para o próximo em vez de submeter
  // o formulário inteiro (evita o "tudo vermelho" acidental); enviar é ação
  // explícita do botão.
  function focusNextOnEnter(next: FieldName) {
    return (event: KeyboardEvent<HTMLInputElement>) => {
      if (event.key !== "Enter") return;
      event.preventDefault();
      (event.currentTarget.form?.elements.namedItem(next) as HTMLElement | null)?.focus();
    };
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (phase !== "idle" || request.current) return;
    // A new press clears the last line (the receipt or a failure); the next
    // one waits for that clear to finish (see nextStatus).
    setNextStatus(null);
    setStatus("");
    const showStatus = (line: string) => setNextStatus(line);

    const form = event.currentTarget;
    const data = new FormData(form);
    const values = {
      name: String(data.get("name") ?? ""),
      email: String(data.get("email") ?? ""),
      message: String(data.get("message") ?? ""),
    };

    const nextErrors = {
      name: validate("name", values.name),
      email: validate("email", values.email),
      message: validate("message", values.message),
    };
    setTouched({ name: true, email: true, message: true });
    setErrors(nextErrors);

    const firstInvalid = (Object.keys(nextErrors) as FieldName[]).find((k) => nextErrors[k]);
    if (firstInvalid) {
      (form.elements.namedItem(firstInvalid) as HTMLElement | null)?.focus();
      return;
    }

    setPhase("sending");
    morph("Sending…");
    playSound("send");

    const controller = new AbortController();
    request.current = controller;
    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
        signal: controller.signal,
      });
      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as { error?: unknown } | null;
        throw new ServerMessage(typeof data?.error === "string" ? data.error : "");
      }

      setPhase("sent");
      morph("");
      playSound("success");
      showStatus("Sent. I'll reply by email.");
      form.reset();
      setTouched({});
      setErrors({});
      // The button comes back; the receipt stays until the next press.
      resetTimer.current = setTimeout(() => {
        resetTimer.current = null;
        morph("Send message");
        setPhase("idle");
      }, 2600);
    } catch (err) {
      if (controller.signal.aborted) return;
      morph("Send message");
      // The route's own wording when it has one (not configured, rate limited);
      // network failures get the generic line.
      const own = err instanceof ServerMessage && err.message ? err.message : "";
      playSound("error", { volume: 0.7 });
      showStatus(own || "Not sent. Try again, or email me.");
      setPhase("idle");
    } finally {
      request.current = null;
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
      <FieldGroup className="gap-3">
        {/* Nome e email lado a lado quando a COLUNA comporta (variante de
            contêiner): com o rail ao lado, viewport largo ≠ coluna larga */}
        <div className="grid gap-3 @lg:grid-cols-2 @lg:gap-4">
          <ContactField
            id="contact-name"
            name="name"
            label="Name"
            error={touched.name ? errors.name : undefined}
          >
            <Input
              id="contact-name"
              name="name"
              type="text"
              autoComplete="name"
              required
              aria-invalid={touched.name && errors.name ? true : undefined}
              aria-describedby={touched.name && errors.name ? "contact-name-error" : undefined}
              className={inputClasses}
              onBlur={(e) => handleBlur("name", e.currentTarget.value)}
              onChange={(e) => handleChange("name", e.currentTarget.value)}
              onKeyDown={focusNextOnEnter("email")}
            />
          </ContactField>
          <ContactField
            id="contact-email"
            name="email"
            label="Email"
            error={touched.email ? errors.email : undefined}
          >
            <Input
              id="contact-email"
              name="email"
              type="email"
              autoComplete="email"
              required
              aria-invalid={touched.email && errors.email ? true : undefined}
              aria-describedby={touched.email && errors.email ? "contact-email-error" : undefined}
              className={inputClasses}
              onBlur={(e) => handleBlur("email", e.currentTarget.value)}
              onChange={(e) => handleChange("email", e.currentTarget.value)}
              onKeyDown={focusNextOnEnter("message")}
            />
          </ContactField>
        </div>
        <ContactField
          id="contact-message"
          name="message"
          label="Message"
          error={touched.message ? errors.message : undefined}
        >
          <Textarea
            id="contact-message"
            name="message"
            required
            aria-invalid={touched.message && errors.message ? true : undefined}
            aria-describedby={
              touched.message && errors.message ? "contact-message-error" : undefined
            }
            className={cn(inputClasses, "min-h-[10rem] resize-y")}
            onBlur={(e) => handleBlur("message", e.currentTarget.value)}
            onChange={(e) => handleChange("message", e.currentTarget.value)}
          />
        </ContactField>
      </FieldGroup>

      <div className="flex items-center gap-4">
        <Button
          type="submit"
          size="lg"
          disabled={phase !== "idle"}
          aria-describedby="contact-send-help"
          className="relative min-h-11 min-w-[9rem] rounded-full text-[0.9375rem] transition-[scale,transform,background-color] duration-[272ms] [transition-timing-function:var(--spring)] active:scale-[0.98] active:duration-100 active:ease-out disabled:opacity-100"
        >
          {/* The icons follow the label, so every swap happens under its blur. */}
          <span
            className={cn(
              "morphable inline-flex items-center justify-center gap-2",
              morphing && "morphing",
            )}
          >
            {buttonText === "Sending…" && (
              <Spinner data-icon="inline-start" className="[animation-duration:600ms]" />
            )}
            {buttonText === "" ? <CheckDraw /> : buttonText}
          </span>
        </Button>
        {/* One quiet line for the state of the send. It fades in as it
            appears, blurs across a change and fades out when it clears. */}
        <p
          id="contact-send-help"
          role="status"
          className="min-h-[1.4em] text-sm text-muted-foreground"
        >
          {statusM.text && (
            <span
              className={cn(
                "morphable pack-fade-in-place",
                statusM.morphing && "morphing",
                statusM.leaving && "leaving",
              )}
            >
              {statusM.text}
            </span>
          )}
        </p>
      </div>
    </form>
  );
}
