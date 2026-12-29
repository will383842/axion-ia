"use client";
// use-client: useFormStatus, pour dire que la recherche est en cours.

/**
 * Un bouton d'envoi qui le dit pendant que l'annuaire répond (quelques secondes,
 * durée voulue). Sans JavaScript, c'est un bouton ordinaire.
 */

import { useFormStatus } from "react-dom";

export function BoutonAttente({
  libelle,
  attente,
  quoi,
  className,
}: {
  libelle: string;
  attente: string;
  /** Distingue le bouton pour un lecteur d'écran. */
  quoi?: string;
  className: string;
}) {
  const { pending } = useFormStatus();
  return (
    <>
      <button type="submit" disabled={pending} className={className}>
        {pending ? attente : libelle}
        {quoi ? <span className="sr-only"> : {quoi}</span> : null}
      </button>
      <span role="status" className="sr-only">
        {pending ? attente : ""}
      </span>
    </>
  );
}
