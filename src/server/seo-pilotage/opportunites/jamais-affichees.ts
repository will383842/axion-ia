/**
 * Pistes « Jamais affichée » (détecteur `f`) encore VRAIES, pour les écrans et le rapport. Lecture seule.
 *
 * La tâche ne tourne que le lundi et n'efface rien : une ligne en base peut être devenue fausse. Ne sort
 * d'ici qu'une ligne du DERNIER calcul, dont la page est en ligne, voulue dans l'index et toujours sans
 * affichage. Une panne de lecture remonte à l'appelant : jamais une liste non triée présentée comme sûre.
 */
import type { PrismaClient, SeoOpportunite } from "../../../../prisma/generated/client";
import { estVoulueDansIndex } from "../inventaire/conformite";
import { lireEtatsAttendus } from "../inventaire/etats-attendus";

/** La piste et son signalement « noindex ou fusion à étudier ». */
export const DETECTEURS_JAMAIS_AFFICHEE: string[] = ["f", "f-noindex_ou_fusion"];
/** Au-dessus du plafond d'écriture de la tâche (1 000 lignes par semaine) : rien n'est coupé ici. */
const LIGNES_MAX = 2_000;

const profondeur = (cible: string): number =>
  cible.split("#", 1)[0]!.split("/").filter(Boolean).length;

/**
 * Priorité, puis page la plus haute dans le site (une offre avant une ville), puis ordre alphabétique.
 * Toutes les pistes `f` ont la même priorité : sans départage, la limite gardait les dernières écrites.
 */
export function comparerPistes(
  a: { readonly priorite: number; readonly cible: string },
  b: { readonly priorite: number; readonly cible: string },
): number {
  return (
    b.priorite - a.priorite ||
    profondeur(a.cible) - profondeur(b.cible) ||
    a.cible.localeCompare(b.cible)
  );
}

export type LecteurJamaisAffichees = Pick<
  PrismaClient,
  "seoOpportunite" | "seoUrlConnue" | "siteRoute"
>;

export async function lireJamaisAffichees(
  prisma: LecteurJamaisAffichees,
): Promise<SeoOpportunite[]> {
  const [derniere] = await prisma.seoOpportunite.findMany({
    where: { detecteur: { not: "m" } },
    orderBy: { semaine: "desc" },
    take: 1,
  });
  if (!derniere) return [];
  const lignes = await prisma.seoOpportunite.findMany({
    where: {
      etat: "ouverte",
      detecteur: { in: DETECTEURS_JAMAIS_AFFICHEE },
      semaine: derniere.semaine,
    },
    take: LIGNES_MAX,
  });
  if (lignes.length === 0) return [];
  const chemins = [...new Set(lignes.map((l) => l.cible))];
  const [etats, routes] = await Promise.all([
    lireEtatsAttendus(prisma, chemins),
    prisma.siteRoute.findMany({
      where: {
        pathRendered: { in: chemins },
        visibility: "public",
        status: "live",
        removedAt: null,
      },
      select: { pathRendered: true, isIndexable: true, gscImpressions: true },
    }),
  ]);
  const vraies = new Set(
    routes
      .filter((r) => !((r.gscImpressions ?? 0) > 0))
      .filter((r) => estVoulueDansIndex(etats.get(r.pathRendered!), r.isIndexable))
      .map((r) => r.pathRendered),
  );
  return lignes.filter((l) => vraies.has(l.cible)).sort(comparerPistes);
}
