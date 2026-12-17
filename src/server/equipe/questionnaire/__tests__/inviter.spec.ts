/**
 * @vitest-environment node
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const m = vi.hoisted(() => ({
  send: vi.fn(),
  inv: { updateMany: vi.fn(), create: vi.fn(), update: vi.fn(), findUnique: vi.fn() },
  tm: { findFirst: vi.fn() },
  ev: { create: vi.fn() },
}));

vi.mock("server-only", () => ({}));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: m.send }));
vi.mock("@/server/equipe/page-exemple-serveur", () => ({ lecteurPagesExemple: () => ({}) }));
vi.mock("@/lib/equipe/page-exemple", () => ({
  lienPageExemple: async () => "https://axion-ia.com/fr/equipe/williams",
}));
vi.mock("@/lib/prisma", () => {
  const prisma = {
    teamQuestionnaireInvite: m.inv,
    teamMember: m.tm,
    teamMemberEvent: m.ev,
    $transaction: async (cb: (tx: unknown) => unknown) => cb(prisma),
  };
  return { prisma };
});

import { inviterCollaborateur, renvoyerInvitation, revoquerInvitation } from "../inviter";
import { hacherJetonQuestionnaire } from "../jeton";

beforeEach(() => {
  vi.clearAllMocks();
  process.env.NEXT_PUBLIC_SITE_URL = "https://axion-ia.com";
  m.inv.updateMany.mockResolvedValue({ count: 0 });
  m.inv.create.mockResolvedValue({ id: "inv-1", createdAt: new Date() });
  m.inv.update.mockResolvedValue({});
  m.tm.findFirst.mockResolvedValue(null);
  m.send.mockResolvedValue({ enqueued: true });
});

describe("inviterCollaborateur", () => {
  it("envoie l'e-mail une seule fois, avec le lien personnel", async () => {
    const r = await inviterCollaborateur({
      categorie: "developpeur",
      email: "Julie@Example.com",
      prenom: "Julie",
      source: "console",
      acteur: "adm-1",
    });
    expect(r).toEqual({ ok: true, inviteId: "inv-1", remplacees: 0 });
    expect(m.send).toHaveBeenCalledTimes(1);
    const [nom, to, , charge] = m.send.mock.calls[0]! as [string, string, string, { lien: string }];
    expect(nom).toBe("equipe-questionnaire-invitation");
    expect(to).toBe("julie@example.com");
    expect(charge.lien).toMatch(/https:\/\/axion-ia\.com\/fr\/equipe\/questionnaire\/[\w-]{43}/);
  });

  it("ne stocke jamais le jeton en clair ni l'adresse en clair dans la ligne", async () => {
    await inviterCollaborateur({ categorie: "partenaire", email: "a@b.fr", source: "console" });
    const data = m.inv.create.mock.calls[0]![0].data as Record<string, unknown>;
    const lien = (m.send.mock.calls[0]![3] as { lien: string }).lien.match(
      /questionnaire\/([\w-]{43})/,
    )![1]!;
    expect(data.tokenHash).toBe(hacherJetonQuestionnaire(lien));
    expect(JSON.stringify(data)).not.toContain(lien);
    expect(data.emailHash).toMatch(/^[0-9a-f]{64}$/);
    const expire = (data.expiresAt as Date).getTime() - Date.now();
    expect(expire).toBeGreaterThan(13.9 * 86400000);
    expect(expire).toBeLessThan(14.1 * 86400000);
    expect(data.questionnaireVersion).toBe("v1");
  });

  it("ne révoque aucune ancienne invitation côté application (c'est le worker, après l'accord du relais)", async () => {
    const r = await inviterCollaborateur({
      categorie: "partenaire",
      email: "p@q.fr",
      source: "console",
    });
    expect(r).toEqual({ ok: true, inviteId: "inv-1", remplacees: 0 });
    expect(m.inv.updateMany).not.toHaveBeenCalled();
  });

  it("refuse une adresse ou une catégorie invalide sans rien écrire ni envoyer", async () => {
    expect(
      await inviterCollaborateur({
        categorie: "developpeur",
        email: "pas-un-mail",
        source: "console",
      }),
    ).toEqual({ ok: false, raison: "email" });
    expect(
      await inviterCollaborateur({
        categorie: "inconnue" as never,
        email: "a@b.fr",
        source: "console",
      }),
    ).toEqual({ ok: false, raison: "categorie" });
    expect(m.inv.create).not.toHaveBeenCalled();
    expect(m.send).not.toHaveBeenCalled();
  });

  it("garé en validation : succès, l'invitation reste valable (audit n°14)", async () => {
    m.send.mockResolvedValue({ enqueued: false, garePourValidation: true });
    const r = await inviterCollaborateur({
      categorie: "direction",
      email: "d@e.fr",
      source: "console",
    });
    expect(r.ok).toBe(true);
    expect(m.inv.update).not.toHaveBeenCalled();
  });

  it("retenu par la liste de suppression : échec, la nouvelle ligne est révoquée (audit n°14)", async () => {
    m.send.mockResolvedValue({ enqueued: false, retenu: "rebond_dur" });
    const r = await inviterCollaborateur({
      categorie: "direction",
      email: "d@e.fr",
      source: "console",
    });
    expect(r).toEqual({ ok: false, raison: "envoi" });
    expect(m.inv.update.mock.calls[0]![0].data.revokedAt).toBeInstanceOf(Date);
  });

  it("si l'envoi échoue, seule la nouvelle ligne est révoquée : le lien précédent reste valable", async () => {
    m.send.mockRejectedValue(new Error("smtp"));
    const r = await inviterCollaborateur({
      categorie: "direction",
      email: "d@e.fr",
      source: "console",
    });
    expect(r).toEqual({ ok: false, raison: "envoi" });
    expect(m.inv.update.mock.calls[0]![0].where).toEqual({ id: "inv-1" });
    expect(m.inv.update.mock.calls[0]![0].data.revokedAt).toBeInstanceOf(Date);
    expect(m.inv.updateMany).not.toHaveBeenCalled();
  });
});

describe("revoquer / renvoyer", () => {
  it("revoquerInvitation ne touche que les invitations actives", async () => {
    m.inv.updateMany.mockResolvedValue({ count: 1 });
    expect(await revoquerInvitation("i")).toBe(true);
    expect(m.inv.updateMany.mock.calls[0]![0].where).toMatchObject({
      id: "i",
      usedAt: null,
      revokedAt: null,
    });
  });

  it("renvoyer refuse une invitation déjà remplie", async () => {
    m.inv.findUnique.mockResolvedValue({
      category: "developpeur",
      contactEmailEnc: "x",
      firstName: null,
      usedAt: new Date(),
      source: "console",
    });
    expect(await renvoyerInvitation("i", "adm")).toMatchObject({ ok: false });
    expect(m.send).not.toHaveBeenCalled();
  });

  it("renvoyer émet un lien neuf à la même adresse", async () => {
    m.inv.findUnique.mockResolvedValue({
      category: "developpeur",
      contactEmailEnc: "j@k.fr",
      firstName: "Jo",
      usedAt: null,
      source: "console",
    });
    expect(await renvoyerInvitation("i", "adm")).toMatchObject({ ok: true });
    expect(m.send.mock.calls[0]![1]).toBe("j@k.fr");
  });
});
