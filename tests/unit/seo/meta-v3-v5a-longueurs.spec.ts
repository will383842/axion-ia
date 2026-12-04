/**
 * Vagues V3 et V5a (méta-données) : longueurs des textes posés (title ≤ 60, description ≤ 160)
 * et cohérence de la durée écrite avec le champ `duree` des fiches de formation.
 */
import { describe, expect, it } from "vitest";
import { IMPLEMENTATIONS } from "@/content/implementation";
import { AUDIT_DETAIL_CONFIGS } from "@/content/audit-detail-configs";
import { FORMATIONS_V2 } from "@/content/formations/catalog-v2";
import { dureeJoursFr } from "@/content/formations/duree-jours";

const TITRE_MAX = 60;
const DESC_MAX = 160;

const MOTS_INTERDITS = [
  /Grenoble/i,
  /freelance/i,
  /générée? par IA/i,
  /Aucun gain garanti/i,
  /appel de cadrage/i,
  /son équipe/i,
];

describe("V5a · mise en place (implementation.ts)", () => {
  for (const impl of IMPLEMENTATIONS) {
    it(`${impl.slug} : title et description dans les bornes`, () => {
      const { title, description } = impl.fr.metaSeo;
      expect(title.length).toBeLessThanOrEqual(TITRE_MAX);
      expect(description.length).toBeLessThanOrEqual(DESC_MAX);
      expect(description.length).toBeGreaterThan(100);
      for (const re of MOTS_INTERDITS) {
        expect(title).not.toMatch(re);
        expect(description).not.toMatch(re);
        expect(impl.fr.answer).not.toMatch(re);
      }
    });
  }
});

describe("V5a · audits en série", () => {
  for (const tier of ["audit-cible", "audit-strategique-pme", "audit-strategique-eti"] as const) {
    it(`${tier} : méta-description et titre de page dans les bornes`, () => {
      const c = AUDIT_DETAIL_CONFIGS[tier];
      expect(c.metaDescriptionFr).toBeDefined();
      expect(c.metaDescriptionFr!.length).toBeLessThanOrEqual(DESC_MAX);
      expect(c.h1Fr).toBeDefined();
      expect(c.reponseDirecteFr).toBeDefined();
      for (const re of MOTS_INTERDITS) {
        expect(c.metaDescriptionFr).not.toMatch(re);
        expect(c.reponseDirecteFr).not.toMatch(re);
      }
    });
  }
});

describe("V5a · fiches de formation métier et secteur", () => {
  const fiches = FORMATIONS_V2.filter((f) => f.categorie === "metier" || f.categorie === "secteur");
  it("couvre 17 fiches", () => {
    expect(fiches.length).toBeGreaterThanOrEqual(17);
  });
  for (const f of fiches) {
    it(`${f.slugFr} : title ≤ 60, description ≤ 160, durée cohérente`, () => {
      expect(f.metaTitleFr.length).toBeLessThanOrEqual(TITRE_MAX);
      expect(f.metaDescriptionFr.length).toBeLessThanOrEqual(DESC_MAX);
      const m = /\((\d+ jours?)\)/.exec(f.metaDescriptionFr);
      if (m) expect(m[1]).toBe(dureeJoursFr(f.duree));
      for (const re of MOTS_INTERDITS) {
        expect(f.metaTitleFr).not.toMatch(re);
        expect(f.metaDescriptionFr).not.toMatch(re);
      }
    });
  }
});
