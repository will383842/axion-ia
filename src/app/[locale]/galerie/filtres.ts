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

import { MENTION_LOGO_DROITS_RESERVES, THEMES } from "@/content/galerie/classement";
import { estRegionConnue } from "@/lib/galerie/villes-par-region";

import {
  type ContenuHub,
  HUB_GENERAL_FR,
  HUB_PAR_MODULE_FR,
  LIBELLES_PUBLICS_FR,
} from "./hub-contenu";
import { HUB_PAR_THEME_FR, contenuRegion } from "./hub-contenu-vues";

export type Filters = {
  module?: string;
  subModule?: string;
  targetCity?: string;
  targetRegion?: string;
  targetSize?: string;
  targetPersona?: string;
  targetSector?: string;
  targetTechno?: string;
  /** Tâche de la mise en place sur mesure (liste fermée de `classement.ts`). */
  theme?: string;
  /** Région des villes (liste fermée de `villes-par-region.ts`). */
  region?: string;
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
  "theme",
  "region",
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

/** Les tâches de la mise en place sur mesure (valeurs de `theme`). */
export const THEMES_DE_LA_MISE_EN_PLACE: ReadonlyArray<string> = THEMES.flatMap((t) =>
  t.module === "implementations" && t.theme ? [t.theme] : [],
);

/**
 * Module inconnu, valeur mal formée, `theme` ou `region` hors de leur liste fermée (ou posé sur
 * une rubrique qui n'est pas la leur) → la page répond 404.
 */
export function hasUnknownFilter(filters: Filters): boolean {
  if (filters.module !== undefined && !isValidModule(filters.module)) return true;
  for (const key of FILTER_KEYS) {
    if (key === "module") continue;
    const value = filters[key];
    if (value !== undefined && !VALEUR_LIBRE.test(value)) return true;
  }
  if (filters.theme !== undefined) {
    if (filters.module !== "implementations") return true;
    if (!THEMES_DE_LA_MISE_EN_PLACE.includes(filters.theme)) return true;
  }
  if (filters.region !== undefined) {
    if (filters.module !== "ville") return true;
    if (!estRegionConnue(filters.region)) return true;
  }
  return false;
}

/** Filtres libres (hors module) présents : leur existence se lit en base. */
export function activeFreeFilters(
  filters: Filters,
): Array<{ key: Exclude<FilterKey, "module" | "theme" | "region">; value: string }> {
  const out: Array<{ key: Exclude<FilterKey, "module" | "theme" | "region">; value: string }> = [];
  for (const key of FILTER_KEYS) {
    if (key === "module" || key === "theme" || key === "region") continue;
    const value = filters[key];
    if (value) out.push({ key, value });
  }
  return out;
}

/**
 * Vue indexable : le hub nu, `module`, `module+theme` et `module=ville+region`. TOUTES les autres
 * combinaisons (`targetSize`, `targetPersona`, `targetTechno`, `subModule`, `targetCity` seul…)
 * restent servies, pour ne casser aucun lien, mais passent en `noindex,follow` : elles n'ont pas
 * de texte propre.
 */
export function vueIndexable(filters: Filters): boolean {
  const actifs = FILTER_KEYS.filter((k) => Boolean(filters[k]));
  if (actifs.length === 0) return true;
  const cles = actifs.join("+");
  return cles === "module" || cles === "module+theme" || cles === "module+region";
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

/** Libellé affiché au public : mots de dirigeant en français. */
export function libellePublic(module: Module, locale: "fr" | "en"): string {
  return locale === "fr" ? LIBELLES_PUBLICS_FR[module] : getModuleLabel(module, locale);
}

function viewLabel(filters: Filters, locale: "fr" | "en"): string | null {
  if (!filters.module || !isValidModule(filters.module)) return null;
  const label = libellePublic(filters.module as Module, locale);
  if (filters.targetCity) {
    return locale === "fr"
      ? `${label} à ${capitalizeCity(filters.targetCity)}`
      : `${label} in ${capitalizeCity(filters.targetCity)}`;
  }
  return label;
}

/** Vrai dès qu'un filtre autre que la rubrique, le thème ou la région est actif. */
function aUnFiltreFin(filters: Filters): boolean {
  return FILTER_KEYS.some(
    (k) => k !== "module" && k !== "theme" && k !== "region" && Boolean(filters[k]),
  );
}

/**
 * Textes d'une vue FR : hub général ou rubrique. `null` pour un module croisé
 * avec un filtre fin (ville, région…), qui garde un titre construit.
 */
function textesDeVue(filters: Filters): ContenuHub | null {
  if (!filters.module || !isValidModule(filters.module)) return HUB_GENERAL_FR;
  if (aUnFiltreFin(filters)) return null;
  if (filters.theme) return HUB_PAR_THEME_FR[filters.theme] ?? null;
  if (filters.region) return contenuRegion(filters.region);
  return HUB_PAR_MODULE_FR[filters.module as Module];
}

/**
 * Introduction, offres et FAQ : page 1 FR du hub nu ou d'une rubrique, jamais
 * sur une page suivante ni une vue filtrée (pas de texte répété d'URL en URL).
 */
export function contenuEditorial(
  filters: Filters,
  pageNum: number,
  locale: "fr" | "en",
): ContenuHub | null {
  if (locale !== "fr" || pageNum !== 1 || aUnFiltreFin(filters)) return null;
  return textesDeVue(filters);
}

function pageSuffix(pageNum: number): string {
  return pageNum <= 1 ? "" : ` — page ${pageNum}`;
}

/** Titre complet (à passer en `title: { absolute }`) : UNE seule « Axion-IA.com ». */
export function buildHubTitle(filters: Filters, pageNum: number, locale: "fr" | "en"): string {
  const label = viewLabel(filters, locale);
  const suffix = pageSuffix(pageNum);
  if (locale === "fr") {
    const titre =
      textesDeVue(filters)?.titre ??
      (filters.module === "logo"
        ? `${label} : tous droits réservés`
        : `${label} : images CC BY 4.0, sauf images réservées`);
    return `${titre}${suffix} · Axion-IA.com`;
  }
  return label
    ? `${label}: free CC BY image bank${suffix} · Axion-IA.com`
    : `Free CC BY image bank: AI in business${suffix} · Axion-IA.com`;
}

export function buildHubDescription(
  filters: Filters,
  pageNum: number,
  locale: "fr" | "en",
): string {
  const label = viewLabel(filters, locale);
  const suffix = pageSuffix(pageNum);
  if (locale === "fr") {
    const textes = textesDeVue(filters);
    if (textes) return `${textes.meta}${suffix}`;
    return `Visuels « ${label} » de la banque d'images Axion-IA.com${suffix}. ${filters.module === "logo" ? MENTION_LOGO_DROITS_RESERVES : "Sous CC BY 4.0 hors logos et images réservées ; les images faites par IA n’annoncent aucune licence."}`;
  }
  return label
    ? `"${label}" visuals from the Axion-IA.com image bank${suffix}. Free under the CC BY 4.0 license (except logos, reserved-rights and AI-made images), credit required when reused.`
    : `Axion-IA.com image bank on AI in business: audits, implementations, interventions and training${suffix}. Under the CC BY 4.0 license, except logos, reserved-rights and AI-made images.`;
}

export function buildHubH1(filters: Filters, pageNum: number, locale: "fr" | "en"): string {
  const label = viewLabel(filters, locale);
  const suffix = pageSuffix(pageNum);
  if (locale === "fr") {
    return `${textesDeVue(filters)?.h1 ?? `${label} : banque d'images Axion-IA.com`}${suffix}`;
  }
  return label ? `${label}: Axion-IA.com image bank${suffix}` : `Axion-IA.com Image Bank${suffix}`;
}
