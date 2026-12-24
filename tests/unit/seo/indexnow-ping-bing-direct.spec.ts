// @vitest-environment node
/**
 * Audit pages 2026-12 (M11) — le ping post-déploiement rougit le job quand aucun point IndexNow n'a pris
 * les URLs (avant : `|| true` et `exit 0`).
 *
 * CONTRAT CHANGÉ le 2026-12-24 : ce fichier exigeait aussi un envoi à l'API Bing directe. Les mêmes pages
 * y repartaient à chaque mise en ligne et vidaient le quota du jour (Bing refusait la suite). L'envoi
 * quotidien (`daily-indexnow-resubmit.ts`) donne désormais ces pages à Bing quand leur `lastmod` change.
 */
import { afterEach, describe, it, expect, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { main } from "../../../scripts/indexnow-ping";

vi.mock("@/lib/telegram", () => ({ sendTelegram: vi.fn(async () => true) }));
vi.mock("@/lib/redis", () => ({ redis: { set: vi.fn(async () => null) } }));

const lire = (f: string) => readFileSync(join(process.cwd(), f), "utf8");

describe("ping IndexNow post-déploiement", () => {
  it("passe par la cascade commune, sans l'API Bing directe", () => {
    const s = lire("scripts/indexnow-ping.ts");
    expect(s).toContain("signalerAuxMoteurs(");
    expect(s).toMatch(/bing:\s*"jamais"/);
    expect(s).not.toContain("bing-wmt-submit");
    expect(s).not.toMatch(/submitToIndexNow\(/);
  });
  it("sort en code 1 quand aucun point IndexNow n'a accepté", () => {
    expect(lire("scripts/indexnow-ping.ts")).toMatch(/process\.exitCode\s*=\s*1/);
  });
  it("termine par une sortie explicite : l'alerte ouvre un client Redis qui garderait le processus vivant", () => {
    const s = lire("scripts/indexnow-ping.ts");
    expect(s).toMatch(/main\(\)\.then\(/);
    expect(s).toMatch(/process\.exit\(process\.exitCode \?\? 0\)/);
    expect(s).not.toMatch(/^\s*void main\(\);/m);
  });
  it("le workflow ne masque plus l'échec par `|| true`", () => {
    const w = lire(".github/workflows/deploy-coolify.yml");
    expect(w).toMatch(/pnpm exec tsx scripts\/indexnow-ping\.ts\s*$/m);
    expect(w).not.toMatch(/indexnow-ping\.ts\s*\|\|\s*true/);
  });
});

describe("ping joué, réseau simulé", () => {
  afterEach(() => {
    process.exitCode = 0;
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
  const jouer = async (statutYandex: number) => {
    const appels: string[] = [];
    vi.stubEnv("INDEXNOW_KEY", "cle-fictive-indexnow-non-secrete");
    vi.stubEnv("BING_WMT_API_KEY", "cle-bing-fictive");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://axion-ia.com");
    vi.stubGlobal("fetch", async (u: string) => {
      appels.push(u);
      return new Response("", { status: u.includes("yandex") ? statutYandex : 403 });
    });
    for (const m of ["log", "warn", "error"] as const)
      vi.spyOn(console, m).mockImplementation(() => {});
    process.exitCode = 0;
    await main();
    return appels;
  };
  it("Yandex accepte : vert, et aucun appel à l'API Bing directe même avec sa clé", async () => {
    const appels = await jouer(202);
    expect(appels.some((u) => u.includes("yandex"))).toBe(true);
    expect(appels.filter((u) => u.includes("ssl.bing.com"))).toEqual([]);
    expect(process.exitCode).toBe(0);
  });
  it("tous refusent : rouge, toujours sans l'API Bing directe", async () => {
    const appels = await jouer(403);
    expect(appels.filter((u) => u.includes("ssl.bing.com"))).toEqual([]);
    expect(process.exitCode).toBe(1);
  });
});
