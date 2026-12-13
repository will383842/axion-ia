// A5a : écritures qui suivent l'accord du relais pour les deux e-mails de l'équipe. Appelé par le
// worker d'e-mails, jamais d'exception sortante. SANS `server-only` : le worker l'importe.
import { prisma } from "@/lib/prisma";

const RE_HASH = /^[0-9a-f]{64}$/;

async function apresInvitation(payload: Record<string, unknown>): Promise<void> {
  const inviteId = payload.inviteId;
  if (typeof inviteId !== "string" || inviteId.length !== 36) return;
  const inv = await prisma.teamQuestionnaireInvite.findUnique({
    where: { id: inviteId },
    select: {
      memberId: true,
      category: true,
      source: true,
      createdByAdminId: true,
      emailHash: true,
      createdAt: true,
      revokedAt: true,
    },
  });
  if (!inv || inv.revokedAt) return;
  await prisma.teamQuestionnaireInvite.update({
    where: { id: inviteId },
    data: { sentAt: new Date() },
  });
  const anciennes = await prisma.teamQuestionnaireInvite.updateMany({
    where: {
      emailHash: inv.emailHash,
      category: inv.category,
      id: { not: inviteId },
      createdAt: { lt: inv.createdAt },
      usedAt: null,
      revokedAt: null,
    },
    data: { revokedAt: new Date() },
  });
  if (inv.memberId) {
    await prisma.teamMemberEvent.create({
      data: {
        memberId: inv.memberId,
        action: "invitation_envoyee",
        actor: inv.createdByAdminId,
        details: { categorie: inv.category, source: inv.source, remplacees: anciennes.count },
      },
    });
  }
}

async function apresPageEnLigne(payload: Record<string, unknown>): Promise<void> {
  const { memberId, jetonHash } = payload;
  if (typeof memberId !== "string" || typeof jetonHash !== "string" || !RE_HASH.test(jetonHash)) {
    return;
  }
  const r = await prisma.teamMember.updateMany({
    where: { id: memberId, status: "publie", erasureRequestedAt: null },
    data: { withdrawTokenHash: jetonHash },
  });
  if (r.count < 1) return;
  await prisma.teamMemberEvent.create({
    data: { memberId, action: "lien_retrait_envoye", actor: "systeme" },
  });
}

export async function apresEnvoiEquipe(
  template: string,
  payload: Record<string, unknown>,
): Promise<void> {
  try {
    if (template === "equipe-questionnaire-invitation") await apresInvitation(payload);
    else if (template === "equipe-page-en-ligne") await apresPageEnLigne(payload);
  } catch {
    console.error("[equipe] écritures après envoi en échec");
  }
}
