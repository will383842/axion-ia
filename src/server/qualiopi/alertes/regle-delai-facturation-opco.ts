/**
 * Alerte `delai_facturation_opco` (chantier OPCO A3).
 *
 * En subrogation, c'est l'organisme qui facture l'OPCO — et chaque OPCO rejette
 * la facture reçue après son délai (Atlas : 3 mois après la fin de la
 * formation, « sous peine de rejet automatique »). Passé ce délai, la créance
 * est perdue. L'alerte se lève à J-15 de `dateLimiteFacturation` tant
 * qu'aucune facture à l'OPCO n'est émise, et devient critique une fois la
 * date passée.
 *
 * Aucune donnée personnelle dans le texte : le numéro de session, l'OPCO et
 * la date limite suffisent.
 */

import { dayKeyInParis } from "@/lib/calendar-grid";
import { prisma } from "@/lib/prisma";
import { SESSION_REELLE } from "@/server/qualiopi/essai/perimetre";
import { lireParPages, trierParDate } from "@/server/qualiopi/socle/lire-par-pages";
import {
  dateLimiteFacturation,
  opcoDuClient,
  opcoLabel,
} from "@/server/qualiopi/financements/opco-referentiel";
import type { AlerteCandidate } from "./evaluateur";

export const SEUIL_ALERTE_FACTURATION_JOURS = 15;

const JOUR_MS = 24 * 60 * 60 * 1000;
/**
 * Fenêtre de lecture : trois ans. Une alerte ne doit PAS se refermer seule
 * parce que la session sort de la fenêtre alors qu'aucune facture n'est émise
 * (relecture A09) ; trois ans couvrent la prescription des créances courantes.
 */
const FENETRE_JOURS = 3 * 365;

type SessionLue = {
  id: string;
  numero: string;
  dateFin: Date;
  client: { opco: string | null; opcoIdentifie?: string | null } | null;
};

/** Décision PURE : quelles sessions approchent (ou ont dépassé) la limite. */
export function candidatsDelaiFacturationOpco(
  sessions: SessionLue[],
  now: Date,
): AlerteCandidate[] {
  const alertes: AlerteCandidate[] = [];
  for (const s of sessions) {
    const opco = opcoDuClient(s.client);
    if (opco === null) continue;
    const limite = dateLimiteFacturation(opco, s.dateFin);
    if (!limite) continue;
    // Comparaison au JOUR CIVIL de Paris : le jour de la date limite compte encore.
    const aujourdhui = dayKeyInParis(now);
    const seuil = dayKeyInParis(
      new Date(limite.getTime() - SEUIL_ALERTE_FACTURATION_JOURS * JOUR_MS),
    );
    if (aujourdhui < seuil) continue;
    const depassee = aujourdhui > dayKeyInParis(limite);
    const date = limite.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" });
    alertes.push({
      code: "delai_facturation_opco",
      niveau: depassee ? "critique" : "important",
      titre: depassee
        ? "Date limite de facturation à l'organisme tiers dépassée"
        : "Facture à l'organisme tiers à émettre avant la date limite",
      message: depassee
        ? `La session ${s.numero} est en subrogation ${opcoLabel(opco)} et aucune facture n'a été émise à l'organisme tiers avant le ${date} : la facture risque le rejet, vérifiez auprès de l'organisme tiers.`
        : `La session ${s.numero} est en subrogation ${opcoLabel(opco)} : la facture à l'organisme tiers doit être émise au plus tard le ${date}.`,
      cibleType: "TrainingSession",
      cibleId: s.id,
    });
  }
  return alertes;
}

export async function regleDelaiFacturationOpco(now: Date): Promise<AlerteCandidate[]> {
  const sessions = await lireParPages(({ apres, bornes }) =>
    prisma.trainingSession.findMany({
      where: {
        ...apres,
        ...SESSION_REELLE,
        statut: { in: ["en_cours", "realisee"] },
        financementType: { in: ["opco", "mixte"] },
        opcoSubrogation: true,
        dateFin: { lte: now, gte: new Date(now.getTime() - FENETRE_JOURS * JOUR_MS) },
        facturesFormation: {
          none: { destinataire: "opco", statut: { notIn: ["brouillon", "annulee"] } },
        },
      },
      select: {
        id: true,
        numero: true,
        dateFin: true,
        client: { select: { opco: true, opcoIdentifie: true } },
      },
      ...bornes,
    }),
  );
  return candidatsDelaiFacturationOpco(
    trierParDate(sessions, (s) => s.dateFin),
    now,
  );
}
