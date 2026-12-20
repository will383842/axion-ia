// Lecture de la page « Publiés » (lecture seule, aucune écriture).
// Source : `prisma.article` (statut `published`). La famille (guide / ville / actualité) vient de
// `familleDe`, qui a besoin du type et de la ville d'ancrage : ils sont sur le job de génération
// (`generatedByJobId`), lu en une seconde requête bornée.
//
// Visites du mois et demandes de contact venues d'un article : aucune lecture existante ne les
// fournit (ni `pilotage-lecture-mensuelle.ts`, qui n'écrit que, ni `src/server/editorial/`).
// Pas d'encart, donc, et aucune requête inventée.

import { prisma } from "@/lib/prisma";
import { dayKeyInParis } from "@/lib/calendar-grid";
import { familleDe, type Famille } from "../famille";

export const LIGNES_PAR_PAGE = 50;
/** Fenêtre lue quand un filtre de famille est actif (la famille se calcule hors base). */
export const FENETRE_FILTRE = 1000;

export type FiltrePublies = "tout" | Famille;
export const FILTRES_PUBLIES: ReadonlyArray<FiltrePublies> = [
  "tout",
  "guide",
  "ville",
  "actualite",
];

export interface LignePubliee {
  readonly id: string;
  readonly titre: string;
  readonly slug: string | null;
  readonly famille: Famille;
  readonly publishedAt: Date;
  readonly vues: number;
}

export interface DonneesPublies {
  readonly enLigne: number;
  readonly cetteSemaine: number;
  readonly vues: number;
  readonly total: number;
  readonly page: number;
  readonly pages: number;
  readonly lignes: ReadonlyArray<LignePubliee>;
}

/** `?filtre=` inconnu ou absent → « tout ». */
export function lireFiltre(brut: string | string[] | undefined): FiltrePublies {
  const v = Array.isArray(brut) ? brut[0] : brut;
  return FILTRES_PUBLIES.find((f) => f === v) ?? "tout";
}

/** `?page=` invalide (absent, non entier, < 1) → 1. */
export function lirePage(brut: string | string[] | undefined): number {
  const v = Array.isArray(brut) ? brut[0] : brut;
  if (typeof v !== "string" || !/^\d{1,6}$/.test(v)) return 1;
  const n = Number(v);
  return n >= 1 ? n : 1;
}

/** Lundi de la semaine de Paris contenant `maintenant`, « AAAA-MM-JJ ». */
export function lundiDeParis(maintenant: Date): string {
  const jour = dayKeyInParis(maintenant);
  const d = new Date(`${jour}T12:00:00.000Z`);
  const decalage = (d.getUTCDay() + 6) % 7; // lundi = 0
  d.setUTCDate(d.getUTCDate() - decalage);
  return d.toISOString().slice(0, 10);
}

const ZERO = (page: number): DonneesPublies => ({
  enLigne: 0,
  cetteSemaine: 0,
  vues: 0,
  total: 0,
  page,
  pages: 1,
  lignes: [],
});

interface ArticleBrut {
  id: string;
  publishedAt: Date | null;
  viewsCount: number;
  isNews: boolean;
  generatedByJobId: string | null;
  translations: ReadonlyArray<{ title: string; slug: string }>;
}

const SELECTION = {
  id: true,
  publishedAt: true,
  viewsCount: true,
  isNews: true,
  generatedByJobId: true,
  translations: { where: { locale: "fr" as const }, select: { title: true, slug: true }, take: 1 },
};

async function enLignes(articles: ReadonlyArray<ArticleBrut>): Promise<LignePubliee[]> {
  const idsJobs = [
    ...new Set(articles.map((a) => a.generatedByJobId).filter((x): x is string => !!x)),
  ];
  const jobs =
    idsJobs.length === 0
      ? []
      : await prisma.contentGenJob
          .findMany({
            where: { id: { in: idsJobs } },
            select: { id: true, contentType: true, anchorVilleSlug: true },
            take: idsJobs.length,
          })
          .catch(() => []);
  const parId = new Map(jobs.map((j) => [j.id, j]));
  const lignes: LignePubliee[] = [];
  for (const a of articles) {
    if (!a.publishedAt) continue;
    const job = a.generatedByJobId ? parId.get(a.generatedByJobId) : undefined;
    lignes.push({
      id: a.id,
      titre: a.translations[0]?.title ?? "Sans titre",
      slug: a.translations[0]?.slug ?? null,
      famille: familleDe({
        isNews: a.isNews,
        contentType: job?.contentType ?? null,
        anchorVilleSlug: job?.anchorVilleSlug ?? null,
      }),
      publishedAt: a.publishedAt,
      vues: a.viewsCount,
    });
  }
  return lignes;
}

export async function lirePublies(
  filtre: FiltrePublies,
  pageDemandee: number,
  maintenant: Date,
): Promise<DonneesPublies> {
  const where = { status: "published" as const, publishedAt: { not: null } };
  const lundi = lundiDeParis(maintenant);
  const debutLarge = new Date(`${lundi}T00:00:00.000Z`);
  debutLarge.setUTCDate(debutLarge.getUTCDate() - 1);

  try {
    const [enLigne, somme, recents] = await Promise.all([
      prisma.article.count({ where }),
      prisma.article.aggregate({ where, _sum: { viewsCount: true } }),
      prisma.article.findMany({
        where: { ...where, publishedAt: { gte: debutLarge } },
        select: { publishedAt: true },
        take: 2000,
      }),
    ]);
    const cetteSemaine = recents.filter(
      (a) => a.publishedAt && dayKeyInParis(a.publishedAt) >= lundi,
    ).length;
    const vues = somme._sum.viewsCount ?? 0;

    if (filtre === "tout") {
      const pages = Math.max(1, Math.ceil(enLigne / LIGNES_PAR_PAGE));
      const page = Math.min(pageDemandee, pages);
      const articles = await prisma.article.findMany({
        where,
        select: SELECTION,
        orderBy: { publishedAt: "desc" },
        skip: (page - 1) * LIGNES_PAR_PAGE,
        take: LIGNES_PAR_PAGE,
      });
      return {
        enLigne,
        cetteSemaine,
        vues,
        total: enLigne,
        page,
        pages,
        lignes: await enLignes(articles),
      };
    }

    const articles = await prisma.article.findMany({
      where,
      select: SELECTION,
      orderBy: { publishedAt: "desc" },
      take: FENETRE_FILTRE,
    });
    const filtrees = (await enLignes(articles)).filter((l) => l.famille === filtre);
    const pages = Math.max(1, Math.ceil(filtrees.length / LIGNES_PAR_PAGE));
    const page = Math.min(pageDemandee, pages);
    return {
      enLigne,
      cetteSemaine,
      vues,
      total: filtrees.length,
      page,
      pages,
      lignes: filtrees.slice((page - 1) * LIGNES_PAR_PAGE, page * LIGNES_PAR_PAGE),
    };
  } catch {
    return ZERO(1);
  }
}
