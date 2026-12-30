// Réseau d'apporteurs — l'échéance d'une PIÈCE quand le contrat promet le 10 du mois qui suit.
//
// Rend `null` pour tout contrat jusqu'à la 2.12 sans avenant 2.13 : l'appelant garde alors, à
// l'identique, son calcul à 30 jours. Une seule date par pièce, la plus proche de ses lignes ; la
// facture, l'e-mail, la console, l'espace, le relevé et les alertes la lisent tous ici.
//
// ⚠️ Atteint par le WORKER (tsx hors Next) : aucun `server-only`.

import { prisma } from "@/lib/prisma";

import { echeancePaiement, jourParis } from "./autofacture-donnees";
import { lireAvenantsEnregistres } from "./avenant/depot";
import {
  contratAuDix,
  regleEcheance,
  type ContratLu,
  type RegleEcheance,
} from "./echeance-contrat-regles";
import { echeancesPrimes, type EcheancePrime, type LigneAEcheance } from "./echeance-prime";
import { lirePaiementsIntegrauxParFacture } from "./paiement-integral";
import { estPrimeChallenge, facturesClientDesLignes } from "./prime-challenge";
import { versionContratSignee } from "./regles";
import { signalerErreurReseau } from "./signaler";
import { dateLimite, moisDuPaiement, type MoisCivil } from "./versement-mensuel-regles";

export interface LigneDeContrat extends LigneAEcheance {
  id?: string;
  statut?: string;
}

export interface PieceAEcheance {
  numero: string;
  apporteurId: string;
  lignes: readonly LigneDeContrat[];
  /** Jour d'émission de la pièce. */
  emission: Date;
}

/**
 * Les contrats qui peuvent relever de la règle au 10, par apporteur. Une lecture en échec LÈVE :
 * les 30 jours peuvent donner une date PLUS TARDIVE que le 10, rien n'est donc daté ni émis.
 */
async function lireContratsAuDix(ids: readonly string[]): Promise<Map<string, ContratLu>> {
  const out = new Map<string, ContratLu>();
  const uniques = [...new Set(ids)];
  if (uniques.length === 0) return out;
  try {
    const [fiches, avenants] = await Promise.all([
      prisma.apporteurReseau.findMany({
        where: { id: { in: uniques } },
        select: { id: true, signatureApporteur: true },
      }),
      lireAvenantsEnregistres(uniques),
    ]);
    for (const f of fiches) {
      const contrat = { signature: f.signatureApporteur, avenants: avenants.get(f.id) ?? null };
      if (contratAuDix(contrat)) out.set(f.id, contrat);
    }
  } catch (err) {
    signalerErreurReseau("échéance du contrat : lecture échouée, rien n'est daté", err);
    throw err;
  }
  return out;
}

/**
 * La règle d'une facture que l'apporteur établit lui-même, au jour où nous la recevons (« AAAA-MM-JJ »).
 * Une lecture en échec LÈVE, comme pour toute échéance.
 */
export async function regleFactureRecue(
  apporteurId: string,
  recueLe: string,
): Promise<RegleEcheance> {
  const contrat = (await lireContratsAuDix([apporteurId])).get(apporteurId);
  return contrat ? regleEcheance(contrat, new Date(`${recueLe}T12:00:00Z`)) : "trente_jours";
}

const facturables = (lignes: readonly LigneDeContrat[]): LigneDeContrat[] =>
  lignes.filter((l) => l.statut !== "reprise");

/**
 * Ce que l'e-mail « commande signée » ou « contrat signé » dit du virement : `false` = 30 jours, `true` = le
 * 10 du mois qui suit. Absent (avenant qui prend effet le mois prochain, version illisible, lecture en échec) :
 * le gabarit dit les deux cas, jamais une date fausse. Ne lève jamais.
 */
export async function auDixPourEmail(
  apporteurId: string,
  maintenant: Date = new Date(),
): Promise<{ auDix?: boolean }> {
  try {
    const contrat = (await lireContratsAuDix([apporteurId])).get(apporteurId);
    if (!contrat) {
      const [fiche] = await prisma.apporteurReseau.findMany({
        where: { id: { in: [apporteurId] } },
        select: { signatureApporteur: true },
      });
      return versionContratSignee(fiche?.signatureApporteur) === null ? {} : { auDix: false };
    }
    return regleEcheance(contrat, maintenant) === "dix_du_mois_suivant" ? { auDix: true } : {};
  } catch {
    return {};
  }
}

interface SommeLue {
  ligne: LigneDeContrat;
  echeance: Date;
  auDix: boolean;
  mois: MoisCivil;
}

