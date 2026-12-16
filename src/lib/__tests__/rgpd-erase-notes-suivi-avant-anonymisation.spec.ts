// @vitest-environment node

/**
 * relecture de la PR 3825, D5 — art. 17 : les notes de suivi d'une demande de page peuvent citer l'interlocuteur. Elles sont
 * neutralisées AVANT l'anonymisation de la demande : après, l'empreinte est remise à NULL et une seconde demande
 * d'effacement ne retrouverait plus rien. Une panne de la neutralisation laisse donc la demande rejouable.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  submissionFindMany: vi.fn(),
  submissionUpdateMany: vi.fn(),
  demandeFindMany: vi.fn(),
  demandeUpdateMany: vi.fn(),
  suiviUpdateMany: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    submission: { findMany: h.submissionFindMany, updateMany: h.submissionUpdateMany },
    teamMemberDemande: { findMany: h.demandeFindMany, updateMany: h.demandeUpdateMany },
    teamMemberSuivi: { updateMany: h.suiviUpdateMany },
  },
}));
vi.mock("@/lib/security/email-hash", () => ({ hashEmailForLookup: () => "empreinte-1" }));

import { eraseSubmissionsForEmail } from "../rgpd-erase";

beforeEach(() => {
  vi.clearAllMocks();
  h.submissionFindMany.mockResolvedValue([{ id: "s1" }]);
  h.submissionUpdateMany.mockResolvedValue({ count: 1 });
  h.demandeFindMany.mockResolvedValue([{ id: "d1" }]);
  h.demandeUpdateMany.mockResolvedValue({ count: 1 });
  h.suiviUpdateMany.mockResolvedValue({ count: 1 });
});

describe("effacement art. 17 — notes de suivi des demandes de page", () => {
  it("les notes sont neutralisées AVANT l'anonymisation de la demande", async () => {
    await eraseSubmissionsForEmail("camille@example.invalid");
    expect(h.suiviUpdateMany).toHaveBeenCalledWith({
      where: { demandeId: { in: ["d1"] }, note: { not: null } },
      data: { note: null },
    });
    expect(h.suiviUpdateMany.mock.invocationCallOrder[0]!).toBeLessThan(
      h.submissionUpdateMany.mock.invocationCallOrder[0]!,
    );
  });

  it("neutralisation en panne : la demande n'est PAS anonymisée, l'effacement reste rejouable", async () => {
    h.suiviUpdateMany.mockRejectedValueOnce(new Error("panne"));
    await expect(eraseSubmissionsForEmail("camille@example.invalid")).rejects.toThrow("panne");
    expect(h.submissionUpdateMany).not.toHaveBeenCalled();
  });
});
