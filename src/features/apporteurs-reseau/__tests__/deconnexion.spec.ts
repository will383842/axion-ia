import { beforeEach, describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({
  count: 1,
  where: null as unknown,
  data: null as unknown,
  logs: [] as Array<Record<string, unknown>>,
}));

vi.mock("@/lib/prisma", () => {
  const prisma = {
    apporteurReseau: {
      updateMany: vi.fn(async (a: { where: unknown; data: unknown }) => {
        d.where = a.where;
        d.data = a.data;
        return { count: d.count };
      }),
    },
    activityLog: {
      create: vi.fn(async (a: { data: Record<string, unknown> }) => void d.logs.push(a.data)),
    },
    $transaction: vi.fn(async (fn: (tx: unknown) => unknown) => fn(prisma)),
  };
  return { prisma };
});

import { deconnecterApporteur } from "../deconnexion";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";

beforeEach(() => {
  d.count = 1;
  d.where = null;
  d.data = null;
  d.logs.length = 0;
});

describe("déconnexion de l'apporteur", () => {
  it("version lue encore courante : coupe le lien et journalise, sans adminUserId", async () => {
    expect(await deconnecterApporteur(ID, 3)).toBe(true);
    expect(d.where).toEqual({ id: ID, versionLien: 3 });
    expect(d.data).toEqual({ versionLien: { increment: 1 } });
    expect(d.logs[0]).toMatchObject({
      action: "apporteur.deconnexion",
      targetType: "apporteur_reseau",
      targetId: ID,
      changes: { versionLien: { de: 3, a: 4 }, par: "apporteur" },
    });
    expect(d.logs[0]).not.toHaveProperty("adminUserId");
  });

  it("lien déjà coupé ou changé entre-temps : rien n'est journalisé", async () => {
    d.count = 0;
    expect(await deconnecterApporteur(ID, 3)).toBe(false);
    expect(d.logs).toHaveLength(0);
  });

  it("le compare-and-set porte sur la version lue", async () => {
    await deconnecterApporteur(ID, 7);
    expect(d.where).toMatchObject({ versionLien: 7 });
  });
});
