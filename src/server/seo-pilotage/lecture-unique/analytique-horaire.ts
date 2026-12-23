/**
 * Lecteur du relevé horaire Cloudflare (P-obs-6) : les 24 dernières heures conservées, hôte par hôte,
 * face à la même heure 7 jours plus tôt. Lecture seule, aucun appel externe. `null` = illisible ou
 * jamais écrit : jamais un zéro. La garde de rôle est celle de l'écran Pilotage SEO.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import {
  CLE_HORAIRE,
  comparerA7Jours,
  lireDocHoraire,
  type ComparaisonHote,
} from "../cloudflare/horaire";

export interface VueHoraire {
  readonly dernierSuccesLe: string | null;
  readonly raison: string | null;
  /** Les heures les plus récentes d'abord. */
  readonly lignes: ReadonlyArray<ComparaisonHote>;
}

const HEURES_AFFICHEES = 24;

export type LecteurHoraire = {
  readonly contentGenConfig: Pick<PrismaClient["contentGenConfig"], "findUnique">;
};

export async function lireAnalytiqueHoraire(prisma: LecteurHoraire): Promise<VueHoraire | null> {
  try {
    const ligne = await prisma.contentGenConfig.findUnique({ where: { key: CLE_HORAIRE } });
    const doc = lireDocHoraire(ligne?.value ?? null);
    if (!doc) return null;
    const lignes = Object.keys(doc.heures)
      .sort()
      .slice(-HEURES_AFFICHEES)
      .reverse()
      .flatMap((h) => comparerA7Jours(doc, h));
    return { dernierSuccesLe: doc.dernierSuccesLe, raison: doc.raison, lignes };
  } catch {
    return null;
  }
}
