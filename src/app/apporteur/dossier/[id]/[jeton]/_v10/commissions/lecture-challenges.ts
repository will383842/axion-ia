// Ce que « Mes commissions » V10 ajoute pour les challenges 2027 (lot 5-E8) : l'ORIGINE d'une vente
// et « Pourquoi ce montant ? » pour une prime (porte « espace » du lot 5-C5).
// SERVEUR, lecture seule. Éteint (`APPORTEUR_CHALLENGES_ESPACE_ENABLED` ou
// `APPORTEUR_CHALLENGES_PALIERS_ENABLED`) : `null` SANS AUCUNE LECTURE. Une panne rend aussi `null` :
// la page reste lisible, sans étiquette.
//
// De l'explication console, seuls sortent : titre, niveau, montant de la prime, et les Journées (jour,
// nombre, motif d'écart). Jamais la décision, son auteur, un motif libre, un prix ni un identifiant.
//
// La vue des commissions ne porte aucun identifiant : une ligne se retrouve par son numéro de facture
// d'apporteur, relu parmi les commissions de CET apporteur seulement. Aucun prix de client n'est lu.

import {
  expliquerPrimePourApporteur,
  type MotifEcart,
  type ResultatExplicationEspace,
} from "@/features/apporteurs-reseau/challenge-pourquoi";
import type { EspaceCommissionsVue } from "@/features/apporteurs-reseau/espace-commissions-assemblage";
import { jourParisDe } from "@/features/apporteurs-reseau/challenge-regles";
import { challengesEspaceActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-espace";
import { challengesPaliersActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-paliers";
import {
  lireOrigine,
  type OrigineAffichee,
} from "@/features/apporteurs-reseau/origine-vente-types";
import { ACTIVITE_PRIME_CHALLENGE } from "@/features/apporteurs-reseau/prime-challenge";
import { prisma } from "@/lib/prisma";

/** Premier jour qui puisse compter pour un challenge 2027 : avant, l'étiquette ne veut rien dire. */
export const DEBUT_DES_CHALLENGES_2027 = "2027-01-01";

export interface PrimeExpliquee {
  titre: string;
  montantHtCents: number;
  niveau: { seuil: number; montantHtCents: number } | null;
  /** `null` : aucun décompte à montrer (règlement qui l'exclut, saisie à la main, listes incomplètes). */
  journees: {
    total: number;
    comptees: Array<{ jour: string; nombre: number }>;
    ecartees: Array<{ jour: string; motif: MotifEcart }>;
  } | null;
}

export interface ChallengesDesCommissions {
  /** Par numéro de facture d'apporteur. Absent : pas d'explication détaillée. */
  primes: ReadonlyMap<string, PrimeExpliquee>;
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

type Explication = Extract<ResultatExplicationEspace, { ok: true }>["explication"];

function decompte(e: Explication): PrimeExpliquee["journees"] {
  // `comptees` est absent quand le règlement exclut tout décompte (lot 5-C5).
  if (e.manuelle || !e.comptees || e.nbJournees === undefined) return null;
  const somme = e.comptees.reduce((s, j) => s + j.journees, 0);
  // Une photographie qui ne porte pas toutes les Journées du niveau ne se montre pas à moitié.
  if (e.palier?.seuil !== undefined && somme < e.palier.seuil) return null;
  return {
    total: e.nbJournees,
    comptees: e.comptees.map((j) => ({ jour: j.jourFacture, nombre: j.journees })),
    ecartees: (e.comparaison?.ecartees ?? []).map((j) => ({ jour: j.jourFacture, motif: j.motif })),
  };
}

/**
 * La porte réservée à l'espace (lot 5-C5) ne rend qu'une prime validée ou à reprendre, sans décision,
 * auteur ni motif libre. On recopie encore champ par champ ce que l'écran affiche.
 */
async function expliquerPourLEspace(
  primeId: string,
  apporteurId: string,
): Promise<PrimeExpliquee | null> {
  const r = await expliquerPrimePourApporteur(primeId, apporteurId);
  if (!r.ok) return null;
  const e = r.explication;
  const challenge = await prisma.challengeApporteur.findUnique({
    where: { id: e.challenge.id },
    select: { niveau: true, version: true },
  });
  if (!challenge) return null;
  // Un challenge d'avant les niveaux (décembre 2026) : ni décompte ni seuil, comme au lot 5-C4.
  const ancien = challenge.niveau === null && challenge.version === null;
  return {
    titre: e.challenge.titre,
    montantHtCents: e.montantHtCents,
    niveau:
      !ancien && e.palier?.seuil !== undefined
        ? { seuil: e.palier.seuil, montantHtCents: e.palier.montantHtCents }
        : null,
    journees: ancien ? null : decompte(e),
  };
}

/** La prime derrière chaque numéro : une seule, sinon aucune explication. */
async function lirePrimes(
  apporteurId: string,
  numeros: string[],
): Promise<Map<string, PrimeExpliquee>> {
  const out = new Map<string, PrimeExpliquee>();
  if (numeros.length === 0) return out;
  const commissions = await prisma.commissionApporteur.findMany({
    where: {
      apporteurId,
      autofactureNumero: { in: numeros },
      activite: ACTIVITE_PRIME_CHALLENGE,
    },
    select: { id: true, autofactureNumero: true },
  });
  if (commissions.length === 0) return out;
  const ids = commissions.map((c) => c.id);
  const primes = await prisma.challengePrime.findMany({
    where: { apporteurId, commissionId: { in: ids } },
    select: { id: true, commissionId: true },
  });
  const versements = await prisma.challengePrimeVersement.findMany({
    where: { commissionId: { in: ids } },
    select: { primeId: true, commissionId: true },
  });
  const primeDe = new Map<string, string>([
    ...versements.map((v) => [v.commissionId!, v.primeId] as const),
    ...primes.map((p) => [p.commissionId!, p.id] as const),
  ]);
  for (const numero of numeros) {
    const siennes = commissions.filter((c) => c.autofactureNumero === numero);
    const [primeId, ...autres] = [...new Set(siennes.map((c) => primeDe.get(c.id)))];
    if (!primeId || autres.length > 0) continue;
    const explication = await expliquerPourLEspace(primeId, apporteurId);
    if (explication) out.set(numero, explication);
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
    const numeros = numerosDe(vue);
    const [origines, primes] = await Promise.all([
      lireOrigines(apporteurId, numeros),
      // Une panne de l'explication ne retire pas les étiquettes d'origine.
      lirePrimes(apporteurId, numeros).catch(() => new Map<string, PrimeExpliquee>()),
    ]);
    return { origines, primes };
  } catch {
    return null;
  }
}
