/** O8-3 : l'essai et son résultat, pour l'écran. LECTURE SEULE. */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { hashTexte } from "../actions/journal";
import { MISES_A_JOUR_GOOGLE } from "../donnees/mises-a-jour-google";
import { lireDernierEssai } from "./essai";
import { dateLecture, mesurerEssai, type ResultatEssai } from "./mesure";
import { calendrierEssai, type CalendrierEssai, type EssaiO8 } from "./modele";
import { exploreesActif } from "./releve";

export interface EssaiVu {
  readonly essai: EssaiO8;
  readonly calendrier: CalendrierEssai;
  readonly resultat: ResultatEssai;
}

type Lecteur = Pick<
  PrismaClient,
  "contentGenConfig" | "seoRedirection" | "articleTranslation" | "gscInspection"
>;

/** `undefined` : éteint, aucune lecture. `null` : illisible. `"aucun"` : jamais d'essai. */
export async function chargerEssai(
  prisma: Lecteur,
  env: Readonly<Record<string, string | undefined>>,
  maintenant: Date,
): Promise<EssaiVu | "aucun" | null | undefined> {
  if (!exploreesActif(env)) return undefined;
  try {
    const lu = await lireDernierEssai(prisma);
    if (lu === "illisible") return null;
    const essai = lu.dernier;
    if (!essai) return "aucun";
    const jusqua = { inspecteLe: { lte: dateLecture(essai, maintenant) } };
    const chemins = essai.articles.flatMap((a) => [a.chemin, ...(a.cible ? [a.cible.chemin] : [])]);
    const [lignes, derniere, corps] = await Promise.all([
      prisma.gscInspection.findMany({
        where: { chemin: { in: chemins }, ...jusqua },
        select: {
          chemin: true,
          inspecteLe: true,
          verdict: true,
          couverture: true,
          dernierPassageRobot: true,
        },
      }),
      prisma.gscInspection.findFirst({
        where: jusqua,
        orderBy: { inspecteLe: "desc" },
        select: { inspecteLe: true },
      }),
      prisma.articleTranslation.findMany({
        where: {
          locale: "fr",
          articleId: { in: essai.articles.map((a) => a.articleId) },
          article: { status: "published" },
        },
        select: { articleId: true, slug: true, body: true },
      }),
    ]);
    // Un article qui a changé d'adresse n'est plus celui de l'essai : il sort du compte.
    const chemin = new Map(essai.articles.map((a) => [a.articleId, a.chemin]));
    const hash = new Map(
      corps
        .filter((c) => chemin.get(c.articleId) === `/fr/blog/${c.slug}`)
        .map((c) => [c.articleId, hashTexte(c.body)]),
    );
    return {
      essai,
      calendrier: calendrierEssai(essai, maintenant),
      resultat: mesurerEssai(
        essai,
        { lignes, derniere: derniere?.inspecteLe ?? null },
        hash,
        MISES_A_JOUR_GOOGLE,
        maintenant,
      ),
    };
  } catch {
    return null;
  }
}
