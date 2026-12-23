/** Point 4 : contrôles quotidiens (R1, R11, P-technique-5) sans alourdir la charge hebdomadaire du site. */
import { describe, expect, it, vi } from "vitest";

import { CADENCES_MS } from "../../battement/cadences";
import { PAGES_STRATEGIQUES } from "../../inspection/priorites";
import { PATTERN_SEO_SONDES } from "../../planification";
import { EXPLORATION_MAX, tacheSondes } from "../tache";

const H = 3_600_000;
const sansPause = async () => {};

function site() {
  const urls = Array.from(
    { length: 300 },
    (_, i) => `<url><loc>https://axion-ia.com/fr/z/p${i}</loc></url>`,
  ).join("");
  const appels: string[] = [];
  const f = vi.fn(async (u: string, init?: RequestInit) => {
    const ua = new Headers(init?.headers).get("user-agent") ?? "";
    appels.push(`${ua.includes("sonde-privee") ? "PRIVE " : ""}${u}`);
    if (u.endsWith("/sitemap.xml"))
      return new Response(
        "<sitemapindex><sitemap><loc>https://axion-ia.com/sitemap/pages.xml</loc></sitemap></sitemapindex>",
      );
    if (u.endsWith("/sitemap/pages.xml")) return new Response(`<urlset>${urls}</urlset>`);
    return new Response("<html></html>");
  });
  return { f, appels };
}

/** Relevé d'un mardi précédent : les sondes lentes n'ont pas à être refaites. */
const HEBDO = Object.fromEntries(
  ["crux", "safeBrowsing", "https", "video", "redirectionsDeclarees"].map((k) => [
    k,
    { statut: "ok" },
  ]),
);

async function passer(jour: string, precedent: unknown) {
  const { f, appels } = site();
  const upsert = vi.fn(async (_a: { create: { value: Record<string, unknown> } }) => ({}));
  const findUnique = vi.fn(async () => (precedent ? { value: precedent } : null));
  await tacheSondes({
    prisma: { contentGenConfig: { findUnique, upsert } } as never,
    env: { SEO_SONDES_ENABLED: "true" },
    fetcher: f as never,
    pause: sansPause,
    attendre: async () => {},
    alerter: async () => {},
    lireCertificat: async () => null,
    maintenant: () => new Date(`${jour}T08:07:00Z`),
  });
  return { appels, valeur: upsert.mock.calls[0]![0].create.value };
}

describe("sondes quotidiennes", () => {
  it("tous les jours à 09 h 07, cadence d'un jour", () => {
    expect(PATTERN_SEO_SONDES).toBe("7 9 * * *");
    expect(CADENCES_MS.sondes).toBe(24 * H);
  });

  it("une semaine ne sonde pas plus de pages qu'un passage hebdomadaire d'avant", async () => {
    const semaine = [
      "2026-12-17",
      "2026-12-18",
      "2026-12-19",
      "2026-12-20",
      "2026-12-21",
      "2026-12-22",
      "2026-12-23",
    ];
    let total = 0;
    const vues = new Set<string>();
    for (const jour of semaine) {
      const { appels, valeur } = await passer(jour, HEBDO);
      total += (valeur["exploration"] as { explorees: number }).explorees;
      for (const a of appels) vues.add(a);
      expect(appels).toContain("https://axion-ia.com/fr");
    }
    expect(total).toBeLessThanOrEqual(EXPLORATION_MAX);
    for (const p of PAGES_STRATEGIQUES) expect(vues).toContain(`https://axion-ia.com${p}`);
  });

  it("un jour ordinaire garde le relevé hebdomadaire et ne le refait pas", async () => {
    const { appels, valeur } = await passer("2026-12-23", {
      ...HEBDO,
      crux: { statut: "ok", gardé: true },
      https: { statut: "signale" },
    });
    expect(valeur["crux"]).toEqual({ statut: "ok", gardé: true });
    expect(valeur["https"]).toEqual({ statut: "signale" });
    expect(valeur["prives"]).toBeDefined();
    expect(valeur["sentinelle"]).toBeDefined();
    expect(appels.some((a) => a.includes("googleapis"))).toBe(false);
  });

  it("un jour ordinaire ne perd pas la pagination en défaut relevée le mardi", async () => {
    const { valeur } = await passer("2026-12-23", {
      ...HEBDO,
      exploration: { statut: "signale", paginationSans404: ["/sitemap/villes-9.xml"] },
    });
    expect(valeur["exploration"]).toMatchObject({
      statut: "signale",
      paginationSans404: ["/sitemap/villes-9.xml"],
    });
  });

  it("le mardi, tout est refait", async () => {
    const { valeur } = await passer("2026-12-22", { crux: { statut: "ok", gardé: true } });
    expect(valeur["crux"]).not.toEqual({ statut: "ok", gardé: true });
  });
});
