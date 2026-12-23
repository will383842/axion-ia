/**
 * Retrouver les articles produits avec une version du Guide de conviction. LECTURE SEULE.
 *
 * La version est lue dans la sortie du job (`outputJsonRaw.guideConviction.version`). Un contenu
 * sans cette valeur reste en version inconnue : il n'est jamais rendu ici.
 */

import { prisma } from "@/lib/prisma";

export const JOURS_PAR_DEFAUT = 90;
export const LIGNES_MAX = 100;
/** Plafond de jobs lus, pour borner la requête sur les articles. */
const JOBS_MAX = 10_000;

export interface LigneVersionGuide {
  readonly id: string;
  readonly type: string;
  readonly statut: string;
  readonly date: Date;
  readonly titre: string | null;
  readonly slug: string | null;
}

export interface ResultatVersionGuide {
  readonly version: string;
  readonly jours: number;
  readonly page: number;
  readonly limite: number;
  /** Une page suivante existe. */
  readonly suite: boolean;
  /** Plus de jobs que le plafond : réduire la période. */
  readonly tronque: boolean;
  readonly lignes: LigneVersionGuide[];
}

export async function rechercherParVersionGuide(options: {
  readonly version: string;
  readonly page?: number;
  readonly limite?: number;
  readonly jours?: number;
  readonly maintenant?: Date;
}): Promise<ResultatVersionGuide> {
  const { version, maintenant = new Date() } = options;
  const jours = options.jours ?? JOURS_PAR_DEFAUT;
  const page = options.page ?? 1;
  const limite = Math.min(options.limite ?? LIGNES_MAX, LIGNES_MAX);

  const jobs = await prisma.contentGenJob.findMany({
    where: {
      outputJsonRaw: { path: ["guideConviction", "version"], equals: version },
      createdAt: { gte: new Date(maintenant.getTime() - jours * 86_400_000) },
    },
    select: { id: true, contentType: true },
    orderBy: { createdAt: "desc" },
    take: JOBS_MAX,
  });
  const entete = { version, jours, page, limite, tronque: jobs.length === JOBS_MAX };
  if (jobs.length === 0) return { ...entete, suite: false, lignes: [] };

  const types = new Map(jobs.map((j) => [j.id, j.contentType]));
  const articles = await prisma.article.findMany({
    where: { generatedByJobId: { in: [...types.keys()] } },
    select: {
      id: true,
      status: true,
      createdAt: true,
      generatedByJobId: true,
      translations: { select: { locale: true, title: true, slug: true } },
    },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    skip: (page - 1) * limite,
    take: limite + 1,
  });

  const lignes = articles.slice(0, limite).map((a) => {
    const traduction = a.translations.find((t) => t.locale === "fr") ?? a.translations[0];
    return {
      id: a.id,
      type: types.get(a.generatedByJobId ?? "") ?? "inconnu",
      statut: a.status,
      date: a.createdAt,
      titre: traduction?.title ?? null,
      slug: traduction?.slug ?? null,
    };
  });
  return { ...entete, suite: articles.length > limite, lignes };
}
