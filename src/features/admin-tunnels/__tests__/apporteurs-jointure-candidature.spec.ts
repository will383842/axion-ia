/**
 * Tableau des apporteurs : la fiche du réseau se retrouve par la candidature (12/12/2026, lot 0).
 * Après un changement d'e-mail, `emailHash` de la fiche ≠ `contactEmailHash` de la candidature.
 */
import { describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ reseau: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    funnelEvent: { findMany: async () => [] },
    submission: {
      findMany: async (arg: { where: { contactEmailHash?: unknown } }) =>
        arg.where.contactEmailHash
          ? []
          : [
              {
                id: "f1",
                contactEmailHash: null, // aucune empreinte : seule la candidature relie la fiche
                submittedAt: new Date(),
                details: {},
              },
            ],
    },
    $queryRaw: async () => [],
    calendlyEvent: { findMany: async () => [] },
    apporteurReseau: { findMany: (...a: unknown[]) => h.reseau(...a) },
    acquisitionSpend: { findMany: async () => [] },
    commissionApporteur: { findMany: async () => [] },
  },
}));

import { chargerTableauApporteurs } from "../apporteurs";

describe("tableau des apporteurs : jointure par candidature", () => {
  it("🔴 une fiche à l'empreinte changée est vue signée et présentée", async () => {
    h.reseau.mockImplementation(async (arg: { where: { OR: Array<Record<string, unknown>> } }) =>
      arg.where.OR.some((c) => c["submissionId"])
        ? [
            {
              id: "a1",
              emailHash: "empreinte-apres-changement",
              submissionId: "f1",
              signeParSocieteAt: new Date("2026-01-01T00:00:00Z"),
              presentations: [{ recueAt: new Date("2026-01-10T00:00:00Z") }],
            },
          ]
        : [],
    );
    const t = await chargerTableauApporteurs("tout");
    const total = (cle: string) => t.entonnoir.marches.find((m) => m.cle === cle)?.total;
    expect(total("contrat")).toBe(1);
    expect(total("presente")).toBe(1);
  });
});
