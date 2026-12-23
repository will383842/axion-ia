/**
 * Porte qualité : ÉLAGAGE À 90 JOURS (Q16, conception § 10.4).
 *
 * Toute page publiée avec **0 impression après 90 jours** passe en revue : améliorer,
 * fusionner ou noindex. Ce module ne fait QUE signaler : il ne supprime rien, ne
 * désindexe rien, ne redirige rien et ne fusionne rien. Le type `SignalementElagage`
 * ne porte volontairement aucun champ d'action exécutable.
 *
 * `null` n'est pas 0 : une mesure Search Console indisponible est « non évaluée »,
 * jamais « sans impression ». Les pages `legal` et `conversion` sont exclues, comme
 * le détecteur « jamais affichée » du pilotage (PLAN § 4.1), et une page non
 * indexable ne peut pas être jugée sur ses impressions (0 par construction).
 *
 * Module PUR : aucune base, aucun réseau, horloge injectée.
 */

import { jourUtc } from "./suivi-apres-publication";

/** Ancienneté à partir de laquelle une page sans impression passe en revue. */
export const JOURS_AVANT_REVUE_ELAGAGE = 90;

/** Catégories exclues de l'élagage (mêmes exclusions que « jamais affichée »). */
export const CATEGORIES_EXCLUES_ELAGAGE = ["legal", "conversion"] as const;

export type FamilleSignalementElagage = "elagage-90-jours";

export interface PagePublieeElagage {
  readonly id: string;
  readonly url: string;
  readonly titre: string;
  /** Catégorie de la page : `article`, `page-ville`, `legal`, `conversion`… */
  readonly categorie: string;
  /** Date de publication ; `null` = inconnue (non évalué, jamais signalé à tort). */
  readonly publieLe: Date | null;
  /**
   * Impressions au niveau de la page sur les 90 jours. `null` = Search Console n'a
   * rien répondu : « indisponible », jamais « zéro ».
   */
  readonly impressions90j: number | null;
  /** `false` = noindex / hors plan du site : 0 impression par construction, non signalé. */
  readonly indexable?: boolean;
}

/** Signalement pour un humain. Aucun geste automatique n'existe derrière ce type. */
export interface SignalementElagage {
  readonly id: string;
  readonly url: string;
  readonly titre: string;
  readonly typePage: string;
  readonly famille: FamilleSignalementElagage;
  /** Phrase en français simple, lisible par la personne qui décide. */
  readonly motif: string;
}

export interface RapportElagage {
  readonly totalPages: number;
  /** Pages réellement évaluées : assez anciennes et mesure disponible. */
  readonly examinees: number;
  /** Pages non évaluées : date ou mesure indisponible. */
  readonly nonEvaluees: number;
  readonly signalements: ReadonlyArray<SignalementElagage>;
  /** `false` : aucune mesure disponible, « sans impression » n'a pas été calculé. */
  readonly impressionsDisponibles: boolean;
}

const JOUR_MS = 86_400_000;

/** Dates invalides (`new Date("x")`) : non évaluées, jamais un âge négatif ou NaN. */
function dateValide(d: Date | null): d is Date {
  return d instanceof Date && Number.isFinite(d.getTime());
}

/**
 * Ancienneté en jours calendaires UTC. C'est le MÊME critère que
 * `echeancesSuiviDues` : `jourUtc(publieLe) + n jours <= jourUtc(maintenant)`.
 * Un âge exact en millisecondes ferait rater la revue à J+90 quand la mesure
 * tombe tôt le matin alors que la publication a eu lieu l'après-midi.
 */
export function ageEnJours(publieLe: Date, maintenant: Date): number {
  return (jourUtc(maintenant).getTime() - jourUtc(publieLe).getTime()) / JOUR_MS;
}

/** Page hors périmètre de l'élagage (catégorie protégée ou noindex). */
export function pageExclueElagage(page: PagePublieeElagage): boolean {
  return (
    page.indexable === false ||
    (CATEGORIES_EXCLUES_ELAGAGE as ReadonlyArray<string>).includes(page.categorie)
  );
}

/** `true` seulement si la page est assez ancienne, indexable et hors catégories exclues. */
export function revueElagageDue(page: PagePublieeElagage, maintenant: Date): boolean {
  if (pageExclueElagage(page)) return false;
  if (!dateValide(page.publieLe) || !dateValide(maintenant)) return false;
  return ageEnJours(page.publieLe, maintenant) >= JOURS_AVANT_REVUE_ELAGAGE;
}

/** Impressions exploitables : un entier positif ou nul. Tout le reste = indisponible. */
function impressionsLisibles(v: number | null): v is number {
  return typeof v === "number" && Number.isFinite(v) && v >= 0;
}

/**
 * Signale les pages qui ont 0 impression à 90 jours. Aucune autre décision n'est prise :
 * ni noindex, ni fusion, ni suppression — un humain tranche page par page.
 */
export function signalementsElagage(
  pages: ReadonlyArray<PagePublieeElagage>,
  maintenant: Date,
): RapportElagage {
  const signalements: SignalementElagage[] = [];
  let examinees = 0;
  let nonEvaluees = 0;
  let impressionsDisponibles = false;

  for (const page of pages) {
    // Catégorie protégée ou page noindex : hors périmètre, ni signalement ni « non évalué ».
    if (pageExclueElagage(page)) continue;
    if (!revueElagageDue(page, maintenant)) {
      // Une page trop jeune n'est simplement pas due. Une date invalide, elle, est non évaluée.
      if (!dateValide(page.publieLe)) nonEvaluees += 1;
      continue;
    }
    if (!impressionsLisibles(page.impressions90j)) {
      nonEvaluees += 1;
      continue;
    }
    impressionsDisponibles = true;
    examinees += 1;
    if (page.impressions90j !== 0) continue;
    signalements.push({
      id: page.id,
      url: page.url,
      titre: page.titre,
      typePage: page.categorie,
      famille: "elagage-90-jours",
      motif: `Aucune impression en ${JOURS_AVANT_REVUE_ELAGAGE} jours : page à revoir (améliorer, fusionner ou noindex — décision humaine).`,
    });
  }

  signalements.sort((a, b) => a.url.localeCompare(b.url, "fr") || a.id.localeCompare(b.id, "fr"));
  return {
    totalPages: pages.length,
    examinees,
    nonEvaluees,
    signalements,
    impressionsDisponibles,
  };
}
