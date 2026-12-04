/**
 * Améliorations par type d'élément enrichi (`richCardType`) — lot 27. Module PUR.
 *
 * Entrée : les résumés enrichis déjà gardés par l'inspection (types, compteurs : jamais d'URL
 * ni de texte libre de Google). Sortie : un agrégat par type, comparé à la semaine précédente,
 * et une alerte quand plus de 10 % des éléments d'un type sont en erreur.
 * Source absente (`null`) = « indisponible », jamais zéro.
 */
import type { ResumeEnrichi } from "./enrichis";

/** Part d'éléments en erreur au-delà de laquelle un type déclenche l'alerte (strictement). */
export const SEUIL_ALERTE_ERREURS = 0.1;

export interface AgregatType {
  readonly type: string;
  readonly pages: number;
  readonly elementsValides: number;
  readonly avertissements: number;
  readonly erreurs: number;
}

export interface LigneAmelioration extends AgregatType {
  /** Éléments en erreur / éléments du type ; `null` si le type n'a aucun élément. */
  readonly partErreurs: number | null;
  /** Évolution des erreurs depuis la semaine précédente ; `null` = pas de semaine précédente. */
  readonly variationErreurs: number | null;
  readonly variationPages: number | null;
  readonly alerte: boolean;
}

export type AmeliorationsEcran =
  "indisponible" | { readonly lignes: LigneAmelioration[]; readonly comparee: boolean };

/** Chemin public inspectable : racine du site, ni `/en` (redirigé), ni `/api`, ni requête. */
export function cheminInspectable(chemin: string): boolean {
  if (!/^\/[^?#\s]*$/.test(chemin)) return false;
  return !/^\/(en|api|_next)(\/|$)/.test(chemin);
}

/**
 * Agrège les résumés par type. Un élément « valide » est un élément sans erreur ; un élément
 * peut porter des avertissements ET être valide. Les compteurs de Google sont par problème,
 * pas par élément : `erreurs` est donc un nombre de problèmes, plafonné aux éléments.
 */
export function agregerParType(
  pages: ReadonlyArray<{ readonly chemin: string; readonly resumes: ReadonlyArray<ResumeEnrichi> }>,
): AgregatType[] {
  const map = new Map<string, { pages: number; el: number; err: number; warn: number }>();
  for (const p of pages) {
    if (!cheminInspectable(p.chemin)) continue;
    for (const r of p.resumes) {
      const a = map.get(r.type) ?? { pages: 0, el: 0, err: 0, warn: 0 };
      a.pages += 1;
      a.el += r.elements;
      a.err += Math.min(r.erreurs, r.elements);
      a.warn += r.avertissements;
      map.set(r.type, a);
    }
  }
  return [...map.entries()]
    .map(([type, a]) => ({
      type,
      pages: a.pages,
      elementsValides: Math.max(a.el - a.err, 0),
      avertissements: a.warn,
      erreurs: a.err,
    }))
    .sort((x, y) => y.erreurs - x.erreurs || x.type.localeCompare(y.type));
}

export function comparerAmeliorations(
  courant: ReadonlyArray<AgregatType>,
  precedent: ReadonlyArray<AgregatType> | null,
): LigneAmelioration[] {
  const avant = precedent ? new Map(precedent.map((a) => [a.type, a])) : null;
  return courant.map((a) => {
    const total = a.elementsValides + a.erreurs;
    const partErreurs = total > 0 ? a.erreurs / total : null;
    const p = avant?.get(a.type);
    return {
      ...a,
      partErreurs,
      variationErreurs: avant ? a.erreurs - (p?.erreurs ?? 0) : null,
      variationPages: avant ? a.pages - (p?.pages ?? 0) : null,
      alerte: partErreurs !== null && partErreurs > SEUIL_ALERTE_ERREURS,
    };
  });
}

export function lireAgregatBrut(v: string | null | undefined): AgregatType[] | null {
  if (!v) return null;
  try {
    const p = JSON.parse(v) as unknown;
    return Array.isArray(p) ? (p as AgregatType[]) : null;
  } catch {
    return null;
  }
}
