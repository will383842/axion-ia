/**
 * Content Generator — Intent enforcement déterministe (2026-06-27).
 *
 * Problème résolu : la validation d'alignement d'intent (`search-intent-validator`)
 * dévie en `needs_review` (blockingFail → tier_3) les contenus qui ne remplissent
 * pas certaines exigences STRUCTURELLES, même quand le corps est par ailleurs bon.
 * Deux gardes généraient des faux positifs massifs en prod (audit 2026-06-27) :
 *
 *   - `informational` / `ai_overview` / `featured_snippet` sans ≥ 3 sources
 *     externes d'autorité — `selectExternalLinks` peut légitimement renvoyer < 3
 *     liens quand le filtre topic/vertical + rotation épuise le pool, et
 *     `appendSourcesSection` est idempotent (ne complète pas une section existante
 *     sous-remplie).
 *   - `transactional` sans CTA reconnu — les générateurs émettent des CTA vers
 *     `/audit`, `/formations`, `/interventions`, `/implementations`… que l'ancien
 *     détecteur (`reserver|appel|contact`) ne reconnaissait pas.
 *
 * Plutôt que retoucher 8 prompts (non-déterministe), on garantit un PLANCHER
 * déterministe APRÈS génération et AVANT validation d'intent :
 *   1. ≥ 3 liens externes d'autorité pour les intents « sources »
 *   2. un CTA reconnu pour l'intent `transactional`
 *
 * Fail-open : toute erreur de sélection laisse le contenu inchangé (jamais de
 * blocage de la génération). Idempotent : ne ré-injecte pas si le plancher est
 * déjà atteint.
 */

import type { SearchIntent } from "../../../../prisma/generated/client";

/** Host canonique — un lien interne n'est PAS une source externe d'autorité. */
const SITE_HOST = "axion-ia.com";

/**
 * CTA reconnus — SSOT partagée avec le worker (`hasPrimaryCta`). Couvre les
 * vraies pages de conversion Axion-IA (pas seulement reserver/appel/contact) :
 * les générateurs Phase-8 recommandent des CTA vers /audit, /formations,
 * /interventions, /implementations, /un-a-un. On reconnaît aussi mailto:/tel:,
 * les `<button>`, et les classes/attributs cta-*.
 */
export const RECOGNIZED_CTA_RE =
  /(href=["'][^"']*\/(?:reserver|appel|contact|devis|audit-demande|rendez-vous|audit|formations|interventions|implementations|un-a-un)\b|href=["'](?:mailto:|tel:)|<button\b|class=["'][^"']*cta-(?:primary|internal)|data-cta)/i;

/** Vrai si le HTML contient un CTA actionnable reconnu. */
export function hasRecognizedCta(bodyHtml: string): boolean {
  return RECOGNIZED_CTA_RE.test(bodyHtml);
}

/**
 * CTA de repli injecté quand l'intent transactional n'en a aucun.
 *
 * Pointe sur `/appel` (funnel unifié depuis 2026-06-26), PAS sur `/reserver` :
 * cette page a été supprimée et n'existe plus que comme 301 edge, destinée aux
 * liens ENTRANTS (favoris, backlinks). Un lien INTERNE ne doit jamais s'appuyer
 * dessus — il gaspillerait un saut de redirection sur chaque article généré.
 */
const FALLBACK_CTA_HTML =
  '\n<p class="cta-primary"><a href="/appel">Réserver un appel avec Axion-IA.com</a></p>';

/**
 * Compte les liens externes d'autorité (URL absolue http(s) hors axion-ia.com).
 * Aligné avec `countExternalLinks` du validateur d'intent.
 */
export function countExternalLinks(bodyHtml: string): number {
  let count = 0;
  const re = /<a\b[^>]*href=["'](https?:\/\/[^"']+)["'][^>]*>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(bodyHtml)) !== null) {
    try {
      const host = new URL(m[1]!).hostname.toLowerCase();
      if (host !== SITE_HOST && !host.endsWith(`.${SITE_HOST}`)) count++;
    } catch {
      // URL invalide → ignorée
    }
  }
  return count;
}

export interface IntentEnforcementInput {
  readonly intent: SearchIntent;
  readonly bodyHtml: string;
  readonly citations: ReadonlyArray<{ url: string; title: string; publishedAt?: string }>;
  /** IDs de liens déjà utilisés (diversification cross-article). */
  readonly excludeLinkIds?: ReadonlyArray<string>;
  /** F135 — URL retirées par un relecteur : jamais réinjectées par le plancher de sources. */
  readonly excludeUrls?: ReadonlyArray<string>;
  /** Contexte géo optionnel pour la pertinence des sources injectées. */
  readonly anchorVilleSlug?: string;
  readonly anchorRegionSlug?: string;
  /** Titre / mot-clé de l'article (jamais le corps) : autorise les sources de financement de formation si le sujet est la formation. */
  readonly sujet?: string;
}

export interface IntentEnforcementResult {
  readonly changed: boolean;
  readonly bodyHtml: string;
  readonly citations: ReadonlyArray<{ url: string; title: string; publishedAt?: string }>;
  readonly sourcesInjected: number;
  readonly ctaInjected: boolean;
}

/**
 * Applique le plancher déterministe (sources + CTA) selon l'intent.
 *
 * Fail-open total : si la sélection de liens échoue, on garde le contenu tel
 * quel (le contenu restera en needs_review, comportement actuel — jamais pire).
 */
export function enforceIntentRequirements(input: IntentEnforcementInput): IntentEnforcementResult {
  let bodyHtml = input.bodyHtml;
  const citations = input.citations;
  const sourcesInjected = 0;
  let ctaInjected = false;

  // 1. Plus de plancher de sources (C28, 2026-12-21) : poser des liens génériques du catalogue
  //    (Cnam, France Compétences, DARES, AFNOR…) sans rapport avec le texte fabriquait une liste
  //    « Sources » fausse. Un article sans ≥ 2 sources réellement citées n'est pas habillé : la
  //    porte de complétude (`validateDataQuality`) ne le retient QUE si CONTENT_QUALITY_GATE_ENABLED
  //    vaut « true » ; drapeau inactif, elle journalise seulement et l'article part quand même.

  // 2. CTA reconnu (intent transactional).
  if (input.intent === "transactional" && !hasRecognizedCta(bodyHtml)) {
    bodyHtml = `${bodyHtml}${FALLBACK_CTA_HTML}`;
    ctaInjected = true;
  }

  return {
    changed: sourcesInjected > 0 || ctaInjected,
    bodyHtml,
    citations,
    sourcesInjected,
    ctaInjected,
  };
}