function lireSomme(
  ligne: LigneDeContrat,
  contrat: ContratLu,
  emission: Date,
  paiements: ReadonlyMap<string, Date | null>,
  primes: ReadonlyMap<string, EcheancePrime>,
): SommeLue {
  if (estPrimeChallenge(ligne)) {
    const prime = primes.get(ligne.factureId);
    const paye = prime?.seuilPayeLe ?? null;
    // Le mois du versement : la dernière condition remplie. La règle du contrat, elle, suit le paiement.
    const mois = moisDuPaiement(prime?.conditionsLe ?? paye ?? emission);
    const trente = echeancePaiement(emission, prime?.depart);
    if (!prime || prime.reglementSeul || regleEcheance(contrat, paye) === "trente_jours")
      return { ligne, echeance: trente, auDix: false, mois };
    // Prime 2027 : la plus proche du 10 qui suit la FACTURE et de la date du règlement.
    const dix = new Date(`${dateLimite(moisDuPaiement(emission)).jour}T12:00:00Z`);
    const promise = prime.promise
      ? new Date(`${jourParis(prime.promise < emission ? emission : prime.promise)}T12:00:00Z`)
      : trente;
    return { ligne, echeance: promise < dix ? promise : dix, auDix: true, mois };
  }
  const paye = paiements.get(ligne.factureId) ?? null;
  const regle = regleEcheance(contrat, paye ?? emission);
  return {
    ligne,
    echeance: echeancePaiement(emission, paye, regle),
    auDix: regle === "dix_du_mois_suivant",
    mois: moisDuPaiement(paye ?? emission),
  };
}

async function lireSommes(
  lignes: readonly LigneDeContrat[],
  contrat: ContratLu,
  emission: Date,
): Promise<SommeLue[]> {
  const utiles = facturables(lignes);
  const paiements = await lirePaiementsIntegrauxParFacture(facturesClientDesLignes(utiles));
  const primes = new Map((await echeancesPrimes(utiles, emission)).map((p) => [p.id, p] as const));
  return utiles.map((l) => lireSomme(l, contrat, emission, paiements, primes));
}

/** L'échéance du contrat de chaque pièce concernée, par numéro ; les autres sont absentes. */
export async function echeancesContratParPiece(
  pieces: readonly PieceAEcheance[],
): Promise<Map<string, Date>> {
  const out = new Map<string, Date>();
  const contrats = await lireContratsAuDix(pieces.map((p) => p.apporteurId));
  for (const p of pieces) {
    const contrat = contrats.get(p.apporteurId);
    if (!contrat) continue;
    const sommes = await lireSommes(p.lignes, contrat, p.emission);
    if (!sommes.some((s) => s.auDix)) continue;
    out.set(p.numero, new Date(Math.min(...sommes.map((s) => s.echeance.getTime()))));
  }
  return out;
}

/** L'échéance du contrat d'UNE pièce ; `null` : calcul à 30 jours inchangé. */
export async function echeanceContratPiece(
  apporteurId: string,
  lignes: readonly LigneDeContrat[],
  emission: Date,
): Promise<Date | null> {
  const m = await echeancesContratParPiece([{ numero: "", apporteurId, lignes, emission }]);
  return m.get("") ?? null;
}

/**
 * Une facture par mois de paiement : les lignes du mois le plus ANCIEN, les autres attendent le
 * passage suivant. `null` : rien à séparer. Sous 30 jours, on ne sépare que si le versement mensuel
 * est allumé (`toujours`).
 */
export async function lignesDuPlusAncienMois<T extends LigneDeContrat & { id: string }>(
  apporteurId: string,
  lignes: readonly T[],
  emission: Date,
  toujours: boolean,
): Promise<T[] | null> {
  const contrat = (await lireContratsAuDix([apporteurId])).get(apporteurId);
  if (!contrat && !toujours) return null;
  const sommes = await lireSommes(lignes, contrat ?? { signature: null, avenants: null }, emission);
  if (!toujours && !sommes.some((s) => s.auDix)) return null;
  if (new Set(sommes.map((s) => s.mois)).size < 2) return null;
  const premier = sommes.map((s) => s.mois).sort()[0]!;
  const gardees = new Set(sommes.filter((s) => s.mois === premier).map((s) => s.ligne));
  return lignes.filter((l) => gardees.has(l));
}

/**
 * L'échéance de sommes retardées par l'apporteur, comptée depuis la RÉCEPTION de l'information
 * manquante : le 10 du mois qui suit quand son contrat le promet (2.13), sinon 30 jours.
 */
export async function echeanceRegularisee(
  apporteurId: string,
  retardees: readonly LigneDeContrat[],
  reception: Date,
): Promise<Date> {
  const trente = echeancePaiement(reception);
  const contrat = (await lireContratsAuDix([apporteurId])).get(apporteurId);
  if (!contrat) return trente;
  const dix = new Date(`${dateLimite(moisDuPaiement(reception)).jour}T12:00:00Z`);
  const sommes = await lireSommes(retardees, contrat, reception);
  if (sommes.length === 0) return trente;
  return new Date(Math.min(...sommes.map((s) => (s.auDix ? dix : trente).getTime())));
}
