// Réseau d'apporteurs — ce que l'apporteur LIT du versement mensuel. Module PUR : aucune base,
// aucune horloge. Réglage éteint : rien ici n'est appelé.
//
// Deux contrats : au 10 du mois suivant (2.13), ou à 30 jours (jusqu'à la 2.12), qui lit « début
// {mois} ». Jamais une date passée présentée comme à venir.

import {
  dateLimite,
  fenetreDeVersement,
  moisDuPaiement,
  moisSuivant,
  type MoisCivil,
} from "./versement-mensuel-regles";

export interface FaitsDuVirement {
  /** Paiement complet du client (repli : émission de la facture). */
  paiement: Date;
  echeance: Date;
  /** La pièce suit le contrat « au 10 du mois qui suit ». */
  auDix: boolean;
  /**
   * Pièce faite des SEULES primes dont la vérification a fini après le paiement : leur nombre.
   * Absent : la pièce se raconte par le paiement des clients.
   */
  verifiees?: number | undefined;
  /**
   * Pièce dont une prime est devenue due un autre mois que le paiement du client (publication, fin de la
   * période, vérification) : « vos clients ont fini de payer » y serait faux.
   */
  dues?: { primes: number; commissions: boolean } | undefined;
}

const jourDe = (d: Date): string =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);

export const nomDuMois = (mois: MoisCivil): string =>
  new Date(`${mois}-15T12:00:00Z`).toLocaleDateString("fr-FR", {
    month: "long",
    timeZone: "Europe/Paris",
  });

const dateEcrite = (d: Date): string =>
  d.toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Paris",
  });

export const PHRASE_VERSEMENT_A_VENIR = "Versement à venir.";

/** `court` complète « Prochain versement : X, … » ; `phrase` se lit seule. */
export function quandVerse(
  f: FaitsDuVirement,
  maintenant: Date,
): { court: string; phrase: string } {
  const aVenir = { court: "à venir", phrase: PHRASE_VERSEMENT_A_VENIR };
  const mois = moisDuPaiement(f.paiement);
  const verse = moisSuivant(mois);
  const aujourdhui = jourDe(maintenant);
  const du = jourDe(f.echeance);
  const limite = dateLimite(mois).jour;
  // La date due se dit telle quelle : avant le versement habituel, avant le 10 sous la 2.13, ou une
  // fois le versement du mois passé. Déjà passée : aucune date.
  if (du < fenetreDeVersement(mois).premier || (f.auDix && du < limite) || aujourdhui > limite) {
    if (du < aujourdhui) return aVenir;
    return {
      court: `au plus tard le ${dateEcrite(f.echeance)}`,
      phrase: `Versement au plus tard le ${dateEcrite(f.echeance)}.`,
    };
  }
  // Paiement du mois en cours.
  if (moisDuPaiement(maintenant) <= mois)
    return {
      court: `début ${nomDuMois(verse)}`,
      phrase: `À verser début ${nomDuMois(verse)}.`,
    };
  // Échéance plus tardive que le 10 (prime facturée après son mois) : le mois est dit, sans promesse.
  if (f.auDix && du === limite)
    return {
      court: `au plus tard le 10 ${nomDuMois(verse)}`,
      phrase: `Versement au plus tard le 10 ${nomDuMois(verse)}.`,
    };
  return {
    court: `début ${nomDuMois(verse)}`,
    phrase: `Versement prévu début ${nomDuMois(verse)}.`,
  };
}

export interface VirementPourResume extends FaitsDuVirement {
  /** Hors taxes ; `null` : montant en vérification, jamais additionné. */
  htCents: number | null;
}

export interface GroupeDeVersement {
  mois: MoisCivil;
  htCents: number | null;
  /** L'échéance la plus proche du groupe. */
  echeance: Date;
  court: string;
  phrase: string;
  verifiees?: number | undefined;
  dues?: { primes: number; commissions: boolean } | undefined;
}

const cle = (mois: string, court: string, x: Pick<FaitsDuVirement, "verifiees" | "dues">) =>
  `${mois}|${court}|${x.verifiees ? "verifiees" : x.dues ? `dues-${x.dues.commissions}` : ""}`;

/** La clé d'un groupe : le mois de paiement, le moment annoncé et ce qui a rendu la somme due. */
export function cleDuGroupe(f: FaitsDuVirement, maintenant: Date): string {
  return cle(moisDuPaiement(f.paiement), quandVerse(f, maintenant).court, f);
}

/** La clé d'un groupe déjà formé. */
export const cleDe = (g: GroupeDeVersement): string => cle(g.mois, g.court, g);

/** Un groupe par mois de paiement et par date annoncée, du plus ancien au plus récent. */
export function groupesDeVersement(
  virements: readonly VirementPourResume[],
  maintenant: Date,
): GroupeDeVersement[] {
  const groupes = new Map<string, GroupeDeVersement>();
  for (const v of virements) {
    const q = quandVerse(v, maintenant);
    const mois = moisDuPaiement(v.paiement);
    const cle = cleDuGroupe(v, maintenant);
    const connu = groupes.get(cle);
    const g = connu ?? { mois, htCents: 0, echeance: v.echeance, ...q };
    if (v.verifiees) g.verifiees = (connu?.verifiees ?? 0) + v.verifiees;
    else if (v.dues) g.dues = { ...v.dues, primes: (connu?.dues?.primes ?? 0) + v.dues.primes };
    if (v.echeance < g.echeance) g.echeance = v.echeance;
    g.htCents = g.htCents === null || v.htCents === null ? null : g.htCents + v.htCents;
    groupes.set(cle, g);
  }
  return [...groupes.values()].sort(
    (a, b) => a.mois.localeCompare(b.mois) || a.echeance.getTime() - b.echeance.getTime(),
  );
}

/** « Vos clients ont fini de payer en janvier : 1 250,00 € HT. Versement au plus tard le 10 février. » */
export function phraseDuGroupe(g: GroupeDeVersement, montant: (cents: number) => string): string {
  const somme = g.htCents === null ? "montant en vérification" : `${montant(g.htCents)} HT`;
  const quoi = g.verifiees
    ? `${g.verifiees > 1 ? "Primes vérifiées" : "Prime vérifiée"} en`
    : g.dues
      ? `${g.dues.commissions ? "Commissions et primes dues" : g.dues.primes > 1 ? "Primes dues" : "Prime due"} en`
      : "Vos clients ont fini de payer en";
  return `${quoi} ${nomDuMois(g.mois)} : ${somme}. ${g.phrase}`;
}
