import "server-only";

/**
 * Historique des connexions d'un apporteur : LECTURE pour la console (plan 2026-12-04, lot 10).
 *
 * ⛔ Garde-fous :
 *  · lecture seule, aucune écriture, aucune suppression ;
 *  · l'empreinte d'IP (`ipHash`) n'est jamais sélectionnée : elle ne sort pas de la base ;
 *  · une table absente (P2021) ou une panne rend `{ indisponible: true }`, JAMAIS une exception,
 *    et ce n'est pas « aucune connexion » ;
 *  · l'appelant DOIT avoir contrôlé `peutVoirConnexionsApporteur(role)` avant d'appeler.
 */

import { prisma } from "@/lib/prisma";
import { estTableAbsente } from "@/lib/commercial-application/reponse-entrante";
import { signalerErreurReseau } from "./signaler";
import type { EvenementConnexion } from "./journal-connexions-regles";

const CONTEXTE = "apporteurs:journal-connexions-lecture";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const LIGNES_PAR_PAGE = 50;
/** Premier jour du suivi : date de mise en ligne de l'écriture. Sert quand aucune ligne n'existe. */
export const DEBUT_SUIVI_CONNEXIONS = new Date("2026-12-05T00:00:00Z");

export interface LigneConnexion {
  readonly id: string;
  readonly evenement: EvenementConnexion | string;
  readonly debutAt: Date;
  readonly finAt: Date | null;
  readonly nombre: number;
  readonly appareil: string | null;
  readonly systeme: string | null;
  readonly navigateur: string | null;
  readonly automatique: boolean;
  readonly pays: string | null;
  readonly ville: string | null;
}

export type LectureConnexions =
  | { indisponible: true }
  | {
      indisponible: false;
      lignes: LigneConnexion[];
      total: number;
      page: number;
      totalPages: number;
      /** Ouvertures automatiques masquées (compte), quand elles ne sont pas affichées. */
      automatiquesMasquees: number;
    };

export type ResumeConnexions =
  | { indisponible: true }
  | {
      indisponible: false;
      /** Dernière ouverture NON automatique (jamais un robot de messagerie). */
      derniere: { debutAt: Date; finAt: Date | null; appareil: string | null } | null;
      visites30j: number;
      echecs7j: number;
      debutSuivi: Date;
    };

const SELECTION = {
  id: true,
  evenement: true,
  debutAt: true,
  finAt: true,
  nombre: true,
  appareil: true,
  systeme: true,
  navigateur: true,
  automatique: true,
  pays: true,
  ville: true,
} as const;

function enPanne(err: unknown): { indisponible: true } {
  if (!estTableAbsente(err)) signalerErreurReseau(CONTEXTE, err);
  return { indisponible: true };
}

export async function lireConnexions(
  apporteurId: string,
  opts: { page?: number; avecAutomatiques?: boolean } = {},
): Promise<LectureConnexions> {
  try {
    const id = apporteurId.toLowerCase();
    const page =
      Number.isInteger(opts.page) && (opts.page as number) >= 1 ? (opts.page as number) : 1;
    if (!UUID.test(id)) {
      return {
        indisponible: false,
        lignes: [],
        total: 0,
        page: 1,
        totalPages: 1,
        automatiquesMasquees: 0,
      };
    }
    const avec = opts.avecAutomatiques === true;
    const where = avec ? { apporteurId: id } : { apporteurId: id, automatique: false };
    const [total, lignes, masquees] = await Promise.all([
      prisma.apporteurConnexion.count({ where }),
      prisma.apporteurConnexion.findMany({
        where,
        orderBy: { debutAt: "desc" },
        skip: (page - 1) * LIGNES_PAR_PAGE,
        take: LIGNES_PAR_PAGE,
        select: SELECTION,
      }),
      avec
        ? Promise.resolve(0)
        : prisma.apporteurConnexion.count({ where: { apporteurId: id, automatique: true } }),
    ]);
    return {
      indisponible: false,
      lignes,
      total,
      page,
      totalPages: Math.max(1, Math.ceil(total / LIGNES_PAR_PAGE)),
      automatiquesMasquees: masquees,
    };
  } catch (err) {
    return enPanne(err);
  }
}

export async function resumeConnexions(apporteurId: string): Promise<ResumeConnexions> {
  try {
    const id = apporteurId.toLowerCase();
    const maintenant = Date.now();
    const [derniere, visites30j, echecs7j, premiere] = await Promise.all([
      prisma.apporteurConnexion.findFirst({
        where: { apporteurId: id, evenement: "ouverture", automatique: false },
        orderBy: { debutAt: "desc" },
        select: { debutAt: true, finAt: true, appareil: true },
      }),
      prisma.apporteurConnexion.count({
        where: {
          apporteurId: id,
          evenement: "ouverture",
          automatique: false,
          debutAt: { gte: new Date(maintenant - 30 * 86_400_000) },
        },
      }),
      prisma.apporteurConnexion.count({
        where: {
          apporteurId: id,
          evenement: { startsWith: "echec_" },
          debutAt: { gte: new Date(maintenant - 7 * 86_400_000) },
        },
      }),
      prisma.apporteurConnexion.findFirst({
        where: { apporteurId: id },
        orderBy: { debutAt: "asc" },
        select: { debutAt: true },
      }),
    ]);
    return {
      indisponible: false,
      derniere,
      visites30j,
      echecs7j,
      debutSuivi: premiere ? premiere.debutAt : DEBUT_SUIVI_CONNEXIONS,
    };
  } catch (err) {
    return enPanne(err);
  }
}
