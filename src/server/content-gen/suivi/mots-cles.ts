/**
 * Suivi Search Console d'un article, MOT-CLÉ PAR MOT-CLÉ (fiche MESURE-CHAINE), aux échéances J14 et
 * J28. ÉTEINT PAR DÉFAUT : `CONTENT_SUIVI_MOTS_CLES="true"` (worker), en plus de `CONTENT_CHAINE_SUIVI`.
 *
 * Aucun TEXTE de requête n'est recopié (il survivrait à la purge de `gsc_requetes`) : des
 * `requeteId` et des nombres. `cible` = le mot-clé du brief : zéro s'il n'apparaît pas, `null`
 * si aucun brief ne le donne (jamais un zéro inventé).
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { cumulRequetesDeLaPage } from "@/server/seo-pilotage/lecture-unique/requetes-google";

export const REQUETES_MAX = 10;

export function suiviMotsClesActif(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["CONTENT_SUIVI_MOTS_CLES"] === "true";
}

export interface LigneMotCle {
  readonly requeteId: number | null;
  readonly clics: number;
  readonly impressions: number;
  readonly position: number | null;
}

export interface MotsCles {
  readonly requetes: ReadonlyArray<LigneMotCle>;
  readonly cible: LigneMotCle | null;
}

type PrismaMots = Pick<
  PrismaClient,
  "gscPageRequeteJour" | "gscRequete" | "articleTranslation" | "contentGenJob" | "contenuBrief"
>;

async function motCleVise(prisma: PrismaMots, chemin: string): Promise<string | null> {
  const slug = chemin.split("/").pop() ?? "";
  const tr = await prisma.articleTranslation.findFirst({
    where: { slug, locale: "fr" },
    select: { articleId: true },
  });
  if (!tr) return null;
  const job = await prisma.contentGenJob.findFirst({
    where: { outputBlogPostId: tr.articleId },
    orderBy: { createdAt: "desc" },
    select: { id: true },
  });
  if (!job) return null;
  const brief = await prisma.contenuBrief.findFirst({
    where: { jobId: job.id, motCle: { not: null } },
    orderBy: { createdAt: "desc" },
    select: { motCle: true },
  });
  return brief?.motCle?.trim().toLowerCase() || null;
}

export async function lireMotsCles(
  prisma: PrismaMots,
  chemin: string,
  debut: Date,
  finExclue: Date,
): Promise<MotsCles> {
  const groupes = await cumulRequetesDeLaPage(prisma, chemin, debut, finExclue);
  const cumul = new Map(groupes.map((g) => [g.requeteId, g]));
  const ligne = (requeteId: number | null): LigneMotCle => {
    const c = (requeteId === null ? undefined : cumul.get(requeteId)) ?? {
      clics: 0,
      impressions: 0,
      positionSum: 0,
    };
    return {
      requeteId,
      clics: c.clics,
      impressions: c.impressions,
      position: c.impressions > 0 ? Math.round((c.positionSum / c.impressions) * 10) / 10 : null,
    };
  };
  const requetes = [...cumul.keys()]
    .map(ligne)
    .sort((a, b) => b.impressions - a.impressions)
    .slice(0, REQUETES_MAX);
  const vise = await motCleVise(prisma, chemin);
  if (vise === null) return { requetes, cible: null };
  const requete = await prisma.gscRequete.findUnique({
    where: { texte: vise },
    select: { id: true },
  });
  return { requetes, cible: ligne(requete?.id ?? null) };
}
