/**
 * Groupes de départ (module pur) : les apporteurs d'un même mois de contrat signé par Axion-IA.com (heure de
 * Paris), et la part d'entre eux actifs 1, 3, 6 et 12 mois plus tard. Aucun nom n'entre ni ne sort d'ici.
 * « Actif » : le calcul de `calculerActivite`, jamais un autre. Sous `SEUIL_CONCLURE` personnes, ni le taux
 * ni le nombre d'actifs (qui le donnerait) ne sont rendus.
 */
import { SEUIL_CONCLURE } from "@/features/admin-tunnels/apporteurs-entonnoir";

import { calculerActivite } from "./calculs";
import { lirePeriodePilotage } from "./periode";
import type { Vente } from "./ventes";

export const RANGS_COHORTE = [1, 3, 6, 12] as const;

export type PointCohorte = { rang: number } & (
  { etat: "a-venir" } | { etat: "masque" } | { etat: "mesure"; actifs: number; pourCent: number }
);

export interface Cohorte {
  /** « 2027-01 », mois de Paris. */
  mois: string;
  effectif: number;
  points: PointCohorte[];
}

const moisDeParis = (d: Date): string =>
  d.toLocaleDateString("fr-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit" });

/** La période « mois civil » située `rang` mois après `mois`. */
function periodeDuRang(mois: string, rang: number, maintenant: Date) {
  const [a, m] = mois.split("-").map(Number) as [number, number];
  const jour = (j: number, decalage: number) =>
    new Date(Date.UTC(a, m - 1 + rang + decalage, j)).toISOString().slice(0, 10);
  return lirePeriodePilotage({ periode: "libre", du: jour(1, 0), au: jour(0, 1) }, maintenant);
}

export function calculerCohortes(
  e: { signatures: ReadonlyMap<string, Date>; ventes: readonly Vente[] },
  maintenant: Date,
): Cohorte[] {
  const groupes = new Map<string, Set<string>>();
  for (const [id, signe] of e.signatures) {
    const mois = moisDeParis(signe);
    let g = groupes.get(mois);
    if (!g) groupes.set(mois, (g = new Set()));
    g.add(id);
  }
  return [...groupes]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([mois, membres]) => {
      const ventes = e.ventes.filter((v) => membres.has(v.apporteurId));
      const points = RANGS_COHORTE.map((rang): PointCohorte => {
        const periode = periodeDuRang(mois, rang, maintenant);
        // Un mois pas encore terminé ne se mesure pas.
        if (periode.fin > maintenant) return { rang, etat: "a-venir" };
        if (membres.size < SEUIL_CONCLURE) return { rang, etat: "masque" };
        const { actifs } = calculerActivite(
          { ventes, commissions: [], signatures: e.signatures },
          periode,
        );
        return {
          rang,
          etat: "mesure",
          actifs,
          pourCent: Math.round((actifs / membres.size) * 100),
        };
      });
      return { mois, effectif: membres.size, points };
    });
}
