// @vitest-environment node
/**
 * Lot S-4 (plan § 4.6) : la ligne « Infographies » de `llms.txt` et `llms-full.txt`.
 * Rien tant que l'interrupteur est éteint ; bornée (plafond des deux fichiers) ; les pages citées
 * sont celles que le plan des images déclare (mêmes filtres).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ligneMaison } from "../../../tests/unit/epingles/fixtures-affichage";
import { ligneInfographiesLlms, MAX_PAGES_LLMS } from "./infographies";

const SITE = "https://axion-ia.com";

describe("ligneInfographiesLlms", () => {
  it("aucune page : aucune ligne (pas de ligne vide ni de promesse)", () => {
    expect(ligneInfographiesLlms([], SITE)).toBe("");
  });

  it("une ligne au format de la norme, qui renvoie aux pages et au plan des images", () => {
    const l = ligneInfographiesLlms(["/fr/roi", "/fr/secteurs/btp_immobilier"], SITE);
    expect(l).toMatch(/^- \[Infographies\]\(https:\/\/axion-ia\.com\/sitemaps\/images-fr\.xml\): /);
    expect(l).toContain("(https://axion-ia.com/fr/roi)");
    expect(l).toContain("(https://axion-ia.com/fr/secteurs/btp_immobilier)");
    expect(l.endsWith("\n")).toBe(true);
    expect(l.trimEnd()).not.toContain("\n");
  });

  it("bornée : au plus MAX_PAGES_LLMS pages, ligne courte", () => {
    const pages = Array.from({ length: 40 }, (_, i) => `/fr/implementation/p${i}`);
    const l = ligneInfographiesLlms(pages, SITE);
    expect(l.match(/\(https:\/\/axion-ia\.com\/fr\//g)).toHaveLength(MAX_PAGES_LLMS);
    expect(l.length).toBeLessThan(1000);
  });
});

const { lire } = vi.hoisted(() => ({ lire: vi.fn() }));
vi.mock("@/server/epingles/sitemap", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/epingles/sitemap")>();
  return { ...actual, lireEpinglesPourSitemap: lire };
});

describe("pagesAvecInfographiesPourLlms", () => {
  beforeEach(() => lire.mockReset());

  it("rend les pages que le plan des images déclare, sans les écartées", async () => {
    lire.mockResolvedValue([
      ligneMaison(),
      ligneMaison({ visuelId: "vis_2", chemin: "/fr/contact" }),
    ]);
    const { pagesAvecInfographiesPourLlms } = await import("./infographies");
    expect(await pagesAvecInfographiesPourLlms()).toEqual(["/fr/secteurs/btp_immobilier"]);
  });

  it("lecture vide (interrupteur éteint, base du build) : []", async () => {
    lire.mockResolvedValue([]);
    const { pagesAvecInfographiesPourLlms } = await import("./infographies");
    expect(await pagesAvecInfographiesPourLlms()).toEqual([]);
  });
});
