"use client";
// use-client: bouton qui appelle prevenirInscritsAction et affiche le bilan de la préparation.

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { prevenirInscritsAction } from "@/server/actions/qualiopi/session-prevenir-inscrits";

const compte = (n: number, un: string, plusieurs: string) => `${n} ${n > 1 ? plusieurs : un}`;

export function PrevenirInscritsBouton({ sessionId }: { sessionId: string }) {
  const router = useRouter();
  const [enCours, demarrer] = useTransition();
  const [message, setMessage] = useState<string | null>(null);

  function preparer() {
    demarrer(async () => {
      setMessage(null);
      const r = await prevenirInscritsAction({ sessionId });
      if ("error" in r) {
        setMessage(r.error);
        return;
      }
      const b = r.data;
      setMessage(
        [
          compte(b.prepares, "e-mail préparé, à valider", "e-mails préparés, à valider"),
          ...(b.dejaPrepares ? [compte(b.dejaPrepares, "déjà préparé", "déjà préparés")] : []),
          ...(b.sansAdresse
            ? [compte(b.sansAdresse, "destinataire sans adresse", "destinataires sans adresse")]
            : []),
          ...(b.retenus ? [compte(b.retenus, "retenu", "retenus")] : []),
          ...(b.echecs ? [compte(b.echecs, "échec", "échecs")] : []),
        ].join(" · "),
      );
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <button type="button" className="admin-button" onClick={preparer} disabled={enCours}>
        {enCours ? "Préparation…" : "Prévenir les inscrits"}
      </button>
      {message ? (
        <p role="status" className="text-sm">
          {message}
        </p>
      ) : null}
    </div>
  );
}
