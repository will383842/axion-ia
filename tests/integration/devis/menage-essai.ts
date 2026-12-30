/**
 * Ménage des essais de ce dossier (REFONTE-489) : la suite de la Gate D (fixture volumétrique)
 * attend une base sans session ni client. Les lignes sont repérées par les identifiants notés à
 * leur création. Le registre `numeros_emis`, en ajout seul, est laissé tel quel.
 */
import type { PrismaClient } from "../../../prisma/generated/client";

export interface LignesDEssai {
  formationIds: string[];
  offreIds: string[];
  formateurIds: string[];
}

export function lignesDEssai(): LignesDEssai {
  return { formationIds: [], offreIds: [], formateurIds: [] };
}

export async function retirerLignesDEssai(db: PrismaClient, l: LignesDEssai): Promise<void> {
  const formation = { formationId: { in: l.formationIds } };
  const sessions = (
    await db.trainingSession.findMany({ where: formation, select: { id: true } })
  ).map((s) => s.id);
  const liees = [{ trainerId: { in: l.formateurIds } }, { sessionId: { in: sessions } }];
  const pieces = (
    await db.documentGenere.findMany({ where: { OR: liees }, select: { id: true } })
  ).map((p) => p.id);
  await db.$transaction(
    async (tx) => {
      await tx.missionFormateur.deleteMany({ where: { OR: liees } });
      // Les preuves et les pièces signées sont protégées par la base : protection suspendue
      // pour ces seules lignes, dans cette transaction, comme les essais voisins.
      await tx.$executeRawUnsafe("SET LOCAL session_replication_role = replica");
      await tx.documentSignature.deleteMany({ where: { documentGenereId: { in: pieces } } });
      await tx.documentSignatureToken.deleteMany({ where: { documentGenereId: { in: pieces } } });
      await tx.documentGenere.deleteMany({ where: { id: { in: pieces } } });
      // Le reste avec les clés étrangères : une ligne liée oubliée ferait échouer le ménage.
      await tx.$executeRawUnsafe("SET LOCAL session_replication_role = origin");
      await tx.trainingSession.deleteMany({ where: { id: { in: sessions } } });
      await tx.formation.deleteMany({ where: { id: { in: l.formationIds } } });
      await tx.offreSite.deleteMany({ where: { id: { in: l.offreIds } } });
      await tx.trainer.deleteMany({ where: { id: { in: l.formateurIds } } });
    },
    { timeout: 60_000 },
  );
  const restantes = await db.trainingSession.count({ where: formation });
  if (restantes !== 0) throw new Error(`Ménage incomplet : ${restantes} session(s) d'essai.`);
}
