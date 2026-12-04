"use client";
// use-client: ouverture du formulaire de dépôt (état local), formulaire de B3 réutilisé.

// Emplacement de la photo de l'apporteur, en haut de la fiche (chantier 39, B3 bis). Usage interne
// console : la vignette est servie par la route protégée des pièces (`private, no-store`). Pas de
// next/image distant : une <img> à taille fixe (CLS 0). Sans photo : un cercle d'initiales.

import dynamic from "next/dynamic";
import { useState } from "react";

import { PhotoAgrandissable } from "./PhotoAgrandissable";

// Chargé à la demande : le formulaire de dépôt n'est utile qu'au clic (budget console).
const DeposerPieceAdmin = dynamic(
  () => import("./DeposerPieceAdmin").then((m) => ({ default: m.DeposerPieceAdmin })),
  { ssr: false },
);

const TAILLE = 96;

export function initiales(prenom: string, nom: string): string {
  const a = Array.from(prenom.trim())[0] ?? "";
  const b = Array.from(nom.trim())[0] ?? "";
  return `${a}${b}`.toUpperCase() || "?";
}

export function PhotoApporteur({
  apporteurId,
  prenom,
  nom,
  lienPhoto,
  peutDeposer,
}: {
  apporteurId: string;
  prenom: string;
  nom: string;
  /** Lien de la route protégée des pièces ; `null` = pas de photo. */
  lienPhoto: string | null;
  /**
   * Droit de lire la route des pièces et de déposer (administrateurs). Sans lui : cercle
   * d'initiales seul, ni lien vers la photo ni bouton.
   */
  peutDeposer: boolean;
}) {
  const [ouvert, setOuvert] = useState(false);
  const bouton = lienPhoto ? "Remplacer la photo" : "Ajouter une photo";
  return (
    <div className="flex flex-col items-start gap-[var(--space-admin-2)]">
      {lienPhoto && peutDeposer ? (
        <PhotoAgrandissable
          src={lienPhoto}
          prenom={prenom}
          alt={`Photo de ${prenom} ${nom}`.trim()}
          taille={TAILLE}
        />
      ) : (
        <div
          aria-hidden="true"
          style={{ width: TAILLE, height: TAILLE }}
          className="flex items-center justify-center rounded-full border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-surface-muted,transparent)] text-[length:var(--text-admin-xl)] font-semibold text-[color:var(--color-admin-fg-muted)]"
        >
          {initiales(prenom, nom)}
        </div>
      )}
      {peutDeposer ? (
        <button
          type="button"
          className="admin-button-secondary"
          aria-expanded={ouvert}
          onClick={() => setOuvert((o) => !o)}
        >
          {bouton}
        </button>
      ) : null}
      {peutDeposer && ouvert ? (
        <DeposerPieceAdmin apporteurId={apporteurId} cible={null} typeFige="photo" />
      ) : null}
    </div>
  );
}
