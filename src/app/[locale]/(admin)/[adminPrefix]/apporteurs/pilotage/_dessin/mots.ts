/** Les mots et les nombres écrits du pilotage, communs aux deux dessins. */
import type { Mesure } from "@/features/apporteurs-reseau/console/pilotage/calculs";
import type { PointCohorte } from "@/features/apporteurs-reseau/console/pilotage/cohortes";
import { euros } from "@/features/apporteurs-reseau/regles";
import { montantSigne } from "@/features/apporteurs-reseau/stats-espace";

export const jourEnClair = (j: string): string =>
  new Date(`${j}T12:00:00Z`)
    .toLocaleDateString("fr-FR", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    })
    .replace(/^1 /, "1er ");

export const moisEnClair = (m: string): string =>
  new Date(`${m}-15T12:00:00Z`).toLocaleDateString("fr-FR", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

/** « de janvier 2027 », « d'août 2026 ». */
export const duMois = (m: string): string => {
  const clair = moisEnClair(m);
  return /^[ao]/.test(clair) ? `d'${clair}` : `de ${clair}`;
};

export const direPoint = (p: PointCohorte): string =>
  p.etat === "a-venir"
    ? "à venir"
    : p.etat === "masque"
      ? "taux masqué"
      : `${p.pourCent} % actifs (${p.actifs})`;

export const montant = (cents: number): string => montantSigne(cents, euros);

export const TROP_PEU = "Trop peu de cas pour conclure";
export const mesuree = (m: Mesure, dire: (n: number) => string): string =>
  m.valeur === null ? TROP_PEU : dire(m.valeur);
