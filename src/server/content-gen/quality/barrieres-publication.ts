/**
 * Content Generator — barrières de publication (lot L2 de l'audit du 24/10/2026).
 *
 * Avant ce module, un article pouvait partir en publication automatique avec :
 * une « Section indisponible » dans le corps, moins de sections que le plan,
 * un corps de soft-404, aucun fait de la base de connaissances derrière lui,
 * ou une accroche recopiée sur un article déjà en ligne.
 *
 * Chaque barrière ENVOIE EN RELECTURE HUMAINE (`needs_review`) : aucune ne
 * dé-indexe quoi que ce soit. Décision de Will (17/06/2026) : « tout
 * indexable ». Le niveau d'indexation n'est donc PAS touché ici ; le plancher
 * de mots est une barrière de relecture, pas un noindex.
 *
 * Contient aussi :
 *  - le contrôle de surface rejoué par le worker de PUBLICATION à partir du JSON
 *    persisté (`sortieDepuisJson` + `controlerSurfacePublication`) ;
 *  - la décision de la garde de fact-check avant publication.
 *
 * Fonctions pures : aucune base, aucun Next.
 */

import {
  detecterInterditsSurface,
  type OptionsInterdits,
} from "@/lib/contenu/interdits-publication";
import {
  chiffreDansExtraitActif,
  controlerChiffresDansExtrait,
} from "../fact-check/chiffres-dans-extrait";
import { evaluerTexteABlanc, messageRetenue } from "../porte-qualite/a-blanc";
import type { EntreeLien } from "../porte-qualite/preparer-sortie";
import type { ReglagesPorte } from "../porte-qualite/reglages";
import type { GeneratorOutput } from "../generators/types";
import { extraitDe } from "../links/extraits-sources";
import { verifierAccrocheTropProche } from "./anti-redite-accroche";
import {
  fautesFormulesRefusees,
  surfaceDepuisSortie,
  type SortiePourSurface,
} from "./doctrine-surface";
import { evaluateSoft404 } from "./soft-404-gate";
import { controlerLisibiliteV2 } from "./lisibilite-v2";
import { detecterTutoiement } from "./vouvoiement";

/** Plancher de mots des articles longs : en dessous, relecture humaine. */
export const PLANCHER_MOTS_RELECTURE = 850;

/**
 * Types dont le générateur exige lui-même ≥ 850 mots (`MIN_WORD_COUNT` des
 * générateurs blog et du guide pilier). Les actualités RSS, les FAQ, les
 * définitions et les pages de données sont plus courtes par nature : pas de
 * plancher pour eux.
 */
export const TYPES_PLANCHER_MOTS: ReadonlySet<string> = new Set([
  "blog_article",
  "blog_from_keywords",
  "blog_from_title",
  "comparison",
  "guide_pilier",
  "barometer_insight",
]);

/**
 * Types qui ne s'appuient pas sur la base de connaissances : les actualités
 * (une dépêche figée) et l'analyse de l'Observatoire (données chiffrées de
 * l'Observatoire, `kbEntryIds` vaut toujours []).
 */
export const TYPES_SANS_FAIT_DE_BASE: ReadonlySet<string> = new Set([
  "blog_from_rss",
  "barometer_insight",
]);

export type CodeBarriere =
  | "section-indisponible"
  | "sortie-tronquee"
  | "h2-hors-plan"
  | "soft-404"
  | "aucun-fait-de-base"
  | "accroche-trop-proche"
  | "moins-de-850-mots"
  | "fidelite-kb"
  | "fidelite-llm"
  | "fact-check-claude"
  | "journee-ia"
  | "equipe-editoriale"
  | "lisibilite-v2"
  | "image-hero"
  | "part-recopiee"
  | "porte-qualite"
  | "chiffre-absent-extrait";

export interface BarriereRelecture {
  readonly code: CodeBarriere;
  /** Libellé en français simple, repris dans le journal (`blockCauses`). */
  readonly libelle: string;
  /** Détail chiffré pour le journal. */
  readonly detail?: Record<string, unknown>;
}

export type SortiePourBarrieres = Pick<
  GeneratorOutput,
  | "directAnswer"
  | "bodyHtml"
  | "faq"
  | "wordCount"
  | "kbEntryIds"
  | "plannedH2Count"
  | "sortieTronquee"
> &
  // Lus seulement par la barrière « porte-qualite » : optionnels, les autres appelants n'en fournissent pas.
  Partial<Pick<GeneratorOutput, "title" | "metaTitle" | "metaDescription">>;

