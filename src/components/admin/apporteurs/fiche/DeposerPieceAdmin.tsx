"use client";
// use-client: dépôt d'un fichier (photo ou fichier, envoi par Server Action, état d'envoi).

// Déposer, ajouter ou remplacer une pièce depuis la fiche (chantier 39, B3). Mêmes contrôles que le
// dépôt de l'apporteur, faits côté serveur : le navigateur ne décide de rien. Téléphone : un bouton
// « photo » (appareil) et un bouton « fichier » (PDF, JPG, PNG, WebP, HEIC), 25 Mo.

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { deposerPieceAdminAction } from "@/features/apporteurs-reseau/actions-apporteurs";
import { LIBELLE_PIECE, type TypePiece } from "@/features/apporteurs-reseau/regles-dossier";

import { MessageRetour } from "./ApercuEmail";

const TAILLE_MAX = 25 * 1024 * 1024;
const TAILLE_MAX_PHOTO = 10 * 1024 * 1024;
const ACCEPT_PHOTO = "image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp";
const ACCEPT = "application/pdf,image/*,.pdf,.jpg,.jpeg,.png,.webp,.heic,.heif";
const TYPES: readonly TypePiece[] = [
  "identite",
  "rib",
  "immatriculation",
  "rc_pro",
  "vigilance",
  "autre",
];

export interface CibleDepot {
  type: TypePiece;
  /** Pièce « autre » précise à remplacer. */
  remplaceId?: string;
  libelle?: string;
}

const champ = "admin-input";

export function DeposerPieceAdmin({
  apporteurId,
  cible,
  typeFige,
}: {
  apporteurId: string;
  cible: CibleDepot | null;
  /** Type imposé (ex. « photo ») : pas de choix de type, formats et taille propres au type. */
  typeFige?: TypePiece;
}) {
  const router = useRouter();
  const [type, setType] = useState<TypePiece>(typeFige ?? cible?.type ?? "identite");
  const [libelle, setLibelle] = useState(cible?.libelle ?? "");
  const [date, setDate] = useState("");
  const [retour, setRetour] = useState<{ ok: boolean; message: string } | null>(null);
  const [enCours, demarrer] = useTransition();
  const remplaceId = cible && cible.type === type ? cible.remplaceId : undefined;
  const incomplet =
    (type === "autre" && libelle.trim().length < 2) || (type === "vigilance" && !date);
  const bloque = enCours || incomplet;

  function envoyer(e: React.ChangeEvent<HTMLInputElement>) {
    const fichier = e.target.files?.[0];
    e.target.value = "";
    if (!fichier) return;
    const photo = type === "photo";
    if (fichier.size > (photo ? TAILLE_MAX_PHOTO : TAILLE_MAX))
      return setRetour({
        ok: false,
        message: photo
          ? "Cette photo est trop lourde (10 Mo au maximum)."
          : "Ce fichier est trop lourd (25 Mo au maximum).",
      });
    const fd = new FormData();
    fd.set("id", apporteurId);
    fd.set("type", type);
    if (type === "autre") fd.set("libelle", libelle.trim());
    if (type === "vigilance") fd.set("dateDelivrance", date);
    if (remplaceId) fd.set("remplaceId", remplaceId);
    fd.set("fichier", fichier);
    demarrer(async () => {
      try {
        const r = await deposerPieceAdminAction(fd);
        setRetour(r);
        if (r.ok) router.refresh();
      } catch {
        setRetour({ ok: false, message: "Connexion perdue : réessayez." });
      }
    });
  }

  const bouton = `admin-button-secondary inline-flex min-h-[48px] cursor-pointer items-center justify-center ${
    bloque ? "pointer-events-none" : ""
  }`;
  return (
    <section
      aria-label="Déposer une pièce"
      className="flex flex-col gap-[var(--space-admin-2)] rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] p-[var(--space-admin-3)]"
    >
      <h3 className="font-semibold">
        {type === "photo"
          ? "Photo de l'apporteur"
          : remplaceId
            ? "Remplacer une pièce"
            : "Déposer ou remplacer une pièce"}
      </h3>
      <p className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
        L&apos;ancienne version est gardée dans l&apos;historique.
        {type === "photo" ? "" : " La pièce déposée reste « à vérifier »."}
      </p>
      {typeFige ? null : (
        <label className="flex flex-col gap-1">
          <span className="text-[length:var(--text-admin-sm)]">Type de pièce</span>
          <select
            className={champ}
            value={type}
            onChange={(e) => setType(e.target.value as TypePiece)}
            disabled={enCours}
          >
            {TYPES.map((t) => (
              <option key={t} value={t}>
                {LIBELLE_PIECE[t]}
              </option>
            ))}
          </select>
        </label>
      )}
      {type === "autre" ? (
        <label className="flex flex-col gap-1">
          <span className="text-[length:var(--text-admin-sm)]">Ce que contient la pièce</span>
          <input
            className={champ}
            value={libelle}
            maxLength={120}
            onChange={(e) => setLibelle(e.target.value)}
            disabled={enCours}
          />
        </label>
      ) : null}
      {type === "vigilance" ? (
        <label className="flex flex-col gap-1">
          <span className="text-[length:var(--text-admin-sm)]">Date de délivrance</span>
          <input
            type="date"
            className={champ}
            value={date}
            max={new Date().toISOString().slice(0, 10)}
            onChange={(e) => setDate(e.target.value)}
            disabled={enCours}
          />
        </label>
      ) : null}
      <div className="flex flex-wrap gap-[var(--space-admin-2)]">
        <label className={bouton} aria-disabled={bloque}>
          Prendre une photo
          <input
            type="file"
            accept="image/*"
            capture="environment"
            className="sr-only"
            disabled={bloque}
            onChange={envoyer}
          />
        </label>
        <label className={bouton} aria-disabled={bloque}>
          Choisir un fichier
          <input
            type="file"
            accept={type === "photo" ? ACCEPT_PHOTO : ACCEPT}
            className="sr-only"
            disabled={bloque}
            onChange={envoyer}
          />
        </label>
      </div>
      <MessageRetour retour={retour} />
    </section>
  );
}
