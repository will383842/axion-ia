/**
 * Garde de doublon d'un SUJET imposé (plan 365 et liste prioritaire 2027) — module PUR.
 *
 * Étend `dedup-guard.ts` (qui ne regarde que les jobs des 90 derniers jours) à tous les contenus :
 * articles publiés (toutes dates) et contenus en file. Un sujet qui double OU cannibalise un
 * contenu existant est écarté avec son motif ; il ne bloque jamais les suivants.
 *
 * Trois règles, de la plus stricte à la plus large (mêmes seuils partout : avant l'écriture
 * payante, avant la publication, au moment de choisir le sujet) :
 *  1. titre proche (Levenshtein ≥ 0,85, seuil de `dedup-guard`), ou identique une fois normalisé ;
 *  2. cannibalisation : mêmes mots significatifs dans un autre ordre (Jaccard ≥ 0,75, au moins
 *     quatre mots), contre le titre ET contre le slug de l'existant ;
 *  3. mot-clé du plan contenu tel quel dans le slug d'un article publié.
 */

import { levenshteinSimilarity } from "./dedup-guard";

/**
 * Seuil de similarité de titre (Levenshtein normalisé, 0..1) : à partir de là, deux titres sont
 * traités comme le même sujet. Valeur reprise de `dedup-guard` (réglée sur des TITRES D'ARTICLES) ;
 * elle n'a PAS été mesurée sur les questions de FAQ, plus courtes : un écart d'un mot y pèse plus.
 * Tant qu'elle n'est pas recalée sur un échantillon de FAQ (décision de Will), elle reste ce
 * réglage unique pour tous les genres, et ses deux côtés sont verrouillés par
 * `quality/__tests__/seuil-titre-faq.spec.ts`.
 */
export const SEUIL_TITRE_PROCHE = 0.85;
/** Jaccard des mots significatifs (cannibalisation) : même réserve, non calibré sur la FAQ. */
export const SEUIL_MOTS_COMMUNS = 0.75;
export const MOTS_SIGNIFICATIFS_MIN = 4;

export interface ContenuExistant {
  readonly titre: string;
  readonly slug: string;
  readonly source: "publie" | "en_file";
  /**
   * Nature de la page quand ce n'est pas un article du blog (FAQ, terme du glossaire, guide,
   * page de cas concrets) : ne change que la phrase du détail ; le code reste `doublon_publie`.
   */
  readonly genre?: "faq" | "glossaire" | "guide" | "cas_concret";
  /**
   * Slug réel d'une page dont `slug` est volontairement vide (FAQ, cas concret) : AFFICHAGE
   * seulement, jamais lu par les règles 2 et 3 (le slug d'une FAQ contient les mots d'une question quelconque).
   */
  readonly slugReel?: string;
}

export interface SujetATester {
  readonly titre: string;
  readonly motCle?: string;
}

export interface DoublonDetecte {
  readonly code: "doublon_publie" | "doublon_en_file";
  readonly regle: "titre_proche" | "mots_communs" | "mot_cle_dans_slug";
  /** Phrase lisible pour la console et le journal. */
  readonly detail: string;
  readonly avec: ContenuExistant;
}

