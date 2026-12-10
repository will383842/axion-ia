/**
 * « Ma page web » (lot 5) : le chef de l'équipe d'agents IA. Tâche `chef` de la file `equipe-textes`.
 *
 * Il enchaîne ce qui existe — rédaction (`executerAmelioration`), ressemblance (`executerSimilarite`), examen
 * (`executerExamen`) — puis S'ARRÊTE : si l'examen rend « prête » SANS aucun constat majeur (le contrôle de fidélité
 * du lot 10 en est un), la fiche passe de `en_preparation` à `a_valider` (état « validation_axion ») et Will est
 * alerté. Il ne publie JAMAIS : ce module n'importe pas `publier.ts`, la mise en ligne reste le clic
 * « Valider et publier » d'un administrateur.
 *
 * Lot 6 : un examen « à refaire » lance un nouveau CYCLE (reprise ciblée des sections refusées, puis nouvel examen),
 * au plus `CYCLES_CHEF_MAX` fois. « Bloquée » (personne, photo, gabarit) ne se refait pas. Dans tous les cas où la page
 * n'est pas prête, la fiche passe en `a_valider` avec une étiquette « Bloquée par l'équipe IA : <cause> » dans la
 * console, et Will est alerté (prénom + initiale seulement). Le coût de la page est vérifié AVANT chaque appel
 * (`COUT_PAGE_MAX_USD`, rédaction + examens, et le plafond global du mois). Aucun cycle n'est compté deux fois : la ligne n'est prise qu'une fois.
 *
 * Idempotent : la ligne `chef` est prise une seule fois (`en_attente` → `en_cours`) ; rejouer la tâche ne refait ni la
 * rédaction ni l'examen. Aucun nom, e-mail ni texte dans les journaux, événements et motifs : des codes.
 */
import { prisma } from "@/lib/prisma";
import {
  COUT_ETAPE_ESTIME_USD,
  COUT_PAGE_MAX_USD,
  CYCLES_CHEF_MAX,
  SECTIONS_PAR_REPRISE_MAX,
} from "@/server/equipe/examen/bornes";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import { verifierPlafondMois } from "@/server/equipe/textes/plafonds";

import { aAccordV3 } from "./accord";
import { causeDe, coutPageAcceptable, motifBlocage, type CauseChef } from "./blocage";
import { STATUT_EN_PREPARATION } from "./etat-page-web";

export type IssueChef = "ignoree" | "eteinte" | "prete" | "non_prete" | "non_rendu";

/** Lot 9 : la page est-elle trop proche d'une page déjà publiée ? (voisin désigné par identifiant dans le calcul, jamais ici) */
export interface RessemblanceMesuree {
  readonly proche: boolean;
  /** Sections à réécrire, les plus proches d'abord. */
  readonly sections: readonly string[];
  /** Section → expressions de NOTRE texte retrouvées chez le voisin. */
  readonly expressions: Readonly<Record<string, readonly string[]>>;
}

export interface DepsChef {
  db: typeof prisma;
  interrupteurActif: () => Promise<boolean>;
  examenActif: () => Promise<boolean>;
  antiDoublonActif: () => Promise<boolean>;
  ameliorer: (ameliorationId: string) => Promise<unknown>;
  similarite: (ameliorationId: string) => Promise<unknown>;
  examiner: (examenId: string) => Promise<unknown>;
  alerterPrete: (memberId: string) => Promise<unknown>;
  alerterBloquee: (memberId: string, motif: string) => Promise<unknown>;
  /** Lot 6 : coût vérifié AVANT chaque appel. `"cout"` : on s'arrête ; `null` : on peut y aller. */
  garderCout: (e: { memberId: string; depuis: Date; dejaUsd: number }) => Promise<"cout" | null>;
  /** Lot 9 : `equipe.anti_doublon_actif`. Absent ou éteint : le chef ne mesure ni ne réécrit rien de plus. */
  ressemblanceActive?: () => Promise<boolean>;
  mesurerRessemblance?: (memberId: string) => Promise<RessemblanceMesuree>;
  refaireRessemblance?: (e: {
    memberId: string;
    examenId: string;
    ameliorationId: string;
    expressions: Readonly<Record<string, readonly string[]>>;
  }) => Promise<{ retenues: number; plafond: string | null }>;
  /** Lot 6 : reprise ciblée des sections refusées (nouveau cycle). */
  refaire: (e: {
    memberId: string;
    examenId: string;
    ameliorationId: string;
  }) => Promise<{ retenues: number; plafond: string | null }>;
}

