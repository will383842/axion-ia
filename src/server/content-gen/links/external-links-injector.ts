/**
 * External Links Injector — Couche d'adaptation generators ↔ external-links DB.
 *
 * Encapsule la sélection contextuelle pour les 7 generators :
 *  - Mapping templateVariant → vertical
 *  - Mapping anchor* → cityId / regionSlug
 *  - Section markdown formatée pour le userPrompt
 *
 * Sprint External Links Database 2026-05-22.
 */

import type { GeneratorBaseInput } from "../generators/types";
import { selectExternalLinks } from "@/data/external-links/helpers";
import { sujetPorteSurFormation } from "@/data/external-links/hors-sujet-formation";
import type { ExternalLink, ExternalLinkAuthority } from "@/data/external-links/types";

/**
 * Mappe templateVariant Axion-IA → slug vertical du catalogue.
 */
function mapTemplateVariantToVertical(templateVariant?: string): string | undefined {
  if (!templateVariant) return undefined;
  const v = templateVariant.toLowerCase();
  if (v.includes("audit")) return "audits";
  if (v.includes("formation") || v.includes("intervention")) return "interventions_formations";
  if (v.includes("un-a-un") || v.includes("un_a_un") || v.includes("1to1") || v.includes("1-to-1"))
    return "un_a_un";
  if (v.includes("implement")) return "implementations";
  if (v.includes("site") || v.includes("web")) return "sites_web_augmentes";
  return undefined;
}

/**
 * Sujet de l'article pour classer les sources : mot-clé principal, titre de la
 * dépêche RSS le cas échéant, puis mots-clés secondaires. Vide si l'entrée n'en
 * porte aucun (le catalogue retombe alors sur son classement habituel).
 */
function sujetDepuisEntree(input: GeneratorBaseInput): string {
  return [input.primaryKeyword, input.rssItemTitle, ...(input.secondaryKeywords ?? [])]
    .filter((p): p is string => typeof p === "string" && p.trim().length > 0)
    .join(" ");
}

/** Année d'une source : celle de sa publication, à défaut celle de sa dernière vérification. */
export function anneeDeLaSource(l: ExternalLink): number | null {
  if (typeof l.publishedYear === "number") return l.publishedYear;
  const m = /^(\d{4})/.exec(l.verifiedAt ?? "");
  return m ? Number(m[1]) : null;
}

/**
 * Section de prompt des sources à citer, AVEC l'année de chaque source : le modèle écrit
 * « valeur + année + source nommée + lien » dans la même phrase (GEO-B).
 */
export function sectionSourcesAvecAnnee(links: ReadonlyArray<ExternalLink>): string {
  if (links.length === 0) return "";
  const lignes = links.map((l) => {
    const annee = anneeDeLaSource(l);
    return `- **${l.title}** (${l.organization}${annee ? `, ${annee}` : ""}) — ${l.url}`;
  });
  return [
    "",
    "## SOURCES D'AUTORITÉ À CITER (≥ 2 dans l'article)",
    "",
    "Utiliser ces URLs EXACTES dans la prose comme sources d'autorité.",
    "Ancres descriptives (jamais « cliquez ici »). NE PAS INVENTER d'autres URLs.",
    "Un chiffre tiré d'une source s'écrit dans la même phrase avec sa valeur, l'année de la source, son nom et son lien.",
    "",
    ...lignes,
    "",
  ].join("\n");
}

export interface InjectExternalLinksOpts {
  readonly count?: number;
  readonly minAuthority?: ExternalLinkAuthority;
  /** IDs déjà utilisés dans la session (cross-article diversification). */
  readonly excludeIds?: ReadonlyArray<string>;
  /** Topic override (sinon dérivé du templateVariant). */
  readonly topic?: string;
}

export interface InjectedExternalLinks {
  readonly links: ReadonlyArray<ExternalLink>;
  readonly markdownSection: string;
  readonly ids: ReadonlyArray<string>;
}

/**
 * Sélectionne ≥ N liens externes pertinents pour un article + retourne la
 * section markdown à injecter dans le userPrompt.
 *
 * Si zéro lien sélectionné (cas exceptionnel : catalogue vide ou filtre trop
 * strict), retourne markdown vide → le generator continue sans section.
 */
export function injectExternalLinks(
  input: GeneratorBaseInput,
  opts: InjectExternalLinksOpts = {},
): InjectedExternalLinks {
  const vertical = mapTemplateVariantToVertical(input.templateVariant);
  const subject = sujetDepuisEntree(input);
  const links = selectExternalLinks({
    count: opts.count ?? 4,
    minAuthority: opts.minAuthority ?? 4,
    ...(vertical ? { vertical } : {}),
    ...(input.anchorVilleSlug ? { cityId: input.anchorVilleSlug } : {}),
    ...(input.anchorRegionSlug ? { regionSlug: input.anchorRegionSlug } : {}),
    ...(opts.topic ? { topic: opts.topic } : {}),
    // Sources choisies selon le sujet (audit 24/10/2026), pas seulement la verticale.
    ...(subject ? { subject } : {}),
    ...(opts.excludeIds ? { excludeIds: opts.excludeIds } : {}),
    language: "fr",
    rotationMode: "round_robin",
    ...(sujetPorteSurFormation(subject) ? { autoriserFinancementFormation: true } : {}),
  });

  return {
    links,
    markdownSection: sectionSourcesAvecAnnee(links),
    ids: links.map((l) => l.id),
  };
}
