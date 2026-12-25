"use client";
// use-client: ouvre le composeur au clic.
//
// Parcours E1 — le bouton « Envoyer un e-mail » d'une fiche. Le composeur (formulaire, aperçu,
// pièces jointes) n'est PAS dans le premier chargement de la page : il est tiré par `next/dynamic`
// au premier clic seulement, donc +0 Ko pour qui ne s'en sert pas.

import dynamic from "next/dynamic";
import { useState } from "react";

const ComposeurEmail = dynamic(() => import("./ComposeurEmail"), {
  ssr: false,
  loading: () => (
    <p role="status" className="text-sm text-[color:var(--color-admin-fg-muted)]">
      Chargement…
    </p>
  ),
});

interface Props {
  clientId: string;
  projetId?: string | null;
  /** `primary` : le bouton principal de l'écran ; sinon secondaire. */
  principal?: boolean;
}

export function BoutonEnvoyerEmail({ clientId, projetId = null, principal = false }: Props) {
  const [ouvert, setOuvert] = useState(false);
  return (
    <>
      <button
        type="button"
        className={principal ? "admin-button" : "admin-button-secondary"}
        onClick={() => setOuvert(true)}
      >
        Envoyer un e-mail
      </button>
      {ouvert ? (
        <ComposeurEmail clientId={clientId} projetId={projetId} onFermer={() => setOuvert(false)} />
      ) : null}
    </>
  );
}