/**
 * Lot 6 : le contrôle de coût RÉEL (exporté pour être testé). Additionne, depuis le début du cycle, la rédaction/reprises
 * (`teamPageAmelioration`) ET les examens (`teamPageExamen`), plus ce que les passages précédents ont déjà dépensé.
 * Bornes : `COUT_PAGE_MAX_USD` (anti-boucle, décision de Will : aucun autre plafond par page) et le plafond GLOBAL du
 * mois. Le plafond par page et par mois de la rédaction automatique ne s'applique pas ici.
 */
export async function garderCoutReel(
  e: { memberId: string; depuis: Date; dejaUsd: number },
  deps: { db: Pick<typeof prisma, "teamPageAmelioration" | "teamPageExamen"> } & {
    plafondMois?: (coutMaxUsd: number) => Promise<boolean>;
  },
): Promise<"cout" | null> {
  const where = { memberId: e.memberId, creeLe: { gte: e.depuis } };
  const [redaction, examens] = await Promise.all([
    deps.db.teamPageAmelioration.aggregate({ where, _sum: { coutUsd: true } }),
    deps.db.teamPageExamen.aggregate({ where, _sum: { coutUsd: true } }),
  ]);
  const cout = e.dejaUsd + Number(redaction._sum.coutUsd ?? 0) + Number(examens._sum.coutUsd ?? 0);
  if (!coutPageAcceptable(cout, COUT_ETAPE_ESTIME_USD, COUT_PAGE_MAX_USD)) return "cout";
  const mois = deps.plafondMois ?? (async (c: number) => (await verifierPlafondMois(c)).ok);
  return (await mois(COUT_ETAPE_ESTIME_USD)) ? null : "cout";
}

const defaut = (): DepsChef => ({
  db: prisma,
  interrupteurActif: () => interrupteurEquipeActif(CLES_EQUIPE.preparationAuto),
  examenActif: () => interrupteurEquipeActif(CLES_EQUIPE.examenPages),
  antiDoublonActif: () => interrupteurEquipeActif(CLES_EQUIPE.antiDoublon),
  ameliorer: async (id) =>
    (await import("@/server/content-gen/pages-collaborateurs/ameliorer")).executerAmelioration(id),
  similarite: async (id) =>
    (await import("@/server/content-gen/pages-collaborateurs/similarite")).executerSimilarite(id),
  examiner: async (id) =>
    (await import("@/server/content-gen/pages-collaborateurs/examen/examiner")).executerExamen(id),
  alerterPrete: async (id) =>
    (await import("@/server/equipe/chef/alertes")).alerterPageWebPrete(id),
  alerterBloquee: async (id, motif) => {
    const { lireIdentiteAlerte } = await import("./identite-alerte");
    const { prenom, nom } = await lireIdentiteAlerte(id);
    return (await import("@/features/apporteurs-reseau/alerte-telegram")).alerterPageEquipeBloquee({
      memberId: id,
      prenom,
      nom,
      cause: motif,
    });
  },
  garderCout: ({ memberId, depuis, dejaUsd }) =>
    garderCoutReel({ memberId, depuis, dejaUsd }, { db: prisma }),
  refaire: async (e) => (await import("./refaire")).refaireSections(e),
  ressemblanceActive: () => interrupteurEquipeActif(CLES_EQUIPE.antiDoublonActif),
  mesurerRessemblance: async (memberId) => {
    const sim = await import("@/server/content-gen/pages-collaborateurs/similarite");
    const m = await sim.mesurerRessemblance(memberId);
    const sections = sim.sectionsARefaire(m.sections, SECTIONS_PAR_REPRISE_MAX);
    return {
      proche: m.max >= sim.SEUIL_SIMILARITE,
      sections,
      expressions: Object.fromEntries(sections.map((id) => [id, m.expressions[id] ?? []])),
    };
  },
  refaireRessemblance: async (e) => (await import("./refaire")).refaireRessemblance(e),
});

