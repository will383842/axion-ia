/**
 * Content Generator — Generator types (Sprint 2 AGT-C).
 *
 * Contrat commun aux 9 generators. Chacun implémente `Generator<TInput, TOutput>`.
 *
 * Cf. _AUDIT/PROMPT-CONTENT-GENERATOR-MASTER-2026.md § 6.
 */

import type { VersionPrecedente } from "../correction/versions";
import type {
  CompanySize,
  ContentType,
  IndexationTier,
  OrganisationType,
  SearchIntent,
} from "../../../../prisma/generated/client";
import type { UnsplashSelectedPhoto } from "../providers/unsplash";
import type { DossierPreuves } from "../fact-check/verificateur-deux-phases";
import type { QualityProfile } from "../profiles/quality-profile-table";
import type { VerdictAffirmation } from "../clients/claude-search";

export interface GeneratorBaseInput {
  readonly jobId: string;
  readonly contentType: ContentType;
  readonly targetSearchIntent: SearchIntent;
  readonly targetAudienceSize?: CompanySize;
  readonly targetAudienceOrganisation?: OrganisationType;
  /** F145 — modèle du titre (Plan 365) : décide de la forme imposée au plan et au corps. */
  readonly modeleTitre?: string;
  readonly anchorVilleSlug?: string;
  readonly anchorDepartementCode?: string;
  readonly anchorRegionSlug?: string;
  /** PH3b — Secteur INDUSTRIE (pain-matrix), injecté par une campagne pilote. */
  readonly targetSecteur?: string;
  /** Identifiant d'un public de `kb/publics.ts` (guide de conviction seulement). */
  readonly targetPublic?: string;
  /** Contenus récents du même secteur (guide de conviction seulement). */
  readonly contenusRecentsSecteur?: ReadonlyArray<{
    readonly titre: string;
    readonly tache?: string;
  }>;
  /** PH3b — Verticale (ServiceSector) pour la pain-matrix + le benefit-judge. */
  readonly vertical?: string;
  readonly primaryKeyword?: string;
  readonly secondaryKeywords?: ReadonlyArray<string>;
  readonly templateVariant?: string;
  /** Tags sectoriels pour filtrage RAG (cf. economic-data kbSectorTags). */
  readonly kbSectorTagSlugs?: ReadonlyArray<string>;
  /** Liste d'IDs KnowledgeEntry consommés par RAG retrieve (audit trail). */
  readonly kbEntryIds?: ReadonlyArray<string>;
  /**
   * Feedback du LLM-judge (quality-improver) à injecter dans le prompt de
   * re-génération. Absent = première génération (pas de boucle improve).
   */
  readonly improvementFeedback?: string;
  /**
   * F132 — Titre et metaTitle de l'article réécrit, lus dans la sortie précédente. Renseignés par le
   * worker seulement en réécriture ; le plan garde le titre actuel sauf si la consigne le change.
   */
  readonly ancienTitre?: string;
  readonly ancienMetaTitle?: string;
  /**
   * Dossier de preuves de la phase A du vérificateur (équipe éditoriale, PR 6). Facultatif :
   * absent = pas de dossier. Lu seulement quand `CONTENT_EQUIPE_EDITORIALE` vaut « true ».
   */
  readonly dossierPreuves?: DossierPreuves;
  /**
   * Métadonnées de l'item RSS source (blog_from_rss uniquement).
   * Injectées dans le prompt pour forcer la citation + le ton actualité.
   */
  readonly rssSourceName?: string;
  readonly rssItemTitle?: string;
  readonly rssItemSummary?: string;
  readonly rssItemLink?: string;
  /** Date de publication de l'item RSS (ISO), lue de `inputPayload.rssPubDate` : aucun champ en base. */
  readonly rssItemPublishedAt?: string;
  /**
   * Override de template DB (console /content-gen/templates) résolu par le
   * worker via `resolveTemplateOverride(contentType)`. Si présent, son
   * systemPrompt/temperature/maxTokens remplace les valeurs en dur du
   * générateur (fallback code si absent). 2026-06-15.
   */
  readonly templateOverride?: {
    readonly templateId: string;
    readonly systemPrompt?: string;
    readonly temperature?: number;
    readonly maxTokens?: number;
  };
  /**
   * Profil qualité résolu (PH1, plan §2). DORMANT : aucun générateur ne le
   * consomme encore ; calculé et persisté pour observabilité, derrière le flag
   * `QUALITY_PROFILES_ENABLED`. Champ optionnel ⇒ zéro impact si absent.
   */
  readonly qualityProfile?: QualityProfile;
}

export interface GeneratedFaqItem {
  readonly question: string;
  readonly answer: string;
}

