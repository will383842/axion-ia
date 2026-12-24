"use client";
// use-client: bouton interactif pour retry reply failed/bounced.
// Comme `MarquerEnvoyeeButton`, les actions serveur sont importées AU CLIC.

import { useId, useState, useTransition } from "react";
import { libelleRefusEnvoi } from "@/features/admin-submissions/libelles-renvoi";
import { LIBELLES_ERREUR_REPONSE } from "@/features/admin-job-applications/libelles-erreurs";
import type { GabaritReponse } from "@/lib/email/reponse-manuelle-etat";

interface Props {
  readonly replyId: string;
  /** Issue inconnue : on ne sait pas si l'e-mail est parti. Une case à cocher précède le renvoi. */
  readonly incertain?: boolean;
  /** Réponse à un message (défaut) ou à une candidature. */
  readonly gabarit?: GabaritReponse;
  /** Appelé une fois la réponse remise en file (le composeur de candidature s'en sert). */
  readonly onDone?: () => void;
}

export function RetryFailedReplyButton({
  replyId,
  incertain = false,
  gabarit = "submission-reply",
  onDone,
}: Props): React.ReactElement {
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
            const options = incertain ? { confirmeVerification: verifie } : {};
            const r =
              gabarit === "submission-reply"
                ? await (
                    await import("@/features/admin-submissions/reply-actions")
                  ).retryFailedReplyAction(replyId, options)
                : await (
                    await import("@/features/admin-job-applications/reply-actions")
                  ).rejouerReponseEchoueeAction(replyId, options);
            if (r.ok) {
              setDone(true);
              onDone?.();
            } else {
              const code = r.error ?? "retry_failed";
              setError(
                (gabarit === "candidature-reponse" ? LIBELLES_ERREUR_REPONSE[code] : undefined) ??
                  libelleRefusEnvoi(code),
              );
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
