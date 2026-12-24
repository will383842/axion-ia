/**
 * O8-3 : forme de l'essai « articles explorés, non indexés » et son calendrier. Module PUR.
 *
 * Un essai porte sur UN thème. Ses articles sont figés au départ, puis tirés au sort en deux moitiés
 * PAR PROPOSITION : « traité » (Will agit) et « témoin » (personne n'y touche).
 */
import { MS_JOUR } from "../actions/journal";
import { tirerEchantillon } from "../inspection/echantillon-familles";
import type { ActionExploree, ArticleExplore } from "./proposer";

export const JOURS_GESTES = 14;
export const JOURS_PROVISOIRE = 28;
export const JOURS_DEFINITIF = 35;
export const ARTICLES_MAX = 40;
export const ESSAIS_GARDES = 5;
export const A_TRAITER_MIN = 2;
/** En dessous, chaque moitié « à enrichir » compte moins de 10 articles : on constate sans conclure. */
export const ENRICHIR_POUR_CONCLURE = 20;

export type EtatGeste = "enrichi" | "fusionne" | "ecarte";
export type GroupeEssai = "traite" | "temoin" | "hors_essai";

export interface GesteEssai {
  readonly etat: EtatGeste;
  /** Date ISO. */
  readonly le: string;
  readonly par: string;
}
export type ArticleEssai = Omit<ArticleExplore, "themeId"> & {
  /** `hors_essai` : proposition « laisser ». */
  readonly groupe: GroupeEssai;
  readonly geste?: GesteEssai;
  /** Lu dans les redirections, jamais écrit : l'adresse ne pourra plus être redirigée d'ici. */
  readonly fusionAnnulee?: boolean;
};
/** Résultat définitif, figé à la première lecture après J+35. Dates en ISO. */
export interface ResultatFige {
  /** Date à laquelle il a été figé. */
  readonly le: string;
  readonly mesureLe: string;
  readonly definitifLe: string;
  /** Verdict, groupes et comptes de `ResultatEssai`, tels quels. */
  readonly resultat: Readonly<Record<string, unknown>>;
}
export interface EssaiO8 {
  readonly version: 1;
  readonly themeId: string;
  readonly themeNom: string;
  readonly demarreLe: string;
  readonly demarrePar: string;
  readonly arreteLe?: string;
  readonly fige?: ResultatFige;
  readonly articles: readonly ArticleEssai[];
}

const estObjet = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const estDate = (v: unknown): boolean => typeof v === "string" && !Number.isNaN(Date.parse(v));

const estArticle = (v: unknown): boolean =>
  estObjet(v) &&
  ["articleId", "chemin", "titre", "hashCorps"].every((c) => typeof v[c] === "string") &&
  ["enrichir", "fusionner", "laisser"].includes(v["action"] as string) &&
  ["traite", "temoin", "hors_essai"].includes(v["groupe"] as string) &&
  Array.isArray(v["raisons"]) &&
  (v["action"] !== "fusionner" ||
    (estObjet(v["cible"]) && typeof v["cible"]["chemin"] === "string")) &&
  (v["geste"] === undefined ||
    (estObjet(v["geste"]) &&
      ["enrichi", "fusionne", "ecarte"].includes(v["geste"]["etat"] as string) &&
      estDate(v["geste"]["le"])));

const estFige = (v: unknown): boolean =>
  estObjet(v) &&
  ["le", "mesureLe", "definitifLe"].every((c) => estDate(v[c])) &&
  estObjet(v["resultat"]) &&
  typeof v["resultat"]["verdict"] === "string" &&
  ["enrichis", "temoins", "fusions"].every((c) =>
    estObjet((v["resultat"] as Record<string, unknown>)[c]),
  );

/** `[]` : jamais d'essai. `null` : valeur incomprise ; ne RIEN écrire par-dessus. */
export function lireEssais(valeur: unknown): EssaiO8[] | null {
  if (valeur === undefined || valeur === null) return [];
  if (!estObjet(valeur) || !Array.isArray(valeur["essais"])) return null;
  const valide = valeur["essais"].every(
    (e) =>
      estObjet(e) &&
      e["version"] === 1 &&
      typeof e["themeId"] === "string" &&
      typeof e["themeNom"] === "string" &&
      estDate(e["demarreLe"]) &&
      (e["arreteLe"] === undefined || estDate(e["arreteLe"])) &&
      (e["fige"] === undefined || estFige(e["fige"])) &&
      Array.isArray(e["articles"]) &&
      e["articles"].every(estArticle),
  );
  return valide ? (valeur["essais"] as EssaiO8[]) : null;
}

/**
 * Tirage au sort REPRODUCTIBLE (empreinte du chemin, graine = jour de départ + thème) : 40 articles au
 * plus, chaque proposition coupée en deux, l'article de plus d'un nombre impair étant traité.
 */
