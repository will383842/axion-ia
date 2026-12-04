"use client";
// use-client: aperçu d'e-mail à la demande (état local, Server Action d'aperçu)

// L'aperçu EXACT d'un e-mail avant envoi (même motif que l'issue de l'échange apporteur).
// Will peut RÉÉCRIRE le texte principal (« Modifier le texte ») : l'aperçu se rafraîchit
// avec le rendu exact, et l'envoi utilise ce texte.

import type { ApercuLecteur } from "@/lib/email/apercu-lecteur";
import type { PiecesApercu } from "@/features/apporteurs-reseau/pieces-apercu";
import { LecteurEmail } from "@/components/admin/ui/LecteurEmail";
import { useState, type ReactNode } from "react";

/** Même borne que le serveur (`TEXTE_LIBRE_MAX`, `lib/email/templates/texte-libre-reseau`). */
const TEXTE_MAX = 4000;

export interface EmailApercu {
  gabarit?: string;
  sujet: string;
  html: string;
  destinataire: string;
  /** L'e-mail tel que la console le montre (en-tête complet, texte) : masqué et inerte côté serveur. */
  apercu: ApercuLecteur;
  /** Texte principal par défaut (texte brut) ; absent = non modifiable. */
  texteDefaut?: string;
  /** « Ce qui part avec cet e-mail » : calculé côté serveur, par la règle de l'envoi réel. */
  pieces?: PiecesApercu;
}

/** « 1,3 Mo », « 240 Ko » : taille lisible d'une pièce. */
export function tailleLisible(octets: number): string {
  if (octets >= 1_048_576) return `${(octets / 1_048_576).toFixed(1).replace(".", ",")} Mo`;
  return `${Math.max(1, Math.round(octets / 1024))} Ko`;
}

