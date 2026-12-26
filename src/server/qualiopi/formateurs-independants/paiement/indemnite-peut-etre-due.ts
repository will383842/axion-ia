/**
 * Lot L8-5 — une indemnité d'annulation PEUT-ELLE être due pour cette mission ?
 *
 * Aucun calcul d'argent ici : `apercuIndemniteAnnulation` (donc `indemniteAnnulation`)
 * reste la seule source. On ne lit que « due ou non ». Dans le doute : oui, et un
 * humain décide — l'e-mail est alors retenu, rien n'est promis sans relecture.
 *
 * Module NEUTRE (Prisma seulement) : le worker le charge.
 */

import { prisma } from "@/lib/prisma";
import type { JourneePrevue } from "@/server/qualiopi/remuneration/heures-animees";

import { jourDeColonneDate } from "../argent/dates";
import { desistesDeLaSession, journeesDuFormateur } from "../argent/journees-du-formateur";
import { PARAMETRES_ARGENT_FORMATEURS } from "../argent/parametres";
import { apercuIndemniteAnnulation } from "./indemnite-annulation-decision";

export interface MissionIndemnisable {
  readonly trainerId: string;
  readonly sessionId: string;
  readonly session: {
    readonly dateDebut: Date;
    readonly jours: ReadonlyArray<{
      date: Date;
      heureDebut: string;
      heureFin: string;
      trainerId: string | null;
    }>;
    readonly sessionFormateurs?: ReadonlyArray<{ readonly trainerId: string }>;
    readonly emargementContresignatures?: ReadonlyArray<{
      trainerId: string;
      date: Date;
      demiJournee: "matin" | "apres_midi" | "journee";
    }>;
  };
}

/**
 * Les journées de CE formateur, par la règle unique `journeesDuFormateur`.
 * Il y figure toujours comme affecté, même retiré depuis : sinon ses journées sans
 * formateur désigné disparaîtraient au moment même où elles sont annulées.
 */
export async function journeesDeLaMission(m: MissionIndemnisable): Promise<JourneePrevue[]> {
  const autres = (m.session.sessionFormateurs ?? []).filter((s) => s.trainerId !== m.trainerId);
  const affectes = [...autres, { trainerId: m.trainerId }];
  // Une journée désignée à un formateur désisté revient au remplaçant.
  const caduquesPossibles = m.session.jours.some(
    (j) => j.trainerId !== null && !affectes.some((a) => a.trainerId === j.trainerId),
  );
  const desistes = caduquesPossibles
    ? desistesDeLaSession(
        await prisma.missionFormateur.findMany({
          where: { sessionId: m.sessionId },
          orderBy: { solliciteAt: "desc" },
          select: { trainerId: true, statut: true },
        }),
        affectes,
      )
    : new Set<string>();
  return journeesDuFormateur(m.session.jours, m.trainerId, affectes, desistes).map((j) => ({
    jour: jourDeColonneDate(j.date),
    heureDebut: j.heureDebut,
    heureFin: j.heureFin,
  }));
}

export function contresignaturesDeLaMission(m: MissionIndemnisable) {
  return (m.session.emargementContresignatures ?? [])
    .filter((c) => c.trainerId === m.trainerId)
    .map((c) => ({ jour: jourDeColonneDate(c.date), demiJournee: c.demiJournee }));
}

/**
 * `instant` : l'instant réel de l'annulation, ou `null` s'il est introuvable. Sans
 * lui, on juge à `maintenant` : ce qui n'est pas dû maintenant ne l'était pas avant,
 * sauf si la session a commencé — alors un humain vérifie.
 */
export async function indemnitePeutEtreDue(
  m: MissionIndemnisable,
  f: { readonly instant: Date | null; readonly commencee: boolean; readonly maintenant: Date },
): Promise<boolean> {
  if (f.instant === null && f.commencee) return true;
  const annuleeA = f.instant ?? f.maintenant;
  const journeesPrevues = await journeesDeLaMission(m);
  if (journeesPrevues.length === 0) {
    // Aucune journée lisible pour lui (désignations refaites…) : la date de la session.
    const limite = PARAMETRES_ARGENT_FORMATEURS.delaiAnnulationIndemniseeHeures * 3_600_000;
    return m.session.dateDebut.getTime() - annuleeA.getTime() < limite;
  }
  const a = apercuIndemniteAnnulation({
    annuleeA,
    journeesPrevues,
    // Seul « due » est lu : il ne dépend ni du tarif ni du régime.
    tarifJourneeHtCents: 0,
    regimeTva: "franchise_293b",
    accepteeAvant: true,
    parAxion: true,
    contresignatures: contresignaturesDeLaMission(m),
  });
  return a.refus !== null || a.indemnite.due;
}
