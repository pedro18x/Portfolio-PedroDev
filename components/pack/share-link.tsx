"use client";

import { Share } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export function ShareLink({
  href,
  title,
  children,
  onSent,
  manualAction,
  className,
}: {
  href: string;
  title: string;
  children: string;
  onSent: (copied: boolean) => void;
  manualAction?: string;
  className: string;
}) {
  const [manual, setManual] = useState("");
  const [busy, setBusy] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (manual) dialog.current?.showModal();
  }, [manual]);
  const share = async () => {
    if (busy) return;
    const url = new URL(href, location.origin).href;
    setBusy(true);
    try {
      if (navigator.share) {
        try {
          await navigator.share({ url, title });
          onSent(false);
          return;
        } catch (error) {
          if (error instanceof Error && error.name === "AbortError") return;
          // A blocked system sheet must not silently change the clipboard.
          setManual(url);
          return;
        }
      }
      await navigator.clipboard.writeText(url);
      onSent(true);
    } catch {
      setManual(url);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <button type="button" className={className} onClick={share} aria-busy={busy}>
        <Share size={15} aria-hidden="true" /> {children}
      </button>
      {manual && (
        <dialog
          ref={dialog}
          className="gift-copy"
          aria-label={children}
          onClose={() => setManual("")}
        >
          <label>
            Copy this link
            <input readOnly value={manual} onFocus={(e) => e.currentTarget.select()} />
          </label>
          <div className="mt-4 flex justify-end gap-3">
            <button type="button" className="pack-pill" onClick={() => dialog.current?.close()}>
              Close
            </button>
            {manualAction && (
              <button
                type="button"
                className="pack-pill"
                onClick={() => {
                  dialog.current?.close();
                  onSent(false);
                }}
              >
                {manualAction}
              </button>
            )}
          </div>
        </dialog>
      )}
    </>
  );
}
