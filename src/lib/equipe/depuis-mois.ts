/**
 * Mois d'arrivée d'une personne du réseau : mois et année de la CONTRESIGNATURE de son contrat
 * d'apporteur par Axion-IA.com (`ApporteurReseau.signeParSocieteAt`). Jamais le jour. Sans
 * contresignature : `null`, rien n'est affiché ni inventé.
 */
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
] as const;

export interface MoisArrivee {
  /** « AAAA-MM » (ISO 8601, valeur de `startDate` dans le JSON-LD). */
  readonly iso: string;
  /** « décembre 2026 ». */
  readonly libelle: string;
  readonly annee: number;
}

/** Mois et année à Paris (une contresignature à 00 h 30 le 1er n'est pas le mois d'avant). */
export function moisArrivee(date: Date | null | undefined): MoisArrivee | null {
  if (!date || Number.isNaN(date.getTime())) return null;
  const parties = new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "numeric",
  }).formatToParts(date);
  const annee = Number(parties.find((p) => p.type === "year")?.value);
  const mois = Number(parties.find((p) => p.type === "month")?.value);
  if (!Number.isInteger(annee) || !Number.isInteger(mois) || mois < 1 || mois > 12) return null;
  return {
    iso: `${annee}-${String(mois).padStart(2, "0")}`,
    libelle: `${MOIS[mois - 1]} ${annee}`,
    annee,
  };
}

/** « Apporteur d'affaires » / « Apporteuse d'affaires » ; accord neutre : « Apporteur d'affaires ». */
export function roleApporteur(accord: "f" | "m" | "n"): string {
  return accord === "f" ? "Apporteuse d'affaires" : "Apporteur d'affaires";
}
