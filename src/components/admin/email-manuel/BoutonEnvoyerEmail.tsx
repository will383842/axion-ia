"use client";
// use-client: ouvre le composeur au clic.
//
// Le bouton « Écrire un e-mail » d'une fiche ou d'un contact. Le composeur (formulaire, aperçu,
// pièces jointes) n'est PAS dans le premier chargement de la page : il est tiré par `next/dynamic`
// au premier clic seulement.

import dynamic from "next/dynamic";
import { useRef, useState } from "react";

import type { EntiteDestinataire } from "@/server/email-manuel/destinataires";

const ComposeurEmail = dynamic(() => import("./ComposeurEmail"), {
  ssr: false,
  loading: () => (
    <p role="status" className="text-sm text-[color:var(--color-admin-fg-muted)]">
      Chargement…
    </p>
  ),
});

interface Props {
  entiteType: EntiteDestinataire;
  entiteId: string;
  /** Nom de la personne, pour distinguer les boutons d'une liste de contacts. */
  nom?: string;
  /** Depuis la page d'une prestation : l'e-mail y est rattaché. */
  projetId?: string;
}

export function BoutonEnvoyerEmail({ entiteType, entiteId, nom, projetId }: Props) {
  const [ouvert, setOuvert] = useState(false);
  const bouton = useRef<HTMLButtonElement | null>(null);
  return (
    <>
      <button
        ref={bouton}
        type="button"
        className="admin-button-secondary"
        aria-haspopup="dialog"
        {...(nom ? { "aria-label": `Écrire un e-mail à ${nom}` } : {})}
        onClick={() => setOuvert(true)}
      >
        Écrire un e-mail
      </button>
      {ouvert ? (
        <ComposeurEmail
          entiteType={entiteType}
          entiteId={entiteId}
          {...(projetId ? { projetId } : {})}
          onFermer={() => {
            setOuvert(false);
            bouton.current?.focus();
          }}
        />
      ) : null}
    </>
  );
}
