// @vitest-environment node

/**
 * Lot L6 — l'offre « Commercial·e terrain B2B » (slug `business-developer-ia`) est retirée
 * du catalogue (décision de Will, 2026-11-29) :
 *  - son adresse publique répond 301 vers la page apporteur d'affaires ;
 *  - elle disparaît des sitemaps et des fichiers llms.
 * La graine, le semis et l'archivage sont couverts par le spec co-localisé du plan.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import nextConfig from "../../../next.config";

const RACINE = path.resolve(__dirname, "../../..");
const lire = (p: string) => readFileSync(path.join(RACINE, p), "utf8");

const SLUG = "business-developer-ia";
const CIBLE = "/fr/apporteur-affaires";

type Regle = {
  source: string;
  destination: string;
  statusCode?: number;
  permanent?: boolean;
  has?: unknown[];
  missing?: unknown[];
};

const SOURCES = [
  "/:locale(fr|en)/carrieres/business-developer-ia",
  "/carrieres/business-developer-ia",
  "/:locale(fr|en)/carrieres/business-developer-ia/postuler",
  "/carrieres/business-developer-ia/postuler",
];

/** Les règles telles que Next les sert réellement (après `etendreRedirections`). */
const regles = async (): Promise<Regle[]> =>
  (await nextConfig.redirects!()) as Regle[];

describe("offre business-developer-ia retirée", () => {
  it.each(SOURCES)("301 de %s vers la page apporteur d'affaires", async (source) => {
    const regle = (await regles()).find(
      (r) => r.source === source && !r.has && !r.missing,
    );
    expect(regle, `source ${source} absente des redirections effectives`).toBeDefined();
    expect(regle?.destination).toBe(CIBLE);
    expect(regle?.statusCode).toBe(301);
  });

  it("les 4 adresses de l'offre sont couvertes, ni plus ni moins", async () => {
    const sources = (await regles())
      .filter((r) => r.source.includes(SLUG) && !r.has && !r.missing)
      .map((r) => r.source)
      .sort();
    expect(sources).toEqual([...SOURCES].sort());
  });

  it("aucune règle conditionnelle ne détourne l'offre", async () => {
    const conditionnelles = (await regles()).filter(
      (r) => r.source.includes(SLUG) && (r.has || r.missing),
    );
    expect(conditionnelles).toEqual([]);
  });

  it("le slug n'apparaît ni dans les sitemaps ni dans les fichiers llms", () => {
    for (const fichier of [
      "src/app/sitemap.ts",
      "src/app/sitemap-carrieres.xml/route.ts",
      "src/app/llms.txt/route.ts",
      "src/app/llms-full.txt/route.ts",
    ]) {
      expect(lire(fichier), fichier).not.toContain(SLUG);
    }
  });

  it("le sitemap des offres ne lit que les offres publiées (archivée exclue)", () => {
    expect(lire("src/app/sitemap-carrieres.xml/route.ts")).toMatch(/status: "published"/);
  });
});
