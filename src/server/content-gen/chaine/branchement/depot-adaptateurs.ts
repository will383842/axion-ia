/**
 * Adaptateurs purs de la voie dépôt (lot L6a, conception du branchement § 3.3). Aucune
 * entrée-sortie, aucun accès à l'environnement.
 *
 *  - `articleDeposeDepuisSortie` : sortie persistée du dépôt -> `ArticleDepose` de `lancerRelecture` ;
 *  - `sortieDepotApresRelecture` : contenu relu -> nouvelle sortie du job, qui GARDE les choix de
 *    l'auteur (titre, slug, méta, étiquettes, photo, empreinte de structure) et ne remplace que le
 *    texte et ses scores. Elle ne pose jamais `factCheckClaudePasse` (réservé au fact-check Claude).
 */

import type { SujetPlan365 } from "../../plan-365/types";
import type { ArticleDepose, ContenuARelire } from "../orchestrateur";
import { GABARITS_REGLES } from "../roles/structure-hn";
import type { StructureBrief } from "../roles/strateg-brief";
import {
  sortieDepuisContenu,
  sujetPlan365Sensible,
  type MetaSortieChaine,
  correctionPourLaFiche,
  marqueurSources,
} from "./adaptateurs";

const SOURCES_MAX = 5;
const PLAN_H2_MAX = 20;

const texteSimple = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();

const chaine = (v: unknown): string => (typeof v === "string" ? v : "");

/** H2 du corps, dans l'ordre : le plan réel de l'article de l'auteur. */
export function intitulesH2(bodyHtml: string): string[] {
  return [...bodyHtml.matchAll(/<h2\b[^>]*>([\s\S]*?)<\/h2>/gi)]
    .map((m) => texteSimple(m[1] ?? ""))
    .filter((t) => t !== "");
}

