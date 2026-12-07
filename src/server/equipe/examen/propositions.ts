/**
 * Les textes retravaillés par l'examen, tant qu'ils sont encore des propositions : `{ question: texte }`, la forme
 * attendue par `construireDossierPage(..., { surcharges })`. Une proposition déjà retenue ou écartée n'y figure plus.
 */
import { prisma } from "@/lib/prisma";

export function idsDePropositions(valeur: unknown): string[] {
  return Array.isArray(valeur) ? valeur.filter((v): v is string => typeof v === "string") : [];
}

export async function surchargesDesPropositions(
  memberId: string,
  ids: readonly string[],
  db: Pick<typeof prisma, "teamMemberTexte"> = prisma,
): Promise<Record<string, string>> {
  if (ids.length === 0) return {};
  const lignes = await db.teamMemberTexte.findMany({
    where: { id: { in: [...ids] }, memberId, statut: "proposition" },
    select: { section: true, texte: true },
  });
  return Object.fromEntries(lignes.map((l) => [l.section, l.texte]));
}
