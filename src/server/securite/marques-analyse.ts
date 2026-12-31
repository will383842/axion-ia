/**
 * Marques de l'analyse des anciens fichiers, dans le journal (`activity_logs`), sans colonne
 * nouvelle. Un fichier du disque est désigné par l'empreinte de son chemin : le journal ne porte
 * ni son nom ni celui d'une personne.
 */
import { createHash } from "node:crypto";
import { relative, resolve } from "node:path";

import { prisma } from "@/lib/prisma";

export const ACTION_ANALYSE_DEBUT = "securite.analyse_anciens.debut";
export const ACTION_ANALYSE_SAIN = "securite.analyse_anciens.sain";
export const ACTION_ANALYSE_INFECTE = "securite.analyse_anciens.infecte";
export const ACTION_ANALYSE_REVOIR = "securite.analyse_anciens.revoir";
/** Une ligne par passage : ce qu'il reste, et ce qui n'a pas pu être lu. */
export const ACTION_ANALYSE_PASSAGE = "securite.analyse_anciens.passage";

/** Longueur des listes montrées en console ; les comptes, eux, restent entiers. */
export const LISTE_MAX = 50;

export const CIBLE_FICHIER = "FichierAncien";
export const CIBLE_PIECE_MESSAGE = "SubmissionAttachment";

/** Identifiant stable d'un fichier du volume, au format attendu par `target_id`. */
export function idFichier(racine: string, chemin: string): string {
  const h = createHash("sha256")
    .update(relative(resolve(racine), resolve(chemin)))
    .digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

async function notee(targetType: string, targetId: string): Promise<boolean> {
  const l = await prisma.activityLog.findFirst({
    where: { targetType, targetId, action: ACTION_ANALYSE_INFECTE },
    select: { id: true },
  });
  return l !== null;
}

/**
 * Vrai si l'analyse a trouvé ce fichier du volume infecté. Journal illisible : « non », et les
 * contrôles à l'ouverture s'appliquent comme avant.
 */
export async function fichierNoteInfecte(chemin: string, racine?: string): Promise<boolean> {
  try {
    // À la demande : `cv-storage` importe ce module.
    const { getCvStorageBasePath } = await import("@/server/careers/cv-storage");
    return await notee(CIBLE_FICHIER, idFichier(racine ?? getCvStorageBasePath(), chemin));
  } catch {
    return false;
  }
}

export function pieceMessageNoteeInfectee(id: string): Promise<boolean> {
  return notee(CIBLE_PIECE_MESSAGE, id);
}
