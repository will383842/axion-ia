"use client";
// use-client: relance au clic et affiche la réponse du serveur.

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { rejouerAction } from "@/features/email-manuel/actions";

export function ReessayerEmail({ emailManuelId, objet }: { emailManuelId: string; objet: string }) {
  const routeur = useRouter();
  const [enCours, demarrer] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  const relancer = () =>
    demarrer(async () => {
      setMessage(null);
      try {
        const r = await rejouerAction({ emailManuelId });
        setMessage(r.ok ? "C'est relancé." : r.message);
      } catch {
        setMessage("On ne sait pas si l'envoi a été relancé : rechargez la page avant de cliquer.");
      }
      routeur.refresh();
    });
  return (
    <span className="ml-2 inline-flex flex-wrap items-center gap-2">
      <button
        type="button"
        className="admin-button-secondary"
        aria-label={`Réessayer l'envoi : ${objet}`}
        disabled={enCours}
        onClick={relancer}
      >
        {enCours ? "Un instant…" : "Réessayer"}
      </button>
      <span role="status">{message}</span>
    </span>
  );
}
