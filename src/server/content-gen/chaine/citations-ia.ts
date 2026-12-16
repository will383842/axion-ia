/**
 * Citations IA de la chaîne éditoriale (C13).
 *
 * Branchement LECTURE SEULE sur la mesure GEO du pilotage (P10/P11) :
 * - `geo_panel_reponses` : échantillon de questions fixes, une ligne par question posée et par
 *   jour. On ne retient que les URL d'axion-ia.com citées par la réponse (jamais le texte) ;
 * - rapport « AI Performance » de Bing : en bêta et NON exposé par l'API publique. On l'expose
 *   toujours « indisponible », jamais 0 (conception § 13).
 *
 * Règles :
 *  - aucune écriture, aucune nouvelle table ;
 *  - ÉTEINT par défaut : sans l'interrupteur général de la chaîne (`CONTENT_CHAINE_EDITORIALE`)
 *    à `"true"` exact, aucune lecture n'est faite ;
 *  - aucun chiffre de citation sans son échantillon et son intervalle (conception § 7.2) ;
 *  - aucune décision n'est tirée de ces données, et une lecture impossible reste « indisponible ».
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { buildStub } from "@/server/seo-pilotage/interrupteur";
import { ajouterJours, jourUtc } from "../suivi/echeances";
import { INTERRUPTEUR_CHAINE } from "./roles/interrupteur";
import type { Source } from "./vue-console";

/** Interrupteur général de la chaîne, prévu par le plan : éteint par défaut. */
export const INTERRUPTEUR_CITATIONS_IA = INTERRUPTEUR_CHAINE;
export const HOTE_CITATIONS = "https://axion-ia.com";
export const SOURCE_PANEL = "geo_panel_reponses";
/** Fenêtre par défaut : 90 jours, soit plus de quatre cycles de deux semaines du panel. */
export const PERIODE_CITATIONS_JOURS = 90;
/** Borne de lecture : le panel produit environ 3 réponses par jour ouvré. */
export const MAX_OBSERVATIONS = 2000;
export const RAISON_BING_AI_INDISPONIBLE =
  "Rapport « AI Performance » de Bing : non exposé par l'API publique (bêta) ; à consulter dans Bing Webmaster Tools.";
export const AVERTISSEMENT_PANEL =
  "Échantillon de questions fixes posées à un seul moteur : ne représente ni ChatGPT, ni Perplexity, ni Gemini, ni Copilot.";

/** Seul `"true"` EXACT allume la lecture. Relu à chaque appel, jamais figé au build. */
export function citationsIaActives(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env[INTERRUPTEUR_CITATIONS_IA] === "true";
}

const DOMAINE = "axion-ia.com";

/**
 * Chemin d'une URL citée quand elle appartient à axion-ia.com (ou un sous-domaine), sinon `null`.
 * Le chemin est normalisé (sans barre finale, sans requête ni ancre) pour se comparer aux
 * `pathRendered` du site.
 */
export function cheminCiteAxion(url: unknown): string | null {
  if (typeof url !== "string") return null;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") return null;
  const hote = u.hostname.toLowerCase().replace(/\.$/, "");
  // Le domaine lui-même ou un vrai sous-domaine, jamais un domaine qui le contient seulement.
  if (hote !== DOMAINE && !hote.endsWith(`.${DOMAINE}`)) return null;
  const brut = u.pathname || "/";
  const chemin = brut.length > 1 && brut.endsWith("/") ? brut.slice(0, -1) : brut;
  return chemin.slice(0, 500);
}

const SEGMENTS_INDEX = new Set(["categorie", "tag", "auteur", "secteur", "taille", "service"]);

/** Même règle que le suivi des résultats : un article = UN segment sous `/fr/blog/`. */
export function estCheminArticle(chemin: string): boolean {
  const m = /^\/fr\/blog\/([a-z0-9][a-z0-9-]*)$/.exec(chemin);
  return m !== null && !SEGMENTS_INDEX.has(m[1] ?? "");
}

function cheminsCites(valeur: unknown): string[] {
  if (!Array.isArray(valeur)) return [];
  const vus = new Set<string>();
  for (const url of valeur) {
    const chemin = cheminCiteAxion(url);
    if (chemin !== null) vus.add(chemin);
  }
  return [...vus];
}