export interface GeneratorOutput {
  readonly title: string;
  readonly metaTitle: string;
  readonly metaDescription: string;
  readonly slug: string;
  readonly directAnswer: string;
  readonly bodyHtml: string;
  readonly bodyText: string;
  readonly faq: ReadonlyArray<GeneratedFaqItem>;
  readonly faqJson?: unknown;
  /**
   * Refonte templates 2026-06-22 — « Point clé » (ai_summary) : synthèse 1-2
   * phrases rendue par `<ArticleKeyTakeaway>`. Optionnel (absent → bloc non rendu).
   */
  readonly keyTakeaway?: string;
  /**
   * Refonte templates 2026-06-22 — avis d'expert INTERNE (levier AEO +41 %),
   * rendu par `<ArticleExpertQuote>`. Le nom/titre viennent de la banque interne
   * (`brand/expert-bank.ts`), jamais du LLM (anti-fabrication) ; seul `text` est
   * rédigé par le LLM. Optionnel (absent → bloc non rendu).
   */
  readonly expertQuote?: {
    readonly name: string;
    readonly title: string;
    readonly text: string;
  };
  readonly heroImage?: UnsplashSelectedPhoto;
  readonly tags: ReadonlyArray<string>;
  readonly indexationTier: IndexationTier;
  readonly qualityScore: number;
  readonly seoScore: number;
  readonly readabilityScore: number;
  readonly wordCount: number;
  readonly readingTimeMinutes: number;
  /** Tokens cumulés (input + output) tous providers confondus. */
  readonly totalTokens: number;
  /** Coût total USD tous providers confondus. */
  readonly totalCostUsd: number;
  /** Citations Perplexity ou autres sources externes. */
  readonly citations: ReadonlyArray<{ url: string; title: string; publishedAt?: string }>;
  /**
   * Sprint S+2 City Domination — Phase C strat ville.
   * Slugs des villes mentionnées dans le body (extraction auto via helper
   * `extractMentionedCitiesFromText`). Le content-publish-worker lit ce
   * field et le persiste dans `Article.mentionedCities` au moment de l'insert.
   *
   * Optionnel : V1 generators peuvent l'omettre → Article.mentionedCities = []
   * (article reste indexable, n'apparaît dans aucun hub ville).
   */
  readonly mentionedCities?: ReadonlyArray<string>;
  /**
   * P0-3 AI Act art. 50 — Hash SHA-256 du prompt LLM réel (SYSTEM_PROMPT + userPrompt).
   * Calculé par chaque generator via `hashPrompt()`. Absent = articles antérieurs au fix.
   */
  readonly promptHash?: string;
  /**
   * Sprint External Links Database 2026-05-22.
   * IDs des liens externes du catalogue (`src/data/external-links/`) injectés dans
   * le SYSTEM_PROMPT du generator via `injectExternalLinks()`. Le content-publish-worker
   * appelle `trackExternalLinksUsage(selectedExternalLinkIds)` après publication
   * pour alimenter la rotation équitable (table `ExternalLinkUsage`).
   *
   * Optionnel : V1 generators ou cas filtres trop stricts → array vide acceptable.
   */
  readonly selectedExternalLinkIds?: ReadonlyArray<string>;
  /**
   * H2 (audit grounding 2026-06-05) — IDs des entrées KB (KnowledgeEntry)
   * réellement injectées dans le prompt via `kbRetrieve()`. Persisté tel quel
   * dans `ContentGenJob.outputJsonRaw` (spread `...output`) → traçabilité :
   * « quels faits KB ont nourri quel article ». Optionnel (KB vide → []).
   */
  readonly kbEntryIds?: ReadonlyArray<string>;
  /**
   * Audit 24/10/2026 (lot L2) — nombre de sections `<h2>` prévues par le plan
   * (générateurs en 3 appels : plan → expansion par tranches). Le worker retient
   * l'article en relecture si le corps final a MOINS de `<h2>` que prévu (une
   * tranche perdue). Optionnel : absent = pas de plan connu, pas de contrôle.
   */
  readonly plannedH2Count?: number;
  /**
   * Lot CG-L23 — vrai quand une sortie du modèle est restée COUPÉE par la limite
   * de jetons après les relances de `shared/relance-sortie.ts`. Le worker envoie
   * alors la fiche en relecture humaine (barrière `sortie-tronquee`), jamais en
   * publication automatique. Absent = aucune coupure.
   */
  readonly sortieTronquee?: boolean;
  /**
   * Actualité générée sans lien de la page source (`rssItemLink` absent) : aucune source réelle à
   * citer. Le worker de publication la compte « 0 source » pour la porte de complétude.
   */
  readonly sourceActualiteAbsente?: boolean;
  /** F135 — Textes d'avant une demande de modifications, le plus récent en premier. */
  readonly versionsPrecedentes?: ReadonlyArray<VersionPrecedente>;
  /** F135 — URL retirées à la demande d'un relecteur : jamais réinjectées ensuite. */
  readonly sourcesRetirees?: ReadonlyArray<string>;
  /**
   * AUD-L5b-2 — Résultat de la vérification web élargie (guides, FAQ, définitions, comparatifs,
   * cas). Une note pour la relecture, jamais une barrière. Absent = réglage éteint.
   */
  readonly verificationWeb?: {
    readonly statut: "complete" | "partielle" | "impossible";
    readonly raison?: string;
    readonly verdicts: ReadonlyArray<VerdictAffirmation>;
    readonly sources: ReadonlyArray<{ url: string; title: string }>;
    /** AUD-L5b-6 — texte réécrit depuis cette vérification (note reportée, rien de repayé). */
    readonly texteReecrit?: boolean;
    /** Verdicts d'une version précédente du texte, déjà payés : gardés à part, jamais comptés. */
    readonly verdictsAnterieurs?: ReadonlyArray<VerdictAffirmation>;
  };
  /**
   * AUD-L5b-5 — vérification web abandonnée APRÈS paiement, sans aucun verdict : raison. Sert
   * seulement à ne pas la repayer à la reprise du brouillon.
   */
  readonly verificationWebAbandonnee?: string;
  /** F135 — Bilan de la dernière correction ciblée demandée par un relecteur. */
  readonly correctionHumaine?: {
    readonly pointsNonTraites: ReadonlyArray<string>;
    readonly appliques: number;
  };
}

export interface Generator<TInput extends GeneratorBaseInput = GeneratorBaseInput> {
  readonly contentType: ContentType;
  generate(input: TInput): Promise<GeneratorOutput>;
}
