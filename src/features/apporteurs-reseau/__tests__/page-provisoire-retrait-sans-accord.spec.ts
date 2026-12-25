/**
 * @vitest-environment node
 */
// Retrait facile : la personne (ou la console) retire la page générique même SANS accord enregistré, et le filet
// quotidien ne la recrée jamais ensuite.
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const h = vi.hoisted(() => ({
  membre: vi.fn(),
  retrait: vi.fn(),
  accordMaj: vi.fn(),
  reglage: vi.fn(),
  invitations: vi.fn(),
  journal: vi.fn(),
  interrupteur: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamMember: { findUnique: h.membre },
    apporteurPageProvisoireAccord: { updateMany: h.accordMaj },
    teamQuestionnaireInvite: { updateMany: h.invitations },
    activityLog: { create: h.journal },
  },
}));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { pageProvisoire: "equipe.page_provisoire" },
  interrupteurEquipeActif: h.interrupteur,
}));
vi.mock("@/server/equipe/demandes/reglages", () => ({ ecrireInformation: h.reglage }));
vi.mock("../page-equipe-retrait", () => ({ retirerPageEquipeDeLApporteur: h.retrait }));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));

import { retirerPageEtCouperLesDemandes } from "../page-provisoire-retrait";

beforeEach(() => {
  vi.clearAllMocks();
  h.interrupteur.mockResolvedValue(true);
  h.membre.mockResolvedValue({
    id: "m1",
    contactEmailHash: "hash",
    provisoireEnLigneAt: new Date("2026-12-10T10:00:00Z"),
  });
  h.retrait.mockResolvedValue({ etat: "retiree", ecritures: true, revalidee: true });
  h.accordMaj.mockResolvedValue({ count: 0 }); // aucun accord enregistré
  h.reglage.mockResolvedValue(undefined);
  h.invitations.mockResolvedValue({ count: 0 });
  h.journal.mockResolvedValue({});
});

describe("retirerPageEtCouperLesDemandes sans accord enregistré", () => {
  it("retire la page, coupe les demandes, aucune erreur faute d'accord", async () => {
    const r = await retirerPageEtCouperLesDemandes("a1", "admin", "demission");
    expect(r.ok).toBe(true);
    expect(h.retrait).toHaveBeenCalledWith("a1", "demission", expect.anything());
    expect(h.reglage).toHaveBeenCalled();
  });
});
