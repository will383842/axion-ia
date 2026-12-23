/**
 * [DUP-1b] Lecture groupée de la dernière ressemblance mesurée (DUP-1a) entre chaque page et les autres.
 * Module neutre (aucun code de génération de contenu) : lu par les lecteurs publics. Interrupteur
 * `equipe.anti_doublon` éteint, stub de build ou table absente (P2021) : carte vide, aucun effet sur l'indexation.
 */
import { prisma } from "@/lib/prisma";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";

function isStubDatabase(): boolean {
  return process.env["DATABASE_URL"]?.includes("stub.invalid") ?? false;
}

function estTableAbsente(e: unknown): boolean {
  return typeof e === "object" && e !== null && (e as { code?: unknown }).code === "P2021";
}

/** Par fiche : la dernière ligne `team_page_ameliorations` de nature `similarite` portant `similarite_max` non nul. */
export async function lireSimilarites(memberIds: string[]): Promise<Map<string, number>> {
  const carte = new Map<string, number>();
  if (memberIds.length === 0 || isStubDatabase()) return carte;
  if (!(await interrupteurEquipeActif(CLES_EQUIPE.antiDoublon))) return carte;
  try {
    const lignes = await prisma.teamPageAmelioration.findMany({
      where: {
        memberId: { in: memberIds },
        nature: "similarite",
        similariteMax: { not: null },
      },
      orderBy: { creeLe: "desc" },
      select: { memberId: true, similariteMax: true },
    });
    for (const l of lignes) {
      if (carte.has(l.memberId) || l.similariteMax === null) continue; // la plus récente d'abord
      const v = Number(l.similariteMax);
      if (Number.isFinite(v)) carte.set(l.memberId, v);
    }
  } catch (e) {
    if (!estTableAbsente(e)) throw e;
  }
  return carte;
}
