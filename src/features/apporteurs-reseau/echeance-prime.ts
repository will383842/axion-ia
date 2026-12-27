// Réseau d'apporteurs — la date de virement PROMISE par le règlement d'une prime de challenge.
//
// Une prime n'a pas de facture client : sans ce module, son échéance ne partait que de l'émission,
// et la facture pouvait imprimer une date plus tardive que celle du règlement. La date promise est
// lue dans le règlement FIGÉ du challenge (aucun délai ni date en dur ici). Elle est rendue sous
// la forme qu'attend `echeancePaiement` (un « départ » du délai de 30 jours), pour que facture,
// e-mail, console, espace et relevé gardent UNE seule formule :
// échéance = la plus proche de (émission + 30 jours, date promise), jamais avant l'émission.
//
// ⚠️ Atteint par le WORKER (tsx hors Next) : aucun `server-only`.

import { prisma } from "@/lib/prisma";

import { ECHEANCE_JOURS, jourParis } from "./autofacture-donnees";
import { paiementIntegralLe, paiementsIntegrauxParFacture } from "./paiement-integral";
import { estPrimeChallenge, facturesClientDesLignes } from "./prime-challenge";

const MOIS = [
  "janvier",
  "février",
  "mars",
  "avril",
  "mai",
  "juin",
  "juillet",
  "août",
  "septembre",
  "octobre",
  "novembre",
  "décembre",
];
const DELAI =
  /au plus tard (\d{1,3}) jours après le paiement (?:intégral|en entier) de (?:la|cette) [^.,]*Journée/i;
