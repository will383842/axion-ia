/**
 * Marque d'un « ancien article jamais publié, retiré » : la tâche est annulée et son texte effacé,
 * la ligne reste pour la comptabilité. Module PUR, lu par le retrait, les écrans, les refus de
 * relance et les contrôles de doublon (son sujet ne se réécrit pas tout seul).
 */
import type { Prisma } from "../../../../prisma/generated/client";

/** Nombre d'articles retirés au plus par un geste. */
export const PLAFOND_RETRAIT = 200;

/** Action écrite au journal d'activité après un retrait. */
export const ACTION_JOURNAL_RETRAIT = "content-gen.jamais-publies.retrait";

/** Début de la note de la fiche. Fixe : des requêtes filtrent dessus. */
export const PREFIXE_NOTE_RETRAIT = "Ancien article jamais publié, retiré le ";

/** Clé posée dans `outputJsonRaw` réduit. */
export const CLE_RETIRE = "retireJamaisPublie";

export const MESSAGE_RETIRE =
  "Cet ancien article jamais publié a été retiré pour de bon : il ne se relance pas.";

export function estRetireJamaisPublie(sortie: unknown): boolean {
  return (
    typeof sortie === "object" &&
    sortie !== null &&
    (sortie as Record<string, unknown>)[CLE_RETIRE] === true
  );
}

export const noteEstUnRetrait = (note: string | null | undefined): boolean =>
  typeof note === "string" && note.startsWith(PREFIXE_NOTE_RETRAIT);

/** Copie complète avant suppression (route d'export existante, administrateurs). */
export const URL_COPIE_JAMAIS_PUBLIES = "/api/content-gen/export?type=jamais-publies";

/**
 * Tâches retirées, à compter là où un contrôle de doublon comptait la tâche approuvée.
 * Filtre positif seulement : sous `NOT`, une fiche sans note changerait le résultat.
 */
export const OU_RETIRE_JAMAIS_PUBLIE = {
  status: { in: ["cancelled"] },
  reviewQueue: { is: { reviewNotes: { startsWith: PREFIXE_NOTE_RETRAIT } } },
} satisfies Prisma.ContentGenJobWhereInput;
