"use client";
// use-client: relance au clic et affiche la réponse du serveur.

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";

import { rejouerAction } from "@/features/email-manuel/actions";

interface Props {
  emailManuelId: string;
  objet: string;
  /** Échec simple : le bouton est proposé. Sinon seule la dernière réponse reste affichée. */
  possible: boolean;
}

export function ReessayerEmail({ emailManuelId, objet, possible }: Props) {
  const routeur = useRouter();
  const [enCours, demarrer] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  const reponse = useRef<HTMLSpanElement | null>(null);
  const relancer = () =>
    demarrer(async () => {
      setMessage(null);
      try {
        const r = await rejouerAction({ emailManuelId });
        setMessage(r.ok ? "C'est relancé." : r.message);
      } catch {
        setMessage("On ne sait pas si l'envoi a été relancé : rechargez la page avant de cliquer.");
      }
      // Le bouton peut disparaître au rafraîchissement : le focus passe sur la réponse.
      reponse.current?.focus();
      routeur.refresh();
    });
  return (
    <span className="ml-2 inline-flex flex-wrap items-center gap-2">
      {possible ? (
        <button
          type="button"
          className="admin-button-secondary"
          aria-label={`Réessayer l'envoi : ${objet}`}
          disabled={enCours}
          onClick={relancer}
        >
          {enCours ? "Un instant…" : "Réessayer"}
        </button>
      ) : null}
      <span ref={reponse} tabIndex={-1} role="status">
        {message}
      </span>
    </span>
  );
}
