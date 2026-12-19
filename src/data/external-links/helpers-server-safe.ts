/**
 * EXTERNAL LINKS — Helpers pure (sans server-only / sans prisma).
 *
 * Cette version est utilisable dans les tests Vitest et dans les
 * environnements de build (stub.invalid) sans déclencher le verrou
 * `server-only` du sélecteur principal.
 *
 * Pour la sélection runtime en server actions / workers : utiliser `helpers.ts`.
 */

import type { ExternalLink, ExternalLinkAuthority, SelectExternalLinksOptions } from "./types";
import { isCompetitorDomain } from "./types";
import { bonusSujet, departageStable, jetonsSujet, malusGeo } from "./pertinence-sujet";
import { ALL_EXTERNAL_LINKS } from "./master";
import { estLienFinancementFormation } from "./hors-sujet-formation";

function passesHardFilters(
  link: ExternalLink,
  minAuthority: ExternalLinkAuthority,
  language: "fr" | "en",
  autoriserFinancementFormation = false,
): boolean {
  return (
    (link.status === "active" || link.status === "redirect_acceptable") &&
    !link.isCompetitor &&
    !link.paywall &&
    link.indexable &&
    link.isHttps &&
    link.language === language &&
    link.authority >= minAuthority &&
    (autoriserFinancementFormation || !estLienFinancementFormation(link))
  );
}

export function selectExternalLinksPure(
  pool: ReadonlyArray<ExternalLink>,
  opts: SelectExternalLinksOptions,
): ExternalLink[] {
  const {
    vertical,
    cityId,
    regionSlug,
    topic,
    subject,
    minAuthority = 3,
    count = 3,
    excludeIds = [],
    language = "fr",
    rotationMode = "round_robin",
    maxRecentUsageHours = 24,
    autoriserFinancementFormation = false,
  } = opts;

  let candidates = pool.filter(
    (link) =>
      passesHardFilters(link, minAuthority, language, autoriserFinancementFormation) &&
      !excludeIds.includes(link.id),
  );

  if (vertical) {
    candidates = candidates.filter(
      (link) => link.verticales.includes(vertical) || link.verticales.length === 0,
    );
  }
  if (topic) {
    candidates = candidates.filter((link) => link.topics.includes(topic));
  }

  const cutoffMs = Date.now() - maxRecentUsageHours * 3_600 * 1_000;
  const rotated = candidates.filter((link) => {
    if (!link.lastUsedAt) return true;
    return new Date(link.lastUsedAt).getTime() < cutoffMs;
  });

  const filtered = rotated.length >= count * 2 ? rotated : candidates;

  const jetonsSujetArticle = jetonsSujet(subject);

  const scored = filtered.map((link) => {
    let score = 0;

    if (rotationMode === "random") {
      score = Math.random() * 100;
    } else if (rotationMode === "weighted_authority") {
      score = link.authority * 20;
      if (cityId && link.cityIds?.includes(cityId)) score += 100;
      if (regionSlug && link.regionSlug === regionSlug) score += 60;
    } else {
      score = link.authority * 10;
      if (cityId && link.cityIds?.includes(cityId)) score += 50;
      if (regionSlug && link.regionSlug === regionSlug) score += 30;
      if (link.scope === "national") score += 10;
      if (link.scope === "international") score += 5;
      if (link.hasSchemaOrg) score += 8;
      score += Math.max(0, 100 - link.usageCount * 2);

      // Pertinence de sujet (audit 24/10/2026) : le catalogue ignorait le sujet de
      // l'article. Bonus par mot commun, malus des sources locales/régionales hors
      // contexte, et départage stable par sujet (aucun effet sans `subject`).
      score -= malusGeo(link, cityId, regionSlug);
      if (jetonsSujetArticle.size > 0 && subject) {
        score += bonusSujet(link, jetonsSujetArticle) + departageStable(subject, link.id);
      }
    }

    return { link, score };
  });

  scored.sort((a, b) => b.score - a.score);

  const selected: ExternalLink[] = [];
  const usedOrgs = new Set<string>();
  for (const { link } of scored) {
    if (usedOrgs.has(link.organization)) continue;
    selected.push(link);
    usedOrgs.add(link.organization);
    if (selected.length >= count) break;
  }

  return selected;
}

export { ALL_EXTERNAL_LINKS, isCompetitorDomain };
