// @vitest-environment node
// Compteur d'envois Bing par expéditeur : un nombre et une date, jamais une adresse, un identifiant ni la clé.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  hincrby: vi.fn(async (..._a: unknown[]) => 1),
  expire: vi.fn(async (..._a: unknown[]) => 1),
}));
vi.mock("@/lib/redis", () => ({ redis: { hincrby: h.hincrby, expire: h.expire } }));

import { expediteurBing, lireEnvoisBing, noterEnvoiBing } from "@/lib/seo/bing-envois-compteur";
import { submitUrlsToBingDetaille } from "@/lib/seo/bing-wmt-submit";

const QUAND = new Date("2026-12-25T05:00:00Z");

beforeEach(() => {
  h.hincrby.mockReset().mockResolvedValue(1);
  h.expire.mockReset().mockResolvedValue(1);
  vi.stubEnv("REDIS_URL", "redis://exemple:6379");
  vi.stubEnv("BING_WMT_API_KEY", "SENTINELLE-CLE");
  vi.stubEnv("BING_QUOTA_GARDE_ENABLED", "false");
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("nom de l'expéditeur", () => {
  it.each([
    ["equipe", "equipe"],
    ["content-indexnow:cron", "content-indexnow/cron"],
    ["content-indexnow:tier-promote", "content-indexnow/tier-promote"],
    ["admin-blog:3f0c9a52-1111-4222-8333-444455556666", "admin-blog"],
    ["joboffer:publish", "joboffer"],
    ["https://axion-ia.com/fr/secret", "autre"],
    ["content-indexnow:https://axion-ia.com/fr/x", "content-indexnow"],
    ["", "autre"],
  ])("%s → %s", (contexte, attendu) => expect(expediteurBing(contexte)).toBe(attendu));
});

describe("écriture", () => {
  it("un envoi accepté puis un refus : comptés à part, au jour UTC, sans adresse ni clé", async () => {
    const reponses = [new Response("{}"), new Response("quota", { status: 400 })];
    vi.stubGlobal("fetch", async () => reponses.shift());
    const urls = ["https://axion-ia.com/fr/a", "https://axion-ia.com/fr/b"];
    await submitUrlsToBingDetaille(urls, "admin-blog:identifiant-prive");
    await submitUrlsToBingDetaille(urls, "content-indexnow:cron");
    const cle = `bing:envois:${new Date().toISOString().slice(0, 10)}`;
    expect(h.hincrby.mock.calls).toEqual([
      [cle, "admin-blog|acceptees", 2],
      [cle, "content-indexnow/cron|refusees", 2],
    ]);
    expect(JSON.stringify([h.hincrby.mock.calls, h.expire.mock.calls])).not.toMatch(
      /https|SENTINELLE|identifiant-prive/,
    );
    expect(h.expire).toHaveBeenCalledWith(cle, expect.any(Number));
  });

  it("Redis en panne, muet ou absent : l'envoi à Bing n'en souffre jamais", async () => {
    vi.stubGlobal("fetch", async () => new Response("{}"));
    h.hincrby.mockRejectedValueOnce(new Error("panne"));
    expect(await submitUrlsToBingDetaille(["https://axion-ia.com/fr"], "equipe")).toMatchObject({
      submitted: 1,
      failed: 0,
    });
    h.hincrby.mockImplementationOnce(() => new Promise(() => undefined));
    await noterEnvoiBing("equipe", 1, 0, QUAND, 5);
    vi.stubEnv("REDIS_URL", ""); // passage quotidien et mise en ligne, sur GitHub
    h.hincrby.mockClear();
    await noterEnvoiBing("equipe", 1, 0, QUAND);
    expect(h.hincrby).not.toHaveBeenCalled();
  });
});

describe("lecture", () => {
  it("sept jours, du plus récent au plus ancien ; champs inconnus et nombres faux écartés", async () => {
    const hgetall = vi.fn(async (cle: string) =>
      cle === "bing:envois:2026-12-25"
        ? {
            "content-indexnow/cron|acceptees": "90",
            "content-indexnow/cron|refusees": "30",
            "equipe|acceptees": "4",
            "https://x|acceptees": "1",
            "faq|acceptees": "beaucoup",
          }
        : {},
    );
    expect(await lireEnvoisBing({ hgetall }, QUAND)).toEqual([
      { jour: "2026-12-25", expediteur: "content-indexnow/cron", acceptees: 90, refusees: 30 },
      { jour: "2026-12-25", expediteur: "equipe", acceptees: 4, refusees: 0 },
    ]);
    expect(hgetall).toHaveBeenCalledTimes(7);
  });

  it("Redis en panne : `null`, jamais une liste vide", async () => {
    const hgetall = async () => Promise.reject(new Error("panne"));
    expect(await lireEnvoisBing({ hgetall }, QUAND)).toBeNull();
  });
});
