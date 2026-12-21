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
import type { Besoin, ContenuARelire } from "../orchestrateur";
import { hrefInterdit, type RoleChaine } from "../roles/commun";
import { PREFIXE_REFERENCE_PLAN365, type ContextePlan365 } from "../roles/strateg-brief";
import {
  extraireUniteEntiere,
  verifierMetaTitre,
  type DefautMetaTitre,
} from "../../shared/titre-unique";
import { slugSeo } from "./slug-seo";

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

export function contextePlanDepuisSujet(sujet: SujetPlan365): ContextePlan365 {
  return {
    angle: sujet.angle?.trim() ? sujet.angle.trim() : null,
    longueurCible: typeof sujet.longueurCible === "number" ? sujet.longueurCible : null,
    liensInternes: liensInternesDuPlan(sujet),
    sourcesOfficielles: [...(sujet.sourcesOfficielles ?? [])],
    ...(sujet.motCle?.trim() ? { motCle: sujet.motCle.trim() } : {}),
    ...(sujet.metaTitre?.trim() ? { metaTitreImpose: sujet.metaTitre.trim() } : {}),
  };
}

/**
 * `Besoin` de l'orchestrateur pour un sujet du plan 365.
 *  - `noteTerrain` : TOUJOURS `null` (aucune note n'existe ni n'est demandée) ;
 *  - `donneePropreDisponible` : `false` tant qu'aucune donnée propre réelle n'existe ;
 *  - `questionsConnues` : vide, le plan ne porte aucune question réelle de plus que la sienne ;
 *  - l'angle, la longueur, les liens et les sources du plan passent en DONNÉES (`contextePlan`).
 */
export function besoinDepuisSujetPlan365(sujet: SujetPlan365, contenuId: string): Besoin {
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
      questionsConnues: [],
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
  /** Nombres et codes seulement, jamais de texte de contenu. */
  readonly journal: ReadonlyArray<string>;
}

export type SortieGeneratorChaine = GeneratorOutput & {
  readonly chaine: SortieChaine;
  /** Mot-clé principal : la porte (B04, B05) le relit à la publication. */
  readonly primaryKeyword: string;
  /** B07 : apports relevés avant l'assainissement (jamais dans le HTML publié). */
  readonly apportsMarques: ReadonlyArray<{ readonly type: string; readonly html: string }>;
};

export interface MetaSortieChaine {
  readonly parRole?: Readonly<Partial<Record<RoleChaine, number>>>;
  readonly journal?: ReadonlyArray<string>;
}

const echapperHtml = (t: string) =>
  t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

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
export function metaTitleDepuisQuestion(question: string): string | null {
  return extraireUniteEntiere(question);
}

export type SourceMetaTitre = "csv" | "brief" | "question" | "aucune";

/**
 * Choix du metaTitle, dans l'ordre : celui du plan (CSV), celui du stratège (brief), l'unité entière
 * de la question, sinon `null`. Un candidat sans défaut est retenu tel quel ; chaque candidat écarté
 * est rendu dans `ecartes` (« meta_titre_ecarte:<source>:<défauts> ») pour le journal.
 */
export function choisirMetaTitre(e: {
  impose?: string | null | undefined;
  brief?: string | null | undefined;
  question: string;
  motCle: string;
}): {
  metaTitle: string | null;
  source: SourceMetaTitre;
  defauts: DefautMetaTitre[];
  ecartes: string[];
} {
  const ecartes: string[] = [];
  const defautsRetenus: DefautMetaTitre[] = [];
  const essais: Array<[SourceMetaTitre, string | null | undefined]> = [
    ["csv", e.impose],
    ["brief", e.brief],
  ];
  for (const [source, brut] of essais) {
    const mt = brut?.trim();
    if (!mt) continue;
    const defauts = verifierMetaTitre(mt, { motCle: e.motCle });
    if (defauts.length === 0) return { metaTitle: mt, source, defauts: [], ecartes };
    ecartes.push(`meta_titre_ecarte:${source}:${defauts.join(",")}`);
    defautsRetenus.push(...defauts);
  }
  const depuisQuestion = metaTitleDepuisQuestion(e.question);
  if (depuisQuestion)
    return { metaTitle: depuisQuestion, source: "question", defauts: [], ecartes };
  return { metaTitle: null, source: "aucune", defauts: [...new Set(defautsRetenus)], ecartes };
}

/**
 * Sortie du worker de génération pour un contenu que la chaîne a relu.
 *  - `title` = la question du plan (titre imposé), même si le H1 du brief diffère : l'écart est écrit
 *    au journal ; `slug` = `slugSeo(motCle)` ; `metaTitle` rédigé, de 38 à 45 caractères, jamais coupé (`""` si aucun candidat : B11 retient) ;
 *  - HTML assaini (`sanitizeContentGenHtmlSansH1`), liens interdits retirés, section Sources posée
 *    d'après les faits du dossier ; scores par les mêmes fonctions que le dépôt ;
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

  const vus = new Set<string>();
  const sources: Array<{ url: string; title: string }> = [];
  for (const f of contenu.faits) {
    if (vus.has(f.url)) continue;
    vus.add(f.url);
    sources.push({ url: f.url, title: echapperHtml(f.editeur ?? hoteDe(f.url)) });
  }
  const bodyHtml = appendSourcesSection(sansInterdits.html, sources);
  const bodyText = texteBrut(bodyHtml);
  const wordCount = bodyText.split(/\s+/).filter(Boolean).length;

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
      keyTakeaway: undefined,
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
    metaDescription: contenu.metaDescription,
    slug,
    directAnswer: contenu.article.directAnswer,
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
      journal,
    },
  };
}
