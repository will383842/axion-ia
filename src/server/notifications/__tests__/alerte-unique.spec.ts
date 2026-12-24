// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const magasin = vi.hoisted(() => new Map<string, string>());
vi.mock("@/lib/redis", () => ({
  redis: {
    get: async (k: string) => magasin.get(k) ?? null,
    set: async (k: string, v: string, ...o: unknown[]) => {
      if (o.includes("NX") && magasin.has(k)) return null;
      magasin.set(k, v);
      return "OK";
    },
    eval: async (_s: string, _n: number, k: string, jeton: string) =>
      magasin.get(k) === jeton ? Number(magasin.delete(k)) : 0,
  },
}));

import { alerterUneFois } from "../alerte-unique";

beforeEach(() => magasin.clear());

describe("alerterUneFois", () => {
  it("un envoi réussi n'est jamais refait, et compte comme réussi", async () => {
    const envoyer = vi.fn(async () => true);
    expect(await alerterUneFois("MONITORING_ALERT", "k", envoyer)).toBe(true);
    expect(await alerterUneFois("MONITORING_ALERT", "k", envoyer)).toBe(true);
    expect(envoyer).toHaveBeenCalledTimes(1);
  });

  it("un envoi raté ou en erreur se rejoue", async () => {
    const envoyer = vi.fn(async () => true);
    envoyer.mockResolvedValueOnce(false).mockRejectedValueOnce(new Error("panne"));
    expect(await alerterUneFois("MONITORING_ALERT", "k", envoyer)).toBe(false);
    expect(await alerterUneFois("MONITORING_ALERT", "k", envoyer)).toBe(false);
    expect(await alerterUneFois("MONITORING_ALERT", "k", envoyer)).toBe(true);
    expect(envoyer).toHaveBeenCalledTimes(3);
  });

  it("deux passages simultanés : un seul envoie", async () => {
    const envoyer = vi.fn(async () => true);
    const r = await Promise.all([
      alerterUneFois("MONITORING_ALERT", "k", envoyer),
      alerterUneFois("MONITORING_ALERT", "k", envoyer),
    ]);
    expect(envoyer).toHaveBeenCalledTimes(1);
    expect(r).toContain(true);
  });
});