export interface EntreeBarrieres {
  readonly contentType: string;
  readonly output: SortiePourBarrieres;
  /** Articles déjà publiés (slug → texte), tel que chargé par `loadPlagiarismCorpus`. */
  readonly corpus: ReadonlyMap<string, string>;
  /** Le job est ancré sur une ville (cas local), ce qui abaisse le seuil soft-404. */
  readonly ancreVille: boolean;
  /** Porte qualité allumée (`CONTENT_PORTE_QUALITE === "true"`) et ses réglages. Absent = pas de contrôle. */
  readonly porte?: {
    readonly reglages: ReglagesPorte;
    readonly entreeJob: Record<string, unknown> | null;
    readonly catalogue: ReadonlyArray<EntreeLien>;
    readonly maintenant: Date;
    readonly env: Readonly<Record<string, string | undefined>>;
  };
}

/** Nombre de `<h2>` ouvrants dans un HTML. */
export function compterH2(html: string): number {
  return (html.match(/<h2\b/gi) ?? []).length;
}

/**
 * C44 lot 2 : barrières de FORME. Elles préviennent (journal, notes) mais ne retiennent jamais un
 * article. Toute autre barrière reste bloquante : sortie tronquée, section indisponible, soft-404, aucun
 * fait de base, porte qualité, fidélité aux fiches, fact-check Claude (FOND (c)), Journée IA (politique
 * du propriétaire), équipe éditoriale.
 */
export const CODES_BARRIERE_AVERTISSEMENT: ReadonlySet<CodeBarriere> = new Set<CodeBarriere>([
  "moins-de-850-mots",
  "h2-hors-plan",
  "accroche-trop-proche",
  "lisibilite-v2",
  "image-hero",
]);

export interface BarrieresSeparees {
  readonly bloquantes: BarriereRelecture[];
  readonly avertissements: BarriereRelecture[];
}

/** Sépare une liste de barrières en bloquantes (FOND) et avertissements (FORME). */
export function separerBarrieres(liste: ReadonlyArray<BarriereRelecture>): BarrieresSeparees {
  const bloquantes: BarriereRelecture[] = [];
  const avertissements: BarriereRelecture[] = [];
  for (const b of liste)
    (CODES_BARRIERE_AVERTISSEMENT.has(b.code) ? avertissements : bloquantes).push(b);
  return { bloquantes, avertissements };
}

/** Deux listes : `bloquantes` retiennent l'article, `avertissements` sont seulement notés. */
export function evaluerBarrieres(entree: EntreeBarrieres): BarrieresSeparees {
  return separerBarrieres(evaluerBarrieresRelecture(entree));
}

