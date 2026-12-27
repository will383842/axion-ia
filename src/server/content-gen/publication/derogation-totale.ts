/**
 * « Publier quand même » : dérogation à TOUS les contrôles de contenu, décidée par un super_admin.
 *
 * La preuve est en base, jamais dans la seule charge du job de publication :
 *  1. la note de la fiche commence par `MARQUEUR_DEROGATION` ;
 *  2. une ligne du journal d'activité, écrite dans la MÊME transaction que l'approbation, porte
 *     `derogationTotale: true`, la même personne, le même instant (`reviewedAt`) et la même empreinte
 *     de texte. Une approbation ultérieure ou un texte modifié ne l'héritent donc pas.
 * La note seule ne suffit pas : le champ « notes » d'une approbation ordinaire est libre.
 *
 * Module SANS « use server » : lu par l'action, le worker de publication et le rattrapage.
 */
import { empreinteSortie } from "@/server/content-gen/porte-qualite/empreinte";

export const MARQUEUR_DEROGATION = "Publié quand même (dérogation) le ";
export const ACTION_JOURNAL_FORCAGE = "content-gen.review.approve-en-forcant";
const NOTE_MAX = 5000;

export function notesDerogation(p: {
  le: Date;
  par: string;
  motif: string;
  problemes: ReadonlyArray<string>;
}): string {
  const jour = String(p.le.getUTCDate()).padStart(2, "0");
  const mois = String(p.le.getUTCMonth() + 1).padStart(2, "0");
  const liste =
    p.problemes.length > 0
      ? `\nProblèmes acceptés :\n${p.problemes.map((x) => `- ${x}`).join("\n")}`
      : "\nAucun problème relevé.";
  return `${MARQUEUR_DEROGATION}${jour}/${mois}/${p.le.getUTCFullYear()} par ${p.par}. Motif : ${p.motif}${liste}`.slice(
    0,
    NOTE_MAX,
  );
}

export const porteMarqueDerogation = (notes: string | null | undefined): boolean =>
  typeof notes === "string" && notes.startsWith(MARQUEUR_DEROGATION);

export interface FicheDerogee {
  readonly id: string;
  readonly reviewedBy: string | null | undefined;
  readonly reviewedAt: Date | null | undefined;
  readonly reviewNotes: string | null | undefined;
  /** Sortie ACTUELLE du job. */
  readonly sortie: unknown;
}

interface LecteurJournal {
  activityLog: { findFirst(a: unknown): PromiseLike<unknown> };
}

/**
 * Vrai si la trace de dérogation de CETTE approbation est en base. Une base illisible LÈVE :
 * l'appelant réessaie, il ne perd pas la dérogation en la déclarant absente.
 */
export async function derogationEnBase(db: unknown, fiche: FicheDerogee): Promise<boolean> {
  if (!porteMarqueDerogation(fiche.reviewNotes) || !fiche.reviewedBy || !fiche.reviewedAt) {
    return false;
  }
  const ligne = (await (db as LecteurJournal).activityLog.findFirst({
    where: {
      action: ACTION_JOURNAL_FORCAGE,
      adminUserId: fiche.reviewedBy,
      changes: { path: ["reviewId"], equals: fiche.id },
    },
    orderBy: { createdAt: "desc" },
    select: { changes: true },
  })) as { changes?: unknown } | null | undefined;
  const c = ligne?.changes;
  if (typeof c !== "object" || c === null) return false;
  const t = c as Record<string, unknown>;
  return (
    t["derogationTotale"] === true &&
    t["le"] === fiche.reviewedAt.toISOString() &&
    t["empreinte"] === empreinteSortie(fiche.sortie)
  );
}
