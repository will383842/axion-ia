/**
 * Les rendez-vous PROPOSÉS qui retiennent encore une présentation, lus par le passage quotidien (qui
 * n'envoie pas le point des 10 jours) et par la relecture au départ de ce même e-mail.
 *
 * ⚠️ Sur le trajet du worker d'e-mails : base et règles pures seulement.
 */

import { prisma } from "@/lib/prisma";

import { clesSansRetenue } from "./annulation-rendez-vous-regles";
import { tableAbsente } from "./reservation-presentation";

/** Les clés de rendez-vous qui ne retiennent PLUS la réservation (entreprise, sans report, 15 jours passés). */
export async function clesQuiNeRetiennentPlus(
  presentationId: string,
  maintenant: Date,
): Promise<Set<string>> {
  try {
    const lignes = await prisma.annulationRendezVousPresentation.findMany({
      where: { presentationId },
      select: { rendezVousCle: true, auteur: true, constateeAt: true, reportCle: true },
    });
    return clesSansRetenue(
      lignes.map((l) => ({
        rendezVousCle: l.rendezVousCle,
        auteur: l.auteur === "axion" || l.auteur === "entreprise" ? l.auteur : null,
        constateeAt: l.constateeAt,
        reportCle: l.reportCle,
      })),
      maintenant,
    );
  } catch (err) {
    if (!tableAbsente(err)) throw err;
    return new Set();
  }
}

/** Les propositions de rendez-vous non écartées d'une présentation (table absente : aucune). */
export async function lirePropositionsOuvertes(
  presentationId: string,
  maintenant: Date,
): Promise<Date[]> {
  try {
    const ls = await prisma.propositionRendezVousPresentation.findMany({
      where: { presentationId, ecarteeAt: null },
      select: { prisAt: true, rendezVousCle: true },
    });
    // Annulée par l'entreprise, sans report, 15 jours passés : ne retient plus (art. 3.2).
    const nePlusRetenir = await clesQuiNeRetiennentPlus(presentationId, maintenant);
    return ls.filter((l) => !nePlusRetenir.has(l.rendezVousCle)).map((l) => l.prisAt);
  } catch (err) {
    if (!tableAbsente(err)) throw err;
    return [];
  }
}