export interface Intervalle {
  /** Borne basse de la proportion, dans [0, 1]. */
  readonly bas: number;
  /** Borne haute de la proportion, dans [0, 1]. */
  readonly haut: number;
}

/** Intervalle de confiance à 95 % d'une proportion (Wilson), borné dans [0, 1]. */
export function intervalleWilson(succes: number, echantillon: number): Intervalle | null {
  if (!Number.isInteger(succes) || !Number.isInteger(echantillon)) return null;
  if (echantillon <= 0 || succes < 0 || succes > echantillon) return null;
  const z = 1.96;
  const p = succes / echantillon;
  const denominateur = 1 + (z * z) / echantillon;
  const centre = (p + (z * z) / (2 * echantillon)) / denominateur;
  const marge =
    (z * Math.sqrt((p * (1 - p) + (z * z) / (4 * echantillon)) / echantillon)) / denominateur;
  return { bas: Math.max(0, centre - marge), haut: Math.min(1, centre + marge) };
}

export interface ObservationPanel {
  readonly date: Date;
  /** Chemins axion-ia.com cités par cette réponse, sans doublon. */
  readonly chemins: ReadonlyArray<string>;
}

export interface MesureCitationsIa {
  /** Nombre de réponses du panel qui citent ce contenu dans la fenêtre. */
  readonly citations: number;
  /** Nombre total de réponses du panel dans la même fenêtre. */
  readonly echantillon: number;
  /** Intervalle à 95 % de la proportion `citations / echantillon`. */
  readonly intervalle: Intervalle | null;
  readonly periode: { readonly debut: Date; readonly fin: Date };
}

/**
 * Mesure d'un contenu sur une fenêtre. `null` quand la fenêtre ne porte aucune réponse du panel :
 * sans échantillon, il n'y a pas de chiffre à afficher (jamais un 0 nu).
 */
export function mesureCitationsIa(
  observations: ReadonlyArray<ObservationPanel>,
  chemin: string,
  depuis: Date,
  jusqua: Date,
): MesureCitationsIa | null {
  const debut = jourUtc(depuis);
  const fin = jourUtc(jusqua);
  if (debut.getTime() > fin.getTime()) return null;
  const dansFenetre = observations.filter((o) => {
    const t = jourUtc(o.date).getTime();
    return t >= debut.getTime() && t <= fin.getTime();
  });
  if (dansFenetre.length === 0) return null;
  const citations = dansFenetre.filter((o) => o.chemins.includes(chemin)).length;
  return {
    citations,
    echantillon: dansFenetre.length,
    intervalle: intervalleWilson(citations, dansFenetre.length),
    periode: { debut, fin },
  };
}

type PrismaCitations = Pick<PrismaClient, "geoPanelReponse">;

/**
 * Réponses du panel sur la fenêtre. `null` quand la lecture est impossible (table absente pendant
 * la fenêtre app/worker, panne, ou borne de lecture atteinte) : l'appelant écrit alors
 * « indisponible », jamais un zéro.
 */
export async function lireObservationsPanel(
  prisma: PrismaCitations,
  depuis: Date,
  jusqua: Date,
): Promise<ReadonlyArray<ObservationPanel> | null> {
  try {
    const lignes = await prisma.geoPanelReponse.findMany({
      where: { date: { gte: jourUtc(depuis), lte: jourUtc(jusqua) } },
      select: { date: true, urlsCitees: true },
      orderBy: { date: "asc" },
      take: MAX_OBSERVATIONS + 1,
    });
    if (lignes.length > MAX_OBSERVATIONS) return null;
    return lignes.map((l) => ({ date: l.date, chemins: cheminsCites(l.urlsCitees) }));
  } catch {
    return null;
  }
}

export interface ArticleCite {
  readonly chemin: string;
  readonly url: string;
  readonly citations: number;
  readonly echantillon: number;
  readonly intervalle: Intervalle | null;
  readonly dernierReleve: Date;
}

