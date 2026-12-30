/**
 * Dépôt d'un article du plan 365 rédigé hors de l'application.
 *
 * Crée un `ContentGenJob` dans le MÊME état qu'un article généré en attente de relecture
 * (`needs_review` + ligne `ReviewQueue` en attente), après les mêmes contrôles GRATUITS que
 * la génération : interdits de publication, doublons, barrières de relecture, porte qualité.
 *
 * Garanties : aucun appel payant (ni fournisseur de génération, ni Voyage), aucun jeton
 * d'abonnement, aucune publication, aucune mise en file. Essai à blanc tant que `ecrire`
 * n'est pas vrai. Une même clé `plan365:v1:<id>` ne sert qu'une fois, tous états confondus.
 *
 * PUR (ports injectés) : l'accès base est dans `depot-io.ts`.
 */

import { extraireUniteEntiere } from "../shared/titre-unique";
import { computeReadabilityFr } from "../quality/readability";
import { buildAuxBodyText, computeSeoScore } from "../quality/seo-score";
import {
  appendSourcesSection,
  articlePageSeoDefaults,
  qualityFromScores,
} from "../quality/article-quality";
import { evaluateSoft404 } from "../quality/soft-404-gate";
import { evaluerBarrieresRelecture } from "../quality/barrieres-publication";
import { fautesDures, surfaceDepuisSortie } from "../quality/doctrine-surface";
import type { DoctrineCheckResult } from "../quality/doctrine-check";
import { causePerteDoctrine, doctrinePasseePourLaNote } from "../quality/note-doctrine";
import { detecterInterditsSurface } from "@/lib/contenu/interdits-publication";
import { extractMentionedCitiesFromText } from "@/lib/geo/extract-mentioned-cities";
import {
  contenuDepuisSortie,
  contexteDepuisEnv,
  ligneDepuisVerdict,
  reglagesDepuisConfig,
  type LigneVerdictEcrite,
} from "../porte-qualite/observation";
import { evaluerPorte } from "../porte-qualite/porte";
import {
  chargeUtilePlan365,
  cleIdempotencePlan365,
  preControleSujet,
  type AutrePagePubliee,
} from "../plan-365/plan-365";
import type { SujetPlan365 } from "../plan-365/types";
import { apportsAConserver, retirerMarqueursApport } from "../porte-qualite/apports";
import { injectInternalLinks } from "../links/internal-link-catalog";
import { buildExpertQuote, pickInternalExpert } from "../brand/expert-bank";
import { validateDataQuality } from "../quality/data-quality-gate";
import { compterSourcesPourPorte } from "../quality/compter-sources";
import { assainirEnGardantApports, lireDepotMarkdown, texteBrut } from "./format";

export const CREATEUR_DEPOT = "depot-manuel";

export interface DonneesCreationDepot {
  readonly cle: string;
  readonly sujet: SujetPlan365;
  readonly sortie: Record<string, unknown>;
  readonly scores: {
    readonly quality: number;
    readonly seo: number;
    readonly readability: number;
    readonly doctrinePassee: boolean;
  };
  readonly verdictPorte: LigneVerdictEcrite | null;
}

