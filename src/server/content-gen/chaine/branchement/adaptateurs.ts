/**
 * Adaptateurs purs entre le plan 365 et la chaîne éditoriale (conception du branchement, § 3.2 ;
 * lot L2). Aucune entrée-sortie : ni base, ni réseau, ni lecture d'environnement.
 *
 *  - `besoinDepuisSujetPlan365` : sujet du plan -> `Besoin` de l'orchestrateur ;
 *  - `sortieDepuisContenu`      : contenu relu par la chaîne -> `GeneratorOutput` du worker.
 *
 * Décision du propriétaire : AUCUNE note de terrain n'est demandée à personne. `noteTerrain` vaut
 * donc toujours `null` : la matière vient des sources publiques et officielles collectées par R3,
 * jamais de l'angle du plan (une hypothèse éditoriale) et jamais d'une expérience, d'un client ou
 * d'un chiffre inventé.
 */

import type { GeneratorOutput } from "../../generators/types";
import { tacheDuSujet } from "../../plan-365/plan-365";
import type { SujetPlan365 } from "../../plan-365/types";
import {
  appendSourcesSection,
  articlePageSeoDefaults,
  qualityFromScores,
} from "../../quality/article-quality";
import { computeReadabilityFr } from "../../quality/readability";
import { buildAuxBodyText, computeSeoScore } from "../../quality/seo-score";
import { sanitizeContentGenHtml, sanitizeContentGenHtmlSansH1 } from "../../shared/html-sanitizer";
import { apportsAConserver } from "../../porte-qualite/apports";
import { situationsActives } from "../../prompt-augmentation";
import { REALISATIONS } from "../../../realisations-concretes/donnees.generated";
import { serialiserSituations } from "../../../realisations-concretes/selection";
import {
  estAvisPourRelecteur,
  type Besoin,
  type ContenuARelire,
  type CorrectionARelire,
} from "../orchestrateur";
import { pointCleDepuis } from "../contrat-porte";
import { CODE_PEU_DE_SOURCES, nombreDeSources } from "../roles/peu-de-sources";
import { hrefInterdit, type RoleChaine } from "../roles/commun";
import { PREFIXE_REFERENCE_PLAN365, type ContextePlan365 } from "../roles/strateg-brief";
import {
  choisirMetaTitre,
  extraireUniteEntiere,
  type SourceMetaTitre,
} from "../../shared/titre-unique";
import { GABARITS, type Gabarit } from "../roles/structure-hn";
import { slugSeo } from "./slug-seo";
import { significantKeywordTokens } from "../../shared/keyword-match";
import { contientDonneePersonnelle } from "../roles/chercheur-besoins";
import type { Question } from "../../equipe/brief";
import { retirerLiensRepetes } from "./liens-repetes";

/** Marqueur du fact-check Claude en aval : la chaîne ne le pose JAMAIS (conception § 3.5). */
export const MARQUEUR_FACT_CHECK_CLAUDE = "factCheckClaudePasse";

// ── Sujet du plan -> Besoin ────────────────────────────────────────────────────

/**
 * Sujet « à vérifier » : sources récentes exigées (moins de 18 mois). Le plan ne porte pas de
 * drapeau : on le déduit, en restant du côté prudent (un faux positif exige seulement des sources
 * plus récentes). Questions datées, droit, aides, conformité, IA réglementée.
 */