export function normaliserSujet(t: string): string {
  return t
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const MOTS_VIDES = new Set([
  "dans",
  "pour",
  "avec",
  "sans",
  "vous",
  "votre",
  "vos",
  "nous",
  "notre",
  "quel",
  "quels",
  "quelle",
  "quelles",
  "comment",
  "faut",
  "plus",
  "mais",
  "tout",
  "tous",
  "toute",
  "toutes",
  "cette",
  "ces",
  "une",
  "des",
  "les",
  "aux",
  "est",
  "sont",
  "que",
  "qui",
  "par",
  "sur",
  "entre",
  "avant",
  "apres",
  "chez",
  "vraiment",
]);

function motsSignificatifs(t: string): ReadonlySet<string> {
  return new Set(
    normaliserSujet(t)
      .split(" ")
      .filter((m) => m.length > 3 && !MOTS_VIDES.has(m)),
  );
}

function jaccard(a: ReadonlySet<string>, b: ReadonlySet<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let commun = 0;
  for (const m of a) if (b.has(m)) commun += 1;
  return commun / (a.size + b.size - commun);
}

/**
 * Faux si l'écart de longueur interdit à lui seul d'atteindre `SEUIL_TITRE_PROCHE` (la distance vaut
 * au moins cet écart) : même résultat, sans le calcul, sur un corpus de plusieurs centaines de pages.
 */
function peutEtreProche(a: string, b: string): boolean {
  const la = a.toLowerCase().trim().length;
  const lb = b.toLowerCase().trim().length;
  const max = Math.max(la, lb);
  return max === 0 || 1 - Math.abs(la - lb) / max >= SEUIL_TITRE_PROCHE;
}

const pct = (x: number) => `${Math.round(x * 100)} %`;

/** Premier doublon trouvé dans `corpus`, ou `null`. Ne lève jamais. */
export function detecterDoublonSujet(
  sujet: SujetATester,
  corpus: ReadonlyArray<ContenuExistant>,
): DoublonDetecte | null {
  const titreNorm = normaliserSujet(sujet.titre);
  if (titreNorm.length === 0) return null;
  const motsSujet = motsSignificatifs(sujet.titre);
  const motCleNorm = sujet.motCle ? normaliserSujet(sujet.motCle) : "";

  for (const e of corpus) {
    const code = e.source === "publie" ? "doublon_publie" : "doublon_en_file";
    const slugAffiche = e.slug || e.slugReel || "";
    const nom = slugAffiche ? `« ${e.titre} » (${slugAffiche})` : `« ${e.titre} »`;
    const lieu =
      e.source !== "publie"
        ? "contenu déjà en file"
        : e.genre === "faq"
          ? "question de la FAQ publiée"
          : e.genre === "glossaire"
            ? "terme du glossaire publié"
            : e.genre === "guide"
              ? "guide publié"
              : e.genre === "cas_concret"
                ? "page de cas concrets, en ligne ou prévue"
                : "article publié";

    const identique = normaliserSujet(e.titre) === titreNorm;
    const sim =
      identique || peutEtreProche(sujet.titre, e.titre)
        ? levenshteinSimilarity(sujet.titre, e.titre)
        : 0;
    if (sim >= SEUIL_TITRE_PROCHE || identique) {
      return {
        code,
        regle: "titre_proche",
        detail: `titre proche de ${nom}, ${lieu} (${pct(sim)})`,
        avec: e,
      };
    }

    if (motsSujet.size >= MOTS_SIGNIFICATIFS_MIN) {
      const contreTitre = jaccard(motsSujet, motsSignificatifs(e.titre));
      const contreSlug = e.slug ? jaccard(motsSujet, motsSignificatifs(e.slug)) : 0;
      const meilleur = Math.max(contreTitre, contreSlug);
      if (meilleur >= SEUIL_MOTS_COMMUNS) {
        return {
          code,
          regle: "mots_communs",
          detail: `mêmes mots que ${nom}, ${lieu} : cannibalisation (${pct(meilleur)})`,
          avec: e,
        };
      }
    }

    if (
      e.source === "publie" &&
      motCleNorm.length > 0 &&
      e.slug &&
      ` ${normaliserSujet(e.slug)} `.includes(` ${motCleNorm} `)
    ) {
      return {
        code,
        regle: "mot_cle_dans_slug",
        detail: `mot-clé contenu dans « ${e.slug} »`,
        avec: e,
      };
    }
  }
  return null;
}

/** Page citée par un doublon publié, relue plus tard pour savoir si elle l'est encore. */
export type PageCitee = { readonly genre: "article" | "faq"; readonly slug: string };

/** Page citée par le doublon : seulement un article ou une FAQ publiés, avec un slug. */
export function pageCiteeDe(d: DoublonDetecte): PageCitee | null {
  if (d.avec.source !== "publie") return null;
  if (d.avec.genre !== undefined && d.avec.genre !== "faq") return null;
  if (d.avec.genre === "faq") {
    return d.avec.slugReel ? { genre: "faq", slug: d.avec.slugReel } : null;
  }
  return d.avec.slug ? { genre: "article", slug: d.avec.slug } : null;
}

/** Repère terminal du motif : `""` sans page, sinon ` [page=genre:slug]`. */
export function suffixePage(p: PageCitee | null): string {
  return p ? ` [page=${p.genre}:${p.slug}]` : "";
}

const MOTIF_PAGE_CITEE = /\ \[page=(article|faq):([a-z0-9][a-z0-9-]{0,254})\]$/;

/** Relit le repère écrit par `suffixePage`, ou `null`. */
export function lirePageCitee(motif: string): PageCitee | null {
  const m = MOTIF_PAGE_CITEE.exec(motif);
  return m ? { genre: m[1] as PageCitee["genre"], slug: m[2]! } : null;
}

/**
 * Motif écrit sur le job écarté (`errorMessage`) : le préfixe `plan365_` le rend non repris. Le
 * repère de page citée est en fin de motif, jamais tronqué.
 */
export function motifEcarteDoublon(d: DoublonDetecte, etape: string): string {
  const s = suffixePage(pageCiteeDe(d));
  return `plan365_${d.code}: ${etape} : ${d.detail}`.slice(0, 500 - s.length) + s;
}
