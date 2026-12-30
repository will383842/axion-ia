"use client";
// use-client: la sélection est un état du navigateur (cases cochées) et les gestes en lot sont asynchrones.

// La sélection en lot de la liste des candidats apporteurs (PR C, maquette du
// 2026-12-07). Les lignes restent rendues côté serveur : leurs cases portent
// `data-selection-candidat="<id>"` et ce composant les lit par délégation
// d'évènement. Quand des cases sont cochées, une barre apparaît en bas
// (`AdminBulkActions`) : « 2 sélectionnés [Mettre à la corbeille] [Archiver] ✕ ».
//
// Aucune règle de suppression ici : ce sont les actions serveur en lot, qui
// passent fiche par fiche par les mêmes gardes que l'action unitaire (dossier
// sous contrat, échange à venir, super_admin, motif + mot EFFACER). Un refus est
// DIT, fiche par fiche — jamais « fait » à tort.
//
//   actifs    : Archiver · Mettre à la corbeille
//   archivés  : Désarchiver · Mettre à la corbeille
//   corbeille : Restaurer · Supprimer définitivement… (super_admin)

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

import { AdminBulkActions } from "@/components/admin/ui/AdminBulkActions";
import { AdminConfirmDialog } from "@/components/admin/ui/AdminConfirmDialog";
import { bulkEffacerCandidatsAction } from "@/features/admin-submissions/actions";
import {
  bulkArchiveSubmissionsAction,
  bulkCorbeilleCandidatsAction,
  bulkUnarchiveSubmissionsAction,
  restoreSubmissionAction,
} from "@/features/admin-submissions/reply-actions";
import type { VueCandidats } from "@/features/commercial-application/liste-apporteurs-par-etape";

import { DialogEffacementCandidats, MESSAGE_GESTE_INTERROMPU } from "./DialogEffacementCandidats";

interface Props {
  readonly vue: VueCandidats;
  /** super_admin : seul à pouvoir effacer pour de bon. */
  readonly peutEffacer: boolean;
  readonly children: React.ReactNode;
}

interface DetailLot {
  readonly id: string;
  readonly ok: boolean;
  readonly raison?: string | undefined;
  readonly avertissement?: string | undefined;
}

/** « 2 fiches effacées », « 1 fiche effacée » : le participe s'accorde avec le nombre. */
function fichesFaites(n: number, verbe: readonly [string, string]): string {
  return n > 1 ? `${n} fiches ${verbe[1]}` : `${n} fiche ${verbe[0]}`;
}
const V_EFFACEES = ["effacée", "effacées"] as const;
const V_RESTAUREES = ["restaurée", "restaurées"] as const;
const V_CORBEILLE = ["mise à la corbeille", "mises à la corbeille"] as const;
const V_ARCHIVEES = ["archivée", "archivées"] as const;
const V_DESARCHIVEES = ["sortie des archives", "sorties des archives"] as const;

const SELECTEUR = "input[type='checkbox'][data-selection-candidat]";

/**
 * Un refus qui vaut pour TOUT le lot et ne désigne aucune fiche : le droit (super_admin),
 * le mot de confirmation, le motif. Il reste dans le dialogue, où l'on peut le corriger.
 * Tout autre refus (dossier ouvert, retenu, pas à la corbeille…) concerne UNE fiche : il est
 * listé avec son nom.
 */
const REFUS_GLOBAL =
  /^(Permission insuffisante|Effacement RGPD réservé|Choisissez un motif|Tapez le mot|Motif «)/;

