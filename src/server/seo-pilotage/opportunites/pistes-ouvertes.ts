/**
 * SOURCE UNIQUE des pistes ouvertes montrées par l'Équipe, la Santé et le rapport. Lecture seule.
 *
 * - Dernier calcul SEULEMENT : un même passage écrit tous les détecteurs et n'efface rien. Une piste
 *   d'une semaine passée est donc soit reprise (elle compterait deux fois), soit réglée.
 *   Les tâches qui PROPOSENT à partir des pistes suivent la même règle (`semaineDuDernierCalcul`).
 * - Pistes et signalements (« À décider par une personne », priorité 0) sont rendus à part : une même
 *   limite pour les deux cachait les signalements dès qu'il y avait assez de pistes.
 */
import type { PrismaClient, SeoOpportunite } from "../../../../prisma/generated/client";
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
  /** Lignes ouvertes en tout, au-delà de `limite` comprises : une liste coupée doit pouvoir le dire. */
  readonly total: { readonly pistes: number; readonly signalements: number };
}

/**
 * Semaine du dernier calcul, `null` s'il n'y en a aucun. Tous états confondus : une semaine
 * entièrement traitée ne fait pas revenir la précédente.
 */
export async function semaineDuDernierCalcul(
  prisma: Pick<PrismaClient, "seoOpportunite">,
): Promise<Date | null> {
  const [derniere] = await prisma.seoOpportunite.findMany({
    where: { detecteur: { not: DETECTEUR_CORRECTIONS } },
    orderBy: { semaine: "desc" },
    take: 1,
  });
  return derniere?.semaine ?? null;
}

/**
 * `limite` borne chaque lecture en base ; les « jamais affichées » s'y ajoutent toutes (filtrées après
 * lecture). Les deux listes sont triées, l'appelant coupe à sa mesure.
 */
export async function lirePistesOuvertes(
  prisma: LecteurJamaisAffichees,
  limite: number,
): Promise<PistesOuvertes> {
  const semaine = await semaineDuDernierCalcul(prisma);
  if (!semaine) return { pistes: [], signalements: [], total: { pistes: 0, signalements: 0 } };
  const ou = { etat: "ouverte", semaine };
  const ouPistes = {
    ...ou,
    detecteur: { notIn: [DETECTEUR_CORRECTIONS, ...DETECTEURS_JAMAIS_AFFICHEE] },
    NOT: { detecteur: { contains: MARQUE_SIGNALEMENT } },
  };
  const ouSignalements = {
    ...ou,
    detecteur: { contains: MARQUE_SIGNALEMENT, notIn: DETECTEURS_JAMAIS_AFFICHEE },
  };
  const lire = async (where: typeof ouPistes | typeof ouSignalements) => {
    const lignes = await prisma.seoOpportunite.findMany({
      where,
      orderBy: { priorite: "desc" },
      take: limite,
    });
    // Compter ne sert que si la limite est atteinte.
    const total =
      lignes.length < limite ? lignes.length : await prisma.seoOpportunite.count({ where });
    return { lignes, total };
  };
  const [pistes, signalements, jamais] = await Promise.all([
    lire(ouPistes),
    lire(ouSignalements),
    lireJamaisAffichees(prisma, semaine),
  ]);
  const jamaisSignalees = jamais.filter((l) => estSignalement(l.detecteur));
  const jamaisPistes = jamais.filter((l) => !estSignalement(l.detecteur));
  return {
    pistes: [...pistes.lignes, ...jamaisPistes].sort(comparerPistes),
    signalements: [...signalements.lignes, ...jamaisSignalees].sort(comparerPistes),
    total: {
      pistes: pistes.total + jamaisPistes.length,
      signalements: signalements.total + jamaisSignalees.length,
    },
  };
}
