// Plafond mensuel relevé : la coupure automatique et l'arrêt général posé par le plafond se lèvent,
// jamais une coupure ni un arrêt décidés à la main.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  const etat = {
    providers: [] as Array<Record<string, unknown>>,
    config: {} as Record<string, unknown>,
  };
  return { etat };
});

vi.mock("@/auth", () => ({
  auth: async () => ({ user: { id: "u", email: "a@exemple.test", role: "admin" } }),
}));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: async () => ({ allowed: true, count: 1, remaining: 59, resetAt: 0 }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/lib/telegram", () => ({ sendTelegram: vi.fn(async () => true) }));
vi.mock("@/lib/prisma", () => {
  const trouver = (where: Record<string, unknown>) =>
    h.etat.providers.find((p) => p["id"] === where["id"] || p["provider"] === where["provider"]);
  const correspond = (p: Record<string, unknown>, where: Record<string, unknown> = {}) => {
    if (where["enabled"] !== undefined && p["enabled"] !== where["enabled"]) return false;
    const fournisseur = where["provider"] as { in?: unknown[] } | string | undefined;
    if (typeof fournisseur === "string") return p["provider"] === fournisseur;
    return !fournisseur?.in || fournisseur.in.includes(p["provider"]);
  };
  return {
    prisma: {
      providerConfig: {
        findUnique: async ({ where }: { where: Record<string, unknown> }) =>
          structuredClone(trouver(where) ?? null),
        findMany: async ({ where }: { where?: Record<string, unknown> } = {}) =>
          structuredClone(h.etat.providers.filter((p) => correspond(p, where))),
        count: async ({ where }: { where?: Record<string, unknown> } = {}) =>
          h.etat.providers.filter((p) => correspond(p, where)).length,
        update: async ({ where, data }: { where: Record<string, unknown>; data: object }) =>
          Object.assign(trouver(where)!, data),
      },
      contentGenConfig: {
        findUnique: async ({ where }: { where: { key: string } }) =>
          h.etat.config[where.key] === undefined ? null : { value: h.etat.config[where.key] },
        update: async ({ where, data }: { where: { key: string }; data: { value: unknown } }) => {
          h.etat.config[where.key] = data.value;
        },
        updateMany: async ({
          where,
          data,
        }: {
          where: { key: string };
          data: { value: unknown };
        }) => {
          h.etat.config[where.key] = data.value;
          return { count: 1 };
        },
      },
      contentGenAuditLog: { create: async () => ({ id: "a" }) },
    },
  };
});

import { updateProvider } from "../providers";

const MARQUE = { at: "2026-12-20T00:00:00Z", spent_usd: 50, cap_usd: 50 };
const ARRET_AUTO = { active: true, auto: true, source: "cost_cap" };
const openai = (over: Record<string, unknown> = {}) => ({
  id: "p-openai",
  provider: "openai",
  enabled: false,
  model: "modele-x",
  monthlyCapUsd: 50,
  currentMonthSpentUsd: 50,
  rateLimitRpm: null,
  extraConfig: { autre: 1, disabled_by_cost_cap: MARQUE },
  ...over,
});
const saisie = (monthlyCapUsd: number, enabled = false) => ({
  id: "p-openai",
  enabled,
  model: "modele-x",
  monthlyCapUsd,
});

beforeEach(() => {
  h.etat.providers = [openai()];
  h.etat.config = { kill_switch: { ...ARRET_AUTO } };
});

describe("updateProvider : reprise après relèvement d'un plafond", () => {
  it("lève la coupure automatique et l'arrêt général posé par le plafond", async () => {
    // Le formulaire renvoie enabled=false (état affiché) avec le nouveau plafond.
    await expect(updateProvider(saisie(80))).resolves.toEqual({ ok: true });
    expect(h.etat.providers[0]).toMatchObject({ enabled: true, extraConfig: { autre: 1 } });
    expect(h.etat.providers[0]!["extraConfig"]).not.toHaveProperty("disabled_by_cost_cap");
    expect(h.etat.config["kill_switch"]).toMatchObject({ active: false });
  });

  it("coché activé avec le nouveau plafond : l'arrêt général automatique tombe aussi", async () => {
    await updateProvider(saisie(80, true));
    expect(h.etat.providers[0]!["enabled"]).toBe(true);
    expect(h.etat.config["kill_switch"]).toMatchObject({ active: false });
  });

  it("coupure manuelle : jamais levée", async () => {
    h.etat.providers = [openai({ extraConfig: null, currentMonthSpentUsd: 10 })];
    await updateProvider(saisie(80));
    expect(h.etat.providers[0]!["enabled"]).toBe(false);
    expect(h.etat.config["kill_switch"]).toMatchObject({ active: true });
  });

  it("coupé à la main dans le même enregistrement : reste coupé", async () => {
    h.etat.providers = [openai({ enabled: true, currentMonthSpentUsd: 10 })];
    await updateProvider(saisie(80, false));
    expect(h.etat.providers[0]!["enabled"]).toBe(false);
    expect(h.etat.config["kill_switch"]).toMatchObject({ active: true });
  });

  it("arrêt général posé à la main : intact", async () => {
    h.etat.config["kill_switch"] = { active: true, reason: "manuel" };
    await updateProvider(saisie(80));
    expect(h.etat.providers[0]!["enabled"]).toBe(true);
    expect(h.etat.config["kill_switch"]).toEqual({ active: true, reason: "manuel" });
  });

  it.each([
    ["inchangé, seul le modèle change", 50],
    ["abaissé", 40],
  ])("plafond %s, même au-dessus de la dépense : rien ne repart", async (_nom, plafond) => {
    h.etat.providers = [openai({ currentMonthSpentUsd: 10 })];
    await updateProvider({ ...saisie(plafond), model: "modele-y" });
    expect(h.etat.providers[0]!["enabled"]).toBe(false);
    expect(h.etat.providers[0]!["extraConfig"]).toHaveProperty("disabled_by_cost_cap");
    expect(h.etat.config["kill_switch"]).toMatchObject({ active: true });
  });

  it("plafond relevé mais encore sous la dépense : rien ne repart", async () => {
    h.etat.providers = [openai({ currentMonthSpentUsd: 90 })];
    await updateProvider(saisie(80));
    expect(h.etat.providers[0]!["enabled"]).toBe(false);
    expect(h.etat.providers[0]!["extraConfig"]).toHaveProperty("disabled_by_cost_cap");
    expect(h.etat.config["kill_switch"]).toMatchObject({ active: true });
  });

  it("fournisseur hors génération de texte : l'arrêt général reste", async () => {
    h.etat.providers = [
      openai({ id: "p-pplx", provider: "perplexity" }),
      openai({ id: "p-openai" }),
    ];
    await updateProvider({ ...saisie(80), id: "p-pplx" });
    expect(h.etat.providers[0]!["enabled"]).toBe(true);
    expect(h.etat.providers[1]!["enabled"]).toBe(false);
    expect(h.etat.config["kill_switch"]).toMatchObject({ active: true });
  });
});
