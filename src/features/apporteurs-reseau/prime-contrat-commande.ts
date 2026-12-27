/**
 * Challenges d'apporteurs — le contrat regardé le jour de la COMMANDE de chaque Journée comptée.
 *
 * Ne compte que ce qui a été commandé pendant le contrat ; la fin du contrat APRÈS la commande ne
 * retire rien. Jours de Paris. Date de commande : devis accepté, sinon émission de la facture (même
 * règle que la grille des commissions). Une facture introuvable lève : le clic refuse.
 */
import { prisma } from "@/lib/prisma";

import { jourParis } from "./autofacture-donnees";
import type { PreuveJournee, RecomptePrime } from "./challenge-constat";
import { seuilAtteint } from "./challenge-regles";
import { reglementRegardeLaCommande } from "./contrat-primes-reglement";

/** Conclu (contresigné) au plus tard ce jour, et pas résilié au plus tard ce même jour. */
export function contratEnCoursAuJour(
  c: { signeParSocieteAt: Date | null; resilieAt: Date | null },
  jour: string,
): boolean {
  if (!c.signeParSocieteAt || jourParis(c.signeParSocieteAt) > jour) return false;
  return !(c.resilieAt && jourParis(c.resilieAt) <= jour);
}

/** Les Journées hors contrat sont déjà sorties du compte : aucun autre jour n'est à regarder. */
export const CONTRAT_DEJA_REGARDE = { signeParSocieteAt: new Date(0), resilieAt: null };

/** Pur : le recompte réduit aux Journées gardées, jour d'atteinte du seuil recalculé. */
export function recompteReduit(
  preuves: readonly PreuveJournee[],
  garder: (p: PreuveJournee) => boolean,
  seuil: number,
): RecomptePrime {
  const gardees = preuves.filter(garder);
  let nbJournees = 0;
  let atteintLe: string | null = null;
  for (const p of gardees) {
    nbJournees += p.journees;
    if (atteintLe === null && seuilAtteint(nbJournees, seuil)) atteintLe = p.jourFacture;
  }
  return { nbJournees, atteintLe, preuves: gardees };
}

export async function recompteSousContrat(
  recompte: RecomptePrime,
  contrat: { signeParSocieteAt: Date | null; resilieAt: Date | null },
  seuil: number,
): Promise<RecomptePrime> {
  const factures = await prisma.factureFormation.findMany({
    where: { id: { in: [...new Set(recompte.preuves.map((p) => p.factureId))] } },
    select: { id: true, emiseAt: true, devis: { select: { acceptedAt: true } } },
  });
  const commandeLe = new Map(factures.map((f) => [f.id, f.devis?.acceptedAt ?? f.emiseAt]));
  return recompteReduit(
    recompte.preuves,
    (p) => {
      const le = commandeLe.get(p.factureId);
      if (!le) throw new Error("prime : date de commande introuvable");
      return contratEnCoursAuJour(contrat, jourParis(le));
    },
    seuil,
  );
}

/**
 * Les ventes commandées hors contrat, par « apporteur:facture » : `avant` sa conclusion, ou contrat `fini`.
 * Une date introuvable n'écarte rien ici : la validation tranche.
 */
export async function commandesHorsContrat(
  lues: ReadonlyArray<{ apporteurId: string; factureId: string }>,
): Promise<Map<string, "avant" | "fini">> {
  const contrats = new Map(
    (
      await prisma.apporteurReseau.findMany({
        where: { id: { in: [...new Set(lues.map((l) => l.apporteurId))] } },
        select: { id: true, signeParSocieteAt: true, resilieAt: true },
      })
    ).map((a) => [a.id, a]),
  );
  const factures = await prisma.factureFormation.findMany({
    where: { id: { in: [...new Set(lues.map((l) => l.factureId))] } },
    select: { id: true, emiseAt: true, devis: { select: { acceptedAt: true } } },
  });
  const commandeLe = new Map(factures.map((f) => [f.id, f.devis?.acceptedAt ?? f.emiseAt]));
  const out = new Map<string, "avant" | "fini">();
  for (const l of lues) {
    const contrat = contrats.get(l.apporteurId);
    const le = commandeLe.get(l.factureId);
    if (!contrat || !le || contratEnCoursAuJour(contrat, jourParis(le))) continue;
    const fini = !!contrat.resilieAt && jourParis(contrat.resilieAt) <= jourParis(le);
    out.set(`${l.apporteurId}:${l.factureId}`, fini ? "fini" : "avant");
  }
  return out;
}

/**
 * Le compte d'une prime DÉJÀ validée, pour la garder ou la reprendre, avec la règle de la validation : une
 * Journée commandée hors contrat ne compte pas si le règlement regarde la commande, ou si le contrat
 * n'était plus en cours au jour d'atteinte du seuil (un remboursement peut reculer ce jour).
 */
export async function recompteDeLaPrimeValidee(
  recompte: RecomptePrime,
  apporteurId: string,
  reglement: string,
  seuil: number,
): Promise<RecomptePrime> {
  const parCommande = reglementRegardeLaCommande(reglement);
  if (recompte.preuves.length === 0 || (!parCommande && recompte.atteintLe === null))
    return recompte;
  const contrat = await prisma.apporteurReseau.findUnique({
    where: { id: apporteurId },
    select: { signeParSocieteAt: true, resilieAt: true },
  });
  if (!contrat) throw new Error("prime : apporteur introuvable");
  if (!parCommande && recompte.atteintLe && contratEnCoursAuJour(contrat, recompte.atteintLe))
    return recompte;
  return recompteSousContrat(recompte, contrat, seuil);
}

/**
 * Preuves et contrat à donner à `paliersCouverts` pour une prime DÉJÀ validée : même jour regardé qu'à la
 * validation. La COMMANDE si le règlement le dit, ou si le seuil a été atteint hors contrat ; sinon la
 * facture. Un autre choix baisserait une somme due.
 */
export async function preuvesSousContrat<
  C extends { signeParSocieteAt: Date | null; resilieAt: Date | null },
>(
  recompte: RecomptePrime,
  contrat: C,
  reglement: string,
  seuil: number,
): Promise<{
  preuves: RecomptePrime["preuves"];
  contrat: C | typeof CONTRAT_DEJA_REGARDE;
}> {
  const parCommande =
    reglementRegardeLaCommande(reglement) ||
    (!!recompte.atteintLe && !contratEnCoursAuJour(contrat, recompte.atteintLe));
  if (!parCommande) return { preuves: recompte.preuves, contrat };
  const { preuves } = await recompteSousContrat(recompte, contrat, seuil);
  return { preuves, contrat: CONTRAT_DEJA_REGARDE };
}