/** La liste « Ce qui part avec cet e-mail » : chaque pièce, sa taille, et un repère rouge si elle manque. */
export function PiecesQuiPartent({ pieces }: { pieces: PiecesApercu }) {
  return (
    <section
      aria-label="Ce qui part avec cet e-mail"
      className="flex flex-col gap-[var(--space-admin-2)] rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] p-[var(--space-admin-3)]"
    >
      <h3 className="font-semibold">Ce qui part avec cet e-mail</h3>
      {pieces.pieces.length === 0 ? (
        <p className="text-[color:var(--color-admin-fg-muted)]">Aucune pièce jointe.</p>
      ) : (
        <ul className="flex flex-col gap-[var(--space-admin-1)]">
          {pieces.pieces.map((p) => (
            <li
              key={p.fichier}
              data-etat={p.etat}
              className={
                p.etat === "partira"
                  ? "flex flex-wrap items-baseline gap-x-[var(--space-admin-2)]"
                  : "flex flex-wrap items-baseline gap-x-[var(--space-admin-2)] font-semibold text-[color:var(--color-admin-destructive)]"
              }
            >
              <span aria-hidden="true">{p.etat === "partira" ? "✓" : "✗"}</span>
              <span>{p.nom}</span>
              <span className="text-[length:var(--text-admin-sm)] font-normal text-[color:var(--color-admin-fg-muted)]">
                {p.fichier}
                {p.taille !== null ? ` · ${tailleLisible(p.taille)}` : ""}
              </span>
              {p.precision ? (
                <span className="text-[length:var(--text-admin-sm)]">{p.precision}</span>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * Zone « Modifier le texte » : pré-remplie du texte par défaut. `texte` = le texte
 * actuellement appliqué à l'aperçu (null = texte d'origine). `onActualiser(null)` rend le
 * texte d'origine ; sinon le texte modifié.
 */
export function EditeurTexte({
  texteDefaut,
  texte,
  occupe,
  onActualiser,
}: {
  texteDefaut: string;
  texte: string | null;
  occupe: boolean;
  onActualiser: (texte: string | null) => void;
}) {
  const [ouvert, setOuvert] = useState(false);
  const [brouillon, setBrouillon] = useState(texte ?? texteDefaut);
  const vide = brouillon.trim() === "";
  if (!ouvert) {
    return (
      <div>
        <button
          type="button"
          className="admin-button-secondary"
          disabled={occupe}
          onClick={() => {
            setBrouillon(texte ?? texteDefaut);
            setOuvert(true);
          }}
        >
          Modifier le texte
        </button>
        {texte !== null ? (
          <span className="ml-[var(--space-admin-2)] text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
            Texte modifié
          </span>
        ) : null}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-[var(--space-admin-2)]">
      <label className="flex flex-col gap-[var(--space-admin-1)]">
        <span className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
          Texte de l&apos;e-mail (une ligne vide sépare deux paragraphes ; le « Bonjour », le bouton
          et la signature sont conservés)
        </span>
        <textarea
          className="admin-textarea min-h-[220px]"
          value={brouillon}
          maxLength={TEXTE_MAX}
          disabled={occupe}
          onChange={(e) => setBrouillon(e.target.value)}
        />
      </label>
      <p className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
        {brouillon.length} / {TEXTE_MAX} caractères
      </p>
      <div className="flex flex-wrap gap-[var(--space-admin-2)]">
        <button
          type="button"
          className="admin-button"
          disabled={occupe || vide}
          onClick={() => onActualiser(brouillon.trim() === texteDefaut.trim() ? null : brouillon)}
        >
          Actualiser l&apos;aperçu
        </button>
        <button
          type="button"
          className="admin-button-secondary"
          disabled={occupe}
          onClick={() => {
            setBrouillon(texteDefaut);
            setOuvert(false);
            onActualiser(null);
          }}
        >
          Revenir au texte d&apos;origine
        </button>
        <button
          type="button"
          className="admin-button-secondary"
          disabled={occupe}
          onClick={() => setOuvert(false)}
        >
          Fermer
        </button>
      </div>
    </div>
  );
}

export function ApercuEmail({
  email,
  libelleEnvoyer,
  occupe,
  onEnvoyer,
  onAnnuler,
  texte = null,
  onActualiserTexte,
  avantEnvoi,
  envoiBloque = false,
}: {
  email: EmailApercu;
  libelleEnvoyer: string;
  occupe: boolean;
  onEnvoyer: () => void;
  onAnnuler: () => void;
  /** Texte réécrit actuellement appliqué à l'aperçu (null = texte d'origine). */
  texte?: string | null;
  /** Fourni = le texte est modifiable ; rend l'aperçu avec le texte donné. */
  onActualiserTexte?: (texte: string | null) => void;
  /** Affiché juste au-dessus du bouton d'envoi (une alerte, une case à cocher). */
  avantEnvoi?: ReactNode;
  /** Bouton d'envoi désactivé (case pas encore cochée) ; le serveur revérifie. */
  envoiBloque?: boolean;
}) {
  return (
    <section
      aria-label="Aperçu de l'e-mail"
      className="flex flex-col gap-[var(--space-admin-3)] rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] p-[var(--space-admin-3)]"
    >
      <LecteurEmail apercu={email.apercu} titre={`Aperçu : ${email.sujet}`} liensOuvrables />
      {email.pieces ? <PiecesQuiPartent pieces={email.pieces} /> : null}
      {onActualiserTexte && email.texteDefaut !== undefined ? (
        <EditeurTexte
          texteDefaut={email.texteDefaut}
          texte={texte}
          occupe={occupe}
          onActualiser={onActualiserTexte}
        />
      ) : null}
      {avantEnvoi}
      <div className="flex flex-wrap items-center gap-[var(--space-admin-3)]">
        <button
          type="button"
          className="admin-button"
          disabled={occupe || envoiBloque}
          onClick={onEnvoyer}
        >
          {occupe ? "Envoi…" : libelleEnvoyer}
        </button>
        <button
          type="button"
          className="admin-button-secondary"
          disabled={occupe}
          onClick={onAnnuler}
        >
          Annuler
        </button>
      </div>
    </section>
  );
}

export function MessageRetour({ retour }: { retour: { ok: boolean; message: string } | null }) {
  if (!retour) return null;
  return (
    <p
      role={retour.ok ? "status" : "alert"}
      className={
        retour.ok
          ? "text-[color:var(--color-admin-success)]"
          : "text-[color:var(--color-admin-destructive)]"
      }
    >
      {retour.message}
    </p>
  );
}
