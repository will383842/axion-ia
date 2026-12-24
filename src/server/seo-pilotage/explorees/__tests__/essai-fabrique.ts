import type { ArticleEssai, EssaiO8, EtatGeste } from "../modele";
import type { ActionExploree, ArticleExplore } from "../proposer";

export const DEPART = new Date("2027-01-04T09:00:00.000Z");
export const jours = (n: number): Date => new Date(DEPART.getTime() + n * 864e5);

export const explore = (
  n: number,
  action: ActionExploree = "enrichir",
  themeId = "t1",
): ArticleExplore => ({
  articleId: `${action}-${n}`,
  chemin: `/fr/blog/${action}-${n}`,
  titre: `Titre ${action} ${n}`,
  themeId,
  depuis: "2026-11-01",
  action,
  raisons: ["raison"],
  hashCorps: `h-${action}-${n}`,
  ...(action === "fusionner"
    ? { cible: { articleId: `c-${n}`, chemin: `/fr/blog/cible-${n}`, titre: `Cible ${n}` } }
    : {}),
});
export const liste = (n: number, action: ActionExploree = "enrichir"): ArticleExplore[] =>
  Array.from({ length: n }, (_, i) => explore(i, action));

export const article = (
  id: string,
  o: Partial<ArticleEssai> & { fait?: EtatGeste; le?: Date } = {},
): ArticleEssai => {
  const { fait, le, ...reste } = o;
  return {
    articleId: id,
    chemin: `/fr/blog/${id}`,
    titre: `Titre ${id}`,
    depuis: "2026-11-01",
    action: "enrichir",
    raisons: [],
    hashCorps: `h-${id}`,
    groupe: "traite",
    ...reste,
    ...(fait ? { geste: { etat: fait, le: (le ?? DEPART).toISOString(), par: "u1" } } : {}),
  };
};
export const essai = (articles: ArticleEssai[], o: Partial<EssaiO8> = {}): EssaiO8 => ({
  version: 1,
  themeId: "t1",
  themeNom: "Thème",
  demarreLe: DEPART.toISOString(),
  demarrePar: "u1",
  articles,
  ...o,
});
