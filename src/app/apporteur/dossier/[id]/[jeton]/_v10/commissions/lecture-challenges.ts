// Ce que « Mes commissions » V10 ajoute pour les challenges 2027 (lot 5-E8) : l'ORIGINE d'une vente
// et « Pourquoi ce montant ? » pour une prime (porte « espace » du lot 5-C5).
// SERVEUR, lecture seule. Éteint (`APPORTEUR_CHALLENGES_ESPACE_ENABLED` ou
// `APPORTEUR_CHALLENGES_PALIERS_ENABLED`) : `null` SANS AUCUNE LECTURE. Une panne rend aussi `null` :
// la page reste lisible, sans étiquette.
//
// De l'explication console, seuls sortent : titre, niveau, montant de la prime, et les Journées (jour,
// nombre, motif d'écart). Jamais la décision, son auteur, un motif libre, un prix ni un identifiant.
//
// La vue des commissions ne porte aucun identifiant : la lecture de l'espace rend, À CÔTÉ d'elle,
// l'identifiant de la commission de chaque ligne (`lignes`). Relu parmi les commissions de CET apporteur
// seulement. Un numéro de facture d'apporteur groupe plusieurs ventes : il ne désigne pas une ligne.
// Aucun prix de client n'est lu, et aucun identifiant n'entre dans le rendu.

