"use client";
// use-client: menu ⋯ interactif (gestes serveur, useTransition) et dialogue de confirmation.
//
// Le menu d'une ligne de la liste des candidats apporteurs (maquette du 2026-12-07) :
// UN bouton de prochaine action est rendu par la ligne elle-même ; ici, le reste.
//
//   Vue normale  : ⋯ → Archiver (ou Désarchiver), Classer sans suite (ou
//                  Remettre à traiter), Mettre à la corbeille.
//   Corbeille    : [Restaurer] et, pour le super_admin, [Supprimer définitivement…]
//                  derrière une confirmation.
//
// Aucune règle ici : les gestes sont ceux de `SubmissionRowActions` (mêmes
// actions serveur, mêmes gardes). On n'y touche pas.

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { MoreHorizontal } from "lucide-react";
import {
  archiveSubmissionAction,
  unarchiveSubmissionAction,
  classerSansSuiteAction,
  remettreATraiterAction,
  softDeleteSubmissionAction,
  restoreSubmissionAction,
} from "@/features/admin-submissions/reply-actions";
import { eraseSubmissionAction } from "@/features/admin-submissions/actions";
import {
  DETAIL_AUTRE_MIN,
  LIBELLE_MOTIF,
  MOTIFS_EFFACEMENT,
  MOT_CONFIRMATION,
  type MotifEffacement,
} from "@/features/admin-submissions/motifs-effacement";

interface Props {
  readonly id: string;
  /** Nom affiché dans les messages (« Marie Durand »). */
  readonly nom: string;
  readonly archive: boolean;
  readonly sansSuite: boolean;
  /** La ligne est dans la corbeille. */
  readonly corbeille: boolean;
  /** super_admin : seul à pouvoir effacer pour de bon. */
  readonly peutEffacer: boolean;
  /**
   * Un dossier ou un contrat existe (ou un apporteur réseau est lié) : la personne se
   * fait ARCHIVER seulement, jamais mettre à la corbeille ni supprimer (décision de Will).
   * La garde serveur est celle de la PR 3266 ; ici on ne fait que ne pas proposer le geste.
   */
  readonly dossierOuvert?: boolean;
}

const ITEM =
  "block w-full rounded-[var(--radius-admin-sm)] px-[var(--space-admin-3)] py-[var(--space-admin-2)] text-left text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg)] hover:bg-[color:var(--color-admin-surface-hover)] disabled:opacity-50";

/** Remplace « Mettre à la corbeille » et « Supprimer définitivement » quand un dossier est ouvert. */
function LigneDossierOuvert(): React.ReactElement {
  return (
    <span
      className={`${ITEM} cursor-not-allowed opacity-60`}
      role="menuitem"
      aria-disabled="true"
      title="Un dossier ou un contrat existe : on archive, on ne supprime pas"
    >
      Dossier ouvert : archiver seulement
    </span>
  );
}

