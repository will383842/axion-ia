"use client";
// use-client: bouton interactif pour retry reply failed/bounced.

import { useId, useState, useTransition } from "react";
import { retryFailedReplyAction } from "@/features/admin-submissions/reply-actions";
import { libelleRefusEnvoi } from "@/features/admin-submissions/libelles-renvoi";

interface Props {
  readonly replyId: string;
  /** Issue inconnue : on ne sait pas si l'e-mail est parti. Une case à cocher précède le renvoi. */
  readonly incertain?: boolean;
}

export function RetryFailedReplyButton({ replyId, incertain = false }: Props): React.ReactElement {
  const [isPending, startTransition] = useTransition();
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [verifie, setVerifie] = useState(false);
  const idCase = useId();

  return (
    <div className="mt-3">
      {incertain && (
        <div className="mb-2 flex items-start gap-2">
          <input
            id={idCase}
            type="checkbox"
            checked={verifie}
            onChange={(e) => setVerifie(e.target.checked)}
            disabled={isPending || done}
            className="mt-1"
          />
          <label htmlFor={idCase} className="text-sm">
            J&apos;ai cherché le destinataire dans ZeptoMail : l&apos;e-mail n&apos;y figure pas.
          </label>
        </div>
      )}
      <button
        type="button"
        disabled={isPending || done || (incertain && !verifie)}
        className="admin-button-ghost"
        onClick={() => {
          setError(null);
          startTransition(async () => {
            const r = await retryFailedReplyAction(replyId, {
              ...(incertain ? { confirmeVerification: verifie } : {}),
            });
            if (r.ok) {
              setDone(true);
            } else {
              setError(libelleRefusEnvoi(r.error ?? "retry_failed"));
            }
          });
        }}
      >
        {done ? "Renvoyée" : isPending ? "Renvoi en cours…" : "Réessayer l'envoi"}
      </button>
      {error && <p className="mt-1 text-sm text-[color:var(--color-admin-danger-fg)]">{error}</p>}
    </div>
  );
}
