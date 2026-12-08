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
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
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
  DialoguesInterdiction,
  type GesteInterdiction,
} from "@/components/admin/contacts/DialoguesInterdiction";
import { DialogEffacementCandidats } from "./DialogEffacementCandidats";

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
  /**
   * Présent seulement pour qui peut interdire (super_admin, admin) : l'adresse de la fiche et
   * l'interdiction active (`null` = pas interdite). Le serveur refuse aussi un apporteur sous contrat.
   */
  readonly interdiction?: { readonly adresse: string; readonly interditId: string | null };
}

const ITEM =
  "block w-full rounded-[var(--radius-admin-sm)] px-[var(--space-admin-3)] py-[var(--space-admin-2)] text-left text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg)] hover:bg-[color:var(--color-admin-surface-hover)] disabled:opacity-50";

/** Remplace « Mettre à la corbeille » et « Supprimer définitivement » quand un dossier est ouvert. */
function LigneDossierOuvert(): React.ReactElement {
  return (
    <span
      className={`${ITEM} block cursor-not-allowed opacity-60`}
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
  interdiction,
}: Props): React.ReactElement {
  const router = useRouter();
  const [enCours, startTransition] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);
  const [effacer, setEffacer] = useState(false);
  const [ouvert, setOuvert] = useState(false);
  const [geste, setGeste] = useState<GesteInterdiction | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [position, setPosition] = useState<{ top: number; right: number; haut: boolean }>({
    top: 0,
    right: 0,
    haut: false,
  });
  const racine = useRef<HTMLDivElement>(null);
  const declencheur = useRef<HTMLButtonElement>(null);

  const fermer = useCallback((): void => setOuvert(false), []);

  // Le menu est en position FIXE, calculée sur le bouton : le wrapper `overflow-x-auto` du
  // tableau ne le rogne pas. Il s'ouvre vers le haut quand le bas de l'écran manque de place.
  function basculer(): void {
    if (ouvert) {
      fermer();
      return;
    }
    const r = declencheur.current?.getBoundingClientRect();
    if (r) {
      const HAUTEUR_MENU = 160;
      const haut = window.innerHeight - r.bottom < HAUTEUR_MENU && r.top > HAUTEUR_MENU;
      setPosition({
        top: haut ? r.top - 8 : r.bottom + 8,
        right: Math.max(8, window.innerWidth - r.right),
        haut,
      });
    }
    setOuvert(true);
  }

  useEffect(() => {
    if (!ouvert) return;
    const surClic = (e: MouseEvent): void => {
      if (racine.current && !racine.current.contains(e.target as Node)) fermer();
    };
    const surTouche = (e: KeyboardEvent): void => {
      if (e.key === "Escape") {
        fermer();
        declencheur.current?.focus();
      }
    };
    document.addEventListener("mousedown", surClic);
    document.addEventListener("keydown", surTouche);
    // Position calculée une fois : si la page bouge, on ferme plutôt que de laisser le menu flotter.
    window.addEventListener("scroll", fermer, true);
    window.addEventListener("resize", fermer);
    return () => {
      document.removeEventListener("mousedown", surClic);
      document.removeEventListener("keydown", surTouche);
      window.removeEventListener("scroll", fermer, true);
      window.removeEventListener("resize", fermer);
    };
  }, [ouvert, fermer]);

  function lancer(geste: () => Promise<unknown>): void {
    setErreur(null);
    fermer();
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

  async function effacerPourDeBon(saisie: {
    readonly motif: string;
    readonly reason: string;
    readonly mot: string;
  }): Promise<string | null> {
    const fd = new FormData();
    fd.set("id", id);
    fd.set("motif", saisie.motif);
    if (saisie.reason) fd.set("reason", saisie.reason);
    fd.set("mot", saisie.mot);
    const res = await eraseSubmissionAction({ ok: true }, fd);
    if (!res.ok) return res.error;
    router.refresh();
    return null;
  }

  const messageInfo = info ? (
    <span
      role="status"
      className="text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-fg-muted)]"
    >
      {info}
    </span>
  ) : null;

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
            <DialogEffacementCandidats
              open={effacer}
              onOpenChange={setEffacer}
              titre={`Supprimer définitivement ${nom} ?`}
              onConfirm={effacerPourDeBon}
            />
          </>
        ) : null}
        {peutEffacer && dossierOuvert ? <LigneDossierOuvert /> : null}
        {message}
      </div>
    );
  }

  return (
    <div
      ref={racine}
      className="relative z-[2] flex items-center justify-end gap-[var(--space-admin-2)]"
    >
      <button
        ref={declencheur}
        type="button"
        className="admin-button-ghost admin-button-sm cursor-pointer"
        aria-label={`Plus d'actions pour ${nom}`}
        aria-expanded={ouvert}
        aria-haspopup="true"
        title="Plus d'actions"
        onClick={basculer}
      >
        <MoreHorizontal size={16} aria-hidden="true" />
      </button>
      {ouvert ? (
        <div
          className="fixed z-50 min-w-[12rem] rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)] p-[var(--space-admin-2)] shadow-lg"
          style={{
            right: position.right,
            top: position.top,
            transform: position.haut ? "translateY(-100%)" : undefined,
          }}
        >
          <button
            type="button"
            disabled={enCours}
            onClick={() =>
              lancer(() => (archive ? unarchiveSubmissionAction(id) : archiveSubmissionAction(id)))
            }
            className={ITEM}
          >
            {archive ? "Désarchiver" : "Archiver"}
          </button>
          {sansSuite ? (
            <button
              type="button"
              disabled={enCours}
              onClick={() => lancer(() => remettreATraiterAction(id))}
              className={ITEM}
            >
              Remettre à traiter
            </button>
          ) : dossierOuvert ? null : (
            <button
              type="button"
              disabled={enCours}
              onClick={() => lancer(() => classerSansSuiteAction(id))}
              className={ITEM}
              title="On ne donne pas suite : les relances en attente sont retirées"
            >
              Classer sans suite
            </button>
          )}
          {interdiction && (interdiction.interditId || !dossierOuvert) ? (
            <button
              type="button"
              disabled={enCours}
              onClick={() => {
                fermer();
                setInfo(null);
                setGeste(interdiction.interditId ? "lever" : "interdire");
              }}
              className={ITEM}
            >
              {interdiction.interditId ? "Lever l'interdiction" : "Interdire de réserver"}
            </button>
          ) : null}
          {dossierOuvert ? (
            <LigneDossierOuvert />
          ) : (
            <button
              type="button"
              disabled={enCours}
              onClick={() => lancer(() => softDeleteSubmissionAction(id))}
              className={`${ITEM} text-[color:var(--color-admin-danger)]`}
              title="Déplacer vers la corbeille (récupérable)"
            >
              Mettre à la corbeille
            </button>
          )}
        </div>
      ) : null}
      {interdiction ? (
        <DialoguesInterdiction
          geste={geste}
          adresse={interdiction.adresse}
          interditId={interdiction.interditId}
          onFermer={() => setGeste(null)}
          onMessage={setInfo}
        />
      ) : null}
      {messageInfo}
      {message}
    </div>
  );
}
