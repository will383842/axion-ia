/**
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  membre: vi.fn(),
  retrait: vi.fn(),
  accord: vi.fn(),
  pause: vi.fn(),
  invites: vi.fn(),
  journal: vi.fn(),
  interrupteur: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamMember: { findUnique: h.membre },
    teamQuestionnaireInvite: { updateMany: h.invites },
    activityLog: { create: h.journal },
  },
}));
vi.mock("../page-equipe-retrait", () => ({ retirerPageEquipeDeLApporteur: h.retrait }));
vi.mock("../page-provisoire-accord", () => ({ retirerAccordProvisoire: h.accord }));
vi.mock("@/server/equipe/demandes/reglages", () => ({ ecrireInformation: h.pause }));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { pageProvisoire: "equipe.page_provisoire" },
  interrupteurEquipeActif: h.interrupteur,
}));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));

import { retirerPageEtCouperLesDemandes } from "../page-provisoire-retrait";

const T = new Date("2026-12-16T10:00:00Z");

beforeEach(() => {
  vi.clearAllMocks();
  h.interrupteur.mockResolvedValue(true);
  h.membre.mockResolvedValue({
    id: "m1",
    contactEmailHash: "hash",
    provisoireEnLigneAt: new Date("2026-12-10T10:00:00Z"),
  });
  h.retrait.mockResolvedValue({ etat: "retiree", ecritures: true, revalidee: true });
  h.accord.mockResolvedValue(undefined);
  h.pause.mockResolvedValue(undefined);
  h.invites.mockResolvedValue({ count: 1 });
  h.journal.mockResolvedValue({});
});

describe("retirer la page et couper les demandes : interrupteur equipe.page_provisoire", () => {
  it("éteint, dossier sans page provisoire (page validée) : le geste est refusé, rien ne bouge", async () => {
    h.interrupteur.mockResolvedValue(false);
    h.membre.mockResolvedValue({ id: "m1", contactEmailHash: "hash", provisoireEnLigneAt: null });
    const r = await retirerPageEtCouperLesDemandes("a1", "admin-1", "blocage", T);
    expect(r.ok).toBe(false);
    expect(h.retrait).not.toHaveBeenCalled();
    expect(h.pause).not.toHaveBeenCalled();
  });
  it("éteint, mais une page provisoire est déjà en ligne : le geste reste possible", async () => {
    h.interrupteur.mockResolvedValue(false);
    expect((await retirerPageEtCouperLesDemandes("a1", "admin-1", "blocage", T)).ok).toBe(true);
  });
});

describe("retirer la page et couper les demandes", () => {
  it("blocage : page retirée, accord retiré, demandes en pause (choix commercial), invitations révoquées", async () => {
    const r = await retirerPageEtCouperLesDemandes("a1", "admin-1", "blocage", T);
    expect(r.ok).toBe(true);
    expect(h.retrait).toHaveBeenCalledWith("a1", "blocage", { maintenant: T });
    expect(h.accord).toHaveBeenCalledWith("a1", T);
    expect(h.pause).toHaveBeenCalledWith("m1", "pause", "choix_commercial", "admin-1", T);
    expect(h.invites.mock.calls[0]![0]).toEqual({
      where: { emailHash: "hash", category: "apporteur", usedAt: null, revokedAt: null },
      data: { revokedAt: T },
    });
    expect(h.journal.mock.calls[0]![0].data).toMatchObject({
      adminUserId: "admin-1",
      changes: { motif: "blocage" },
    });
  });
  it("démission : demandes en pause pour fin de contrat", async () => {
    await retirerPageEtCouperLesDemandes("a1", "admin-1", "demission", T);
    expect(h.pause).toHaveBeenCalledWith("m1", "pause", "fin_de_contrat", "admin-1", T);
  });
  it("le message rappelle que les posts de réseaux sociaux restent à retirer à la main", async () => {
    const r = await retirerPageEtCouperLesDemandes("a1", "admin-1", "blocage", T);
    expect(r.message).toMatch(/réseaux sociaux/);
  });
  it("aucune page liée : rien n'est fait", async () => {
    h.membre.mockResolvedValue(null);
    const r = await retirerPageEtCouperLesDemandes("a1", "admin-1", "blocage", T);
    expect(r.ok).toBe(false);
    expect(h.retrait).not.toHaveBeenCalled();
    expect(h.pause).not.toHaveBeenCalled();
  });
  it("retrait en erreur : on ne coupe rien d'autre et on le dit", async () => {
    h.retrait.mockResolvedValue({ etat: "erreur" });
    const r = await retirerPageEtCouperLesDemandes("a1", "admin-1", "blocage", T);
    expect(r.ok).toBe(false);
    expect(h.pause).not.toHaveBeenCalled();
  });
  it("une étape secondaire échoue : la page reste retirée, l'échec est annoncé pour relance", async () => {
    h.pause.mockRejectedValue(new Error("boom"));
    const r = await retirerPageEtCouperLesDemandes("a1", "admin-1", "blocage", T);
    expect(r.ok).toBe(false);
    expect(r.message).toMatch(/demandes/);
    expect(h.invites).toHaveBeenCalledTimes(1);
  });
});
