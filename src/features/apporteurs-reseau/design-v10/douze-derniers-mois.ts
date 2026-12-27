/**
 * Console V10, fiche apporteur : les douze derniers mois de commissions versées (module pur).
 * Agrégation en lecture pour la courbe seulement : les totaux « Versé » / « À verser » viennent du
 * serveur (`totauxCommissions`), jamais d'ici.
 * Même règle que « Versé » : les reprises déduites se retirent du mois où elles sont soldées.
 */
import { repriseDeduite } from "../totaux-commissions";

export interface MoisCourbe {
  /** « 2026-12 », mois de Paris. */
  cle: string;
  /** « déc. » */
  libelle: string;
  /** Versé ce mois-là, reprises déduites, en centimes (peut être négatif) ; `null` = avant l'arrivée de la personne. */
  cents: number | null;
}

interface CommissionLue {
  statut: string;
  montantCents: number | null;
  verseeAt: Date | null;
  activite: string;
  releveMois: string | null;
}

const cleMois = (d: Date): string =>
  d.toLocaleDateString("fr-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit" });

/** Les douze derniers mois (le dernier est le mois courant), commissions versées sommées par mois. */
export function douzeDerniersMois(
  commissions: ReadonlyArray<CommissionLue>,
  arriveeAt: Date | null,
  maintenant: Date,
): MoisCourbe[] {
  const [a, m] = cleMois(maintenant).split("-").map(Number) as [number, number];
  const arrivee = arriveeAt ? cleMois(arriveeAt) : null;
  const somme = new Map<string, number>();
  for (const c of commissions) {
    if (!c.verseeAt || c.montantCents === null) continue;
    const reprise = repriseDeduite(c);
    if (c.statut !== "versee" && !reprise) continue;
    const k = cleMois(c.verseeAt);
    somme.set(k, (somme.get(k) ?? 0) + (reprise ? -Math.abs(c.montantCents) : c.montantCents));
  }
  const mois: MoisCourbe[] = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(Date.UTC(a, m - 1 - i, 15));
    const cle = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    mois.push({
      cle,
      libelle: d.toLocaleDateString("fr-FR", { month: "short", timeZone: "UTC" }),
      cents: arrivee !== null && cle < arrivee ? null : (somme.get(cle) ?? 0),
    });
  }
  return mois;
}