const MOTIFS_SENSIBLES =
  /(?<![\p{L}\d])(ai act|rgpd|cnil|cse|anssi|opco|cpf|loi|décrets?|règlement|réglementa\p{L}*|légifrance|code du travail|subventions?|aides? (?:publiques?|financières?|de l'état)|conformité|juridiques?|obligations?|sanctions?)(?![\p{L}\d])/iu;

export function sujetPlan365Sensible(sujet: SujetPlan365): boolean {
  if (sujet.titreDate) return true;
  const texte = [
    sujet.question,
    sujet.motCle,
    sujet.angle ?? "",
    ...(sujet.sourcesOfficielles ?? []),
  ].join(" \n ");
  return MOTIFS_SENSIBLES.test(texte);
}

/** Chemins internes du plan -> « /fr/… », sans doublon et sans jamais /appel ni réservation. */
export function liensInternesDuPlan(sujet: SujetPlan365): string[] {
  const sortie: string[] = [];
  for (const brut of sujet.liensInternes ?? []) {
    const chemin = brut.trim();
    if (!chemin.startsWith("/") || chemin.startsWith("//")) continue;
    const lien = /^\/fr(\/|$)/.test(chemin) ? chemin : `/fr${chemin}`;
    if (hrefInterdit(lien) || sortie.includes(lien)) continue;
    sortie.push(lien);
  }
  return sortie;
}

/** Gabarit du type du titre (`modele`), seulement s'il figure dans le catalogue des gabarits. */
export function gabaritDuSujet(sujet: SujetPlan365): Gabarit | null {
  return (GABARITS as ReadonlyArray<string>).includes(sujet.modele)
    ? (sujet.modele as Gabarit)
    : null;
}

export function contextePlanDepuisSujet(sujet: SujetPlan365): ContextePlan365 {
  const ids = sujet.realisationIds ?? [];
  const fiches =
    situationsActives() && ids.length > 0 ? REALISATIONS.filter((r) => ids.includes(r.id)) : [];
  const situations = serialiserSituations(fiches);
  return {
    angle: sujet.angle?.trim() ? sujet.angle.trim() : null,
    longueurCible: typeof sujet.longueurCible === "number" ? sujet.longueurCible : null,
    ...(gabaritDuSujet(sujet) ? { gabaritImpose: gabaritDuSujet(sujet)! } : {}),
    liensInternes: liensInternesDuPlan(sujet),
    sourcesOfficielles: [...(sujet.sourcesOfficielles ?? [])],
    ...(sujet.motCle?.trim() ? { motCle: sujet.motCle.trim() } : {}),
    ...(sujet.metaTitre?.trim() ? { metaTitreImpose: sujet.metaTitre.trim() } : {}),
    ...(situations ? { situations, situationsIds: fiches.map((r) => r.id) } : {}),
  };
}

export const MAX_QUESTIONS_CONNUES = 20;

/** Entrées déjà lues (voir `lireSourcesQuestionsConnues`) : ce module reste sans entrée-sortie. */
export interface SourcesQuestionsConnuesPures {
  readonly requetesSearchConsole?: ReadonlyArray<{ readonly requete: string }>;
  readonly besoinsReserve?: ReadonlyArray<{ readonly question: string; readonly id?: string }>;
}

const RE_FORME_QUESTION =
  /\?\s*$|^\s*(?:comment|combien|quel(?:le)?s?|pourquoi|quand|qui|que|qu'|quoi|où|ou est|est[- ]ce|faut[- ]il|peut[- ]on|puis[- ]je|doit[- ]on|a[- ]t[- ]on|y a[- ]t[- ]il)(?![\p{L}])/iu;

/**
 * Questions réelles pour le stratège (C64) : requêtes Search Console en forme de question, puis
 * besoins « nouveau » de la réserve, qui partagent un mot significatif avec le mot-clé du sujet.
 * Dédoublonnées, sans donnée personnelle, 20 au plus ; une source absente ne produit rien.
 * Origine « search-console » (référence = la requête) ; la réserve prend « autre-source », seule
 * autre origine du schéma du brief (référence `reserve:<id>`).
 */
export function questionsConnuesDepuis(
  sujet: SujetPlan365,
  sources: SourcesQuestionsConnuesPures | undefined,
): Question[] {
  if (!sources) return [];
  const mots = new Set(significantKeywordTokens(sujet.motCle).filter((t) => t.length > 2));
  const partage = (q: string) => significantKeywordTokens(q).some((t) => mots.has(t));
  const vues = new Set<string>([sujet.question.trim().toLowerCase()]);
  const sortie: Question[] = [];
  const ajouter = (question: string, origine: Question["origine"], reference: string) => {
    const q = question.trim().replace(/\s+/g, " ");
    const cle = q.toLowerCase().replace(/\s*\?$/, "");
    if (q.length < 8 || q.length > 300 || reference.trim() === "") return;
    if (contientDonneePersonnelle(q) || vues.has(cle) || !partage(q)) return;
    if (sortie.length >= MAX_QUESTIONS_CONNUES) return;
    vues.add(cle);
    sortie.push({ question: q, origine, reference: reference.trim().slice(0, 300) });
  };
  for (const r of sources.requetesSearchConsole ?? []) {
    if (RE_FORME_QUESTION.test(r.requete)) ajouter(r.requete, "search-console", r.requete);
  }
  for (const b of sources.besoinsReserve ?? []) {
    ajouter(b.question, "autre-source", `reserve:${b.id ?? "besoin"}`);
  }
  return sortie;
}

/**
 * `Besoin` de l'orchestrateur pour un sujet du plan 365.
 *  - `noteTerrain` : TOUJOURS `null` (aucune note n'existe ni n'est demandée) ;
 *  - `donneePropreDisponible` : `false` tant qu'aucune donnée propre réelle n'existe ;
 *  - `questionsConnues` : vide sans `sources` ; sinon les vraies questions (voir `questionsConnuesDepuis`) ;
 *  - l'angle, la longueur, les liens et les sources du plan passent en DONNÉES (`contextePlan`).
 */
export function besoinDepuisSujetPlan365(
  sujet: SujetPlan365,
  contenuId: string,
  sources?: SourcesQuestionsConnuesPures,
): Besoin {
  const tacheSujet = tacheDuSujet(sujet);
  return {
    contenuId,
    strateg: {
      besoin: {
        question: sujet.question,
        origine: "plan-editorial",
        reference: `${PREFIXE_REFERENCE_PLAN365}${sujet.id}`,
      },
      noteTerrain: null,
      questionsConnues: questionsConnuesDepuis(sujet, sources),
      donneePropreDisponible: false,
      contextePlan: contextePlanDepuisSujet(sujet),
    },
    sujetSensible: sujetPlan365Sensible(sujet),
    ...(sujet.secteurSlug ? { secteurSlug: sujet.secteurSlug } : {}),
    ...(tacheSujet !== null ? { tacheSujet } : {}),
  };
}

// ── Contenu relu -> GeneratorOutput ───────────────────────────────────────────

export interface SortieChaine {
  readonly version: 1;
  readonly issue: "a_relire";
  readonly coutUsd: number;
  readonly parRole: Readonly<Partial<Record<RoleChaine, number>>>;
  readonly reecritures: number;
  readonly note: number;
  readonly versionPorte: string;
  /**
   * C44 : posé (à `true`) quand un défaut de FOND n'a pas pu être réécrit : relecture humaine
   * obligatoire, jamais de publication automatique. Marqueur à lire par la publication (lot 2).
   */
  readonly relectureObligatoire?: true;
  /** Rien à signaler (voir `ContenuARelire.sansReserve`) : preuve lue par la publication. */
  readonly sansReserve?: true;
  /** Nombre de sources du dossier, seulement quand il est sous l'objectif. */
  readonly sourcesDossier?: number;
  /** Nombres et codes seulement, jamais de texte de contenu. */
  readonly journal: ReadonlyArray<string>;
}

export type SortieGeneratorChaine = GeneratorOutput & {
  readonly chaine: SortieChaine;
  /** Mot-clé principal : la porte (B04, B05) le relit à la publication. */
  readonly primaryKeyword: string;
  /** Motif du refus des candidats au metaTitle (B11 l'affiche au lieu de « à rédiger »). */
  readonly metaTitleRejet?: string;
  /** B07 : apports relevés avant l'assainissement (jamais dans le HTML publié). */
  readonly apportsMarques: ReadonlyArray<{ readonly type: string; readonly html: string }>;
};

export interface MetaSortieChaine {
  readonly parRole?: Readonly<Partial<Record<RoleChaine, number>>>;
  readonly journal?: ReadonlyArray<string>;
}

/** Ce que la fiche du job garde d'une correction à relire (champs absents : non écrits). */
export function correctionPourLaFiche(c: CorrectionARelire) {
  return {
    section: c.section,
    probleme: c.probleme,
    // La raison en clair : c'est elle que l'écran d'approbation montre à la personne qui relit.
    ...(c.attendu ? { attendu: c.attendu } : {}),
    demandeePar: c.demandeePar,
    ...(c.nature !== undefined ? { nature: c.nature } : {}),
    ...(c.motif !== undefined ? { motif: c.motif } : {}),
    ...(c.phrase !== undefined ? { phrase: c.phrase } : {}),
    ...(c.critere !== undefined ? { critere: c.critere } : {}),
  };
}

/** Posé sur la sortie quand le dossier est sous l'objectif : la porte lit ce nombre (B11, sources). */
export function marqueurSources(contenu: ContenuARelire): { sourcesDossier?: number } {
  const signale = (contenu.correctionsARelire ?? []).some(
    (c) => c.probleme === CODE_PEU_DE_SOURCES,
  );
  return signale ? { sourcesDossier: nombreDeSources(contenu.faits) } : {};
}

const echapperHtml = (t: string) =>
  t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * Les faits dont la source figure dans l'article : page liée dans le corps ou la FAQ, ou éditeur
 * nommé dans le texte (sauf si une autre de ses pages est déjà liée : c'est elle qu'on a citée).
 */
function faitsCites<F extends { url: string; editeur?: string | null }>(
  faits: ReadonlyArray<F>,
  textes: ReadonlyArray<string>,
): F[] {
  const html = textes.join(" ").replace(/&amp;/g, "&");
  const liens = new Set([...html.matchAll(/href=["']([^"']+)["']/gi)].map((m) => m[1]));
  const lu = ` ${texteBrut(html).toLowerCase()} `;
  const nomme = (nom: string) =>
    new RegExp(
      `(?<![\\p{L}\\p{N}])${nom.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`,
      "u",
    ).test(lu);
  const dejaLies = new Set(faits.filter((f) => liens.has(f.url)).map((f) => f.editeur));
  return faits.filter(
    (f) =>
      liens.has(f.url) || (!dejaLies.has(f.editeur) && nomme(f.editeur?.trim() || hoteDe(f.url))),
  );
}

function texteBrut(html: string): string {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ")
    .trim();
}

/** Retire les liens interdits (/appel, Calendly, schéma douteux) en gardant leur texte. */
function retirerLiensInterdits(html: string): { html: string; retires: number } {
  let retires = 0;
  const sortie = html.replace(
    /<a\b[^>]*?\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')[^>]*>([\s\S]*?)<\/a>/gi,
    (tout, dq: string | undefined, sq: string | undefined, interieur: string) => {
      if (!hrefInterdit(dq ?? sq ?? "")) return tout;
      retires += 1;
      return interieur;
    },
  );
  return { html: sortie, retires };
}

function hoteDe(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/**
 * `metaTitle` tiré de la question du plan : la question ENTIÈRE, ou le préfixe exact qui précède
 * « : », « — » ou « – », s'il fait de 38 à 45 caractères et passe `verifierMetaTitre`. Sinon `null` :
 * on ne coupe JAMAIS (règle titre unique), la porte B11 retient alors l'article avec un motif lisible.
 */
export function metaTitleDepuisQuestion(question: string, motCle?: string | null): string | null {
  return extraireUniteEntiere(question, motCle);
}

export { choisirMetaTitre };
export type { SourceMetaTitre };

/**
 * Sortie du worker de génération pour un contenu que la chaîne a relu.
 *  - `title` = la question du plan (titre imposé), même si le H1 du brief diffère : l'écart est écrit
 *    au journal ; `slug` = `slugSeo(motCle)` ; `metaTitle` rédigé, de 38 à 45 caractères, jamais coupé (`""` si aucun candidat : B11 retient) ;
 *  - HTML assaini (`sanitizeContentGenHtmlSansH1`), liens interdits retirés, section Sources posée
 *    d'après les faits du dossier liés ou nommés dans l'article ; scores par les mêmes fonctions que le dépôt ;
 *  - ne pose JAMAIS `factCheckClaudePasse` : ce marqueur reste réservé au fact-check Claude, en
 *    aval (§ 3.5) ; la garde « faits + porte » de #3024 n'est donc pas affaiblie.
 */
export function sortieDepuisContenu(
  contenu: ContenuARelire,
  sujet: SujetPlan365,
  meta: MetaSortieChaine = {},
): SortieGeneratorChaine {
  const journal: string[] = [...(meta.journal ?? [])];
  const titre = sujet.question;
  if (contenu.titre.trim() !== titre.trim()) {
    journal.push("titre_du_brief_remplace_par_la_question_du_plan");
  }

  const slug = slugSeo(sujet.motCle);
  const choix = choisirMetaTitre({
    impose: sujet.metaTitre,
    brief: contenu.metaTitre,
    question: titre,
    motCle: sujet.motCle,
  });
  journal.push(...choix.ecartes);
  // `null` : aucun candidat sans défaut. On ne coupe pas ; B11 retient (« metaTitle à rédiger »).
  const metaTitle = choix.metaTitle ?? "";

  // B07 : l'assainissement retire les commentaires, donc les marqueurs d'apport. On relève les
  // apports AVANT, on les assainit un à un, et on les garde dans la sortie (jamais dans le HTML).
  const apportsMarques = apportsAConserver(contenu.article.bodyHtml).map((a) => ({
    type: a.type,
    html: sanitizeContentGenHtml(a.html),
  }));
  const assaini = sanitizeContentGenHtmlSansH1(contenu.article.bodyHtml);
  const sansInterdits = retirerLiensInterdits(assaini);
  if (sansInterdits.retires > 0) journal.push(`liens_interdits_retires:${sansInterdits.retires}`);
  const nonTestables = (contenu.correctionsARelire ?? []).filter(
    (c) => c.probleme === "lien_non_testable",
  ).length;
  if (nonTestables > 0) journal.push(`lien_non_testable:${nonTestables}`);
  // Doutes et avis du vérificateur : la console les lit avec leur motif, leur phrase et leur critère.
  const aRelire = (contenu.correctionsARelire ?? [])
    .filter(estAvisPourRelecteur)
    .map(correctionPourLaFiche);

  const vus = new Set<string>();
  const sources: Array<{ url: string; title: string }> = [];
  for (const f of faitsCites(contenu.faits, [
    contenu.article.directAnswer,
    contenu.article.bodyHtml,
    ...contenu.article.faq.flatMap((q) => [q.question, q.answer]),
  ])) {
    if (vus.has(f.url)) continue;
    vus.add(f.url);
    sources.push({ url: f.url, title: echapperHtml(f.editeur ?? hoteDe(f.url)) });
  }
  const sansRepetes = retirerLiensRepetes(sansInterdits.html);
  if (sansRepetes.retires > 0) journal.push(`liens_repetes_retires:${sansRepetes.retires}`);
  const bodyHtml = appendSourcesSection(sansRepetes.html, sources, null, { toutesLues: true });
  const bodyText = texteBrut(bodyHtml);
  const wordCount = bodyText.split(/\s+/).filter(Boolean).length;

  const pointCle = pointCleDepuis(contenu.article.directAnswer);
  const faq = contenu.article.faq.map((f) => ({ question: f.question, answer: f.answer }));
  const internalLinkCount = (bodyHtml.match(/<a\b[^>]*href="\/[^"]*"/gi) ?? []).length;
  const citationCount = (bodyHtml.match(/<a\b[^>]*href="https?:\/\//gi) ?? []).length;
  const readability = computeReadabilityFr(bodyText);
  const seo = computeSeoScore({
    title: titre,
    metaDescription: contenu.metaDescription,
    bodyHtml,
    bodyText,
    auxBodyText: buildAuxBodyText({
      directAnswer: contenu.article.directAnswer,
      faq: faq.map((f) => ({ q: f.question, a: f.answer })),
      keyTakeaway: pointCle,
    }),
    directAnswer: contenu.article.directAnswer,
    faqCount: faq.length,
    internalLinkCount,
    citationCount,
    primaryKeyword: titre,
    searchIntent: sujet.intention === "information" ? "informational" : "commercial_investigation",
    ...articlePageSeoDefaults(slug, "blog_from_title"),
  });
  const quality = qualityFromScores(seo.score, readability.score, true);

  return {
    title: titre,
    metaTitle,
    ...(!metaTitle && choix.motifRejet ? { metaTitleRejet: choix.motifRejet } : {}),
    metaDescription: contenu.metaDescription,
    slug,
    directAnswer: contenu.article.directAnswer,
    // B11 exige un point clé de 5 mots ; il est tiré de la réponse directe (aucun mot ajouté).
    ...(pointCle !== undefined ? { keyTakeaway: pointCle } : {}),
    bodyHtml,
    bodyText,
    faq,
    tags: [sujet.motCle],
    // Mot-clé principal : la porte (B04, B05) le relit à la publication ; sans lui, « indisponible ».
    primaryKeyword: sujet.motCle,
    apportsMarques,
    indexationTier: quality >= 70 ? "tier_1_indexable" : "tier_2_noindex_follow",
    qualityScore: quality,
    seoScore: seo.score,
    readabilityScore: readability.score,
    wordCount,
    readingTimeMinutes: Math.max(1, Math.round(wordCount / 200)),
    totalTokens: 0,
    totalCostUsd: contenu.coutUsd,
    citations: [],
    chaine: {
      version: 1,
      issue: "a_relire",
      coutUsd: contenu.coutUsd,
      parRole: meta.parRole ?? {},
      reecritures: contenu.reecrituresFaites,
      note: contenu.note,
      versionPorte: contenu.versionPorte,
      ...(contenu.relectureObligatoire ? { relectureObligatoire: true as const } : {}),
      ...(contenu.sansReserve && aRelire.length === 0 ? { sansReserve: true as const } : {}),
      ...marqueurSources(contenu),
      // C44 : les avis « à nuancer » se lisent sur la fiche du job (panneau « Chaîne »).
      ...(aRelire.length > 0 ? { corrections: aRelire } : {}),
      journal,
    },
  };
}
