/**
 * Console « À valider » (lot 5) : parmi les fiches affichées, lesquelles ont été préparées par l'équipe d'agents IA
 * (ligne `chef` terminée « prête »), et l'avis de l'IA de vision sur leur photo. Lecture seule, codes seulement.
 */
import { prisma } from "@/lib/prisma";

import { causeDuMotif, type CauseChef } from "./blocage";

export interface PreparationLue {
  readonly avisPhoto: { readonly rendu: boolean; readonly codes: readonly string[] } | null;
}

/** Pur : à plat, les codes d'un avis `{ "<section>": ["code"], "page": ["code"] }`. */
export function codesDeAvis(codes: unknown): string[] {
  if (typeof codes !== "object" || codes === null || Array.isArray(codes)) return [];
  const sortie: string[] = [];
  for (const v of Object.values(codes)) {
    if (Array.isArray(v)) for (const c of v) if (typeof c === "string") sortie.push(c);
  }
  return [...new Set(sortie)];
}

export async function lirePreparationsAgents(
  memberIds: readonly string[],
  db: Pick<typeof prisma, "teamPageAmelioration" | "teamPageExamen"> = prisma,
): Promise<Map<string, PreparationLue>> {
  const sortie = new Map<string, PreparationLue>();
  if (memberIds.length === 0) return sortie;
  const chefs = await db.teamPageAmelioration.findMany({
    where: { memberId: { in: [...memberIds] }, nature: "chef", etat: "terminee", motif: "prete" },
    orderBy: { creeLe: "desc" },
    select: { memberId: true },
  });
  const prets = new Set(chefs.map((c) => c.memberId));
  for (const memberId of prets) {
    const examen = await db.teamPageExamen.findFirst({
      where: { memberId, etat: "termine", verdict: "prete" },
      orderBy: { creeLe: "desc" },
      select: { avis: { where: { agent: "images" }, orderBy: { tour: "desc" }, take: 1 } },
    });
    const a = examen?.avis[0];
    sortie.set(memberId, {
      avisPhoto: a ? { rendu: a.rendu, codes: codesDeAvis(a.codes) } : null,
    });
  }
  return sortie;
}

/**
 * Lot 6 : les fiches que l'équipe d'agents IA n'a pas pu rendre « prêtes » (dernière ligne `chef` terminée en
 * `bloquee_<cause>`). Une fiche relancée puis prête n'y figure plus. Codes seulement.
 */
/** Motifs d'erreur d'une ligne close en « repli » : la fiche est en console, elle porte l'étiquette de sa cause. */
function causeDeRepli(motif: string | null | undefined): CauseChef | null {
  if (motif === "redaction_erreur" || motif === "similarite_erreur") return "texte";
  if (motif === "examen_erreur" || motif === "cycle_erreur" || motif === "erreur") return "examen";
  return null;
}

export async function lireBlocagesAgents(
  memberIds: readonly string[],
  db: Pick<typeof prisma, "teamPageAmelioration"> = prisma,
): Promise<Map<string, CauseChef>> {
  const sortie = new Map<string, CauseChef>();
  if (memberIds.length === 0) return sortie;
  const lignes = await db.teamPageAmelioration.findMany({
    where: {
      memberId: { in: [...memberIds] },
      nature: "chef",
      etat: { in: ["terminee", "repli"] },
    },
    orderBy: { creeLe: "desc" },
    select: { memberId: true, motif: true, etat: true },
  });
  const vus = new Set<string>();
  for (const l of lignes) {
    if (vus.has(l.memberId)) continue; // la plus récente décide
    vus.add(l.memberId);
    const cause = causeDuMotif(l.motif) ?? (l.etat === "repli" ? causeDeRepli(l.motif) : null);
    if (cause) sortie.set(l.memberId, cause);
  }
  return sortie;
}
