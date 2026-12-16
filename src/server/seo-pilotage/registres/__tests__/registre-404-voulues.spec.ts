import { describe, expect, it } from "vitest";
import { ABSENCES_VOULUES, REGISTRE_404_VOULUES, classer404 } from "../404-voulues";

describe("registre des 404 voulues (P-ia-8)", () => {
  it("une 404 sous /api/markdown/faq/ dont la page est noindex est « voulue »", () => {
    const r = classer404("/api/markdown/faq/une-faq-noindex", { pageIndexable: false });
    expect(r.voulue).toBe(true);
    if (r.voulue) expect(r.entree.pr).toBe("#3278");
  });

  it("la même URL d'une page INDEXABLE n'est pas voulue : elle alerte", () => {
    expect(classer404("/api/markdown/faq/une-faq-indexable", { pageIndexable: true }).voulue).toBe(
      false,
    );
  });

  it("sans information sur la page, une 404 Markdown alerte (on ne devine pas)", () => {
    expect(classer404("/api/markdown/faq/x", {}).voulue).toBe(false);
  });

  it("/fr/avis/* est une 404 voulue (#2988)", () => {
    expect(classer404("/fr/avis/un-avis", {}).voulue).toBe(true);
    expect(classer404("/fr/avis", {}).voulue).toBe(true);
  });

  it("ignore la requête et la casse du schéma d'URL absolue", () => {
    expect(classer404("https://axion-ia.com/fr/avis/x?utm_source=a", {}).voulue).toBe(true);
  });

  it("hub galerie : filtre inconnu = voulue, hub nu = alerte", () => {
    expect(classer404("/fr/galerie?filtre=inconnu", {}).voulue).toBe(true);
    expect(classer404("/fr/galerie", {}).voulue).toBe(false);
  });

  it("une adresse hors registre n'est jamais voulue", () => {
    expect(classer404("/fr/connaissances/kb-fact-audit-054-fr", {}).voulue).toBe(false);
    expect(classer404("/fr/avisement", {}).voulue).toBe(false);
  });

  it("chaque entrée porte motif, raison, PR et date", () => {
    expect(REGISTRE_404_VOULUES.length).toBeGreaterThanOrEqual(3);
    for (const e of REGISTRE_404_VOULUES) {
      expect(e.raison.length).toBeGreaterThan(10);
      expect(e.pr).toMatch(/^#\d+$/);
      expect(e.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it("registre des absences voulues : pas d'étoiles d'avis sur l'Organization", () => {
    expect(ABSENCES_VOULUES.map((a) => a.id)).toContain("organization-sans-aggregate-rating");
  });
});