export interface PortsDepot {
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly maintenant: () => Date;
  /** Job portant déjà cette clé d'idempotence, quel que soit son état (même annulé). */
  readonly jobExistant: (cle: string) => Promise<{ id: string; status: string } | null>;
  readonly articlesPublies: () => Promise<ReadonlyArray<{ titre: string; slug: string }>>;
  /** FAQ publiée, glossaire, guides (facultatif). */
  readonly autresPages?: () => Promise<ReadonlyArray<AutrePagePubliee>>;
  /** Doublons de titre avec les jobs récents (même contrôle que la génération, gratuit). */
  readonly doublonJobs: (
    titre: string,
    motCle: string,
    /** Job déjà déposé à écarter de la comparaison (remplacement de texte). */
    excludeJobId?: string,
  ) => Promise<{ passed: boolean; reason?: string }>;
  /**
   * Structure H2/H3 contre les articles publiés (SimHash, gratuit). L'empreinte est gardée dans
   * la sortie, comme à la génération : elle alimente l'anti-doublon des articles suivants.
   */
  readonly structure: (bodyHtml: string) => Promise<{
    readonly tropProche: boolean;
    readonly simhash: string | null;
    readonly verdict: string | null;
    readonly articleProcheId: string | null;
  }>;
  /**
   * Après l'écriture seulement : choisit la photo de couverture (même sélection que la génération,
   * Unsplash gratuit) et la pose dans la sortie du job. Ne lève jamais ; `null` = aucune photo.
   */
  readonly poserCouverture?: (
    cle: string,
    entree: { readonly motCle: string; readonly contentType: string; readonly titre?: string },
  ) => Promise<{ readonly source: string } | null>;
  /**
   * Dernier geste, après la couverture : émet la tâche de relecture de la chaîne si le job est
   * en `running_qa` (chaîne allumée). Absent ou chaîne éteinte : rien. Ne lève jamais.
   */
  readonly finaliser?: (cle: string) => Promise<void>;
  /**
   * B05, après l'écriture : déclare l'intention du job (mot-clé principal de la sortie) au registre
   * pour que la porte la trouve. Rend une phrase pour le rapport. Ne lève jamais ; absent : rien.
   */
  readonly declarerIntention?: (cle: string, motCle: string) => Promise<string>;
  readonly corpusPublie: () => Promise<ReadonlyMap<string, string>>;
  readonly doctrine: (texte: string) => Promise<DoctrineCheckResult>;
  readonly configPorte: () => Promise<unknown>;
  readonly financementPublicAutorise: () => boolean;
  /** Écrit job + file de relecture (+ verdict). Renvoie « deja_present » sur la clé unique. */
  readonly creer: (d: DonneesCreationDepot) => Promise<"cree" | "deja_present">;
}

export type IssueDepot = "ecrit" | "essai" | "refuse";

export interface RapportDepot {
  readonly issue: IssueDepot;
  readonly id: string;
  readonly cle: string;
  /** Raisons du refus (rien n'est écrit). */
  readonly motifs: string[];
  /** Barrières de relecture : l'article est déposé, la relecture humaine les voit. */
  readonly barrieres: string[];
  readonly avertissements: string[];
  /** Couverture posée après l'écriture (`null` = aucune photo trouvée, `undefined` = non tentée). */
  readonly couverture?: string | null;
  readonly resume?: {
    readonly titre: string;
    readonly slug: string;
    readonly mots: number;
    readonly qualite: number;
    readonly seo: number;
    readonly lisibilite: number;
    readonly verdictPorte: string | null;
  };
}

const refus = (
  id: string,
  cle: string,
  motifs: string[],
  avertissements: string[] = [],
): RapportDepot => ({
  issue: "refuse",
  id,
  cle,
  motifs,
  barrieres: [],
  avertissements,
});

export function trouverSujet(
  plan: ReadonlyArray<SujetPlan365>,
  id: string,
): SujetPlan365 | undefined {
  return plan.find((s) => s.id === id.trim());
}

const PERTE = "note : 30 points perdus,";

/** Une ligne par cause de la perte des 30 points de doctrine ; aucune quand la note est intacte. */
function lignesPerteDoctrine(
  contentType: string,
  sortie: unknown,
  doctrine: DoctrineCheckResult,
): string[] {
  const cause = causePerteDoctrine(contentType, sortie, doctrine);
  if (!cause) return [];
  switch (cause.genre) {
    case "sans-detail":
      return [`${PERTE} doctrine non respectée, sans phrase ni règle signalée`];
    case "regles": {
      // Un montant en cause en même temps qu'une règle se dit aussi.
      const montants = doctrine.blockingViolations.filter((v) => !cause.violations.includes(v));
      return [
        ...cause.violations.map((v) =>
          v.origine === "phrase-base"
            ? `${PERTE} phrase bloquée dans la console « ${v.pattern} » (${v.occurrences} fois) : ${v.reason}`
            : `${PERTE} règle de publication « ${v.pattern} » (${v.occurrences} fois) : ${v.reason}`,
        ),
        ...(montants.length > 0
          ? lignesPerteDoctrine(contentType, sortie, {
              ...doctrine,
              blockingViolations: montants,
            })
          : []),
      ];
    }
    case "prix-offre":
      return cause.violations.map(
        (v) =>
          `${PERTE} le texte annonce le prix d'une offre ; montant hors grille « ${v.pattern.replace("prix-non-SSOT:", "")} »`,
      );
    case "point-non-forcable":
      return cause.points.map(
        (p) =>
          `${PERTE} point à corriger avant toute approbation : ${p.motif}${p.phrase ? ` (« ${p.phrase} »)` : ""}`,
      );
  }
}

