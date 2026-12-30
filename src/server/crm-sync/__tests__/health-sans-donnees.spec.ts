// Sans le droit : ni le corps envoyé ni la référence de la personne ne sont LUS en base.
import { describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({ findMany: vi.fn(async () => []) }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    crmSyncOutbox: {
      groupBy: async () => [],
      count: async () => 0,
      findFirst: async () => null,
      findMany: d.findMany,
    },
    crmInboundEvent: { count: async () => 0, findFirst: async () => null },
  },
}));
vi.mock("../reconcile", () => ({ collectReconciliation: async () => ({}) }));

import { getCrmSyncHealth } from "../health";

const selection = () =>
  (d.findMany.mock.calls.at(-1) as unknown as [{ select: Record<string, unknown> }])[0].select;

describe("lecture des lignes en erreur", () => {
  it("par défaut : ni payload ni subjectRef", async () => {
    await getCrmSyncHealth();
    expect(selection()).not.toHaveProperty("payload");
    expect(selection()).not.toHaveProperty("subjectRef");
  });

  it("avec le droit : les deux", async () => {
    await getCrmSyncHealth({ avecDonnees: true });
    expect(selection()).toMatchObject({ payload: true, subjectRef: true });
  });
});
