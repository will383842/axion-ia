/**
 * G2-4 — actualités : jamais de copie de la source (politique anti-spam « scraping »).
 *
 * Une actualité issue d'un flux dont trop de texte reprend sa source mot pour mot (suites de
 * 6 mots) part en relecture au lieu d'être publiée. Le contrôle du générateur (Jaccard 5 mots)
 * ne joue que sur l'indexation ; celui-ci mesure la part de l'ARTICLE qui n'est pas propre.
 *
 * Interrupteur `ACTUALITES_PART_PROPRE_ENABLED` (exactement « true »), ÉTEINT par défaut.
 * Le seuil est la proposition du plan, À CALIBRER sur 30 actualités publiées.
 */
import type { BarriereRelecture } from "./barrieres-publication";
import { shingles } from "./plagiarism";

export const SEUIL_PART_RECOPIEE = 0.3;
const TAILLE_SUITE = 6;

const sansBalises = (html: string): string => html.replace(/<[^>]+>/g, " ");

/** Part, entre 0 et 1, des suites de 6 mots de l'article qui figurent dans la source. */
export function partRecopiee(article: string, source: string): number {
  const deLArticle = shingles(sansBalises(article), TAILLE_SUITE);
  if (deLArticle.size === 0) return 0;
  const deLaSource = shingles(sansBalises(source), TAILLE_SUITE);
  let communes = 0;
  for (const suite of deLArticle) if (deLaSource.has(suite)) communes++;
  return communes / deLArticle.size;
}

export function barriereActualitePartPropre(args: {
  readonly contentType: string;
  readonly bodyHtml: string;
  readonly source: string | undefined;
  readonly env: Readonly<Record<string, string | undefined>>;
}): BarriereRelecture | null {
  if (args.env["ACTUALITES_PART_PROPRE_ENABLED"] !== "true") return null;
  if (args.contentType !== "blog_from_rss" || !args.source?.trim()) return null;
  const part = partRecopiee(args.bodyHtml, args.source);
  if (part <= SEUIL_PART_RECOPIEE) return null;
  return {
    code: "part-recopiee",
    libelle: `Actualité trop proche de sa source (${Math.round(part * 100)} % du texte repris mot pour mot)`,
    detail: { part, seuil: SEUIL_PART_RECOPIEE },
  };
}
