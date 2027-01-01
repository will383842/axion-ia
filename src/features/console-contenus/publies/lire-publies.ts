// Lecture de la page « Publiés » (lecture seule, aucune écriture).
// Source : `prisma.article` (statut `published`). La famille (guide / ville / actualité) vient de
// `familleDe`, qui a besoin du type et de la ville d'ancrage : ils sont sur le job de génération
// (`generatedByJobId`), lu en une seconde requête bornée.
//
// Visites du mois : voir `visites.ts`. Demandes de contact venues d'un article : aucune lecture
// existante ne les fournit, et aucune requête n'est inventée.

import "server-only";
import { prisma } from "@/lib/prisma";
import { aujourdhuiParis, debutSemaineLundi, familleDe, type Famille } from "../contrat";
import { lireVisitesArticles, visitesDe, type VisitesArticles } from "./visites";

export const LIGNES_PAR_PAGE = 50;
/** Fenêtre lue quand un filtre de famille est actif (la famille se calcule hors base). */
export const FENETRE_FILTRE = 1000;

/** « retires » : les articles archivés, qui ont été en ligne et ne le sont plus. */
export type FiltrePublies = "tout" | Famille | "retires";
export const FILTRES_PUBLIES: ReadonlyArray<FiltrePublies> = [
  "tout",
  "guide",
  "ville",
  "actualite",
  "retires",
];

export interface LignePubliee {
  readonly id: string;
  readonly titre: string;
  readonly slug: string | null;
  readonly famille: Famille;
  readonly publishedAt: Date;
  /** Visites du mois ; `null` : mesure indisponible. */
  readonly visites: number | null;
}

export interface DonneesPublies {
  readonly enLigne: number;
  readonly cetteSemaine: number;
  /** Visites du mois des articles en ligne (de la campagne filtrée, le cas échéant) ; `null` : indisponibles. */
  readonly visites: number | null;
  /** Écart en % avec la même durée du mois précédent ; `null` : pas de comparaison possible. */
  readonly evolution: number | null;
  readonly total: number;
  readonly page: number;
  readonly pages: number;
  readonly lignes: ReadonlyArray<LignePubliee>;
  /** La lecture a échoué : la page le dit, elle n'affiche pas « 0 article ». */
  readonly indisponible: boolean;
  /** Filtre de famille actif et fenêtre de 1 000 articles pleine : la liste peut être incomplète. */
  readonly limite: boolean;
  /** Filtre `?campagne=` : `null` sans filtre ; `nom: null` si la campagne n'existe pas. */
  readonly campagne: { readonly id: string; readonly nom: string | null } | null;
}

/** `?filtre=` inconnu ou absent → « tout ». */
export function lireFiltre(brut: string | string[] | undefined): FiltrePublies {
  const v = Array.isArray(brut) ? brut[0] : brut;
  return FILTRES_PUBLIES.find((f) => f === v) ?? "tout";
}

const ID_CAMPAGNE = /^[a-z0-9]{10,40}$/i;

/** `?campagne=` : `undefined` sans filtre. Une valeur mal formée reste un filtre (voir `lirePublies`). */
export function lireCampagne(brut: string | string[] | undefined): string | undefined {
  const v = Array.isArray(brut) ? brut[0] : brut;
  return v === undefined || v === "" ? undefined : v;
}

/** `?page=` invalide (absent, non entier, < 1) → 1. */
export function lirePage(brut: string | string[] | undefined): number {
  const v = Array.isArray(brut) ? brut[0] : brut;
  if (typeof v !== "string" || !/^\d{1,6}$/.test(v)) return 1;
  const n = Number(v);
  return n >= 1 ? n : 1;
}

const INDISPONIBLE = (page: number): DonneesPublies => ({
  enLigne: 0,
  cetteSemaine: 0,
  visites: null,
  evolution: null,
  total: 0,
  page,
  pages: 1,
  lignes: [],
  indisponible: true,
  limite: false,
  campagne: null,
});

interface ArticleBrut {
  id: string;
  publishedAt: Date | null;
  isNews: boolean;
  generatedByJobId: string | null;
  translations: ReadonlyArray<{ title: string; slug: string }>;
}

const SELECTION = {
  id: true,
  publishedAt: true,
  isNews: true,
  generatedByJobId: true,
  translations: { where: { locale: "fr" as const }, select: { title: true, slug: true }, take: 1 },
};

async function enLignes(
  articles: ReadonlyArray<ArticleBrut>,
  mesure: VisitesArticles | null,
): Promise<LignePubliee[]> {
  const idsJobs = [
    ...new Set(articles.map((a) => a.generatedByJobId).filter((x): x is string => !!x)),
  ];
  const jobs =
    idsJobs.length === 0
      ? []
      : await prisma.contentGenJob.findMany({
          where: { id: { in: idsJobs } },
          select: { id: true, contentType: true, anchorVilleSlug: true },
          take: idsJobs.length,
        });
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
      visites: mesure ? visitesDe(mesure.mois, a.translations[0]?.slug ?? null) : null,
    });
  }
  return lignes;
}

