// Un arrêt général déjà actif n'est jamais réécrit, même si deux écritures se croisent.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  lignes: {} as Record<string, unknown>,
  /** Joué juste après la première lecture de `kill_switch` : un arrêt manuel arrive entre-temps. */
  entreDeux: null as null | (() => void),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    providerConfig: {
      findUnique: async () => ({ enabled: true, monthlyCapUsd: 50, currentMonthSpentUsd: 50 }),
      findMany: async () => [],
      update: async () => ({}),
      updateMany: async () => ({ count: 0 }),
      count: async () => 0,
    },
    contentGenConfig: {
      findUnique: async ({ where }: { where: { key: string } }) => {
        const v = h.lignes[where.key];
        const lu = v === undefined ? null : { value: structuredClone(v) };
        if (where.key === "kill_switch" && h.entreDeux) {
          h.entreDeux();
          h.entreDeux = null;
        }
        return lu;
      },
      upsert: async (a: {
        where: { key: string };
        create: { value: unknown };
        update: { value: unknown };
      }) => {
        h.lignes[a.where.key] = a.where.key in h.lignes ? a.update.value : a.create.value;
      },
      createMany: async ({ data }: { data: Array<{ key: string; value: unknown }> }) => {
        const d = data[0]!;
        if (d.key in h.lignes) return { count: 0 };
        h.lignes[d.key] = d.value;
        return { count: 1 };
      },
      update: async (a: { where: { key: string }; data: { value: unknown } }) => {
        h.lignes[a.where.key] = a.data.value;
      },
      updateMany: async (a: {
        where: { key: string; value?: { equals: unknown } };
        data: { value: unknown };
      }) => {
        const { key, value } = a.where;
        if (!(key in h.lignes)) return { count: 0 };
        if (value && JSON.stringify(h.lignes[key]) !== JSON.stringify(value.equals)) {
          return { count: 0 };
        }
        h.lignes[key] = a.data.value;
        return { count: 1 };
      },
    },
    contentGenAuditLog: { create: async () => ({ id: "a" }) },
  },
}));
vi.mock("@/lib/telegram", () => ({ sendTelegram: vi.fn(async () => true) }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));

import { assertCostCapAvailable, rearmerApresCoupureCout } from "../cost-tracker";
import { QUOTA_HALT_THRESHOLD, recordPermanentProviderFailure } from "../../providers/quota-guard";

const MANUEL = { active: true, reason: "manuel", activatedAt: "2026-12-29T10:00:00Z" };
const AUTO = { active: true, auto: true, source: "cost_cap" };
const poserManuel = () => {
  h.lignes["kill_switch"] = { ...MANUEL };
};
const plafondAtteint = () => expect(assertCostCapAvailable("openai", 0.1)).rejects.toThrow();
const quotaEpuise = () => recordPermanentProviderFailure("openai", "quota_exhausted", "vide");

beforeEach(() => {
  vi.stubEnv("CONTENT_GEN_BLOG_CLAUDE", "false");
  h.entreDeux = null;
  h.lignes = {
    provider_quota_guard: { openai: { consecutive: QUOTA_HALT_THRESHOLD - 1 } },
  };
});

describe("arrêt général déjà actif", () => {
  it("plafond atteint : un arrêt manuel reste intact", async () => {
    poserManuel();
    await plafondAtteint();
    expect(h.lignes["kill_switch"]).toEqual(MANUEL);
  });

  it.each([
    ["sans ligne", undefined],
    ["ligne inactive", { active: false }],
  ])("plafond atteint pendant qu'un arrêt manuel arrive (%s) : intact", async (_n, avant) => {
    if (avant) h.lignes["kill_switch"] = avant;
    h.entreDeux = poserManuel;
    await plafondAtteint();
    expect(h.lignes["kill_switch"]).toEqual(MANUEL);
  });

  it("quota épuisé pendant qu'un arrêt manuel arrive : intact", async () => {
    h.entreDeux = poserManuel;
    await quotaEpuise();
    expect(h.lignes["kill_switch"]).toEqual(MANUEL);
  });

  it("levée par le plafond pendant qu'un arrêt manuel arrive : intact", async () => {
    h.lignes["kill_switch"] = { ...AUTO };
    h.entreDeux = poserManuel;
    await expect(rearmerApresCoupureCout()).resolves.toMatchObject({ killSwitchLifted: false });
    expect(h.lignes["kill_switch"]).toEqual(MANUEL);
  });

  it("rien d'actif : le plafond pose toujours son arrêt", async () => {
    await plafondAtteint();
    expect(h.lignes["kill_switch"]).toMatchObject(AUTO);
  });
});
