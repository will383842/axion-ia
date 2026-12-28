// Campagnes qui chevauchent le mois affiché (lecture seule, une requête). Jours de Paris.
// Elles ont leur bloc sous la grille : les cases du jour portent des articles réels ou prévus,
// y mettre un brouillon le ferait passer pour programmé.

import "server-only";
import { prisma } from "@/lib/prisma";
import { ajouteJours, aujourdhuiParis, ecartJours } from "../dates-paris";

const STATUTS = ["running", "scheduled", "draft", "paused"] as const;
/** Borne les calculs de fin (totaux démesurés) : au-delà, la date n'a plus de sens. */
const JOURS_MAX = 3650;

export interface CampagneCalendrier {
  readonly id: string;
  readonly name: string;
  readonly status: string;
  readonly dailyArticles: number;
  readonly totalTargetCount: number;
  readonly generatedCount: number;
  readonly durationMode: string;
  readonly startDate: Date | null;
  readonly startedAt: Date | null;
  readonly endDate: Date | null;
  readonly createdAt: Date;
}

/** `debut: null` : brouillon sans date. `fin: null` : pas de fin connue. */
export interface Intervalle {
  readonly debut: string | null;
  readonly fin: string | null;
}

export interface LigneCampagneMois {
  readonly id: string;
  readonly nom: string;
  readonly parJour: number;
  readonly debut: string | null;
  readonly fin: string | null;
  /** Programmée dont le début est déjà passé : le planificateur va la démarrer. */
  readonly imminente: boolean;
  /** Date de fin passée alors que la campagne est encore « en cours ». */
  readonly finDepassee: boolean;
}

export interface DonneesCampagnesMois {
  /** « AAAA-MM-JJ » de la requête : sert à écrire l'année quand elle diffère. */
  readonly aujourdhui: string;
  readonly enCours: ReadonlyArray<LigneCampagneMois>;
  readonly programmees: ReadonlyArray<LigneCampagneMois>;
  readonly enPause: ReadonlyArray<LigneCampagneMois>;
  readonly brouillons: ReadonlyArray<LigneCampagneMois>;
}

function jour(d: Date | null): string | null {
  return d === null ? null : aujourdhuiParis(d);
}

function joursPour(articles: number, parJour: number): number {
  return Math.min(JOURS_MAX, Math.ceil(Math.max(0, articles) / Math.max(1, parJour)));
}

export function intervalleCampagne(c: CampagneCalendrier, maintenant: Date): Intervalle {
  const aujourdhui = aujourdhuiParis(maintenant);
  const sansLimite = c.durationMode === "unlimited";
  let debut: string | null;
  let fin: string | null = null;
  if (c.status === "running") {
    debut = jour(c.startedAt ?? c.startDate ?? c.createdAt);
    if (!sansLimite) {
      fin = ajouteJours(
        aujourdhui,
        joursPour(c.totalTargetCount - c.generatedCount, c.dailyArticles),
      );
    }
  } else if (c.status === "paused") {
    debut = jour(c.startedAt ?? c.startDate ?? c.createdAt);
  } else {
    debut = jour(c.startDate) ?? (c.status === "scheduled" ? aujourdhui : null);
    if (debut !== null && !sansLimite) {
      fin = ajouteJours(debut, Math.max(1, joursPour(c.totalTargetCount, c.dailyArticles)) - 1);
    }
  }
  const borne = jour(c.endDate);
  if (debut !== null && borne !== null && (fin === null || ecartJours(borne, fin) > 0)) {
    fin = borne;
  }
  return { debut, fin };
}

export async function lireCampagnesDuMois(
  debutMois: string,
  finMois: string,
  maintenant: Date,
): Promise<DonneesCampagnesMois> {
  const campagnes: ReadonlyArray<CampagneCalendrier> = await prisma.coverageCampaign.findMany({
    where: { archivedAt: null, status: { in: [...STATUTS] } },
    select: {
      id: true,
      name: true,
      status: true,
      dailyArticles: true,
      totalTargetCount: true,
      generatedCount: true,
      durationMode: true,
      startDate: true,
      startedAt: true,
      endDate: true,
      createdAt: true,
    },
    orderBy: [{ startDate: "asc" }, { createdAt: "asc" }],
  });
  const aujourdhui = aujourdhuiParis(maintenant);
  const moisCourant = aujourdhui >= debutMois && aujourdhui <= finMois;
  const listes: Record<(typeof STATUTS)[number], LigneCampagneMois[]> = {
    running: [],
    scheduled: [],
    paused: [],
    draft: [],
  };
  for (const c of campagnes) {
    const { debut, fin } = intervalleCampagne(c, maintenant);
    const borne = jour(c.endDate);
    const finDepassee = c.status === "running" && borne !== null && borne < aujourdhui;
    // Ce qui traîne (brouillon à date dépassée, campagne en cours après sa date de fin) reste
    // visible au mois courant : sinon on l'oublie.
    const traine =
      moisCourant &&
      (finDepassee || (c.status === "draft" && debut !== null && debut < aujourdhui));
    const visible =
      debut === null
        ? moisCourant
        : traine || (debut <= finMois && (fin === null || fin >= debutMois));
    if (!visible) continue;
    listes[c.status as (typeof STATUTS)[number]]?.push({
      id: c.id,
      nom: c.name,
      parJour: c.dailyArticles,
      debut,
      fin,
      imminente:
        c.status === "scheduled" &&
        (c.startDate === null || c.startDate.getTime() <= maintenant.getTime()),
      finDepassee,
    });
  }
  return {
    aujourdhui,
    enCours: listes.running,
    programmees: listes.scheduled,
    enPause: listes.paused,
    brouillons: listes.draft,
  };
}
