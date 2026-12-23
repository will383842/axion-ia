/**
 * Lot 6 : prénom et nom d'une fiche, UNIQUEMENT pour composer « prénom + initiale » dans l'alerte Telegram
 * (`prenomEtInitiale`). Jamais écrits dans un journal, un événement ou une ligne de motif.
 */
import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";

export async function lireIdentiteAlerte(
  memberId: string,
  db: Pick<typeof prisma, "teamMember" | "apporteurReseau"> = prisma,
): Promise<{ prenom: string; nom: string }> {
  const m = await db.teamMember
    .findUnique({ where: { id: memberId }, select: { firstName: true, apporteurReseauId: true } })
    .catch(() => null);
  if (!m) return { prenom: "", nom: "" };
  const a = m.apporteurReseauId
    ? await db.apporteurReseau
        .findUnique({ where: { id: m.apporteurReseauId }, select: { nom: true } })
        .catch(() => null)
    : null;
  return { prenom: m.firstName, nom: decryptPii(a?.nom) ?? "" };
}