/** Sources déclarées : liens https de la section « Sources » (la dernière), 5 au plus. */
export function sourcesDeclarees(
  bodyHtml: string,
): Array<{ readonly url: string; readonly titre: string }> {
  const debut = bodyHtml.search(/<h2\b[^>]*>\s*Sources?\s*<\/h2>/i);
  if (debut < 0) return [];
  const sortie: Array<{ url: string; titre: string }> = [];
  const vus = new Set<string>();
  for (const m of bodyHtml
    .slice(debut)
    .matchAll(/<a\b[^>]*\bhref="(https?:\/\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)) {
    const url = m[1]!;
    if (vus.has(url)) continue;
    vus.add(url);
    sortie.push({ url, titre: texteSimple(m[2] ?? "") || url });
    if (sortie.length >= SOURCES_MAX) break;
  }
  return sortie;
}

/** Chemins internes `/fr/…` présents dans le corps, distincts, jamais /appel. */
function liensInternesPresents(bodyHtml: string): string[] {
  const vus = new Set<string>();
  for (const m of bodyHtml.matchAll(/<a\b[^>]*\bhref="(\/fr(?:\/[^"#?]*)?)"/gi)) {
    if (!/^\/fr\/appel(\/|$)/.test(m[1]!)) vus.add(m[1]!);
  }
  return [...vus].slice(0, 10);
}

/** Structure reconstituée d'un article déjà écrit : jamais d'angle, de page lue ni de question inventés. */
export function structureDepuisArticle(
  bodyHtml: string,
  sujet: SujetPlan365,
  mots: number,
): StructureBrief {
  const regles = GABARITS_REGLES["guide"];
  return {
    versionStructure: 1,
    intention: sujet.intention === "information" ? "informational" : "commercial_investigation",
    gabaritCible: "guide",
    h1: sujet.question,
    lecteur: {
      profil: sujet.cible === "TPE" ? "tpe" : "pme",
      metier: sujet.secteurSlug ?? "dirigeant",
    },
    angleUnique: sujet.question,
    lacunesConcurrents: [],
    pagesLues: [],
    formatDominant: "autre",
    ecartFormat: null,
    questionPrincipale: 0,
    questionsEcartees: [],
    faitsACollecter: [],
    planHn: intitulesH2(bodyHtml)
      .filter((t) => !/^sources?$/i.test(t))
      .slice(0, PLAN_H2_MAX)
      .map((intitule) => ({
        type: "informatif" as const,
        intitule: intitule.slice(0, 200),
        question: null,
        blocAttendu: null,
      })),
    faqPrevue: [],
    apportsReserves: [],
    appelAction: sujet.cta,
    liensInternes: liensInternesPresents(bodyHtml),
    // La longueur de l'auteur n'est pas jugée contre le gabarit : la fourchette l'englobe.
    fourchetteMots: {
      min: Math.max(1, Math.min(regles.repliMin, Math.floor(mots * 0.8))),
      max: Math.max(regles.repliMax, Math.ceil(mots * 1.2)),
      methode: "repli-gabarit",
      mediane: null,
      pagesRetenues: 0,
    },
  };
}

/** `null` si la sortie du dépôt est inexploitable (le job passe alors en relecture humaine). */
export function articleDeposeDepuisSortie(
  sortie: unknown,
  sujet: SujetPlan365,
  contenuId: string,
): ArticleDepose | null {
  if (typeof sortie !== "object" || sortie === null || Array.isArray(sortie)) return null;
  const s = sortie as Record<string, unknown>;
  const bodyHtml = chaine(s["bodyHtml"]);
  const directAnswer = chaine(s["directAnswer"]);
  if (bodyHtml.trim() === "" || directAnswer.trim() === "") return null;
  const faq = (Array.isArray(s["faq"]) ? s["faq"] : [])
    .map((f) => ({
      question: chaine((f as Record<string, unknown> | null)?.["question"]),
      answer: chaine((f as Record<string, unknown> | null)?.["answer"]),
    }))
    .filter((f) => f.question !== "" && f.answer !== "");
  const mots = texteSimple(bodyHtml).split(" ").filter(Boolean).length;
  return {
    contenuId,
    titre: sujet.question,
    article: { directAnswer, bodyHtml, faq, h1DansSortieBrute: false },
    sourcesDeclarees: sourcesDeclarees(bodyHtml),
    structure: structureDepuisArticle(bodyHtml, sujet, mots),
    sujetSensible: sujetPlan365Sensible(sujet),
    ...(sujet.secteurSlug ? { secteurSlug: sujet.secteurSlug } : {}),
    motCle: sujet.motCle,
  };
}

/** Texte de la sortie à écraser : seuls ces champs changent, tout le reste est le choix de l'auteur. */
const CHAMPS_TEXTE = [
  "directAnswer",
  "bodyHtml",
  "bodyText",
  "faq",
  "wordCount",
  "readingTimeMinutes",
  "seoScore",
  "readabilityScore",
  "qualityScore",
] as const;

export interface AvantApres {
  readonly directAnswer: string;
  readonly bodyHtml: string;
  readonly faq: ReadonlyArray<{ readonly question: string; readonly answer: string }>;
}

/**
 * Nouvelle sortie du job après relecture. Si R4 a réécrit (`reecritures > 0`), le texte d'AVANT est
 * gardé dans `chaine.avant` (écart avant/après visible dans la console, décision Q5).
 */
export function sortieDepotApresRelecture(
  original: Record<string, unknown>,
  contenu: ContenuARelire,
  sujet: SujetPlan365,
  meta: MetaSortieChaine = {},
): Record<string, unknown> {
  // Le corps de l'auteur a déjà sa section « Sources » : la chaîne n'en ajoute pas une seconde.
  const sourcesDeLAuteur = /<h2\b[^>]*>\s*Sources?\s*<\/h2>/i.test(contenu.article.bodyHtml);
  const calculee = sortieDepuisContenu(
    sourcesDeLAuteur ? { ...contenu, faits: [] } : contenu,
    sujet,
    meta,
  ) as unknown as Record<string, unknown>;
  const fusion: Record<string, unknown> = { ...original };
  // Le texte change : une preuve de fact-check antérieure ne vaut plus rien (seul le fact-check
  // Claude, rejoué par le worker, repose ce marqueur).
  delete fusion["factCheckClaudePasse"];
  delete fusion["factCheckAffirmationsVerifiees"];
  for (const k of CHAMPS_TEXTE) fusion[k] = calculee[k];
  // Le manque de sources se compte sur le VRAI dossier, même quand la section de l'auteur est gardée.
  const chaineSortie = {
    ...(calculee["chaine"] as Record<string, unknown>),
    ...marqueurSources(contenu),
  };
  const avant: AvantApres | null =
    contenu.reecrituresFaites > 0
      ? {
          directAnswer: chaine(original["directAnswer"]),
          bodyHtml: chaine(original["bodyHtml"]),
          faq: (Array.isArray(original["faq"]) ? original["faq"] : []) as AvantApres["faq"],
        }
      : null;
  fusion["chaine"] = {
    ...chaineSortie,
    voie: "depot",
    ...(avant ? { avant } : {}),
    ...(contenu.correctionsARelire && contenu.correctionsARelire.length > 0
      ? {
          corrections: contenu.correctionsARelire.map(correctionPourLaFiche),
        }
      : {}),
  };
  return fusion;
}
