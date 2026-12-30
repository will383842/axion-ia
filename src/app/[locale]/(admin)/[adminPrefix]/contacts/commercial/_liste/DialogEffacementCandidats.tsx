"use client";
// use-client: <dialog> modal (showModal), champs contrôlés et geste serveur asynchrone.

// L'écran de confirmation de l'effacement DÉFINITIF d'un ou de plusieurs candidats
// (lot C, 2026-12-07) : un motif à choisir, un détail (obligatoire pour « Autre »),
// puis le mot EFFACER à taper. Le serveur revérifie tout (super_admin, motif, mot,
// gardes du dossier) : cet écran n'est qu'une porte, pas une garantie.

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import {
  DETAIL_AUTRE_MIN,
  LIBELLE_MOTIF,
  MOT_CONFIRMATION,
  MOTIFS_EFFACEMENT,
  type MotifEffacement,
} from "@/features/admin-submissions/motifs-effacement";

/** Dit quand un geste a été coupé en route (réseau, déploiement) : on ne sait pas ce qui est parti. */
export const MESSAGE_GESTE_INTERROMPU =
  "Le geste a été interrompu : la page est rechargée pour montrer ce qui est parti.";

interface Props {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly titre: string;
  /** Rend un message d'erreur à afficher dans le dialogue, ou `null` quand c'est fait. */
  readonly onConfirm: (saisie: {
    readonly motif: MotifEffacement;
    readonly reason: string;
    readonly mot: string;
  }) => Promise<string | null>;
}

/** Racine de la console, porteuse des jetons admin ; <body> seulement si elle est introuvable. */
function racineConsole(): HTMLElement {
  return (
    document.querySelector<HTMLElement>(".admin-layout-v2, .admin-v2, .admin-layout") ??
    document.body
  );
}

/**
 * Le contenu (et donc tout son état : motif, détail, mot, erreur) n'existe que pendant que le
 * dialogue est ouvert : chaque ouverture repart de zéro, le bouton de confirmation est grisé.
 */
export function DialogEffacementCandidats(props: Props): React.ReactElement | null {
  if (!props.open || typeof document === "undefined") return null;
  return <ContenuDialogue {...props} />;
}

function ContenuDialogue({
  open,
  onOpenChange,
  titre,
  onConfirm,
}: Props): React.ReactElement | null {
  const ref = useRef<HTMLDialogElement | null>(null);
  const [motif, setMotif] = useState<MotifEffacement | "">("");
  const [reason, setReason] = useState("");
  const [mot, setMot] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);

  useEffect(() => {
    const d = ref.current;
    if (open && d && !d.open) d.showModal();
  }, [open]);

  const detailManquant = motif === "autre" && reason.trim().length < DETAIL_AUTRE_MIN;
  const peutConfirmer =
    !enCours && motif !== "" && !detailManquant && mot.trim() === MOT_CONFIRMATION;

  async function confirmer(): Promise<void> {
    if (motif === "") return;
    setEnCours(true);
    setErreur(null);
    try {
      const refus = await onConfirm({ motif, reason: reason.trim(), mot });
      if (refus) setErreur(refus);
      else onOpenChange(false);
    } catch {
      // Le serveur a peut-être agi avant la coupure : le parent recharge la page (voir onConfirm).
      setErreur(MESSAGE_GESTE_INTERROMPU);
    } finally {
      setEnCours(false);
    }
  }

  // Portail hors du tableau / de la barre collante (contexte d'empilement, mise en page), mais
  // DANS la racine de la console : les jetons `--*-admin-*` (fond, bordure, espacement, largeur)
  // ne sont définis que sous `.admin-layout*` ; sur <body> ils étaient indéfinis et la boîte
  // s'affichait sans fond, sans bordure ni largeur.
  return createPortal(
    <dialog
      ref={ref}
      aria-labelledby="effacement-titre"
      // Pendant l'effacement : Échap est refusé, et une fermeture quand même survenue est annulée.
      onCancel={(e) => {
        if (enCours) e.preventDefault();
      }}
      onClose={() => {
        if (enCours) {
          if (ref.current && !ref.current.open) ref.current.showModal();
          return;
        }
        onOpenChange(false);
      }}
      className="admin-confirm-modal"
    >
      <h2 id="effacement-titre" className="admin-h2">
        {titre}
      </h2>
      <p>Effacement définitif et irréversible (RGPD). Rien ne pourra être restauré.</p>
      <div className="mt-[var(--space-admin-4)] flex flex-col gap-[var(--space-admin-3)]">
        <label className="flex flex-col gap-[var(--space-admin-1)]">
          Motif
          <select
            value={motif}
            onChange={(e) => setMotif(e.target.value as MotifEffacement | "")}
            className="admin-input"
          >
            <option value="">Choisir…</option>
            {MOTIFS_EFFACEMENT.map((m) => (
              <option key={m} value={m}>
                {LIBELLE_MOTIF[m]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-[var(--space-admin-1)]">
          Détail{motif === "autre" ? " (obligatoire)" : " (facultatif)"}
          <input
            type="text"
            value={reason}
            maxLength={500}
            onChange={(e) => setReason(e.target.value)}
            className="admin-input"
          />
        </label>
        <label className="flex flex-col gap-[var(--space-admin-1)]">
          <span>
            Tapez <strong>{MOT_CONFIRMATION}</strong> pour confirmer
          </span>
          <input
            type="text"
            value={mot}
            autoComplete="off"
            onChange={(e) => setMot(e.target.value)}
            className="admin-input"
          />
        </label>
      </div>
      {erreur ? (
        <p
          role="alert"
          className="mt-[var(--space-admin-3)] text-[color:var(--color-admin-danger)]"
        >
          {erreur}
        </p>
      ) : null}
      <div className="mt-[var(--space-admin-4)] flex justify-end gap-[var(--space-admin-3)]">
        <button
          type="button"
          className="admin-button-secondary"
          disabled={enCours}
          onClick={() => ref.current?.close()}
        >
          Annuler
        </button>
        <button
          type="button"
          className="admin-button admin-button-refuse"
          disabled={!peutConfirmer}
          onClick={() => void confirmer()}
        >
          Supprimer définitivement
        </button>
      </div>
    </dialog>,
    racineConsole(),
  );
}
