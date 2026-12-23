// A5a — écritures après l'accord du relais (Prisma simulé).
import { beforeEach, describe, expect, it, vi } from "vitest";

const p = vi.hoisted(() => ({
  findUnique: vi.fn(),
  update: vi.fn(),
  updateMany: vi.fn(),
  memberUpdateMany: vi.fn(),
  eventCreate: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamQuestionnaireInvite: {
      findUnique: p.findUnique,
      update: p.update,
      updateMany: p.updateMany,
    },
    teamMember: { updateMany: p.memberUpdateMany },
    teamMemberEvent: { create: p.eventCreate },
  },
}));

import { apresEnvoiEquipe } from "../apres-envoi";

const CREE = new Date("2026-12-01T10:00:00Z");
const INVITE = {
  memberId: "m1",
  category: "formateur",
  source: "console",
  createdByAdminId: "admin-1",
  emailHash: "h",
  createdAt: CREE,
  revokedAt: null,
};
const HASH = "a".repeat(64);

beforeEach(() => {
  vi.clearAllMocks();
  p.findUnique.mockResolvedValue(INVITE);
  p.update.mockResolvedValue({});
  p.updateMany.mockResolvedValue({ count: 2 });
  p.memberUpdateMany.mockResolvedValue({ count: 1 });
  p.eventCreate.mockResolvedValue({});
});

describe("equipe-questionnaire-invitation", () => {
  const charge = { inviteId: "0".repeat(8) + "-0000-4000-8000-000000000000" };

  it("pose sentAt, ne révoque que les invitations plus anciennes, trace l'événement", async () => {
    await apresEnvoiEquipe("equipe-questionnaire-invitation", charge);
    expect(p.update).toHaveBeenCalledWith({
      where: { id: charge.inviteId },
      data: { sentAt: expect.any(Date) },
    });
    const where = p.updateMany.mock.calls[0]?.[0].where;
    expect(where).toMatchObject({
      emailHash: "h",
      category: "formateur",
      id: { not: charge.inviteId },
      createdAt: { lt: CREE },
      usedAt: null,
      revokedAt: null,
    });
    expect(p.eventCreate).toHaveBeenCalledWith({
      data: {
        memberId: "m1",
        action: "invitation_envoyee",
        actor: "admin-1",
        details: { categorie: "formateur", source: "console", remplacees: 2 },
      },
    });
  });

  it("sans fiche liée : pas d'événement", async () => {
    p.findUnique.mockResolvedValue({ ...INVITE, memberId: null });
    await apresEnvoiEquipe("equipe-questionnaire-invitation", charge);
    expect(p.update).toHaveBeenCalled();
    expect(p.eventCreate).not.toHaveBeenCalled();
  });

  it("invitation absente, révoquée ou charge invalide : rien", async () => {
    p.findUnique.mockResolvedValue(null);
    await apresEnvoiEquipe("equipe-questionnaire-invitation", charge);
    p.findUnique.mockResolvedValue({ ...INVITE, revokedAt: new Date() });
    await apresEnvoiEquipe("equipe-questionnaire-invitation", charge);
    await apresEnvoiEquipe("equipe-questionnaire-invitation", { inviteId: "court" });
    expect(p.update).not.toHaveBeenCalled();
    expect(p.eventCreate).not.toHaveBeenCalled();
  });
});

describe("equipe-page-en-ligne", () => {
  it("pose le jeton seulement si la fiche est publiée et non en cours d'effacement", async () => {
    await apresEnvoiEquipe("equipe-page-en-ligne", { memberId: "m1", jetonHash: HASH });
    expect(p.memberUpdateMany).toHaveBeenCalledWith({
      where: { id: "m1", status: "publie", erasureRequestedAt: null },
      data: { withdrawTokenHash: HASH },
    });
    expect(p.eventCreate).toHaveBeenCalledWith({
      data: { memberId: "m1", action: "lien_retrait_envoye", actor: "systeme" },
    });
  });

  it("fiche non publiée (0 ligne) : aucun événement", async () => {
    p.memberUpdateMany.mockResolvedValue({ count: 0 });
    await apresEnvoiEquipe("equipe-page-en-ligne", { memberId: "m1", jetonHash: HASH });
    expect(p.eventCreate).not.toHaveBeenCalled();
  });

  it("sans jetonHash valide (repli sans lien) : rien", async () => {
    await apresEnvoiEquipe("equipe-page-en-ligne", { memberId: "m1" });
    await apresEnvoiEquipe("equipe-page-en-ligne", { memberId: "m1", jetonHash: "xyz" });
    expect(p.memberUpdateMany).not.toHaveBeenCalled();
  });
});

describe("autres gabarits", () => {
  it("un autre gabarit ne touche à rien", async () => {
    await apresEnvoiEquipe("devis-envoi", {
      inviteId: "0".repeat(36),
      memberId: "m1",
      jetonHash: HASH,
    });
    expect(p.findUnique).not.toHaveBeenCalled();
    expect(p.memberUpdateMany).not.toHaveBeenCalled();
  });
});

describe("erreurs", () => {
  it("une erreur de base ne sort pas", async () => {
    p.memberUpdateMany.mockRejectedValue(new Error("db"));
    p.findUnique.mockRejectedValue(new Error("db"));
    await expect(
      apresEnvoiEquipe("equipe-page-en-ligne", { memberId: "m1", jetonHash: HASH }),
    ).resolves.toBeUndefined();
    await expect(
      apresEnvoiEquipe("equipe-questionnaire-invitation", { inviteId: "0".repeat(36) }),
    ).resolves.toBeUndefined();
  });
});
