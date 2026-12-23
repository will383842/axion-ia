// Lot L3 — table des portées des blocs d'avis (plan § 3.4, § 7 C1, § 8 M18).
import { describe, expect, it } from "vitest";
import {
  PAGES_SANS_BLOC,
  PORTEES,
  porteeDeLigneService,
  porteeSecteur,
  porteeVille,
} from "@/lib/reviews/portees";
import { BLOC_MIN_COUNT } from "@/lib/reviews/config";

describe("portées", () => {
  it("le seuil d'un bloc est de 3 avis", () => {
    expect(BLOC_MIN_COUNT).toBe(3);
  });
  it("accueil, rendez-vous, à propos, tarifs : tous les avis clients", () => {
    for (const k of ["accueil", "appel", "a-propos", "tarifs", "cas-concrets"] as const) {
      expect(PORTEES[k]).toEqual({ genre: "tous" });
    }
  });
  it("chaque page de prestation lit sa prestation", () => {
    expect(PORTEES["journee-ia"]).toEqual({ genre: "offres", offres: ["journee_ia"] });
    expect(PORTEES["un-a-un"]).toEqual({ genre: "offres", offres: ["un_a_un"] });
    expect(PORTEES.audit).toEqual({ genre: "offres", offres: ["audit"] });
    expect(PORTEES["prix-audit"]).toEqual(PORTEES.audit);
    expect(PORTEES["sites-web-augmentes"]).toEqual({ genre: "offres", offres: ["site_web"] });
    for (const k of ["formations", "formation-fiche", "formations-entreprise"] as const) {
      expect(PORTEES[k]).toEqual({ genre: "offres", offres: ["formation"] });
    }
  });
  it("la mise en place montre aussi la transformation", () => {
    expect(PORTEES.implementation).toEqual({
      genre: "offres",
      offres: ["implementation", "transformation"],
    });
  });
  it("secteur et ville", () => {
    expect(porteeSecteur("sante")).toEqual({ genre: "secteur", secteur: "sante" });
    expect(porteeVille("lyon", "69")).toEqual({
      genre: "ville",
      citySlug: "lyon",
      departementCode: "69",
    });
    expect(porteeVille("lyon")).toEqual({ genre: "ville", citySlug: "lyon" });
  });
  it("anciennes lignes de service", () => {
    expect(porteeDeLigneService("audits")).toEqual(PORTEES.audit);
    expect(porteeDeLigneService("implementations")).toEqual(PORTEES.implementation);
  });
  it("pages sans bloc : juridique, blog, espace apporteur, carrières", () => {
    for (const p of ["mentions-legales", "conditions-generales", "blog", "portail", "carrieres"]) {
      expect(PAGES_SANS_BLOC).toContain(p);
    }
  });
});
