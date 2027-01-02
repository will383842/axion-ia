"use client"; // use-client: useParams, une page « introuvable » ne reçoit aucun paramètre

import { useParams } from "next/navigation";

/** « Retour à l'accueil » : l'adresse de l'espace est celle de la page ouverte, rien n'est lu. */
export function RetourAccueil({
  libelle,
  className,
  ton,
}: {
  libelle: string;
  className: string;
  /** Le ton du bouton sur le bandeau (`sb-bouton`). */
  ton?: "safran";
}) {
  const { id, jeton } = useParams<{ id: string; jeton: string }>();
  return (
    <a
      href={`/apporteur/dossier/${encodeURIComponent(id)}/${encodeURIComponent(jeton)}`}
      className={className}
      data-ton={ton}
    >
      {libelle}
    </a>
  );
}