export function SelectionCandidats({ vue, peutEffacer, children }: Props): React.ReactElement {
  const router = useRouter();
  const zone = useRef<HTMLDivElement | null>(null);
  const [ids, setIds] = useState<readonly string[]>([]);
  const [corbeille, setCorbeille] = useState(false);
  const [effacer, setEffacer] = useState(false);
  const [compteRendu, setCompteRendu] = useState<string[] | null>(null);
  const [enCours, startTransition] = useTransition();

  function cases(): HTMLInputElement[] {
    return Array.from(zone.current?.querySelectorAll<HTMLInputElement>(SELECTEUR) ?? []);
  }
  /**
   * Les identifiants des cases RÉELLEMENT cochées et affichées, lus dans le DOM à cet instant.
   * Jamais l'état `ids` : il peut dater d'avant un changement de page, de filtre ou un
   * rafraîchissement, et désigner des fiches qu'on ne voit plus (sélection fantôme).
   */
  function idsCoches(): string[] {
    return cases()
      .filter((c) => c.checked)
      .map((c) => c.dataset["selectionCandidat"] ?? "")
      .filter((id) => id !== "");
  }
  function relire(): void {
    const lus = idsCoches();
    setIds((avant) =>
      avant.length === lus.length && avant.every((x, i) => x === lus[i]) ? avant : lus,
    );
  }
  // Après tout rafraîchissement (les lignes ont changé), la sélection est relue sur ce qui
  // est affiché : une fiche archivée ou disparue n'y figure plus.
  useEffect(() => {
    // Synchronisation avec un système externe (le DOM des cases) : le setState est voulu.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    relire();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- relire() ne lit que le DOM
  }, [children]);
  function vider(): void {
    for (const c of cases()) c.checked = false;
    setIds([]);
  }
  /** « Marie Durand » : lu sur la case (son nom accessible), pour nommer un refus. */
  function nomDe(id: string): string {
    const c = cases().find((x) => x.dataset["selectionCandidat"] === id);
    return c?.getAttribute("aria-label")?.replace(/^Sélectionner /, "") ?? "Une fiche";
  }

  /** Dit ce qui est parti et ce qui est refusé, fiche par fiche ; vide la sélection des réussites. */
  function rendreCompte(verbe: readonly [string, string], details: readonly DetailLot[]): void {
    const refus = details.filter((d) => !d.ok);
    const faits = details.length - refus.length;
    const lignes = [
      faits > 0 ? `${fichesFaites(faits, verbe)}.` : "Aucune fiche n'a été changée.",
      ...refus.map((d) => `${nomDe(d.id)} : ${d.raison ?? "refusé."}`),
      ...details
        .filter((d) => d.ok && d.avertissement)
        .map((d) => `${nomDe(d.id)} : ${d.avertissement}`),
    ];
    setCompteRendu(lignes);
    const refuses = new Set(refus.map((d) => d.id));
    for (const c of cases()) {
      if (!refuses.has(c.dataset["selectionCandidat"] ?? "")) c.checked = false;
    }
    relire();
    router.refresh();
  }

  /** Un geste coupé en route : on ne sait pas ce qui est parti, la page est rechargée pour le montrer. */
  function interrompu(): void {
    setCompteRendu([MESSAGE_GESTE_INTERROMPU]);
    relire();
    router.refresh();
  }

  function lancer(
    verbe: readonly [string, string],
    geste: () => Promise<readonly DetailLot[]>,
  ): void {
    setCompteRendu(null);
    startTransition(async () => {
      try {
        rendreCompte(verbe, await geste());
      } catch {
        interrompu();
      }
    });
  }

  /** Archiver / désarchiver rendent un NOMBRE, pas un détail : on dit « N sur M », sans désigner de fiche. */
  function compterLesFaites(total: number, faites: number, verbe: readonly [string, string]): void {
    setCompteRendu([
      faites >= total
        ? `${fichesFaites(total, verbe)}.`
        : `${faites} fiche${faites > 1 ? "s" : ""} sur ${total} ${faites > 1 ? verbe[1] : verbe[0]}. Les autres n'ont pas été changées.`,
    ]);
    // Total : on vide. Partiel : on ignore lesquelles sont parties, donc la sélection est
    // relue après le rafraîchissement (les fiches parties n'y sont plus).
    if (faites >= total) vider();
    else relire();
    router.refresh();
  }
  const archiver = (): void => {
    setCompteRendu(null);
    startTransition(async () => {
      try {
        const lot = idsCoches();
        const r = await bulkArchiveSubmissionsAction(lot);
        compterLesFaites(lot.length, r.archived, V_ARCHIVEES);
      } catch {
        interrompu();
      }
    });
  };
  const desarchiver = (): void => {
    setCompteRendu(null);
    startTransition(async () => {
      try {
        const lot = idsCoches();
        const r = await bulkUnarchiveSubmissionsAction(lot);
        compterLesFaites(lot.length, r.unarchived, V_DESARCHIVEES);
      } catch {
        interrompu();
      }
    });
  };
  const restaurer = (): void =>
    lancer(V_RESTAUREES, async () => {
      const details: DetailLot[] = [];
      for (const id of idsCoches()) {
        const r = await restoreSubmissionAction(id);
        details.push({ id, ok: r.ok, raison: r.message ?? "n'a pas pu être restaurée." });
      }
      return details;
    });
  const mettreALaCorbeille = async (): Promise<void> => {
    try {
      const r = await bulkCorbeilleCandidatsAction(idsCoches());
      rendreCompte(V_CORBEILLE, r.details);
    } catch {
      interrompu();
    }
  };

  const actions = (
    <>
      {vue === "actifs" ? (
        <button
          type="button"
          disabled={enCours}
          onClick={archiver}
          className="admin-button-secondary"
        >
          Archiver
        </button>
      ) : null}
      {vue === "archives" ? (
        <button
          type="button"
          disabled={enCours}
          onClick={desarchiver}
          className="admin-button-secondary"
        >
          Désarchiver
        </button>
      ) : null}
      {vue === "corbeille" ? (
        <button
          type="button"
          disabled={enCours}
          onClick={restaurer}
          className="admin-button-secondary"
        >
          Restaurer
        </button>
      ) : (
        <button
          type="button"
          disabled={enCours}
          onClick={() => setCorbeille(true)}
          className="admin-button"
        >
          Mettre à la corbeille
        </button>
      )}
      {vue === "corbeille" && peutEffacer ? (
        <button
          type="button"
          disabled={enCours}
          onClick={() => setEffacer(true)}
          className="admin-button admin-button-refuse"
        >
          Supprimer définitivement…
        </button>
      ) : null}
    </>
  );

  return (
    <div
      ref={zone}
      onChange={(e) => {
        if ((e.target as HTMLElement).matches(SELECTEUR)) relire();
      }}
    >
      {compteRendu ? (
        <div role="status" className="admin-card mb-[var(--space-admin-3)]">
          {compteRendu.map((l, i) => (
            <p key={i}>{l}</p>
          ))}
        </div>
      ) : null}
      {children}
      <AdminBulkActions selectedCount={ids.length} actions={actions} onClear={vider} />
      <AdminConfirmDialog
        open={corbeille}
        onOpenChange={setCorbeille}
        title={`Mettre ${ids.length} fiche${ids.length > 1 ? "s" : ""} à la corbeille ?`}
        description="Elles restent récupérables depuis la corbeille. Les dossiers sous contrat sont refusés, fiche par fiche."
        confirmLabel="Mettre à la corbeille"
        onConfirm={mettreALaCorbeille}
      />
      <DialogEffacementCandidats
        open={effacer}
        onOpenChange={setEffacer}
        titre={`Supprimer définitivement ${ids.length} fiche${ids.length > 1 ? "s" : ""} ?`}
        onConfirm={async ({ motif, reason, mot }) => {
          let r: Awaited<ReturnType<typeof bulkEffacerCandidatsAction>>;
          try {
            r = await bulkEffacerCandidatsAction(idsCoches(), motif, mot, reason || undefined);
          } catch {
            // Coupé en route : le dialogue garde le message, la page est rechargée derrière lui.
            relire();
            router.refresh();
            return MESSAGE_GESTE_INTERROMPU;
          }
          // Seuls les refus de droit, de mot ou de motif restent dans le dialogue ; le reste
          // se lit fiche par fiche, avec le nom de la personne.
          const premier = r.details[0];
          if (
            premier &&
            r.details.every((d) => !d.ok && d.raison === premier.raison) &&
            REFUS_GLOBAL.test(premier.raison ?? "")
          ) {
            return premier.raison ?? "Refusé.";
          }
          rendreCompte(V_EFFACEES, r.details);
          return null;
        }}
      />
    </div>
  );
}