/** Pur : cycles et coût déjà consommés par les passages précédents de la même préparation (reprise d'une tâche perdue). */
export function reprisDeConstats(constats: unknown): {
  cycles: number;
  coutUsd: number;
  repris: boolean;
} {
  const c =
    typeof constats === "object" && constats !== null ? (constats as Record<string, unknown>) : {};
  const nombre = (v: unknown, max: number): number =>
    typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.min(v, max) : 0;
  return {
    cycles: Math.floor(nombre(c["cyclesDejaFaits"], CYCLES_CHEF_MAX)),
    coutUsd: nombre(c["coutDejaUsd"], 1000),
    repris: c["repris"] === true,
  };
}

/** Causes qu'une reprise de texte ne peut pas corriger : on n'ouvre pas de nouveau cycle. */
const CAUSES_SANS_CYCLE: readonly CauseChef[] = ["personne", "photo", "gabarit"];

/**
 * Pur : peut-on montrer la page à Will comme « prête » ? Il faut un examen terminé, au verdict « prête », sans
 * AUCUNE raison de gravité « majeur » (contrôle de fidélité du lot 10 compris : un fait inventé est un code majeur).
 */
export function peutPasserEnValidation(examen: {
  etat: string;
  verdict: string | null;
  raisons: unknown;
}): boolean {
  if (examen.etat !== "termine" || examen.verdict !== "prete") return false;
  if (Array.isArray(examen.raisons)) {
    for (const r of examen.raisons) {
      if (
        typeof r === "object" &&
        r !== null &&
        (r as { gravite?: unknown }).gravite === "majeur"
      ) {
        return false;
      }
    }
  }
  return true;
}

function depuisDe(constats: unknown): string {
  if (typeof constats === "object" && constats !== null) {
    const d = (constats as { depuis?: unknown }).depuis;
    if (typeof d === "string" && /^[a-z_]{1,20}$/.test(d)) return d;
  }
  return "en_apercu";
}

