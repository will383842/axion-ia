/** Lot E2 — un paramètre d'adresse répété (tableau), vide ou trop long est ignoré, jamais une erreur. */
import { describe, expect, it } from "vitest";

import { lireFiltresJobs } from "../lire-filtres-jobs";

describe("lireFiltresJobs : paramètres répétés, vides, trop longs", () => {
  it("un tableau (?search=a&search=b) est ignoré", () => {
    const r = lireFiltresJobs({
      search: ["a", "b"],
      templateId: ["a", "b"],
      anchorVilleSlug: ["lyon", "paris"],
      status: ["failed", "running"],
      contentType: ["blog_article"],
      serviceSector: ["audits"],
      dateDebut: ["2026-01-01"],
      dateFin: ["2026-01-02"],
      page: ["3"],
    });
    expect(r.filtres).toEqual({ page: 1 });
    expect(r.filtreActif).toBe(false);
  });

  it("une chaîne vide est ignorée", () => {
    const r = lireFiltresJobs({ search: "", templateId: "", anchorVilleSlug: "" });
    expect(r.filtres).toEqual({ page: 1 });
    expect(r.filtreActif).toBe(false);
  });

  it("une valeur trop longue est ignorée, à la borne elle passe", () => {
    expect(lireFiltresJobs({ search: "x".repeat(501) }).filtres).not.toHaveProperty("search");
    expect(lireFiltresJobs({ search: "x".repeat(500) }).filtres.search).toHaveLength(500);
    expect(lireFiltresJobs({ templateId: "x".repeat(65) }).filtres).not.toHaveProperty(
      "templateId",
    );
    expect(lireFiltresJobs({ anchorVilleSlug: "x".repeat(121) }).filtres).not.toHaveProperty(
      "anchorVilleSlug",
    );
  });

  it("une valeur simple valide passe", () => {
    const r = lireFiltresJobs({ search: "lyon", status: "failed" });
    expect(r.filtres).toMatchObject({ search: "lyon", status: "failed", page: 1 });
    expect(r.filtreActif).toBe(true);
  });
});