/** Liste TOUTES les barrières franchies (bloquantes et avertissements) ; vide = rien à signaler. */
export function evaluerBarrieresRelecture(entree: EntreeBarrieres): BarriereRelecture[] {
  const { contentType, output, corpus } = entree;
  const html = output.bodyHtml ?? "";
  const barrieres: BarriereRelecture[] = [];

  // Lot CG-L23 : une sortie du modèle coupée par la limite de jetons, restée
  // coupée après les relances, n'est jamais publiée toute seule.
  if (output.sortieTronquee === true) {
    barrieres.push({
      code: "sortie-tronquee",
      libelle:
        "Texte coupé par la limite de longueur du modèle, même après relance (contenu possiblement incomplet)",
    });
  }

  if (/section\s+indisponible/i.test(html)) {
    barrieres.push({
      code: "section-indisponible",
      libelle: "Section indisponible dans le texte (une partie n'a pas pu être rédigée)",
    });
  }

  // On ne regarde que le MANQUE de sections : la source et l'appel à l'action
  // injectés après la rédaction peuvent légitimement ajouter un <h2>.
  const prevus = output.plannedH2Count;
  if (typeof prevus === "number" && prevus > 0) {
    const obtenus = compterH2(html);
    if (obtenus < prevus) {
      barrieres.push({
        code: "h2-hors-plan",
        libelle: `Sections manquantes (${obtenus} titres h2 pour ${prevus} prévus au plan)`,
        detail: { h2_prevus: prevus, h2_obtenus: obtenus },
      });
    }
  }

  const soft404 = evaluateSoft404({
    wordCount: output.wordCount,
    hasFullLocalBusinessJsonLd: false,
    hasLocalCase: entree.ancreVille,
    faqCount: (output.faq ?? []).length,
  });
  if (soft404.isSoft404) {
    barrieres.push({
      code: "soft-404",
      libelle: `Texte trop court pour une page utile (${output.wordCount} mots, seuil ${soft404.threshold})`,
      detail: { mots: output.wordCount, seuil: soft404.threshold },
    });
  }

  // Porte qualité jouée À BLANC sur le texte final : un défaut que le worker de publication
  // retiendrait de toute façon est annoncé à la génération, avec sa cause. Actualités seulement
  // dans ce lot ; les autres types : à décider par Will. N'écrit rien.
  if (entree.porte && contentType === "blog_from_rss") {
    const { echecs } = evaluerTexteABlanc({
      contentType,
      sortie: output as unknown as Record<string, unknown>,
      ...entree.porte,
    });
    if (echecs.length > 0) {
      barrieres.push({
        code: "porte-qualite",
        libelle: messageRetenue(echecs),
        detail: { ids: echecs.map((e) => e.id) },
      });
    }
  }

  // Décision Will « tout indexable » : ce plancher n'envoie qu'en RELECTURE.
  if (TYPES_PLANCHER_MOTS.has(contentType) && output.wordCount < PLANCHER_MOTS_RELECTURE) {
    barrieres.push({
      code: "moins-de-850-mots",
      libelle: `Moins de ${PLANCHER_MOTS_RELECTURE} mots (${output.wordCount}) pour un article long`,
      detail: { mots: output.wordCount, plancher: PLANCHER_MOTS_RELECTURE },
    });
  }

  // `kbEntryIds` absent = le générateur ne trace pas la base : on ne peut pas
  // juger, on ne bloque pas. Seul un tableau VIDE est « aucun fait de base ».
  if (
    !TYPES_SANS_FAIT_DE_BASE.has(contentType) &&
    Array.isArray(output.kbEntryIds) &&
    output.kbEntryIds.length === 0
  ) {
    barrieres.push({
      code: "aucun-fait-de-base",
      libelle: "Aucun fait de la base de connaissances derrière cet article",
    });
  }

  const accroche = verifierAccrocheTropProche(
    { directAnswer: output.directAnswer, bodyHtml: html },
    corpus,
  );
  if (accroche.bloque) {
    barrieres.push({
      code: "accroche-trop-proche",
      libelle: `Accroche trop proche d'un article déjà publié (${Math.round(accroche.similarite * 100)} %, /${accroche.slugProche ?? "?"})`,
      detail: {
        similarite: accroche.similarite,
        slug_proche: accroche.slugProche,
        source: accroche.source,
      },
    });
  }

  // Lisibilité V2 (CONTENU_LISIBILITE_V2) : texte pénible à lire → relecture, jamais refus.
  // Interrupteur éteint : liste vide, aucune barrière neuve.
  const lisibilite = controlerLisibiliteV2(html, process.env, contentType);
  if (lisibilite.length > 0) {
    barrieres.push({
      code: "lisibilite-v2",
      libelle: `Texte difficile à lire : ${lisibilite.map((p) => p.message).join(" ; ")}`,
      detail: { problemes: lisibilite.map((p) => p.code) },
    });
  }

  // AUD-L5b-1 (CONTENU_CHIFFRE_DANS_EXTRAIT) : chiffre attribué à une source dont l'extrait lu ne
  // le contient pas. Éteint : aucune lecture d'extrait. Contrôle en erreur : rien n'est retenu.
  if (chiffreDansExtraitActif()) {
    try {
      const { absents } = controlerChiffresDansExtrait(html, extraitDe);
      const premier = absents[0];
      if (premier) {
        const motif =
          `Chiffre ${premier.nombre} absent de l'extrait de sa source : « ${premier.phrase} »`.slice(
            0,
            300,
          );
        barrieres.push({
          code: "chiffre-absent-extrait",
          libelle: motif,
          detail: { motif, total: absents.length },
        });
      }
    } catch (err) {
      console.warn(
        "[barrieres-publication] contrôle chiffre/extrait impossible :",
        err instanceof Error ? err.message : String(err),
      );
    }
  }

  return barrieres;
}

// ─── Observation du vouvoiement (AUCUN effet sur la publication) ─────────────

export interface ObservationTutoiement {
  readonly occurrences: number;
  readonly extrait: string;
}

/**
 * Observation, pas une barrière : un texte au tutoiement garde exactement le
 * même statut de publication. Le worker la journalise (note de relecture) ;
 * elle ne doit JAMAIS alimenter `evaluerBarrieresRelecture`, `blockingFail`
 * ni le niveau d'indexation (la publication automatique n'est pas modifiée).
 */
