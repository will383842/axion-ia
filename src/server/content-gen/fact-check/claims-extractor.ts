/**
 * Content Generator — Claims extractor (Sprint 12.5 V2).
 *
 * Extrait les "claims" vérifiables d'un article HTML/markdown :
 *   - Pourcentages (« 75 % », « +12 % »)
 *   - Montants € / $ / k€ / M€
 *   - Statistiques chiffrées (« 3 entreprises sur 10 »)
 *   - Attributions « selon X » sans citation à proximité
 *   - Dates précises (« en 2024 ») dans une affirmation chiffrée
 *
 * Le worker `content-fact-check-worker` passe ces claims à Perplexity (`role:"data"`)
 * qui retourne validate/refute/unclear + sources. Le score final est dérivé du
 * ratio (claims validés ∪ claims sans risque) / total claims.
 *
 * Fonction pure : 0 I/O, testable.
 */

import { motifsAutorite } from "./autorites-sans-source";

export interface ExtractedClaim {
  /** Phrase source contenant le claim (max ~280 chars pour rester économique). */
  readonly sentence: string;
  /** Type de claim détecté. */
  readonly kind: "percentage" | "amount" | "ratio" | "attribution" | "stat_year" | "autorite";
  /** Pattern trouvé (la sous-chaîne déclenchante). */
  readonly match: string;
}

const MAX_SENTENCE_CHARS = 280;
export const MAX_CLAIMS_PER_ARTICLE = 30;

const PATTERN_PERCENT = /\b\d{1,3}(?:[,.]\d{1,2})?\s*%/g;
// Exporté pour réutilisation par le price-gate SSOT (quality/price-gate.ts).
export const PATTERN_AMOUNT_EUR =
  /\b\d{1,3}(?:[\s.,]\d{3})*(?:[,.]\d+)?\s*(?:€|EUR|euros?|\$|USD|dollars?|k€|M€|k\$|M\$)/gi;
const PATTERN_RATIO = /\b\d+(?:\s+\p{L}+){0,4}\s+(?:sur|out\s+of|of)\s+\d+\b/giu;
const PATTERN_ATTRIBUTION = /\bselon\s+[A-ZÉÈÀÔÎ][^.,;]{2,40}/gi;
const PATTERN_STAT_YEAR =
  /\b(?:en|in|année|year)\s+(?:20\d{2}|19\d{2})\b.{0,80}\b\d{1,3}(?:[,.]\d{1,2})?\s*%?/gi;

