/**
 * La date de versement PROMISE par le règlement d'une prime (lot 4-F1 ; 5-C4 et 5-E3 la réutilisent).
 * Pur. Un texte non reconnu rend `null` : on lit alors le règlement, jamais une date inventée.
 */
import { ajouterJours } from "@/lib/jours-ouvres";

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

export interface PreuvePayee {
  journees: number;
  jourFacture?: string;
  payeeIntegralementLe: string | null;
  /** Jour de remise du dernier rapport de ces Journées, écrit sur la prime à la validation. */
  rapportRemisLe?: string;
}

const aPlat = (t: string): string => t.replace(/’/g, "'").replace(/\s+/g, " ").toLowerCase();

/** Le jour où les Journées PAYÉES en entier atteignent le seuil, dans l'ordre des paiements. */
export function jourSeuilPaye(preuves: readonly PreuvePayee[], seuil: number): string | null {
  const payees = preuves
    .filter((p): p is PreuvePayee & { payeeIntegralementLe: string } => !!p.payeeIntegralementLe)
    .sort((a, b) => a.payeeIntegralementLe.localeCompare(b.payeeIntegralementLe));
  let n = 0;
  for (const p of payees) {
    n += p.journees;
    if (n >= seuil) return p.payeeIntegralementLe.slice(0, 10);
  }
  return null;
}

/** Le jour de facture de la Journée qui fait atteindre le seuil, dans l'ordre des factures. */
export function jourSeuilFacture(preuves: readonly PreuvePayee[], seuil: number): string | null {
  const facturees = preuves
    .filter((p): p is PreuvePayee & { jourFacture: string } => !!p.jourFacture)
    .sort((a, b) => a.jourFacture.localeCompare(b.jourFacture));
  let n = 0;
  for (const p of facturees) {
    n += p.journees;
    if (n >= seuil) return p.jourFacture.slice(0, 10);
  }
  return null;
}

/** Le dernier rapport NÉCESSAIRE au seuil : ceux des premières Journées datées, dans l'ordre des factures. */
function dernierRapportDesPreuves(preuves: readonly PreuvePayee[], seuil: number): string | null {
  const datees = preuves
    .filter((p): p is PreuvePayee & { rapportRemisLe: string } => !!p.rapportRemisLe)
    .sort((a, b) => (a.jourFacture ?? "").localeCompare(b.jourFacture ?? ""));
  let n = 0;
  let dernier: string | null = null;
  for (const p of datees) {
    if (dernier === null || p.rapportRemisLe > dernier) dernier = p.rapportRemisLe;
    n += p.journees;
    if (n >= seuil) break;
  }
  return dernier;
}

/**
 * Deux rédactions reconnues :
 *  - « N jours après le paiement intégral (ou en entier) de la … Journée » : jour du seuil payé + N ;
 *  - « versé au plus tard le J mois AAAA », suivi ou non de « ou N jours après la remise du dernier rapport … » : la
 *    plus tardive des deux.
 *    Rapport inconnu : la date écrite seule (jamais plus tard que la promesse).
 */
export function datePromisePrime(e: {
  reglement: string;
  seuil: number;
  preuves: readonly PreuvePayee[];
  dernierRapportLe?: string | null;
}): string | null {
  const t = aPlat(e.reglement);
  const apresPaiement =
    /(\d{1,3}) jours après le paiement (?:intégral|en entier) de la (?:[\p{L}\d-]+ )?journée/u.exec(
      t,
    );
  if (apresPaiement) {
    const jour = jourSeuilPaye(e.preuves, e.seuil);
    return jour ? ajouterJours(jour, Number(apresPaiement[1])) : null;
  }
  const fixe =
    /versée? au plus tard le (\d{1,2})(?:er)? (\p{L}+) (\d{4})(?:, ou (\d{1,3}) jours après la remise du dernier rapport)?/u.exec(
      t,
    );
  if (!fixe) return null;
  const mois = MOIS.indexOf(fixe[2]!) + 1;
  if (mois === 0) return null;
  const ecrite = `${fixe[3]}-${String(mois).padStart(2, "0")}-${fixe[1]!.padStart(2, "0")}`;
  const rapport = e.dernierRapportLe ?? dernierRapportDesPreuves(e.preuves, e.seuil);
  const apresRapport = rapport && fixe[4] ? ajouterJours(rapport, Number(fixe[4])) : null;
  return apresRapport && apresRapport > ecrite ? apresRapport : ecrite;
}
