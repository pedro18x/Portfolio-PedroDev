"use client";

import { Share } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

export function SendHalf({ onSent }: { onSent?: (copied: boolean) => void }) {
  const router = useRouter();
  const [manual, setManual] = useState("");
  const [busy, setBusy] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (manual) dialog.current?.showModal();
  }, [manual]);
  const sent = (copied: boolean) => {
    if (onSent) onSent(copied);
    else router.push("/kite?side=left" + (copied ? "&copied=1" : ""));
  };
  const share = async () => {
    if (busy) return;
    const url = new URL("/kite", location.origin).href;
    setBusy(true);
    try {
      if (navigator.share) {
        try {
          await navigator.share({ url, title: "The other half of the sunset" });
          sent(false);
          return;
        } catch (error) {
          if (error instanceof Error && error.name === "AbortError") return;
          // A blocked system sheet must not silently change the clipboard.
          setManual(url);
          return;
        }
      }
      await navigator.clipboard.writeText(url);
      sent(true);
    } catch {
      setManual(url);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <button
        type="button"
        className="press send-half inline-flex items-center gap-2"
        onClick={share}
        aria-busy={busy}
      >
        <Share size={15} aria-hidden="true" /> Send the other half
      </button>
      {manual && (
        <dialog
          ref={dialog}
          className="gift-copy"
          aria-label="Share the other half"
          onClose={() => setManual("")}
        >
          <label>
            Copy this link
            <input readOnly value={manual} onFocus={(e) => e.currentTarget.select()} />
          </label>
          <div className="mt-4 flex justify-end gap-3">
            <button type="button" className="pack-pill" onClick={() => dialog.current?.close()}>
              Cancel
            </button>
            <button
              type="button"
              className="pack-pill"
              onClick={() => {
                dialog.current?.close();
                sent(false);
              }}
            >
              See my half
            </button>
          </div>
        </dialog>
      )}
    </>
  );
}