const DATE_FIXE = new RegExp(
  `(?:versée?|virée?) au plus tard le (\\d{1,2})(?:er)? (${MOIS.join("|")}) (\\d{4})`,
  "i",
);
const ORDRE_DE_PAIEMENT = /se comptent dans l['’]ordre où elles sont payées/i;

export interface PreuveDePrime {
  journees?: number;
  payeeIntegralementLe?: string | null;
}

const midi = (a: number, m: number, j: number): Date => new Date(Date.UTC(a, m - 1, j, 12));
const jourEnDate = (jour: string, plus = 0): Date => {
  const [a, m, j] = jour.split("-").map(Number);
  return midi(a!, m!, j! + plus);
};

/** Le jour de paiement de la Journée qui atteint le seuil dans cet ordre ; `null` s'il manque. */
function jourDuSeuil(preuves: readonly PreuveDePrime[], seuil: number): string | null {
  let total = 0;
  for (const p of preuves) {
    total += p.journees ?? 0;
    if (total >= seuil) return p.payeeIntegralementLe ?? null;
  }
  return null;
}

/**
 * La date de virement promise (midi UTC du jour), ou `null` si le règlement ou les preuves ne la
 * disent pas. Quand le règlement ajoute « ou … après la remise du rapport, si plus tardive », on
 * retient la PREMIÈRE date : jamais plus tard que la promesse.
 */
export function datePromise(
  reglement: string,
  preuves: readonly PreuveDePrime[],
  seuil: number,
): Date | null {
  const texte = reglement.replace(/\s+/g, " ");
  const delai = DELAI.exec(texte);
  if (delai) {
    const parPaiement = [...preuves].sort((a, b) =>
      (a.payeeIntegralementLe ?? "9").localeCompare(b.payeeIntegralementLe ?? "9"),
    );
    // « La dixième Journée » : la dixième payée, ou la dixième facturée (ordre des preuves). Le règlement
    // qui ne choisit pas se lit dans les deux sens : on retient la date la plus proche.
    const ordres = ORDRE_DE_PAIEMENT.test(texte) ? [parPaiement] : [parPaiement, preuves];
    const jours = ordres.map((o) => jourDuSeuil(o, seuil));
    if (jours.some((j) => j === null)) return null;
    return jourEnDate((jours as string[]).sort()[0]!, Number(delai[1]));
  }
  const fixe = DATE_FIXE.exec(texte);
  if (!fixe) return null;
  return midi(Number(fixe[3]), MOIS.indexOf(fixe[2]!.toLowerCase()) + 1, Number(fixe[1]));
}

export interface LigneAEcheance {
  activite: string;
  factureId: string;
  autofactureEmiseAt?: Date | null;
  majAt?: Date | null;
}

export interface EcheancePrime {
  /** `factureId` de la commission : la prime, ou son versement complémentaire. */
  id: string;
  /** `null` : illisible dans le règlement ou les preuves (le délai légal s'applique seul). */
  promise: Date | null;
  /** La date promise était déjà passée le jour de l'émission. */
  depassee: boolean;
  /** À donner à `echeancePaiement` comme paiement intégral ; `null` sans date promise. */
  depart: Date | null;
}

/** La prime (ou le versement) derrière un `factureId`, avec ses preuves et le seuil à atteindre. */
async function lirePrime(id: string) {
  let prime = await prisma.challengePrime.findUnique({ where: { id } });
  let versement = null;
  if (!prime) {
    versement = await prisma.challengePrimeVersement.findUnique({ where: { id } });
    if (versement) {
      prime = await prisma.challengePrime.findUnique({ where: { id: versement.primeId } });
    }
  }
  if (!prime) return null;
  const challenge = await prisma.challengeApporteur.findUnique({
    where: { id: prime.challengeId },
    select: { reglement: true, seuil: true },
  });
  if (!challenge) return null;
  let seuil = challenge.seuil;
  if (versement) {
    const palier = await prisma.challengePalier.findFirst({
      where: {
        challengeId: prime.challengeId,
        versionReglement: versement.versionReglement ?? 1,
        rang: versement.palierRang,
      },
      select: { seuilJournees: true },
    });
    if (!palier) return null;
    seuil = palier.seuilJournees;
  }
  const preuves = Array.isArray(prime.preuves) ? (prime.preuves as unknown as PreuveDePrime[]) : [];
  return datePromise(challenge.reglement, preuves, seuil);
}

/**
 * L'échéance de chaque prime parmi ces lignes. `emission` : le jour d'émission de la pièce ; absent,
 * celui de la ligne. Une lecture en échec LÈVE : jamais une date plus tardive en silence.
 */
export async function echeancesPrimes(
  lignes: readonly LigneAEcheance[],
  emission?: Date,
): Promise<EcheancePrime[]> {
  const out: EcheancePrime[] = [];
  for (const l of lignes.filter(estPrimeChallenge)) {
    const promise = await lirePrime(l.factureId);
    const emiseLe = emission ?? l.autofactureEmiseAt ?? l.majAt;
    if (!promise || !emiseLe) {
      out.push({ id: l.factureId, promise: null, depassee: false, depart: null });
      continue;
    }
    const jourEmission = jourEnDate(jourParis(emiseLe));
    const depassee = promise.getTime() < jourEmission.getTime();
    const retenue = depassee ? jourEmission : promise;
    out.push({
      id: l.factureId,
      promise,
      depassee,
      depart: new Date(retenue.getTime() - ECHEANCE_JOURS * 86_400_000),
    });
  }
  return out;
}

/**
 * Le départ du délai de CHAQUE ligne, par `factureId` : paiement intégral du client pour une
 * commission, date promise au règlement (ramenée de 30 jours) pour une prime.
 */
export async function departsEcheance(
  lignes: readonly LigneAEcheance[],
  emission?: Date,
): Promise<Map<string, Date | null>> {
  const out = await paiementsIntegrauxParFacture(facturesClientDesLignes(lignes));
  for (const p of await echeancesPrimes(lignes, emission)) out.set(p.id, p.depart);
  return out;
}

/** Le départ le plus ANCIEN de ces lignes (une pièce n'a qu'une échéance : la plus stricte). */
export function departLePlusAncien(
  lignes: readonly { factureId: string }[],
  departs: ReadonlyMap<string, Date | null>,
): Date | null {
  return plusAncien(lignes.map((l) => departs.get(l.factureId)));
}

const plusAncien = (dates: ReadonlyArray<Date | null | undefined>): Date | null => {
  const t = dates.flatMap((d) => (d ? [d.getTime()] : []));
  return t.length ? new Date(Math.min(...t)) : null;
};

/** Le départ d'une PIÈCE : commissions et primes réunies, avec le détail de chaque prime. */
export async function departDeLaPiece(
  lignes: readonly LigneAEcheance[],
  emission?: Date,
): Promise<{ depart: Date | null; primes: EcheancePrime[] }> {
  const primes = await echeancesPrimes(lignes, emission);
  const client = await paiementIntegralLe(facturesClientDesLignes(lignes));
  return { depart: plusAncien([client, ...primes.map((p) => p.depart)]), primes };
}
