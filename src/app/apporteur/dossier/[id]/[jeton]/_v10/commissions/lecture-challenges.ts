// Ce que « Mes commissions » V10 ajoute pour les challenges 2027 (lot 5-E8) : l'ORIGINE d'une vente.
// SERVEUR, lecture seule. Éteint (`APPORTEUR_CHALLENGES_ESPACE_ENABLED` ou
// `APPORTEUR_CHALLENGES_PALIERS_ENABLED`) : `null` SANS AUCUNE LECTURE. Une panne rend aussi `null` :
// la page reste lisible, sans étiquette.
//
// La vue des commissions ne porte aucun identifiant : une ligne se retrouve par son numéro de facture
// d'apporteur, relu parmi les commissions de CET apporteur seulement. Aucun prix de client n'est lu.

import type { EspaceCommissionsVue } from "@/features/apporteurs-reseau/espace-commissions-assemblage";
import { jourParisDe } from "@/features/apporteurs-reseau/challenge-regles";
import { challengesEspaceActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-espace";
import { challengesPaliersActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-paliers";
import {
  lireOrigine,
  type OrigineAffichee,
} from "@/features/apporteurs-reseau/origine-vente-types";
import { prisma } from "@/lib/prisma";

/** Premier jour qui puisse compter pour un challenge 2027 : avant, l'étiquette ne veut rien dire. */
export const DEBUT_DES_CHALLENGES_2027 = "2027-01-01";

export interface ChallengesDesCommissions {
  /** Par numéro de facture d'apporteur. Absent : aucune étiquette (jamais devinée). */
  origines: ReadonlyMap<string, OrigineAffichee>;
}

const numerosDe = (vue: EspaceCommissionsVue): string[] => [
  ...new Set(
    [...vue.entreprises.flatMap((e) => e.commissions), ...vue.horsEntreprise]
      .map((c) => c.numeroFacture)
      .filter((n): n is string => !!n),
  ),
];

/** L'origine d'une commande : « Axion » l'emporte, puis une valeur inconnue, sinon l'apporteur. */
function origineDeLaCommande(valeurs: readonly OrigineAffichee[]): OrigineAffichee {
  if (valeurs.includes("trouvee_par_axion")) return "trouvee_par_axion";
  if (valeurs.includes("a_verifier")) return "a_verifier";
  return "trouvee_par_apporteur";
}

/**
 * Les numéros dont TOUTES les lignes sont des Journées IA de 2027 de même origine. Un numéro qui mêle
 * des ventes différentes ne reçoit rien : on ne saurait pas dire à quelle ligne va l'étiquette.
 */
async function lireOrigines(
  apporteurId: string,
  numeros: string[],
): Promise<Map<string, OrigineAffichee>> {
  const out = new Map<string, OrigineAffichee>();
  if (numeros.length === 0) return out;
  const commissions = await prisma.commissionApporteur.findMany({
    where: { apporteurId, autofactureNumero: { in: numeros } },
    select: { autofactureNumero: true, factureId: true, parrainage: true },
  });
  const factures = await prisma.factureFormation.findMany({
    where: { id: { in: commissions.map((c) => c.factureId) } },
    select: { id: true, devisId: true },
  });
  const devisIds = [...new Set(factures.map((f) => f.devisId).filter((d): d is string => !!d))];
  if (devisIds.length === 0) return out;
  const journees = new Set(
    (
      await prisma.devis.findMany({
        where: { id: { in: devisIds }, journeeIa: true },
        select: { id: true },
      })
    ).map((d) => d.id),
  );
  const soeurs = await prisma.factureFormation.findMany({
    where: { devisId: { in: [...journees] } },
    select: { id: true, devisId: true, emiseAt: true },
  });
  const lignes = await prisma.venteOrigine.findMany({
    where: { factureId: { in: soeurs.map((f) => f.id) } },
    select: { factureId: true, origine: true },
  });

  /** L'origine d'une facture, ou `null` : pas une Journée de 2027. */
  const origineDe = (factureId: string): OrigineAffichee | null => {
    const devisId = factures.find((f) => f.id === factureId)?.devisId;
    if (!devisId || !journees.has(devisId)) return null;
    const commande = soeurs.filter((f) => f.devisId === devisId);
    const jours = commande.flatMap((f) => (f.emiseAt ? [jourParisDe(f.emiseAt)] : [])).sort();
    if (jours.length === 0 || jours[0]! < DEBUT_DES_CHALLENGES_2027) return null;
    const ids = new Set(commande.map((f) => f.id));
    return origineDeLaCommande(
      lignes.filter((l) => ids.has(l.factureId)).map((l) => lireOrigine(l.origine)),
    );
  };

  for (const numero of numeros) {
    const siennes = commissions.filter((c) => c.autofactureNumero === numero);
    const lues = siennes.map((c) => (c.parrainage ? null : origineDe(c.factureId)));
    const premiere = lues[0];
    if (premiere && lues.every((o) => o === premiere)) out.set(numero, premiere);
  }
  return out;
}

export async function lireChallengesDesCommissions(
  apporteurId: string,
  vue: EspaceCommissionsVue,
): Promise<ChallengesDesCommissions | null> {
  if (!challengesEspaceActifs() || !challengesPaliersActifs()) return null;
  if (!apporteurId) return null;
  try {
    return { origines: await lireOrigines(apporteurId, numerosDe(vue)) };
  } catch {
    return null;
  }
}
