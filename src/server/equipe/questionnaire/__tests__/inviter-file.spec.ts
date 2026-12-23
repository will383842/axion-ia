/**
 * @vitest-environment node
 * [A5b] L'invitation part par la file ; le remplacement des anciennes est fait par le worker.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const m = vi.hoisted(() => ({
  enqueue: vi.fn(),
  inv: { updateMany: vi.fn(), create: vi.fn(), update: vi.fn() },
  tm: { findFirst: vi.fn() },
}));

vi.mock("server-only", () => ({}));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: m.enqueue }));
vi.mock("@/server/equipe/page-exemple-serveur", () => ({ lecteurPagesExemple: () => ({}) }));
vi.mock("@/lib/equipe/page-exemple", () => ({
  lienPageExemple: async () => "https://axion-ia.com/fr/equipe/williams",
}));
vi.mock("@/lib/prisma", () => {
  const prisma = {
    teamQuestionnaireInvite: m.inv,
    teamMember: m.tm,
    teamMemberEvent: { create: vi.fn() },
    $transaction: async (cb: (tx: unknown) => unknown) => cb(prisma),
  };
  return { prisma };
});

import { inviterCollaborateur } from "../inviter";

const demande = { categorie: "developpeur" as const, email: "a@b.fr", source: "console" };

beforeEach(() => {
  vi.clearAllMocks();
  m.inv.create.mockResolvedValue({ id: "inv-1", createdAt: new Date() });
  m.inv.update.mockResolvedValue({});
  m.tm.findFirst.mockResolvedValue(null);
  m.enqueue.mockResolvedValue({ enqueued: true });
});

describe("invitation par la file", () => {
  it("(a) enqueueEmail est appelé une fois, jobId déterministe sans « : »", async () => {
    await inviterCollaborateur(demande);
    expect(m.enqueue).toHaveBeenCalledTimes(1);
    const [nom, , locale, charge, options] = m.enqueue.mock.calls[0]!;
    expect(nom).toBe("equipe-questionnaire-invitation");
    expect(locale).toBe("fr");
    expect(charge).toMatchObject({
      inviteId: "inv-1",
      lienExemple: "https://axion-ia.com/fr/equipe/williams",
    });
    expect(options).toMatchObject({
      entityType: "TeamQuestionnaireInvite",
      entityId: "inv-1",
      jobId: "equipe-questionnaire-invitation-inv-1",
    });
    expect(options.jobId).not.toContain(":");
  });

  it("(b) échec d'enfilage : la nouvelle invitation est révoquée, l'ancienne intacte", async () => {
    m.enqueue.mockResolvedValue({ enqueued: false });
    const r = await inviterCollaborateur(demande);
    expect(r).toEqual({ ok: false, raison: "envoi" });
    expect(m.inv.update.mock.calls[0]![0].where).toEqual({ id: "inv-1" });
    expect(m.inv.update.mock.calls[0]![0].data.revokedAt).toBeInstanceOf(Date);
    expect(m.inv.updateMany).not.toHaveBeenCalled();
  });

  it("(b bis) une exception de la file vaut un échec d'enfilage", async () => {
    m.enqueue.mockRejectedValue(new Error("redis"));
    expect(await inviterCollaborateur(demande)).toEqual({ ok: false, raison: "envoi" });
    expect(m.inv.update).toHaveBeenCalledTimes(1);
  });

  it("(c) succès : aucune ancienne invitation révoquée par l'application", async () => {
    const r = await inviterCollaborateur(demande);
    expect(r).toEqual({ ok: true, inviteId: "inv-1", remplacees: 0 });
    expect(m.inv.updateMany).not.toHaveBeenCalled();
    expect(m.inv.update).not.toHaveBeenCalled();
  });

  it("un e-mail garé en validation compte comme mis en file", async () => {
    m.enqueue.mockResolvedValue({ enqueued: false, garePourValidation: true });
    expect(await inviterCollaborateur(demande)).toMatchObject({ ok: true });
    expect(m.inv.update).not.toHaveBeenCalled();
  });

  it("une erreur de lecture de la page d'exemple ne bloque jamais l'envoi", async () => {
    const mod = await import("@/lib/equipe/page-exemple");
    vi.spyOn(mod, "lienPageExemple").mockRejectedValueOnce(new Error("db"));
    const r = await inviterCollaborateur(demande);
    expect(r).toMatchObject({ ok: true });
    expect(m.enqueue.mock.calls[0]![3]).not.toHaveProperty("lienExemple");
  });
});