/** Ports des contrôles gratuits seuls (lecture) : ceux que le remplacement de texte réutilise. */
export type PortsControles = Omit<PortsDepot, "creer" | "jobExistant">;

/** Tout ce que le dépôt calcule avant d'écrire (gratuit) ; réutilisé par le remplacement de texte. */
export interface PreparationDepot {
  readonly sujet: SujetPlan365;
  readonly cle: string;
  readonly sortieComplete: Record<string, unknown>;
  readonly scores: DonneesCreationDepot["scores"];
  readonly verdictPorte: LigneVerdictEcrite | null;
  readonly base: {
    readonly id: string;
    readonly cle: string;
    readonly motifs: string[];
    readonly barrieres: string[];
    readonly avertissements: string[];
    readonly resume: NonNullable<RapportDepot["resume"]>;
  };
}

/**
 * Lecture du markdown + mêmes contrôles gratuits que le dépôt. Refus : un `RapportDepot`
 * (`issue: "refuse"`). `excludeJobId` : le job déjà déposé, écarté du contrôle de doublon de titre
 * (remplacement de texte).
 */
export async function preparerDepot(
  ports: PortsControles,
  sujet: SujetPlan365,
  cle: string,
  markdown: string,
  excludeJobId?: string,
): Promise<RapportDepot | PreparationDepot> {
  const lecture = lireDepotMarkdown(markdown);
  if (!lecture.ok) return refus(sujet.id, cle, lecture.erreurs);
  const { article } = lecture;
  const avertissements = [...lecture.avertissements];

  // Même pré-contrôle que la chaîne automatique, sur le SUJET (règles de marque, interdits,
  // doublon avec un article publié).
  const publies = await ports.articlesPublies();
  const autorise = ports.financementPublicAutorise();
  const autresPages = ports.autresPages ? await ports.autresPages() : [];
  const pre = preControleSujet(sujet, publies, {
    financementPublicAutorise: autorise,
    autresPages,
  });
  if (pre)
    return refus(sujet.id, cle, [`sujet écarté (${pre.code}) : ${pre.detail}`], avertissements);
  if (publies.some((p) => p.slug === article.slug)) {
    return refus(
      sujet.id,
      cle,
      [`le slug « ${article.slug} » est déjà celui d'un article publié`],
      avertissements,
    );
  }

  // Titre imposé par le plan (comme la génération) : on le dit si le fichier en porte un autre.
  const titre = sujet.question;
  if (article.titre.trim() !== titre.trim()) {
    avertissements.push(`titre du fichier remplacé par celui du plan : « ${titre} »`);
  }

  // Corps : assaini comme toute sortie, puis section Sources posée comme à la génération.
  //    Les marqueurs d'apport (B07) traversent l'assainissement pour la porte, puis sont retirés :
  //    jamais stockés ni affichés (même règle que `retirerMarqueursApport` à la génération).
  //    Liens internes : même injection que le générateur (catalogue des pages piliers, sur le titre
  //    imposé), après l'assainissement et avant la section Sources. Les liens du fichier sont gardés.
  const corpsAssaini = assainirEnGardantApports(article.corpsHtml);
  const bodyHtmlPorte = appendSourcesSection(
    injectInternalLinks(corpsAssaini, titre),
    article.sources,
    null,
    { toutesLues: true },
  );
  const bodyHtml = retirerMarqueursApport(bodyHtmlPorte);
  const bodyText = texteBrut(bodyHtml);
  const wordCount = bodyText.split(/\s+/).filter(Boolean).length;
  // Jamais coupé : le metaTitre de l'auteur, sinon l'unité entière du titre, sinon vide (B11 retient).
  const metaTitre = article.metaTitre ?? extraireUniteEntiere(titre) ?? "";

  // Avis d'expert : signature de la marque posée par la banque, jamais une personne.
  const expertQuote = buildExpertQuote(
    pickInternalExpert({ contentType: "blog_from_title", topic: titre }),
    article.avisExpert,
  );

  const sortie = {
    title: titre,
    metaTitle: metaTitre,
    metaDescription: article.metaDescription,
    slug: article.slug,
    directAnswer: article.reponseDirecte,
    bodyHtml,
    bodyText,
    faq: article.faq.map((f) => ({ question: f.question, answer: f.answer })),
    tags: [...article.tags],
    ...(article.pointCle ? { keyTakeaway: article.pointCle } : {}),
    ...(expertQuote ? { expertQuote } : {}),
    // B07 : les marqueurs sont retirés du HTML stocké (donc du HTML publié) ; les apports, eux,
    // restent dans la sortie du job pour que le point final de la porte les relise.
    apportsMarques: apportsAConserver(bodyHtmlPorte),
  };

  // 1. Interdits de publication sur TOUTE la surface + doctrine (fautes dures). Le texte n'est
  //    pas modifiable dans la console : un interdit refuse le dépôt, comme la publication le ferait.
  const doctrine = await ports.doctrine(bodyText);
  const interdits = detecterInterditsSurface(surfaceDepuisSortie({ ...sortie, bodyText }), {
    actualite: false,
    financementPublicAutorise: autorise,
  });
  const fautes = fautesDures(doctrine, interdits, {});
  if (fautes.length > 0) {
    return refus(
      sujet.id,
      cle,
      fautes.map(
        (f) =>
          `interdit de publication : ${f.code}${f.champ ? `@${f.champ}` : ""}${f.extrait ? ` (« ${f.extrait} »)` : ""}`,
      ),
      avertissements,
    );
  }

  // 2. Doublons : titre contre les jobs récents.
  const dedup = await ports.doublonJobs(titre, sujet.question, excludeJobId);
  if (!dedup.passed) {
    return refus(
      sujet.id,
      cle,
      [`doublon : ${dedup.reason ?? "titre trop proche d'un job récent"}`],
      avertissements,
    );
  }

  // 3. Barrières de relecture (mêmes règles que la génération) + structure trop proche.
  const corpus = await ports.corpusPublie();
  const barrieresListe = evaluerBarrieresRelecture({
    contentType: "blog_from_title",
    output: {
      directAnswer: article.reponseDirecte,
      bodyHtml,
      faq: sortie.faq,
      wordCount,
    },
    corpus,
    ancreVille: false,
  }).map((b) => ({ code: b.code as string, libelle: b.libelle }));
  const structure = await ports.structure(bodyHtml);
  if (structure.tropProche) {
    barrieresListe.push({
      code: "structure-proche",
      libelle: "Structure trop proche (plan H2/H3 d'un article existant)",
    });
  }

  // 4. Scores gratuits (mêmes fonctions que la génération).
  const internalLinkCount = (bodyHtml.match(/<a\b[^>]*href="\/[^"]*"/gi) ?? []).length;
  const citationCount = (bodyHtml.match(/<a\b[^>]*href="https?:\/\//gi) ?? []).length;
  const readability = computeReadabilityFr(bodyText);
  const seo = computeSeoScore({
    title: titre,
    metaDescription: article.metaDescription,
    bodyHtml,
    bodyText,
    auxBodyText: buildAuxBodyText({
      directAnswer: article.reponseDirecte,
      faq: article.faq.map((f) => ({ q: f.question, a: f.answer })),
      keyTakeaway: article.pointCle ?? undefined,
    }),
    directAnswer: article.reponseDirecte,
    faqCount: sortie.faq.length,
    internalLinkCount,
    citationCount,
    primaryKeyword: titre,
    searchIntent: chargeUtilePlan365(sujet).targetSearchIntent,
    ...articlePageSeoDefaults(article.slug, "blog_from_title"),
  });
  // Complétude (CONTENT_QUALITY_GATE_ENABLED à la publication) : signalée dès le dépôt.
  const completude = validateDataQuality({
    contentType: "blog_from_title",
    keyTakeaway: article.pointCle,
    expertQuote: expertQuote ? { name: expertQuote.name, text: expertQuote.text } : null,
    faqJson: sortie.faq,
    directAnswer: article.reponseDirecte,
    // Même comptage que le worker de publication ; personne n'a encore approuvé.
    citationCount: compterSourcesPourPorte(false, bodyHtml, false),
  });
  for (const raison of completude.reasons) avertissements.push(`complétude : ${raison}`);
  if (internalLinkCount < 3) {
    avertissements.push(
      `maillage : ${internalLinkCount} lien(s) interne(s) (3 distincts attendus par la porte, critère B13) : ajouter des liens \`[texte](/fr/…)\``,
    );
  }
  // Un montant d'exemple ne coûte pas 30 points ; un prix maison hors grille, si.
  const quality = qualityFromScores(
    seo.score,
    readability.score,
    doctrinePasseePourLaNote("blog_from_title", sortie, doctrine),
  );
  // Affichage seul : dire ce qui coûte les 30 points (aucune règle n'est changée ici).
  avertissements.push(...lignesPerteDoctrine("blog_from_title", sortie, doctrine));
  for (const v of doctrine.warnings) {
    if (v.phraseCitee) {
      avertissements.push(`mot de style « ${v.pattern} » : ${v.reason}`);
    }
  }
  const soft404 = evaluateSoft404({
    wordCount,
    hasFullLocalBusinessJsonLd: false,
    hasLocalCase: false,
    faqCount: sortie.faq.length,
  });
  const blocage = barrieresListe.length > 0 || soft404.isSoft404;
  const indexationTier = blocage
    ? "tier_3_noindex_nofollow"
    : quality >= 70
      ? "tier_1_indexable"
      : "tier_2_noindex_follow";

  const sortieComplete: Record<string, unknown> = {
    ...sortie,
    indexationTier,
    finalIndexationTier: indexationTier,
    qualityScore: quality,
    seoScore: seo.score,
    readabilityScore: readability.score,
    wordCount,
    readingTimeMinutes: Math.max(1, Math.round(wordCount / 200)),
    totalTokens: 0,
    totalCostUsd: 0,
    citations: [],
    selectedExternalLinkIds: [],
    mentionedCities: extractMentionedCitiesFromText(bodyText, { maxCities: 20 }),
    primaryKeyword: titre,
    intentAligned: true,
    intentWarnings: [],
    intentHardFails: [],
    heroImageAssetId: null,
    heroImageFilePath: null,
    heroImageAlt: null,
    heroImageSource: null,
    heroImagePhotographerName: null,
    heroImagePhotographerUrl: null,
    // Empreinte de structure (anti-doublon des articles suivants), comme à la génération.
    outlineSimhash: structure.simhash,
    outlineDedupVerdict: structure.verdict,
    outlineDedupMatchedArticleId: structure.articleProcheId,
    doctrineHardFaults: [],
    ...(barrieresListe.length > 0 ? { barrieresRelecture: barrieresListe } : {}),
    // Trace de provenance : rédigé hors de l'application, déposé par le script.
    depotManuel: {
      origine: "redige-hors-application",
      motCleFichier: article.motCle,
      depotLe: ports.maintenant().toISOString(),
    },
  };

  // 5. Porte qualité : verdict calculé (gratuit) et consigné comme à la génération (mode ombre).
  let verdictPorte: LigneVerdictEcrite | null = null;
  const contenu = contenuDepuisSortie(
    "blog_from_title",
    { ...sortieComplete, bodyHtml: bodyHtmlPorte },
    ports.maintenant(),
  );
  if (contenu) {
    const v = evaluerPorte(
      contenu,
      contexteDepuisEnv(
        reglagesDepuisConfig(await ports.configPorte()),
        ports.maintenant(),
        ports.env,
      ),
    );
    verdictPorte = ligneDepuisVerdict(null, contenu, v);
  }

  const resume = {
    titre,
    slug: article.slug,
    mots: wordCount,
    qualite: quality,
    seo: seo.score,
    lisibilite: readability.score,
    verdictPorte: verdictPorte ? `${verdictPorte.verdict} (${verdictPorte.note})` : null,
  };
  const base = {
    id: sujet.id,
    cle,
    motifs: [] as string[],
    barrieres: barrieresListe.map((b) => b.libelle),
    avertissements,
    resume,
  };
  return {
    sujet,
    cle,
    sortieComplete,
    scores: { quality, seo: seo.score, readability: readability.score, doctrinePassee: !blocage },
    verdictPorte,
    base,
  };
}

export async function deposerArticle(
  ports: PortsDepot,
  plan: ReadonlyArray<SujetPlan365>,
  entree: { readonly id: string; readonly markdown: string; readonly ecrire: boolean },
): Promise<RapportDepot> {
  const sujet = trouverSujet(plan, entree.id);
  if (!sujet) return refus(entree.id, "", [`sujet inconnu du plan 365 : « ${entree.id} »`]);
  const cle = cleIdempotencePlan365(sujet.id);

  const existant = await ports.jobExistant(cle);
  if (existant) {
    return refus(sujet.id, cle, [
      `la clé ${cle} existe déjà (job ${existant.id}, état « ${existant.status} ») : jamais deux fois`,
    ]);
  }

  const prep = await preparerDepot(ports, sujet, cle, entree.markdown);
  if ("issue" in prep) return prep;
  const { sortieComplete, scores, verdictPorte, base } = prep;
  const { avertissements } = base;
  const titre = sujet.question;
  if (!entree.ecrire) return { issue: "essai", ...base };

  const r = await ports.creer({
    cle,
    sujet,
    sortie: sortieComplete,
    scores,
    verdictPorte,
  });
  if (r === "deja_present") {
    return refus(
      sujet.id,
      cle,
      [`la clé ${cle} vient d'être prise : jamais deux fois`],
      avertissements,
    );
  }
  // Couverture : après l'écriture (la sélection a besoin de l'identifiant du job). Best-effort :
  // sans photo, le job reste déposé et la console permet d'en poser une.
  let couverture: string | null | undefined;
  if (ports.poserCouverture) {
    const c = await ports.poserCouverture(cle, {
      motCle: sujet.question,
      contentType: "blog_from_title",
      titre,
    });
    couverture = c ? c.source : null;
    if (!c)
      base.avertissements.push("aucune photo de couverture trouvée : à poser depuis la console");
  }
  if (ports.declarerIntention) {
    base.avertissements.push(
      `registre des intentions : ${await ports.declarerIntention(cle, titre).catch(() => "déclaration impossible (à refaire par la commande de réparation)")}`,
    );
  }
  if (ports.finaliser) {
    try {
      await ports.finaliser(cle);
    } catch {
      base.avertissements.push(
        "la relecture de la chaîne n'a pas pu être lancée : l'article reste en attente, à relire à la main",
      );
    }
  }
  return { issue: "ecrit", ...base, ...(couverture !== undefined ? { couverture } : {}) };
}

export function formaterRapport(r: RapportDepot): string {
  const l: string[] = [];
  const titre =
    r.issue === "ecrit"
      ? "DÉPOSÉ — en attente de relecture dans la console"
      : r.issue === "essai"
        ? "ESSAI À BLANC — rien n'est écrit (ajouter --ecrire)"
        : "REFUSÉ — rien n'est écrit";
  l.push(`${titre}`, `sujet ${r.id}${r.cle ? ` · clé ${r.cle}` : ""}`);
  if (r.resume) {
    const s = r.resume;
    l.push(
      `« ${s.titre} » · /${s.slug} · ${s.mots} mots · qualité ${s.qualite} · SEO ${s.seo} · lisibilité ${s.lisibilite} · porte ${s.verdictPorte ?? "non évaluée"}`,
    );
  }
  if (r.couverture) l.push(`🖼 couverture : ${r.couverture}`);
  for (const m of r.motifs) l.push(`✗ ${m}`);
  for (const b of r.barrieres) l.push(`⚠ barrière de relecture : ${b}`);
  for (const a of r.avertissements) l.push(`· ${a}`);
  return l.join("\n");
}
