/**
 * Lecture des propositions en attente et des modifications « en mesure » (lot 3, écran de décision).
 * Lecture seule. `null` = indisponible (jamais une liste vide quand la table n'a pas pu être lue).
 */
import { MS_JOUR, TYPE_CIBLE_ARTICLE } from "../actions/journal";
import { estAnnulable } from "../actions/types-mesures";
import {
  lireArticlesModifies,
  type ArticleModifie,
  type LecteurArticles,
} from "./articles-modifies";

/** Dernier relevé de la mesure d'effet (P15 : J+21 puis J+28). */
export const JOURS_MESURE = 28;
const LIMITE = 50;
const LONGUEUR_TEXTE_MAX = 600;

export interface PropositionEcran {
  readonly id: string;
  readonly page: string;
  readonly champ: string;
  readonly ancien: string;
  readonly propose: string;
  readonly raison: string | null;
  readonly proposeeLe: string;
}

export interface EnMesureEcran {
  readonly id: string;
  /** Titre de l'article, ou pourquoi il manque ; `null` pour ce qui n'est pas un article. */
  readonly titre: string | null;
  readonly page: string;
  readonly champ: string;
  readonly etat: string;
  readonly appliqueeLe: string;
  readonly echeance: string;
  /** Vrai seulement pour un type que `annulerModification` sait traiter (article, retrait du plan). */
  readonly annulable: boolean;
  /** `null` = inconnu. */
  readonly recette: string | null;
  readonly verdict: string | null;
}

export interface DecisionsEcran {
  readonly propositions: PropositionEcran[];
  readonly enMesure: EnMesureEcran[];
}

interface LigneBrute {
  id: string;
  cibleType?: string;
  cibleId: string;
  url: string | null;
  champ: string;
  etat?: string;
  avant?: unknown;
  apres?: unknown;
  raison?: string | null;
  proposeeLe?: Date;
  appliqueeLe?: Date | null;
  recette?: string | null;
  verdict?: string | null;
  mesureApres?: unknown;
}

export interface LecteurDecisions extends LecteurArticles {
  seoModification: { findMany(a: unknown): Promise<unknown[]> };
}

/** Titre et adresse à montrer : jamais l'identifiant d'un article. */
function pageDe(
  m: LigneBrute,
  articles: ReadonlyMap<string, ArticleModifie> | null,
): { titre: string | null; page: string } {
  if (m.cibleType !== TYPE_CIBLE_ARTICLE) {
    const page = m.url ?? (m.cibleType === "pr" ? `PR #${m.cibleId.split(":")[0]}` : m.cibleId);
    return { titre: null, page };
  }
  if (articles === null) {
    return { titre: "Titre indisponible pour l'instant", page: m.url ?? "adresse indisponible" };
  }
  const a = articles.get(m.cibleId);
  return a
    ? { titre: a.titre, page: a.adresse }
    : { titre: "Article introuvable", page: m.url ?? "supprimé, ou sans version française" };
}

/** Verdict écrit ; à défaut le verdict FINAL déjà rangé dans la mesure (J+28 pour un retrait du plan). */
function verdictDe(m: LigneBrute): string | null {
  if (m.verdict) return m.verdict;
  const a = m.mesureApres as
    { verdict?: unknown; final?: unknown; j28?: unknown } | null | undefined;
  if (m.cibleType === "plan") return typeof a?.j28 === "string" ? a.j28 : null;
  return a?.final === true && typeof a.verdict === "string" ? a.verdict : null;
}

/** Colonnes nommées ; celles du registre à part, pour relire sans elles si la migration manque. */
const COLONNES = {
  id: true,
  cibleType: true,
  cibleId: true,
  url: true,
  champ: true,
  avant: true,
  apres: true,
  etat: true,
  raison: true,
  proposeeLe: true,
  appliqueeLe: true,
} as const;
const EN_MESURE = {
  id: true,
  cibleType: true,
  cibleId: true,
  url: true,
  champ: true,
  etat: true,
  appliqueeLe: true,
  mesureApres: true,
} as const;

async function lireEnMesure(prisma: LecteurDecisions): Promise<LigneBrute[]> {
  const lire = async (select: object) =>
    (await prisma.seoModification.findMany({
      // Retraits du plan (K10-auto) et redirections 301 (K10) : annulés dans « Corrections
      // d'indexation », pas ici.
      where: {
        etat: { in: ["appliquee", "mesuree"] },
        cibleType: { notIn: ["plan_du_site", "redirection_301"] },
      },
      orderBy: { appliqueeLe: "desc" },
      take: LIMITE,
      select,
    })) as LigneBrute[];
  try {
    return await lire({ ...EN_MESURE, recette: true, verdict: true });
  } catch (err) {
    // P2022 = colonne absente (mise en ligne en cours) : l'écran reste lisible, recette « Inconnu ».
    if ((err as { code?: unknown }).code !== "P2022") throw err;
    return lire(EN_MESURE);
  }
}

const jour = (d: Date): string => d.toISOString().slice(0, 10);

function valeurTexte(v: unknown): string {
  const t = (v as { valeur?: unknown } | null)?.valeur;
  return typeof t === "string" ? t.slice(0, LONGUEUR_TEXTE_MAX) : "";
}

export async function lireDecisions(prisma: LecteurDecisions): Promise<DecisionsEcran | null> {
  try {
    const proposees = (await prisma.seoModification.findMany({
      where: { etat: "proposee" },
      orderBy: { proposeeLe: "desc" },
      take: LIMITE,
      select: COLONNES,
    })) as LigneBrute[];
    const appliquees = await lireEnMesure(prisma);
    const articles = await lireArticlesModifies(
      prisma,
      appliquees.filter((m) => m.cibleType === TYPE_CIBLE_ARTICLE).map((m) => m.cibleId),
    );
    return {
      propositions: proposees.map((m) => ({
        id: m.id,
        page: m.url ?? m.cibleId,
        champ: m.champ,
        ancien: valeurTexte(m.avant),
        propose: valeurTexte(m.apres),
        raison: m.raison ?? null,
        proposeeLe: jour(m.proposeeLe ?? new Date(0)),
      })),
      enMesure: appliquees
        .filter((m) => m.appliqueeLe)
        .map((m) => ({
          id: m.id,
          ...pageDe(m, articles),
          champ: m.champ,
          etat: m.etat ?? "appliquee",
          appliqueeLe: jour(m.appliqueeLe!),
          echeance: jour(new Date(m.appliqueeLe!.getTime() + JOURS_MESURE * MS_JOUR)),
          annulable: m.cibleType === "plan" || estAnnulable(m.cibleType ?? ""),
          recette: m.recette ?? null,
          verdict: verdictDe(m),
        })),
    };
  } catch {
    return null;
  }
}
