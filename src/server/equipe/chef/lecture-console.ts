/**
 * Console « À valider » (lot 5) : parmi les fiches affichées, lesquelles ont été préparées par l'équipe d'agents IA
 * (ligne `chef` terminée « prête »), et l'avis de l'IA de vision sur leur photo. Lecture seule, codes seulement.
 */
import { prisma } from "@/lib/prisma";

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
