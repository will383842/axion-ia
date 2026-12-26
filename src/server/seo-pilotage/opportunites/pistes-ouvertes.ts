/**
 * SOURCE UNIQUE des pistes ouvertes montrées par l'Équipe, la Santé et le rapport. Lecture seule.
 *
 * - Dernier calcul SEULEMENT : un même passage écrit tous les détecteurs et n'efface rien. Une piste
 *   d'une semaine passée est donc soit reprise (elle compterait deux fois), soit réglée.
 * - Pistes et signalements (« À décider par une personne », priorité 0) sont rendus à part : une même
 *   limite pour les deux cachait les signalements dès qu'il y avait assez de pistes.
 */
import type { SeoOpportunite } from "../../../../prisma/generated/client";
import {
  comparerPistes,
  DETECTEURS_JAMAIS_AFFICHEE,
  lireJamaisAffichees,
  type LecteurJamaisAffichees,
} from "./jamais-affichees";

/** Corrections d'indexation (K10) : écrites par une autre tâche, montrées dans leur propre bloc. */
const DETECTEUR_CORRECTIONS = "m";
/** Un signalement s'écrit `<détecteur>-<motif>` (`versLignes`), une piste `<détecteur>`. */
const MARQUE_SIGNALEMENT = "-";
export const estSignalement = (detecteur: string): boolean =>
  detecteur.includes(MARQUE_SIGNALEMENT);

export interface PistesOuvertes {
  readonly pistes: SeoOpportunite[];
  readonly signalements: SeoOpportunite[];
}

/**
 * `limite` borne chaque lecture en base ; les « jamais affichées » s'y ajoutent toutes (filtrées après
 * lecture). Les deux listes sont triées, l'appelant coupe à sa mesure.
 */
export async function lirePistesOuvertes(
  prisma: LecteurJamaisAffichees,
  limite: number,
): Promise<PistesOuvertes> {
  // Tous états confondus : une semaine entièrement traitée ne fait pas revenir la précédente.
  const [derniere] = await prisma.seoOpportunite.findMany({
    where: { detecteur: { not: DETECTEUR_CORRECTIONS } },
    orderBy: { semaine: "desc" },
    take: 1,
  });
  if (!derniere) return { pistes: [], signalements: [] };
  const { semaine } = derniere;
  const [pistes, signalements, jamais] = await Promise.all([
    prisma.seoOpportunite.findMany({
      where: {
        etat: "ouverte",
        semaine,
        detecteur: { notIn: [DETECTEUR_CORRECTIONS, ...DETECTEURS_JAMAIS_AFFICHEE] },
        NOT: { detecteur: { contains: MARQUE_SIGNALEMENT } },
      },
      orderBy: { priorite: "desc" },
      take: limite,
    }),
    prisma.seoOpportunite.findMany({
      where: {
        etat: "ouverte",
        semaine,
        detecteur: { contains: MARQUE_SIGNALEMENT, notIn: DETECTEURS_JAMAIS_AFFICHEE },
      },
      orderBy: { priorite: "desc" },
      take: limite,
    }),
    lireJamaisAffichees(prisma, semaine),
  ]);
  return {
    pistes: [...pistes, ...jamais.filter((l) => !estSignalement(l.detecteur))].sort(comparerPistes),
    signalements: [...signalements, ...jamais.filter((l) => estSignalement(l.detecteur))].sort(
      comparerPistes,
    ),
  };
}
