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

import { getPolicies, updatePolicies } from "../policies";

beforeEach(() => {
  h.rows.clear();
  h.writes.length = 0;
});

describe("updatePolicies — rssMaxPerWeek (R1, 0 à 7)", () => {
  async function avec(rssMaxPerWeek: number) {
    const base = await getPolicies();
    return updatePolicies({ ...base, rssMaxPerWeek });
  }

  it.each([0, 7])("accepte %i et l'écrit", async (v) => {
    expect(await avec(v)).toEqual({ ok: true });
    expect(h.writes.at(-1)?.key).toBe("policies");
    expect((h.writes.at(-1)?.value as { rssMaxPerWeek: number }).rssMaxPerWeek).toBe(v);
  });

  it.each([8, -1])("refuse %i, sans écriture", async (v) => {
    const r = await avec(v);
    expect(r.ok).toBe(false);
    expect(h.writes).toEqual([]);
  });
});
