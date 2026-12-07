/**
 * Pages services × villes : la balise robots de la page et la présence au plan du site
 * sont calculées par la MÊME fonction (`villeIndexableParPorte`, @/lib/villes-porte-qualite).
 *
 * Une divergence (plan « indexable » / page « noindex ») est le défaut des 190 pages
 * servies noindex en décembre 2026. Ce test est bloquant.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    article: { findMany: vi.fn(async () => []), findFirst: vi.fn(async () => null) },
    category: { findMany: vi.fn(async () => []) },
    knowledgeEntry: { findMany: vi.fn(async () => []), count: vi.fn(async () => 0) },
  },
}));
vi.mock("@/i18n/navigation", () => ({ Link: () => null }));
vi.mock("next-intl/server", () => ({
  getTranslations: async () => (k: string) => k,
  setRequestLocale: () => {},
  getLocale: async () => "fr",
}));
vi.mock("next/navigation", () => ({
  notFound: () => {},
  redirect: () => {},
  permanentRedirect: () => {},
}));

import sitemap, { generateSitemaps } from "../sitemap";
import { buildPageMetadata } from "@/components/sections/VilleServicePageTemplate";
import { isNoindexStubRoute } from "@/lib/seo-noindex-routes";
import { VILLES_PUBLIABLES_CAP } from "@/generated/villes-publiables";

type Service = "audit" | "interventions" | "implementation" | "un-a-un" | "sites-web-augmentes";
const SERVICES: Service[] = [
  "audit",
  "interventions",
  "implementation",
  "un-a-un",
  "sites-web-augmentes",
];

const lire = (...p: string[]) => readFileSync(path.join(process.cwd(), ...p), "utf8");

describe("services × villes : robots de la page = plan du site", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("la page et le plan importent la même fonction de porte de qualité", () => {
    const IMPORT =
      /import\s*\{[^}]*\bvilleIndexableParPorte\b[^}]*\}\s*from\s*"@\/lib\/villes-porte-qualite"/;
    expect(lire("src", "components", "sections", "VilleServicePageTemplate.tsx")).toMatch(IMPORT);
    expect(lire("src", "app", "sitemap.ts")).toMatch(IMPORT);
    expect(lire("src", "lib", "seo-noindex-routes.ts")).toMatch(IMPORT);
  });

  it("drapeau allumé : chaque URL FR du plan est indexable côté page et côté en-tête", async () => {
    vi.stubEnv("VILLES_PORTE_QUALITE_ACTIVE", "true");
    const env = { VILLES_PORTE_QUALITE_ACTIVE: "true" };
    const ids = (await generateSitemaps()).map((s) => s.id);
    let total = 0;
    for (const service of SERVICES) {
      const id = `services-villes-${service}`;
      expect(ids, id).toContain(id);
      const entries = await sitemap({ id: Promise.resolve(id) });
      const urlsFr = entries.map((e) => e.url).filter((u) => u.includes("/fr/"));
      expect(urlsFr.length, id).toBeGreaterThan(0);
      expect(urlsFr.length, id).toBeLessThanOrEqual(VILLES_PUBLIABLES_CAP.length);
      for (const url of urlsFr) {
        const pathname = new URL(url).pathname;
        const ville = pathname.split("/").pop()!;
        const meta = await buildPageMetadata(service, {
          params: Promise.resolve({ locale: "fr", ville }),
        });
        expect(meta.robots, url).toMatchObject({ index: true });
        expect(isNoindexStubRoute(pathname, env), url).toBe(false);
        // Canonique relative au metadataBase : on compare le chemin.
        const canonique = String(meta.alternates?.canonical ?? "").replace(/^https?:\/\/[^/]+/, "");
        expect(canonique.replace(/\/$/, ""), url).toBe(pathname);
        total++;
      }
    }
    expect(total).toBeGreaterThan(0);
  });

  it("drapeau éteint : aucun sous-plan, et la page est noindex", async () => {
    vi.stubEnv("VILLES_PORTE_QUALITE_ACTIVE", "");
    const ids = (await generateSitemaps()).map((s) => s.id);
    expect(ids.filter((i) => i.startsWith("services-villes-"))).toEqual([]);
    const ville = VILLES_PUBLIABLES_CAP[0]!;
    for (const service of SERVICES) {
      const meta = await buildPageMetadata(service, {
        params: Promise.resolve({ locale: "fr", ville }),
      });
      expect(meta.robots, service).toMatchObject({ index: false });
    }
  });
});