export function tirerEssai(
  articles: ReadonlyArray<ArticleExplore>,
  e: {
    readonly themeId: string;
    readonly themeNom: string;
    readonly demarreLe: string;
    readonly demarrePar: string;
  },
): EssaiO8 {
  const parChemin = new Map(
    articles.filter((a) => a.themeId === e.themeId).map((a) => [a.chemin, a]),
  );
  const melanger = (garder: (a: ActionExploree) => boolean, taille: number): ArticleExplore[] =>
    tirerEchantillon(
      [...parChemin.values()].filter((a) => garder(a.action)).map((a) => a.chemin),
      e.demarreLe.slice(0, 10),
      e.themeId,
      taille,
    ).map((c) => parChemin.get(c)!);

  const figer = ({ themeId: _t, ...a }: ArticleExplore, groupe: GroupeEssai): ArticleEssai => ({
    ...a,
    groupe,
  });
  const retenus = melanger((a) => a !== "laisser", ARTICLES_MAX);
  const moities = (["enrichir", "fusionner"] as const).flatMap((action) => {
    const l = retenus.filter((a) => a.action === action);
    const moitie = Math.ceil(l.length / 2);
    return l.map((a, i) => figer(a, i < moitie ? "traite" : "temoin"));
  });
  const laisses = melanger((a) => a === "laisser", ARTICLES_MAX - moities.length);
  return {
    version: 1,
    ...e,
    articles: [...moities, ...laisses.map((a) => figer(a, "hors_essai"))],
  };
}

export interface RedirectionDeSource {
  readonly source: string;
  readonly etat: string;
  readonly creeLe: Date;
  readonly auteur: string;
}

/**
 * Le geste « fusionné » se lit dans les redirections, pas dans l'essai : une fusion annulée redevient
 * « non traitée », et une fusion faite que l'essai n'a pas pu noter compte quand même.
 */
export function avecRedirections(
  e: EssaiO8,
  redirections: ReadonlyArray<RedirectionDeSource>,
): EssaiO8 {
  const actives = new Map(
    redirections.filter((r) => r.etat === "active").map((r) => [r.source, r]),
  );
  const annulees = new Set(redirections.filter((r) => r.etat !== "active").map((r) => r.source));
  return {
    ...e,
    articles: e.articles.map((a) => {
      if (a.groupe !== "traite" || a.action !== "fusionner") return a;
      const r = actives.get(a.chemin);
      if (r) {
        return a.geste?.etat === "fusionne"
          ? a
          : { ...a, geste: { etat: "fusionne", le: r.creeLe.toISOString(), par: r.auteur } };
      }
      const marque = annulees.has(a.chemin) ? { ...a, fusionAnnulee: true } : a;
      if (marque.geste?.etat !== "fusionne") return marque;
      const { geste: _g, ...sans } = marque;
      return sans;
    }),
  };
}

export interface CalendrierEssai {
  /** Fin de la période où l'on peut agir. */
  readonly finGestes: Date;
  readonly gestesOuverts: boolean;
  /** Dernier geste qui a changé le site (« écarté » n'en est pas un). */
  readonly dernierGeste: Date | null;
  /** J+28 du dernier geste ; `null` tant que des gestes restent possibles, ou s'il n'y en a aucun. */
  readonly mesureLe: Date | null;
  readonly definitifLe: Date | null;
  /** Empêche d'en démarrer un autre. */
  readonly enCours: boolean;
}

export function calendrierEssai(e: EssaiO8, maintenant: Date): CalendrierEssai {
  const finGestes = new Date(Date.parse(e.demarreLe) + JOURS_GESTES * MS_JOUR);
  const traites = e.articles.filter((a) => a.groupe === "traite");
  const dansLaPeriode = !e.arreteLe && maintenant < finGestes;
  const resteAFaire = traites.some((a) => !a.geste);
  const faits = traites.flatMap((a) =>
    a.geste && a.geste.etat !== "ecarte" ? [Date.parse(a.geste.le)] : [],
  );
  const dernierGeste = faits.length > 0 ? new Date(Math.max(...faits)) : null;
  const fixee = !(dansLaPeriode && resteAFaire);
  const plus = (jours: number): Date | null =>
    fixee && dernierGeste ? new Date(dernierGeste.getTime() + jours * MS_JOUR) : null;
  const definitifLe = plus(JOURS_DEFINITIF);
  return {
    finGestes,
    gestesOuverts: dansLaPeriode,
    dernierGeste,
    mesureLe: plus(JOURS_PROVISOIRE),
    definitifLe,
    enCours: !e.arreteLe && (!fixee || (definitifLe !== null && maintenant < definitifLe)),
  };
}
