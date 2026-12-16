/**
 * Évaluation d'un objectif (fiche G14) : cible, trajectoire, feu, tendance et phrase.
 * Fonctions PURES : aucune lecture. Règle d'or : une valeur absente reste `null` (« indisponible »),
 * elle n'est jamais convertie en zéro ni en vert.
 */
import type { DefinitionObjectif } from "./cibles";

export type FeuObjectif = "ok" | "attention" | "alerte" | "indisponible";
export type TendanceObjectif = "progresse" | "stagne" | "recule" | "inconnue";

export interface MesureObjectif {
  readonly actuelle: number | null;
  /** Valeur il y a 28 jours (même fenêtre, décalée). */
  readonly il28: number | null;
  /** Valeur de départ de la trajectoire (relue à `departLe`). */
  readonly depart: number | null;
}

export interface EvaluationObjectif {
  readonly cible: number | null;
  /** Où l'on devrait être aujourd'hui sur la ligne droite départ → cible ; `null` si inconnu. */
  readonly attendu: number | null;
  readonly feu: FeuObjectif;
  readonly tendance: TendanceObjectif;
}

const jourEnMs = (j: string): number => Date.parse(`${j}T00:00:00.000Z`);

/** Valeur visée, ou `null` si elle dépend d'un départ qu'on n'a pas pu lire. */
export function calculerCible(def: DefinitionObjectif, depart: number | null): number | null {
  const c = def.cible;
  if (c.mode === "absolue") return c.valeur;
  if (depart === null) return null;
  return c.mode === "relative" ? depart * c.facteur : depart + c.delta;
}

/** Valeur attendue un jour donné sur la ligne droite (bornée entre le départ et l'échéance). */
export function valeurAttendue(
  def: DefinitionObjectif,
  depart: number | null,
  cible: number | null,
  jour: string,
): number | null {
  if (cible === null) return null;
  if (depart === null) return null;
  const total = jourEnMs(def.echeanceLe) - jourEnMs(def.departLe);
  if (!(total > 0)) return cible;
  const f = Math.min(1, Math.max(0, (jourEnMs(jour) - jourEnMs(def.departLe)) / total));
  return depart + (cible - depart) * f;
}

export function calculerTendance(
  def: DefinitionObjectif,
  actuelle: number | null,
  il28: number | null,
): TendanceObjectif {
  if (actuelle === null || il28 === null) return "inconnue";
  const signe = def.meilleur === "haut" ? 1 : -1;
  const ecart = (actuelle - il28) * signe;
  const seuil = def.unite === "nombre" ? def.tolerance * Math.abs(il28) : def.tolerance;
  if (ecart < -seuil) return "recule";
  if (ecart > seuil) return "progresse";
  return "stagne";
}

export function evaluerObjectif(
  def: DefinitionObjectif,
  m: MesureObjectif,
  jour: string,
): EvaluationObjectif {
  const cible = calculerCible(def, m.depart);
  const attendu = valeurAttendue(def, m.depart, cible, jour);
  const tendance = calculerTendance(def, m.actuelle, m.il28);
  if (m.actuelle === null) return { cible, attendu, feu: "indisponible", tendance };
  // Rouge : ça recule, quoi qu'il en soit de la ligne.
  if (tendance === "recule") return { cible, attendu, feu: "alerte", tendance };
  if (cible === null) return { cible, attendu, feu: "indisponible", tendance };
  const signe = def.meilleur === "haut" ? 1 : -1;
  // Sans départ lisible, pas de trajectoire : on compare à la cible elle-même (prudent : orange
  // tant qu'elle n'est pas atteinte).
  const reference = attendu ?? cible;
  const feu: FeuObjectif = (m.actuelle - reference) * signe >= 0 ? "ok" : "attention";
  return { cible, attendu, feu, tendance };
}

export function formaterValeur(def: Pick<DefinitionObjectif, "unite">, v: number | null): string {
  if (v === null) return "indisponible";
  if (def.unite === "pourcent") {
    return `${v.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %`;
  }
  if (def.unite === "position") {
    return v.toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  }
  return Math.round(v).toLocaleString("fr-FR");
}

/** « Ça progresse / ça stagne / ça recule », avec le chiffre qui le montre. */
export function phraseTendance(
  def: DefinitionObjectif,
  tendance: TendanceObjectif,
  actuelle: number | null,
  il28: number | null,
): string {
  if (tendance === "inconnue" || actuelle === null || il28 === null) {
    return "Tendance indisponible : pas de valeur lisible pour comparer à il y a 28 jours.";
  }
  const de = formaterValeur(def, il28);
  const a = formaterValeur(def, actuelle);
  if (tendance === "progresse") return `Ça progresse : de ${de} à ${a} en 28 jours.`;
  if (tendance === "recule") return `Ça recule : de ${de} à ${a} en 28 jours.`;
  return `Ça stagne : ${a} aujourd'hui, ${de} il y a 28 jours.`;
}

/** Libellé court du feu (le mot lu par les lecteurs d'écran). */
export const MOT_FEU: Readonly<Record<FeuObjectif, string>> = {
  ok: "Sur la trajectoire",
  attention: "Progresse trop lentement",
  alerte: "Recule",
  indisponible: "Indisponible",
};