export function observerTutoiement(
  output: Pick<GeneratorOutput, "directAnswer" | "bodyHtml" | "faq">,
): ObservationTutoiement | null {
  const textes = [
    output.directAnswer ?? "",
    output.bodyHtml ?? "",
    ...(output.faq ?? []).flatMap((f) => [f.question, f.answer]),
  ];
  const r = detecterTutoiement(textes.join("\n"));
  return r.tutoie ? { occurrences: r.occurrences, extrait: r.extrait } : null;
}

// ─── Rejeu de la doctrine de surface à la publication ───────────────────────

function chaine(v: unknown): string {
  return typeof v === "string" ? v : "";
}

/**
 * Reconstruit la sortie pour le contrôle de surface à partir de
 * `ContentGenJob.outputJsonRaw` (JSON libre : chaque champ est vérifié).
 */
export function sortieDepuisJson(raw: Record<string, unknown>): SortiePourSurface {
  const faqBrute = Array.isArray(raw["faq"]) ? (raw["faq"] as unknown[]) : [];
  const faq = faqBrute.flatMap((item) => {
    if (typeof item !== "object" || item === null) return [];
    const o = item as Record<string, unknown>;
    return [{ question: chaine(o["question"]), answer: chaine(o["answer"]) }];
  });
  const tags = Array.isArray(raw["tags"])
    ? (raw["tags"] as unknown[]).filter((t): t is string => typeof t === "string")
    : [];
  const expert = raw["expertQuote"];
  const texteExpert =
    typeof expert === "object" && expert !== null
      ? chaine((expert as Record<string, unknown>)["text"])
      : "";
  const pointCle = chaine(raw["keyTakeaway"]);

  return {
    title: chaine(raw["title"]),
    metaTitle: chaine(raw["metaTitle"]),
    metaDescription: chaine(raw["metaDescription"]),
    slug: chaine(raw["slug"]),
    directAnswer: chaine(raw["directAnswer"]),
    bodyHtml: chaine(raw["bodyHtml"]),
    bodyText: chaine(raw["bodyText"]),
    faq,
    ...(pointCle ? { keyTakeaway: pointCle } : {}),
    ...(texteExpert ? { expertQuote: { name: "", title: "", text: texteExpert } } : {}),
    tags,
  };
}

/**
 * Doctrine de surface rejouée sur le JSON persisté. Sert au worker de
 * publication, quel que soit le chemin (juge, relecture, actualités).
 */
export function controlerSurfacePublication(
  raw: Record<string, unknown>,
  opts: OptionsInterdits,
): FauteSurface[] {
  const sortie = sortieDepuisJson(raw);
  const formules: FauteSurface[] = fautesFormulesRefusees(sortie).map((f) => ({
    code: f.code,
    champ: f.champ ?? "",
    extrait: f.extrait ?? "",
  }));
  return [...detecterInterditsSurface(surfaceDepuisSortie(sortie), opts), ...formules];
}

/** Faute de surface : un interdit de doctrine ou une formule refusée (`formule-refusee:…`). */
export interface FauteSurface {
  readonly code: string;
  readonly champ: string;
  readonly extrait: string;
}

/** « code@champ, code@champ » : forme courte pour le journal et le message d'erreur. */
export function resumerViolations(violations: ReadonlyArray<FauteSurface>): string {
  return violations.map((v) => `${v.code}@${v.champ}`).join(", ");
}

// ─── Garde de fact-check avant publication ──────────────────────────────────

export type DecisionGardeFactCheck = "passer" | "non-verifie" | "quarantaine";

/**
 * Un score absent (`null`) veut dire « non vérifié », jamais « refusé » : le
 * fact-check tourne APRÈS la publication (décision Will 14/06/2026 : corriger en
 * place plutôt que dés-indexer). Seul un score réellement mesuré sous le seuil,
 * avant que l'article existe, met le job en quarantaine.
 */
export function decisionGardeFactCheck(args: {
  readonly actif: boolean;
  readonly articleExiste: boolean;
  readonly score: number | null | undefined;
  readonly seuil: number;
}): DecisionGardeFactCheck {
  if (!args.actif || args.articleExiste) return "passer";
  if (typeof args.score !== "number" || !Number.isFinite(args.score)) return "non-verifie";
  return args.score < args.seuil ? "quarantaine" : "passer";
}