export function splitSentences(text: string): ReadonlyArray<string> {
  return text
    .replace(/<[^>]+>/g, " ") // strip HTML tags
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+(?=[A-ZÀÉÈÔÎÂÊÎÔÛ])/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

/**
 * Section bibliographique posée par la PLATEFORME (`appendSourcesSection`) : titres de sources et
 * « consulté le jj/mm/aaaa », jamais des affirmations. Reconnue par sa structure EXACTE (id, titre,
 * liste de liens générés, rien d'autre) et non par un simple titre « Sources » : un rédacteur ne
 * peut pas y cacher un fait. Tout ce qui est hors de cette liste de liens reste vérifié.
 */
const SECTION_SOURCES_PLATEFORME =
  /<section id="sources-axion"><h2>Sources<\/h2><ul>((?:<li><a href="[^"<>]*" target="_blank" rel="noopener noreferrer">[^<>]*<\/a><\/li>)+)<\/ul><\/section>/g;
const LIBELLE_LIEN = /<a [^>]*>([^<>]*)<\/a>/g;
const SUFFIXE_CONSULTE = /\(consulté le [^)]*\)/gi;

/** Un libellé de lien qui porte lui-même une affirmation chiffrée ou attribuée n'est pas une référence. */
function libelleContientUneAffirmation(libelle: string): boolean {
  const nu = libelle.replace(SUFFIXE_CONSULTE, " ");
  return [
    PATTERN_PERCENT,
    PATTERN_AMOUNT_EUR,
    PATTERN_RATIO,
    PATTERN_ATTRIBUTION,
    PATTERN_STAT_YEAR,
  ].some((re) => new RegExp(re.source, re.flags).test(nu));
}

export function retirerSectionSourcesPlateforme(texte: string): string {
  return texte.replace(SECTION_SOURCES_PLATEFORME, (section, liste: string) => {
    for (const m of liste.matchAll(LIBELLE_LIEN)) {
      // Le libellé vient parfois d'un rédacteur : s'il contient un fait, TOUT reste vérifié.
      if (libelleContientUneAffirmation(m[1] ?? "")) return section;
    }
    return " ";
  });
}

/** Borne de sécurité de l'extraction COMPLÈTE (pas un plafond de vérification). */
export const MAX_CLAIMS_EXTRACTION_COMPLETE = 500;

/**
 * Extraction SANS le plafond de 30 : sert à savoir combien d'affirmations un texte porte
 * réellement, pour les vérifier par lots (`decisionFactCheckClaude`) et pour que les gardes de
 * publication ne tiennent jamais un texte tronqué pour un texte entièrement vérifié.
 */
export function extractClaimsComplet(body: string): ReadonlyArray<ExtractedClaim> {
  return extraire(body, MAX_CLAIMS_EXTRACTION_COMPLETE);
}

export function extractClaims(body: string): ReadonlyArray<ExtractedClaim> {
  return extraire(body, MAX_CLAIMS_PER_ARTICLE);
}

function extraire(body: string, plafond: number): ReadonlyArray<ExtractedClaim> {
  const sentences = splitSentences(retirerSectionSourcesPlateforme(body));
  const claims: ExtractedClaim[] = [];
  const seen = new Set<string>();

  for (const fullSentence of sentences) {
    if (claims.length >= plafond) break;
    const sentence =
      fullSentence.length > MAX_SENTENCE_CHARS
        ? `${fullSentence.slice(0, MAX_SENTENCE_CHARS)}…`
        : fullSentence;

    const checks: Array<{ kind: ExtractedClaim["kind"]; pattern: RegExp }> = [
      { kind: "percentage", pattern: PATTERN_PERCENT },
      { kind: "amount", pattern: PATTERN_AMOUNT_EUR },
      { kind: "ratio", pattern: PATTERN_RATIO },
      { kind: "attribution", pattern: PATTERN_ATTRIBUTION },
      { kind: "stat_year", pattern: PATTERN_STAT_YEAR },
    ];

    for (const { kind, pattern } of checks) {
      const matches = sentence.matchAll(pattern);
      for (const m of matches) {
        if (claims.length >= plafond) break;
        const key = `${kind}::${m[0]}::${sentence.slice(0, 50)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        claims.push({ sentence, kind, match: m[0].trim() });
      }
    }
  }

  return claims;
}

/**
 * AUD-L3 : phrases qui invoquent une autorité (étude, loi, organisme…), avec ou sans chiffre.
 * Volontairement HORS de `extractClaims` / `extractClaimsComplet` : ceux-ci alimentent les
 * vérifications payantes, et ce contrôle ne doit déclencher aucun appel supplémentaire. Il sert à
 * la retenue avant publication (`quality/faits-avant-publication.ts`).
 */
export function extraireAffirmationsAutorite(body: string): ReadonlyArray<ExtractedClaim> {
  return splitSentences(retirerSectionSourcesPlateforme(body)).flatMap((phrase) => {
    const premier = motifsAutorite(phrase)[0];
    if (!premier) return [];
    return [
      {
        // Phrase entière : les motifs sont rejoués dessus par la barrière.
        sentence: phrase,
        kind: "autorite" as const,
        match: premier.re.exec(phrase)?.[0] ?? premier.nom,
      },
    ];
  });
}

/**
 * Compute le score factCheck final (0-100) à partir des verdicts Perplexity.
 *
 * Formule : (validated + neutral) / total * 100. Si total=0 → score=100
 * (aucun claim chiffré = pas de risque factuel par défaut).
 */
export interface ClaimVerdict {
  readonly status: "validated" | "refuted" | "unclear";
}

export function computeFactCheckScore(verdicts: ReadonlyArray<ClaimVerdict>): number {
  if (verdicts.length === 0) return 100;
  const refuted = verdicts.filter((v) => v.status === "refuted").length;
  const validated = verdicts.filter((v) => v.status === "validated").length;
  // Refuted compte -1, unclear compte 0, validated compte +1, total normalisé.
  const score = ((validated - refuted) / verdicts.length + 1) / 2;
  return Math.max(0, Math.min(100, Math.round(score * 100)));
}