export async function executerChef(chefId: string, deps: DepsChef = defaut()): Promise<IssueChef> {
  const { db } = deps;

  // 1. idempotence : seule une ligne `chef` « en_attente » est prise, une fois.
  const ligne = await db.teamPageAmelioration.findUnique({
    where: { id: chefId },
    select: { id: true, memberId: true, nature: true, etat: true, constats: true, creeLe: true },
  });
  if (!ligne || ligne.nature !== "chef" || ligne.etat !== "en_attente") return "ignoree";
  const memberId = ligne.memberId;

  // 2. interrupteur : éteint ⇒ rien lu, rien appelé ; la fiche retrouve son statut d'avant.
  if (!(await deps.interrupteurActif())) {
    await db.teamPageAmelioration.updateMany({
      where: { id: chefId, etat: "en_attente" },
      data: { etat: "eteinte", termineLe: new Date() },
    });
    await db.teamMember.updateMany({
      where: { id: memberId, status: STATUT_EN_PREPARATION },
      data: { status: depuisDe(ligne.constats) },
    });
    return "eteinte";
  }

  // 2 bis. une seule tâche `chef` active par fiche : si une autre ligne tourne encore (battement récent), celle-ci s'efface.
  const autres = await db.teamPageAmelioration.count({
    where: { memberId, nature: "chef", etat: "en_cours", id: { not: chefId } },
  });
  if (autres > 0) {
    await db.teamPageAmelioration.updateMany({
      where: { id: chefId, etat: "en_attente" },
      data: { etat: "repli", motif: "deja_en_cours", termineLe: new Date() },
    });
    return "ignoree";
  }

  // 3. prise conditionnelle
  const prise = await db.teamPageAmelioration.updateMany({
    where: { id: chefId, etat: "en_attente" },
    data: { etat: "en_cours", commenceLe: new Date() },
  });
  if (prise.count !== 1) return "ignoree";

  const depuis = (ligne.creeLe as Date | undefined) ?? new Date();
  const repris = reprisDeConstats(ligne.constats);
  let cycle = repris.cycles;

  const terminer = async (
    issue: IssueChef,
    motif: string,
    etat: "terminee" | "repli",
  ): Promise<IssueChef> => {
    // Conditionnel : une ligne close entre-temps (reprise d'une tâche jugée perdue) n'est jamais réécrite.
    const close = await db.teamPageAmelioration.updateMany({
      where: { id: chefId, etat: "en_cours" },
      data: { etat, motif: motif.slice(0, 40), termineLe: new Date() },
    });
    if (close.count !== 1) return "ignoree";
    if (issue !== "prete") {
      // Échec connu : la fiche retrouve son statut d'avant (garde conditionnelle : sans effet si elle a bougé).
      await db.teamMember
        .updateMany({
          where: { id: memberId, status: STATUT_EN_PREPARATION },
          data: { status: depuisDe(ligne.constats) },
        })
        .catch(() => undefined);
      // Silence interdit : Will apprend qu'une page n'a pas pu être préparée (codes seulement).
      await Promise.resolve(deps.alerterBloquee(memberId, motif)).catch(() => undefined);
    }
    return issue;
  };

  /** La fiche rejoint la console « À valider » (avec son étiquette) : Will la voit, quelle que soit la cause. */
  const versLaConsole = async (): Promise<void> => {
    await db.teamMember.updateMany({
      where: { id: memberId, status: STATUT_EN_PREPARATION, erasureRequestedAt: null },
      data: { status: "a_valider" },
    });
  };

  /** Refus avant tout travail (accord, examen éteint) : la fiche retrouve son statut d'origine, comme l'interrupteur éteint. */
  const rendreStatut = async (): Promise<void> => {
    await db.teamMember
      .updateMany({
        where: { id: memberId, status: STATUT_EN_PREPARATION },
        data: { status: depuisDe(ligne.constats) },
      })
      .catch(() => undefined);
  };

  /** Page non prête : trace en codes, fiche en console, ligne `bloquee_<cause>`, alerte. Jamais de nouveau cycle ici. */
  const bloquer = async (cause: CauseChef, issue: IssueChef = "non_prete"): Promise<IssueChef> => {
    await versLaConsole().catch(() => undefined);
    await db.teamMemberEvent
      .create({
        data: {
          memberId,
          action: "page_bloquee",
          actor: "systeme",
          details: { chef: chefId, cause, cycles: cycle },
        },
      })
      .catch(() => undefined);
    return terminer(issue, motifBlocage(cause), "terminee");
  };

  const tracerCycle = async (numero: number, verdict: string, cause: string | null) => {
    await db.teamMemberEvent
      .create({
        data: {
          memberId,
          action: "chef_cycle",
          actor: "systeme",
          details: { chef: chefId, cycle: numero, verdict, ...(cause ? { cause } : {}) },
        },
      })
      .catch(() => undefined);
  };

  /**
   * Avant chaque étape : battement de cœur (`commenceLe` rafraîchi, donc la balayeuse ne juge pas « perdue » une
   * tâche lente mais vivante), puis contrôle du coût. `"ignoree"` : la ligne a été close par la reprise, une autre
   * tâche a pris le relais, celle-ci s'arrête sans rien écrire.
   */
  const avantEtape = async (): Promise<IssueChef | null> => {
    const vivante = await db.teamPageAmelioration.updateMany({
      where: { id: chefId, etat: "en_cours" },
      data: { commenceLe: new Date() },
    });
    if (vivante.count !== 1) return "ignoree";
    if ((await deps.garderCout({ memberId, depuis, dejaUsd: repris.coutUsd })) !== null) {
      return await bloquer("cout");
    }
    return null;
  };

  try {
    // 4. la fiche : statut, accord v3 (lu en base), pas d'effacement.
    const m = await db.teamMember.findUnique({
      where: { id: memberId },
      select: {
        status: true,
        apporteurReseauId: true,
        publicationConsentVersion: true,
        publicationConsentAt: true,
        erasureRequestedAt: true,
      },
    });
    if (!m) return await terminer("non_rendu", "fiche_absente", "repli");
    if (m.erasureRequestedAt) return await terminer("non_rendu", "effacement", "repli");
    if (m.status !== STATUT_EN_PREPARATION || m.apporteurReseauId === null) {
      return await terminer("non_rendu", "statut_inattendu", "repli");
    }
    if (!aAccordV3(m)) {
      await rendreStatut();
      return await terminer("non_rendu", "accord_v3_absent", "repli");
    }
    // Sans l'examen, aucune page ne peut être déclarée « prête ».
    if (!(await deps.examenActif())) {
      await rendreStatut();
      return await terminer("non_rendu", "examen_eteint", "repli");
    }

    // 5. rédaction (`equipe.redaction_auto` est relu par `executerAmelioration` : éteint, les textes restent).
    // Au premier passage seulement : une reprise d'une tâche perdue repart de ce qui est déjà écrit.
    if (!repris.repris) {
      const arret = await avantEtape();
      if (arret) return arret;
      try {
        const a = await db.teamPageAmelioration.create({
          data: {
            memberId,
            nature: "amelioration",
            etat: "en_attente",
            origineDemande: "preparation_auto",
            demandeePar: "systeme",
          },
          select: { id: true },
        });
        await deps.ameliorer(a.id);
      } catch {
        await versLaConsole().catch(() => undefined);
        return await terminer("non_rendu", "redaction_erreur", "repli");
      }

      // 6. ressemblance avec les autres pages (éteint : aucune ligne).
      try {
        if (await deps.antiDoublonActif()) {
          const sim = await db.teamPageAmelioration.create({
            data: {
              memberId,
              nature: "similarite",
              etat: "en_attente",
              origineDemande: "preparation_auto",
              demandeePar: "systeme",
            },
            select: { id: true },
          });
          await deps.similarite(sim.id);
        }
      } catch {
        await versLaConsole().catch(() => undefined);
        return await terminer("non_rendu", "similarite_erreur", "repli");
      }
    }

    // 7. examen, puis au plus CYCLES_CHEF_MAX nouveaux cycles (reprise ciblée + nouvel examen).
    let reprise = true;
    for (;;) {
      const arret = await avantEtape();
      if (arret) return arret;
      let examenId: string;
      try {
        const x = await db.teamPageExamen.create({
          data: {
            memberId,
            declencheur: "a_valider",
            demandePar: "systeme",
            etat: "en_attente",
          },
          select: { id: true },
        });
        examenId = x.id;
        await deps.examiner(examenId);
      } catch {
        await versLaConsole().catch(() => undefined);
        return await terminer("non_rendu", "examen_erreur", "repli");
      }
      const examen = await db.teamPageExamen.findUnique({
        where: { id: examenId },
        select: { etat: true, verdict: true, raisons: true, cause: true },
      });
      const verdict = examen?.verdict ?? "absent";
      const cause = examen?.cause ? causeDe(examen.cause) : null;
      await tracerCycle(cycle, verdict, cause);

      if (examen && peutPasserEnValidation(examen)) {
        // Lot 9 : anti-doublon ACTIF. Trop proche d'une page déjà publiée : on réécrit la nouvelle page (jamais la
        // page publiée), dans la limite des cycles ; au-delà, jamais « prête » : bloquée (cause « texte »).
        if (
          deps.ressemblanceActive &&
          deps.mesurerRessemblance &&
          deps.refaireRessemblance &&
          (await deps.ressemblanceActive())
        ) {
          let mesure: RessemblanceMesuree;
          try {
            mesure = await deps.mesurerRessemblance(memberId);
          } catch {
            // Mesure impossible : on ne présente pas la page comme « prête » sans savoir.
            return await bloquer("examen");
          }
          if (mesure.proche) {
            if (cycle >= CYCLES_CHEF_MAX || mesure.sections.length === 0) {
              return await bloquer("texte");
            }
            cycle += 1;
            const arretDoublon = await avantEtape();
            if (arretDoublon) return arretDoublon;
            try {
              const l = await db.teamPageAmelioration.create({
                data: {
                  memberId,
                  nature: "amelioration",
                  etat: "en_cours",
                  origineDemande: "chef_cycle",
                  demandeePar: "systeme",
                  commenceLe: new Date(),
                },
                select: { id: true },
              });
              const r = await deps.refaireRessemblance({
                memberId,
                examenId,
                ameliorationId: l.id,
                expressions: mesure.expressions,
              });
              await db.teamPageAmelioration
                .update({
                  where: { id: l.id },
                  data: { etat: "terminee", termineLe: new Date(), motif: "chef_ressemblance" },
                })
                .catch(() => undefined);
              await tracerCycle(cycle, "doublon", "texte");
              if (r.plafond) return await bloquer("cout");
              // Rien n'a changé : un autre examen ne ferait que constater la même ressemblance.
              if (r.retenues === 0) return await bloquer("texte");
            } catch {
              await versLaConsole().catch(() => undefined);
              return await terminer("non_rendu", "cycle_erreur", "repli");
            }
            continue;
          }
        }
        // 8. « prête » : la fiche attend la validation d'Axion-IA.com. Une seule ligne change ; jamais de publication.
        const r = await db.teamMember.updateMany({
          where: { id: memberId, status: STATUT_EN_PREPARATION, erasureRequestedAt: null },
          data: { status: "a_valider" },
        });
        if (r.count !== 1) return await terminer("non_rendu", "statut_inattendu", "repli");
        await db.teamMemberEvent
          .create({
            data: {
              memberId,
              action: "page_preparee",
              actor: "systeme",
              details: { chef: chefId, examen: examenId, cycles: cycle },
            },
          })
          .catch(() => undefined);
        await terminer("prete", "prete", "terminee");
        await Promise.resolve(deps.alerterPrete(memberId)).catch(() => undefined);
        return "prete";
      }

      // Pas prête. « Bloquée » (ou une cause que le texte ne corrige pas) : on ne refait pas, on alerte.
      if (verdict === "bloquee" || (cause !== null && CAUSES_SANS_CYCLE.includes(cause))) {
        return await bloquer(cause ?? "examen");
      }
      // Plafond de cycles atteint : pas de nouveau cycle, on alerte.
      if (cycle >= CYCLES_CHEF_MAX) {
        return await bloquer(verdict === "non_rendu" || verdict === "absent" ? "examen" : "cycles");
      }
      cycle += 1;
      // Le coût est vérifié AVANT la reprise (qui appelle le modèle), puis avant le nouvel examen (boucle).
      const arretReprise = await avantEtape();
      if (arretReprise) return arretReprise;
      if (reprise && verdict !== "non_rendu" && verdict !== "absent") {
        try {
          const l = await db.teamPageAmelioration.create({
            data: {
              memberId,
              nature: "amelioration",
              etat: "en_cours",
              origineDemande: "chef_cycle",
              demandeePar: "systeme",
              commenceLe: new Date(),
            },
            select: { id: true },
          });
          const r = await deps.refaire({ memberId, examenId, ameliorationId: l.id });
          await db.teamPageAmelioration
            .update({
              where: { id: l.id },
              data: { etat: "terminee", termineLe: new Date(), motif: "chef_cycle" },
            })
            .catch(() => undefined);
          if (r.plafond) return await bloquer("cout");
          // Rien n'a été retenu : un autre cycle ne ferait que recommencer.
          if (r.retenues === 0) reprise = false;
        } catch {
          await versLaConsole().catch(() => undefined);
          return await terminer("non_rendu", "cycle_erreur", "repli");
        }
      }
    }
  } catch {
    await versLaConsole().catch(() => undefined);
    return await terminer("non_rendu", "erreur", "repli").catch(() => "non_rendu" as const);
  }
}
