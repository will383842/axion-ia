/**
 * O8-3 : l'essai et son résultat, pour l'écran. Lecture seule, à UNE exception : la première lecture après
 * J+35 fige le résultat dans l'état de l'essai (rien ne change sur le site).
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { hashTexte } from "../actions/journal";
import { MISES_A_JOUR_GOOGLE, type MiseAJourGoogle } from "../donnees/mises-a-jour-google";
import { figerResultat, lireDernierEssai } from "./essai";
import { aFiger, dateLecture, lireFige, mesurerEssai, type ResultatEssai } from "./mesure";
import { calendrierEssai, type CalendrierEssai, type EssaiO8 } from "./modele";
import { exploreesActif } from "./releve";

export interface EssaiVu {
  readonly essai: EssaiO8;
  readonly calendrier: CalendrierEssai;
  readonly resultat: ResultatEssai;
}

type Lecteur = Pick<
  PrismaClient,
  | "contentGenConfig"
  | "seoRedirection"
  | "articleTranslation"
  | "gscInspection"
  | "$transaction"
  | "$executeRaw"
>;

/** `undefined` : éteint, aucune lecture. `null` : illisible. `"aucun"` : jamais d'essai. */
export async function chargerEssai(
  prisma: Lecteur,
  env: Readonly<Record<string, string | undefined>>,
  maintenant: Date,
  misesAJour: ReadonlyArray<MiseAJourGoogle> = MISES_A_JOUR_GOOGLE,
): Promise<EssaiVu | "aucun" | null | undefined> {
  if (!exploreesActif(env)) return undefined;
  try {
    const lu = await lireDernierEssai(prisma);
    if (lu === "illisible") return null;
    const essai = lu.dernier;
    if (!essai) return "aucun";
    const calendrier = calendrierEssai(essai, maintenant);
    if (essai.fige) {
      const resultat = lireFige(essai.demarreLe, essai.fige, misesAJour);
      return { essai, calendrier, resultat };
    }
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
    const resultat = mesurerEssai(
      essai,
      { lignes, derniere: derniere?.inspecteLe ?? null },
      hash,
      misesAJour,
      maintenant,
    );
    const definitif = aFiger(resultat, maintenant);
    // Écriture en panne : le résultat calculé s'affiche quand même, figé à la prochaine lecture.
    const fige = definitif
      ? await figerResultat(prisma, essai.demarreLe, definitif).catch(() => null)
      : null;
    return {
      essai,
      calendrier,
      resultat: fige ? lireFige(essai.demarreLe, fige, misesAJour) : resultat,
    };
  } catch {
    return null;
  }
}
