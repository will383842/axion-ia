"use client";
// use-client: ouverture du formulaire de dépôt (état local), formulaire de B3 réutilisé.

// Emplacement de la photo de l'apporteur, en haut de la fiche (chantier 39, B3 bis). Usage interne
// console : la vignette est servie par la route protégée des pièces (`private, no-store`). Pas de
// next/image distant : une <img> à taille fixe (CLS 0). Sans photo : un cercle d'initiales.

import { useState } from "react";

import { DeposerPieceAdmin } from "./DeposerPieceAdmin";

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
}: {
  apporteurId: string;
  prenom: string;
  nom: string;
  /** Lien de la route protégée des pièces ; `null` = pas de photo. */
  lienPhoto: string | null;
}) {
  const [ouvert, setOuvert] = useState(false);
  const bouton = lienPhoto ? "Remplacer la photo" : "Ajouter une photo";
  return (
    <div className="flex flex-col items-start gap-[var(--space-admin-2)]">
      {lienPhoto ? (
        // eslint-disable-next-line @next/next/no-img-element -- pièce protégée, no-store : pas d'optimiseur d'images
        <img
          src={lienPhoto}
          alt={`Photo de ${prenom} ${nom}`.trim()}
          width={TAILLE}
          height={TAILLE}
          decoding="async"
          className="rounded-full border border-[color:var(--color-admin-border)] object-cover"
          style={{ width: TAILLE, height: TAILLE }}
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
      <button
        type="button"
        className="admin-button-secondary"
        aria-expanded={ouvert}
        onClick={() => setOuvert((o) => !o)}
      >
        {bouton}
      </button>
      {ouvert ? (
        <DeposerPieceAdmin apporteurId={apporteurId} cible={null} typeFige="photo" />
      ) : null}
    </div>
  );
}