import {
  expliquerPrimePourApporteur,
  lectureDesVentesPartagee,
  type LectureDesVentes,
  type MotifEcart,
  type ResultatExplicationEspace,
} from "@/features/apporteurs-reseau/challenge-pourquoi";
import type { CommissionVue } from "@/features/apporteurs-reseau/espace-commissions-assemblage";
import { jourParisDe } from "@/features/apporteurs-reseau/challenge-regles";
import { challengesEspaceActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-espace";
import { challengesPaliersActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-paliers";
import {
  lireOrigine,
  type OrigineAffichee,
} from "@/features/apporteurs-reseau/origine-vente-types";
import { ACTIVITE_PRIME_CHALLENGE } from "@/features/apporteurs-reseau/prime-challenge";
import { signalerErreurReseau } from "@/features/apporteurs-reseau/signaler";
import { prisma } from "@/lib/prisma";

/** Premier jour qui puisse compter pour un challenge 2027 : avant, l'étiquette ne veut rien dire. */
export const DEBUT_DES_CHALLENGES_2027 = "2027-01-01";

export interface PrimeExpliquee {
  titre: string;
  montantHtCents: number;
  /** La prime d'un challenge du mois comprise dans ce niveau ; absent : aucune. */
  primeComprise?: { mois: string; montantHtCents: number };
  /** Prime pour une personne présentée : elle ne se compte pas en Journées de l'apporteur. */
  presentation?: true;
  niveau: { seuil: number; montantHtCents: number } | null;
  /** `null` : aucun décompte à montrer (règlement qui l'exclut, saisie à la main, listes incomplètes). */
  journees: {
    total: number;
    comptees: Array<{ jour: string; nombre: number }>;
    /** Comptées à l'époque, plus aujourd'hui (remboursées depuis, par exemple). */
    retirees: Array<{ jour: string; motif: MotifEcart }>;
    /** Comptées depuis le calcul de la prime, sans la changer. */
    ajoutees: Array<{ jour: string; nombre: number }>;
    /** Jamais comptées, factures de la période seulement. */
    ecartees: Array<{ jour: string; motif: MotifEcart }>;
  } | null;
}

export interface ChallengesDesCommissions {
  /** Par ligne de la vue. Absent : pas d'explication détaillée. */
  primes: ReadonlyMap<CommissionVue, PrimeExpliquee>;
  /** Par ligne de la vue. Absent : aucune étiquette (jamais devinée). */
  origines: ReadonlyMap<CommissionVue, OrigineAffichee>;
}

type Lignes = ReadonlyMap<CommissionVue, string>;

/** Annulée, retenue, sans commission ou reprise : une étiquette « payée selon votre contrat » mentirait. */
const SANS_ETIQUETTE: ReadonlySet<CommissionVue["etat"]> = new Set([
  "annulee",
  "retenue",
  "sans_commission",
  "reprise_a_deduire",
  "reprise_deduite",
]);

/** L'origine d'une commande : « Axion » l'emporte, puis une valeur inconnue, sinon l'apporteur. */
function origineDeLaCommande(valeurs: readonly OrigineAffichee[]): OrigineAffichee {
  if (valeurs.includes("trouvee_par_axion")) return "trouvee_par_axion";
  if (valeurs.includes("a_verifier")) return "a_verifier";
  return "trouvee_par_apporteur";
}

/** L'étiquette de chaque ligne qui est une Journée IA de 2027. */
async function lireOrigines(
  apporteurId: string,
  lignesVue: Lignes,
): Promise<Map<CommissionVue, OrigineAffichee>> {
  const out = new Map<CommissionVue, OrigineAffichee>();
  const ventes = [...lignesVue].filter(([c]) => !SANS_ETIQUETTE.has(c.etat));
  if (ventes.length === 0) return out;
  const commissions = await prisma.commissionApporteur.findMany({
    where: { apporteurId, id: { in: ventes.map(([, id]) => id) } },
    select: { id: true, factureId: true, parrainage: true },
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

  for (const [ligne, id] of ventes) {
    const c = commissions.find((x) => x.id === id);
    const origine = c && !c.parrainage ? origineDe(c.factureId) : null;
    if (origine) out.set(ligne, origine);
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
  const refus = e.comparaison?.ecartees ?? [];
  const ligne = (j: (typeof refus)[number]) => ({ jour: j.jourFacture, motif: j.motif });
  return {
    total: e.nbJournees,
    comptees: e.comptees.map((j) => ({ jour: j.jourFacture, nombre: j.journees })),
    retirees: refus.filter((j) => j.etaitComptee).map(ligne),
    ajoutees: (e.comparaison?.nouvelles ?? []).flatMap((j) =>
      j.journees === null ? [] : [{ jour: j.jourFacture, nombre: j.journees }],
    ),
    // Une vente d'un autre mois compte peut-être pour un AUTRE challenge : la dire « non comptée » tromperait.
    ecartees: refus.filter((j) => !j.etaitComptee && j.motif !== "hors_periode").map(ligne),
  };
}

/**
 * La porte réservée à l'espace (lot 5-C5) ne rend qu'une prime validée ou à reprendre, sans décision,
 * auteur ni motif libre. On recopie encore champ par champ ce que l'écran affiche.
 */
async function expliquerPourLEspace(
  primeId: string,
  apporteurId: string,
  lireVentes: LectureDesVentes,
): Promise<PrimeExpliquee | null> {
  const r = await expliquerPrimePourApporteur(primeId, apporteurId, lireVentes);
  if (!r.ok) return r.code === "presentation" ? primeDePresentation(primeId, apporteurId) : null;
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
    ...(e.primeComprise
      ? {
          primeComprise: {
            mois: e.primeComprise.mois,
            montantHtCents: e.primeComprise.primeHtCents,
          },
        }
      : {}),
    niveau:
      !ancien && e.palier?.seuil !== undefined
        ? { seuil: e.palier.seuil, montantHtCents: e.palier.montantHtCents }
        : null,
    journees: ancien ? null : decompte(e),
  };
}

/** Prime pour une personne présentée : le challenge et le montant de SA prime, rien d'autre. */
async function primeDePresentation(
  primeId: string,
  apporteurId: string,
): Promise<PrimeExpliquee | null> {
  const prime = await prisma.challengePrime.findFirst({
    where: { id: primeId, apporteurId, statut: { in: ["validee", "a_reprendre"] } },
    select: { challengeId: true, montantHtCents: true },
  });
  if (!prime || prime.montantHtCents === null) return null;
  const challenge = await prisma.challengeApporteur.findUnique({
    where: { id: prime.challengeId },
    select: { titre: true },
  });
  if (!challenge) return null;
  return {
    titre: challenge.titre,
    montantHtCents: prime.montantHtCents,
    presentation: true,
    niveau: null,
    journees: null,
  };
}

/** La prime derrière chaque ligne de prime (la prime ou l'un de ses compléments). */
async function lirePrimes(
  apporteurId: string,
  lignesVue: Lignes,
): Promise<Map<CommissionVue, PrimeExpliquee>> {
  const out = new Map<CommissionVue, PrimeExpliquee>();
  if (lignesVue.size === 0) return out;
  const commissions = await prisma.commissionApporteur.findMany({
    where: {
      apporteurId,
      id: { in: [...lignesVue.values()] },
      activite: ACTIVITE_PRIME_CHALLENGE,
    },
    select: { id: true },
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
  // Une lecture des ventes pour toute la page (elle lit les commissions de tout le réseau), et une
  // explication par prime : la prime et son complément sont deux lignes.
  const lireVentes = lectureDesVentesPartagee();
  const faites = new Map<string, PrimeExpliquee | null>();
  for (const [ligne, id] of lignesVue) {
    const primeId = primeDe.get(id);
    if (!primeId) continue;
    if (!faites.has(primeId))
      faites.set(primeId, await expliquerPourLEspace(primeId, apporteurId, lireVentes));
    const explication = faites.get(primeId);
    if (explication) out.set(ligne, explication);
  }
  return out;
}

export async function lireChallengesDesCommissions(
  apporteurId: string,
  lignes: Lignes,
): Promise<ChallengesDesCommissions | null> {
  if (!challengesEspaceActifs() || !challengesPaliersActifs()) return null;
  if (!apporteurId) return null;
  try {
    const [origines, primes] = await Promise.all([
      lireOrigines(apporteurId, lignes),
      // Une panne de l'explication ne retire pas les étiquettes d'origine.
      lirePrimes(apporteurId, lignes).catch((err) => {
        signalerErreurReseau("mes commissions : explication des primes", err);
        return new Map<CommissionVue, PrimeExpliquee>();
      }),
    ]);
    return { origines, primes };
  } catch (err) {
    signalerErreurReseau("mes commissions : origine des ventes", err);
    return null;
  }
}