export function MenuLigneCandidat({
  id,
  nom,
  archive,
  sansSuite,
  corbeille,
  peutEffacer,
  dossierOuvert = false,
}: Props): React.ReactElement {
  const router = useRouter();
  const [enCours, startTransition] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);
  const [effacer, setEffacer] = useState(false);
  const [motif, setMotif] = useState<MotifEffacement>("test");
  const [detail, setDetail] = useState("");
  const [mot, setMot] = useState("");

  function lancer(geste: () => Promise<unknown>): void {
    setErreur(null);
    startTransition(async () => {
      const res = await geste();
      if (res && typeof res === "object" && (res as { ok?: unknown }).ok === false) {
        // Refus de la garde serveur (dossier ouvert, candidat retenu) : on le lit tel quel.
        const m = (res as { message?: unknown }).message;
        setErreur(typeof m === "string" ? m : "Le geste a échoué. Rien n'a été changé.");
      } else if (res && typeof res === "object") {
        // Succès avec une consigne à lire (échange Calendly prévu à décommander).
        const av = (res as { avertissement?: unknown }).avertissement;
        if (typeof av === "string" && av) setErreur(av);
      }
      router.refresh();
    });
  }

  function effacerPourDeBon(): void {
    setErreur(null);
    if (motif === "autre" && detail.trim().length < DETAIL_AUTRE_MIN) {
      setErreur(`Motif « Autre » : précisez-le (${DETAIL_AUTRE_MIN} caractères au moins).`);
      return;
    }
    startTransition(async () => {
      const fd = new FormData();
      fd.set("id", id);
      fd.set("motif", motif);
      if (detail.trim()) fd.set("reason", detail.trim());
      fd.set("mot", mot);
      const res = await eraseSubmissionAction({ ok: true }, fd);
      if (!res.ok) {
        // Le refus du serveur (dossier ouvert, retenu, mot faux) s'affiche tel quel.
        setErreur(res.error);
        return;
      }
      router.refresh();
    });
  }

  const message = erreur ? (
    <span
      role="alert"
      className="text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-danger)]"
    >
      {erreur}
    </span>
  ) : null;

  if (corbeille) {
    return (
      <div className="relative z-[2] flex items-center justify-end gap-[var(--space-admin-2)]">
        <button
          type="button"
          disabled={enCours}
          onClick={() => lancer(() => restoreSubmissionAction(id))}
          className="admin-button-ghost admin-button-sm"
        >
          Restaurer
        </button>
        {peutEffacer && !dossierOuvert ? (
          <>
            <button
              type="button"
              disabled={enCours}
              onClick={() => setEffacer((v) => !v)}
              className="admin-button-ghost admin-button-ghost-danger"
            >
              Supprimer définitivement…
            </button>
            {effacer ? (
              <div className="flex flex-col items-end gap-[var(--space-admin-1)]">
                <label className="admin-meta-small" htmlFor={`motif-${id}`}>
                  Motif de l&apos;effacement de {nom}
                </label>
                <select
                  id={`motif-${id}`}
                  className="admin-input"
                  value={motif}
                  onChange={(e) => setMotif(e.target.value as MotifEffacement)}
                >
                  {MOTIFS_EFFACEMENT.map((m) => (
                    <option key={m} value={m}>
                      {LIBELLE_MOTIF[m]}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  className="admin-input"
                  aria-label={
                    motif === "autre" ? "Détail du motif (obligatoire)" : "Détail du motif"
                  }
                  placeholder={motif === "autre" ? "Détail (obligatoire)" : "Détail (facultatif)"}
                  maxLength={500}
                  value={detail}
                  onChange={(e) => setDetail(e.target.value)}
                />
                <input
                  type="text"
                  className="admin-input"
                  aria-label={`Tapez ${MOT_CONFIRMATION} pour confirmer`}
                  placeholder={`Tapez ${MOT_CONFIRMATION}`}
                  value={mot}
                  onChange={(e) => setMot(e.target.value)}
                />
                <button
                  type="button"
                  disabled={enCours || mot.trim() !== MOT_CONFIRMATION}
                  onClick={effacerPourDeBon}
                  className="admin-button-refuse admin-button-sm"
                  title="Suppression RGPD irréversible"
                >
                  Confirmer l&apos;effacement
                </button>
              </div>
            ) : null}
          </>
        ) : null}
        {peutEffacer && dossierOuvert ? <LigneDossierOuvert /> : null}
        {message}
      </div>
    );
  }

  return (
    <div className="relative z-[2] flex items-center justify-end gap-[var(--space-admin-2)]">
      <details className="relative">
        <summary
          className="admin-button-ghost admin-button-sm cursor-pointer list-none"
          aria-label={`Plus d'actions pour ${nom}`}
          title="Plus d'actions"
        >
          <MoreHorizontal size={16} aria-hidden="true" />
        </summary>
        <div
          className="absolute right-0 z-10 mt-[var(--space-admin-2)] min-w-[12rem] rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)] p-[var(--space-admin-2)] shadow-lg"
          role="menu"
        >
          <button
            type="button"
            disabled={enCours}
            onClick={() =>
              lancer(() => (archive ? unarchiveSubmissionAction(id) : archiveSubmissionAction(id)))
            }
            className={ITEM}
            role="menuitem"
          >
            {archive ? "Désarchiver" : "Archiver"}
          </button>
          {sansSuite ? (
            <button
              type="button"
              disabled={enCours}
              onClick={() => lancer(() => remettreATraiterAction(id))}
              className={ITEM}
              role="menuitem"
            >
              Remettre à traiter
            </button>
          ) : (
            <button
              type="button"
              disabled={enCours}
              onClick={() => lancer(() => classerSansSuiteAction(id))}
              className={ITEM}
              role="menuitem"
              title="On ne donne pas suite : les relances en attente sont retirées"
            >
              Classer sans suite
            </button>
          )}
          {dossierOuvert ? (
            <LigneDossierOuvert />
          ) : (
            <button
              type="button"
              disabled={enCours}
              onClick={() => lancer(() => softDeleteSubmissionAction(id))}
              className={`${ITEM} text-[color:var(--color-admin-danger)]`}
              role="menuitem"
              title="Déplacer vers la corbeille (récupérable)"
            >
              Mettre à la corbeille
            </button>
          )}
        </div>
      </details>
      {message}
    </div>
  );
}
