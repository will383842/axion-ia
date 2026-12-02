/**
 * G9-4 — logique pure du hub `/galerie` (sans accès base, sans JS client).
 *
 * - `buildQueryString` : clés connues seulement, ordre fixe. Jamais utm_*,
 *   fbclid, gclid : la canonique du hub reste propre.
 * - validation des filtres : un module inconnu est un 404 ; les autres
 *   valeurs sont des colonnes libres en base (ville, région…), leur existence
 *   est donc contrôlée sur la base par la page, jamais sur une liste figée.
 * - textes (titre, description, H1, introduction) propres à chaque vue.
 */

import { type Module, getModuleLabel, isValidModule } from "@/server/image-bank/taxonomy";

export type Filters = {
  module?: string;
  subModule?: string;
  targetCity?: string;
  targetRegion?: string;
  targetSize?: string;
  targetPersona?: string;
  targetSector?: string;
  targetTechno?: string;
  page?: string;
};

/** Filtres de contenu, dans l'ordre fixe de la query string (page en dernier). */
export const FILTER_KEYS = [
  "module",
  "subModule",
  "targetCity",
  "targetRegion",
  "targetSize",
  "targetPersona",
  "targetSector",
  "targetTechno",
] as const;

export type FilterKey = (typeof FILTER_KEYS)[number];

/**
 * `page` est optionnel : sans lui, la query ne porte que les filtres (alternate
 * EN). Avec lui, la page 1 est omise (hub nu) et les suivantes portent `page=N`.
 */
export function buildQueryString(filters: Filters, page?: number): string {
  const params = new URLSearchParams();
  for (const key of FILTER_KEYS) {
    const value = filters[key];
    if (typeof value === "string" && value !== "") params.set(key, value);
  }
  if (page !== undefined && page > 1) params.set("page", String(page));
  const str = params.toString();
  return str ? `?${str}` : "";
}

/** Entier canonique ≥ 1 (`/^[1-9]\d*$/`) ; absence = page 1 ; sinon `null`. */
export function parsePageNumber(raw: string | undefined): number | null {
  if (raw === undefined) return 1;
  if (!/^[1-9]\d*$/.test(raw)) return null;
  return Number(raw);
}

const VALEUR_LIBRE = /^[a-z0-9][a-z0-9-]{0,79}$/;

/** Module inconnu ou valeur de filtre mal formée → la page répond 404. */
export function hasUnknownFilter(filters: Filters): boolean {
  if (filters.module !== undefined && !isValidModule(filters.module)) return true;
  for (const key of FILTER_KEYS) {
    if (key === "module") continue;
    const value = filters[key];
    if (value !== undefined && !VALEUR_LIBRE.test(value)) return true;
  }
  return false;
}

/** Filtres libres (hors module) présents : leur existence se lit en base. */
export function activeFreeFilters(
  filters: Filters,
): Array<{ key: Exclude<FilterKey, "module">; value: string }> {
  const out: Array<{ key: Exclude<FilterKey, "module">; value: string }> = [];
  for (const key of FILTER_KEYS) {
    if (key === "module") continue;
    const value = filters[key];
    if (value) out.push({ key, value });
  }
  return out;
}

/** Vue de départ : hub nu, première page. */
export function isBareHub(filters: Filters, pageNum: number): boolean {
  return pageNum === 1 && !FILTER_KEYS.some((k) => Boolean(filters[k]));
}

export function capitalizeCity(slug: string): string {
  return slug
    .split("-")
    .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
    .join(" ");
}

function viewLabel(filters: Filters, locale: "fr" | "en"): string | null {
  if (!filters.module || !isValidModule(filters.module)) return null;
  const label = getModuleLabel(filters.module as Module, locale);
  if (filters.targetCity) {
    return locale === "fr"
      ? `${label} à ${capitalizeCity(filters.targetCity)}`
      : `${label} in ${capitalizeCity(filters.targetCity)}`;
  }
  return label;
}

function pageSuffix(pageNum: number, locale: "fr" | "en"): string {
  if (pageNum <= 1) return "";
  return locale === "fr" ? ` — page ${pageNum}` : ` — page ${pageNum}`;
}

/** Titre complet (à passer en `title: { absolute }`) : UNE seule « Axion-IA ». */
export function buildHubTitle(filters: Filters, pageNum: number, locale: "fr" | "en"): string {
  const label = viewLabel(filters, locale);
  const suffix = pageSuffix(pageNum, locale);
  if (label) {
    return locale === "fr"
      ? `${label} : banque d'images libres CC BY${suffix} · Axion-IA`
      : `${label}: free CC BY image bank${suffix} · Axion-IA`;
  }
  return locale === "fr"
    ? `Banque d'images libres CC BY : IA en entreprise${suffix} · Axion-IA`
    : `Free CC BY image bank: AI in business${suffix} · Axion-IA`;
}

export function buildHubDescription(
  filters: Filters,
  pageNum: number,
  locale: "fr" | "en",
): string {
  const label = viewLabel(filters, locale);
  const suffix = pageSuffix(pageNum, locale);
  if (label) {
    return locale === "fr"
      ? `Visuels « ${label} » de la banque d'images Axion-IA${suffix}. Libres de droits sous licence CC BY 4.0, à créditer lors de la réutilisation.`
      : `"${label}" visuals from the Axion-IA image bank${suffix}. Free under the CC BY 4.0 license, credit required when reused.`;
  }
  return locale === "fr"
    ? `Banque d'images Axion-IA sur l'IA en entreprise : audits, implémentations, interventions et formations${suffix}. Toutes sous licence CC BY 4.0.`
    : `Axion-IA image bank on AI in business: audits, implementations, interventions and training${suffix}. All under the CC BY 4.0 license.`;
}

export function buildHubH1(filters: Filters, pageNum: number, locale: "fr" | "en"): string {
  const label = viewLabel(filters, locale);
  const suffix = pageSuffix(pageNum, locale);
  if (label) {
    return locale === "fr"
      ? `${label} : banque d'images Axion-IA${suffix}`
      : `${label}: Axion-IA image bank${suffix}`;
  }
  return locale === "fr" ? `Banque d'images Axion-IA${suffix}` : `Axion-IA Image Bank${suffix}`;
}

/** Introduction (80 à 120 mots), affichée sur la page 1 sans filtre seulement. */
export const HUB_INTRO_FR =
  "Cette banque réunit les visuels créés par Williams Jullin, fondateur d'Axion IA SAS, start-up française qui accompagne avec ses collaborateurs les TPE et PME qui découvrent l'IA. Chaque image est diffusée sous licence CC BY 4.0 : vous pouvez la télécharger, la partager, l'adapter et la réutiliser, y compris dans un cadre professionnel, à condition de créditer l'auteur. Pour créditer, indiquez « Williams Jullin, Axion IA SAS, CC BY 4.0 » et ajoutez un lien vers axion-ia.com. Parcourez les catégories ci-dessous pour trouver le visuel adapté à votre présentation, votre article ou votre site.";