export async function lirePublies(
  filtre: FiltrePublies,
  pageDemandee: number,
  maintenant: Date,
  campagneId?: string,
): Promise<DonneesPublies> {
  const tous = { status: "published" as const, publishedAt: { not: null } };
  // « Dont N cette semaine » : articles publiés (statut `published`) depuis le lundi de Paris,
  // la même base que « Publiés cette semaine » de l'accueil.
  const lundi = debutSemaineLundi(aujourdhuiParis(maintenant));
  const debutLarge = new Date(`${lundi}T00:00:00.000Z`);
  debutLarge.setUTCDate(debutLarge.getUTCDate() - 1);

  try {
    let campagne: DonneesPublies["campagne"] = null;
    let restriction: { generatedByJobId?: { in: string[] } } = {};
    if (campagneId !== undefined) {
      const trouvee = ID_CAMPAGNE.test(campagneId)
        ? await prisma.coverageCampaign.findUnique({
            where: { id: campagneId },
            select: { name: true },
          })
        : null;
      campagne = { id: campagneId, nom: trouvee?.name ?? null };
      // Campagne inconnue : liste vide, jamais tout le site.
      if (!trouvee) return { ...INDISPONIBLE(1), indisponible: false, campagne };
      // `generatedByJobId` est une colonne simple, sans relation : on passe par les travaux.
      const jobs = await prisma.contentGenJob.findMany({
        where: { campaignId: campagneId },
        select: { id: true },
      });
      restriction = { generatedByJobId: { in: jobs.map((j) => j.id) } };
    }
    const where = { ...tous, ...restriction };

    const [enLigne, recents, mesure] = await Promise.all([
      prisma.article.count({ where }),
      prisma.article.findMany({
        where: { ...where, publishedAt: { gte: debutLarge } },
        select: { publishedAt: true },
        take: 2000,
      }),
      lireVisitesArticles(aujourdhuiParis(maintenant)),
    ]);
    const cetteSemaine = recents.filter(
      (a) => a.publishedAt && aujourdhuiParis(a.publishedAt) >= lundi,
    ).length;

    let visites: number | null = null;
    let evolution: number | null = null;
    if (mesure) {
      const enLigneTous = await prisma.article.findMany({
        where,
        select: { translations: SELECTION.translations },
      });
      const total = (periode: ReadonlyMap<string, number>) =>
        enLigneTous.reduce((n, a) => n + visitesDe(periode, a.translations[0]?.slug ?? null), 0);
      visites = total(mesure.mois);
      const avant = mesure.precedent ? total(mesure.precedent) : 0;
      if (avant > 0 && mesure.compare) {
        evolution = Math.round(((total(mesure.compare) - avant) / avant) * 100);
      }
    }
    const chiffres = { enLigne, cetteSemaine, visites, evolution };

    if (filtre === "tout" || filtre === "retires") {
      const lus = filtre === "tout" ? where : { ...where, status: "archived" as const };
      const nombre = filtre === "tout" ? enLigne : await prisma.article.count({ where: lus });
      const pages = Math.max(1, Math.ceil(nombre / LIGNES_PAR_PAGE));
      const page = Math.min(pageDemandee, pages);
      const articles = await prisma.article.findMany({
        where: lus,
        select: SELECTION,
        orderBy: { publishedAt: "desc" },
        skip: (page - 1) * LIGNES_PAR_PAGE,
        take: LIGNES_PAR_PAGE,
      });
      return {
        ...chiffres,
        total: nombre,
        page,
        pages,
        lignes: await enLignes(articles, mesure),
        indisponible: false,
        limite: false,
        campagne,
      };
    }

    const articles = await prisma.article.findMany({
      where,
      select: SELECTION,
      orderBy: { publishedAt: "desc" },
      take: FENETRE_FILTRE,
    });
    const filtrees = (await enLignes(articles, mesure)).filter((l) => l.famille === filtre);
    const pages = Math.max(1, Math.ceil(filtrees.length / LIGNES_PAR_PAGE));
    const page = Math.min(pageDemandee, pages);
    return {
      ...chiffres,
      total: filtrees.length,
      page,
      pages,
      lignes: filtrees.slice((page - 1) * LIGNES_PAR_PAGE, page * LIGNES_PAR_PAGE),
      indisponible: false,
      limite: articles.length >= FENETRE_FILTRE,
      campagne,
    };
  } catch (erreur) {
    console.error("[publies] lecture indisponible", erreur);
    return INDISPONIBLE(1);
  }
}