export interface PanelCitationsIa {
  /** Articles cités, du plus cité au moins cité. Vide seulement si l'échantillon est > 0. */
  readonly articles: ReadonlyArray<ArticleCite>;
  /** Nombre de réponses du panel lues sur la période. */
  readonly echantillon: number;
  readonly periode: { readonly debut: Date; readonly fin: Date };
}

export interface ResultatCitationsIa {
  readonly panel: Source<PanelCitationsIa>;
  /** Toujours « indisponible » : aucun accès API à ce rapport. */
  readonly bing: Source<null>;
}

export interface DepsCitationsIa {
  readonly prisma: PrismaCitations;
  readonly maintenant?: () => Date;
  readonly periodeJours?: number;
}

/**
 * Fonction serveur C13 : quels articles sont cités par les IA, d'après l'échantillon de questions
 * fixes du pilotage. Lecture seule ; aucune décision n'en est tirée.
 */
export async function lireCitationsIa(deps: DepsCitationsIa): Promise<ResultatCitationsIa> {
  const bing: Source<null> = { etat: "indisponible", raison: RAISON_BING_AI_INDISPONIBLE };
  if (!citationsIaActives()) {
    return {
      panel: {
        etat: "indisponible",
        raison: "Citations IA éteintes (interrupteur général de la chaîne).",
      },
      bing,
    };
  }
  if (buildStub()) {
    return { panel: { etat: "indisponible", raison: "Base indisponible." }, bing };
  }

  const maintenant = (deps.maintenant ?? (() => new Date()))();
  const jours =
    typeof deps.periodeJours === "number" &&
    Number.isFinite(deps.periodeJours) &&
    deps.periodeJours > 0
      ? Math.trunc(deps.periodeJours)
      : PERIODE_CITATIONS_JOURS;
  const depuis = ajouterJours(jourUtc(maintenant), -jours);
  const fin = jourUtc(maintenant);
  const observations = await lireObservationsPanel(deps.prisma, depuis, fin);
  if (observations === null) {
    return {
      panel: { etat: "indisponible", raison: "Lecture des réponses du panel impossible." },
      bing,
    };
  }
  if (observations.length === 0) {
    return {
      panel: { etat: "indisponible", raison: "Aucune réponse du panel sur la période." },
      bing,
    };
  }

  const parChemin = new Map<string, { citations: number; dernier: Date }>();
  for (const o of observations) {
    for (const chemin of o.chemins) {
      if (!estCheminArticle(chemin)) continue;
      const courant = parChemin.get(chemin) ?? { citations: 0, dernier: o.date };
      courant.citations += 1;
      if (o.date.getTime() > courant.dernier.getTime()) courant.dernier = o.date;
      parChemin.set(chemin, courant);
    }
  }

  const articles = [...parChemin.entries()]
    .map(([chemin, vu]): ArticleCite => {
      const mesure = mesureCitationsIa(observations, chemin, depuis, fin);
      return {
        chemin,
        url: `${HOTE_CITATIONS}${chemin}`,
        citations: vu.citations,
        echantillon: mesure?.echantillon ?? observations.length,
        intervalle: mesure?.intervalle ?? null,
        dernierReleve: vu.dernier,
      };
    })
    .sort((a, b) => b.citations - a.citations || a.chemin.localeCompare(b.chemin));

  return {
    panel: {
      etat: "ok",
      valeur: { articles, echantillon: observations.length, periode: { debut: depuis, fin } },
    },
    bing,
  };
}

/**
 * Détail enregistré dans `ContenuResultat.details` : l'échantillon et l'intervalle accompagnent
 * toujours le compte. `null` = aucune réponse du panel sur la fenêtre, donc « indisponible ».
 */
export function detailsCitationsIa(mesure: MesureCitationsIa | null): Record<string, unknown> {
  if (mesure === null) {
    return { etat: "indisponible", raison: "Aucune réponse du panel sur la fenêtre de mesure." };
  }
  return {
    source: SOURCE_PANEL,
    echantillon: mesure.echantillon,
    // Proportions dans [0, 1] : l'écran les présente avec leur échantillon.
    intervalle: mesure.intervalle,
    periode: {
      debut: mesure.periode.debut.toISOString().slice(0, 10),
      fin: mesure.periode.fin.toISOString().slice(0, 10),
    },
    limite: AVERTISSEMENT_PANEL,
  };
}
