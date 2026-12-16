import { describe, it, expect, vi, beforeEach } from "vitest";

const h = vi.hoisted(() => ({
  rows: new Map<string, unknown>(),
  writes: [] as Array<{ key: string; value: unknown; desc?: string }>,
}));

vi.mock("@/auth", () => ({
  auth: async () => ({ user: { id: "u1", email: "a@axion-ia.com", role: "admin" } }),
}));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: async () => ({ allowed: true, count: 1, remaining: 59, resetAt: 0 }),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    contentGenConfig: {
      findUnique: async ({ where }: { where: { key: string } }) =>
        h.rows.has(where.key) ? { key: where.key, value: h.rows.get(where.key) } : null,
    },
  },
}));
vi.mock("@/server/content-gen/config-store", () => ({
  persistContentGenConfig: async (key: string, value: unknown, _u: string, desc?: string) => {
    h.writes.push({ key, value, ...(desc ? { desc } : {}) });
    h.rows.set(key, value);
  },
  readContentGenConfigDirect: async () => null,
  readKillSwitchFailSafe: async () => ({ active: false }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));

import { getVolumeBudget, updateVolumeBudget } from "../policies";

beforeEach(() => {
  h.rows.clear();
  h.writes.length = 0;
});

describe("updateVolumeBudget", () => {
  it("rien de saisi : aucune écriture", async () => {
    const r = await updateVolumeBudget({ generation: null, publication: null, budgetUsd: null });
    expect(r).toEqual({ ok: true });
    expect(h.writes).toEqual([]);
  });
  it("écrit les trois clés, avec description d'audit", async () => {
    await updateVolumeBudget({ generation: 12, publication: 40, budgetUsd: 22.5 });
    expect(h.writes.map((w) => [w.key, w.value])).toEqual([
      ["daily_generation_cap", { maxPerDay: 12 }],
      ["MAX_PUBLISH_PER_DAY", 40],
      ["generator_daily_budget_usd", 22.5],
    ]);
    expect(h.writes.every((w) => w.desc)).toBe(true);
    const v = await getVolumeBudget();
    expect(v.budgetUsd).toMatchObject({ saisie: 22.5, appliquee: 22.5 });
  });
  it("n'écrit que ce qui change", async () => {
    h.rows.set("MAX_PUBLISH_PER_DAY", 40);
    await updateVolumeBudget({ generation: null, publication: 40, budgetUsd: 10 });
    expect(h.writes.map((w) => w.key)).toEqual(["generator_daily_budget_usd"]);
  });
  it("vider revient au repli (0 = non réglé)", async () => {
    h.rows.set("generator_daily_budget_usd", 30);
    await updateVolumeBudget({ generation: null, publication: null, budgetUsd: null });
    expect(h.writes[0]).toMatchObject({ key: "generator_daily_budget_usd", value: 0 });
    expect((await getVolumeBudget()).budgetUsd).toMatchObject({ saisie: null, appliquee: 15 });
  });
  it.each([
    { generation: 0, publication: null, budgetUsd: null },
    { generation: 1001, publication: null, budgetUsd: null },
    { generation: 2.5, publication: null, budgetUsd: null },
    { generation: null, publication: -1, budgetUsd: null },
    { generation: null, publication: null, budgetUsd: 0.5 },
    { generation: null, publication: null, budgetUsd: 5000 },
    { generation: null, publication: null, budgetUsd: Number.NaN },
  ])("refuse %j en français, sans écrire", async (entree) => {
    const r = await updateVolumeBudget(entree);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toMatch(/invalides/);
    expect(h.writes).toEqual([]);
  });
});
