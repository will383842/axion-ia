import { describe, expect, it } from "vitest";
import { construireHubEquipe, fichesCarteDepuisPoints } from "../hub";
import { decalagesCouronne } from "../geo";
import type { MembrePublic } from "../depuis-membre";
import type { PointCarteMembre } from "../collaborateurs";

const point = (p: Partial<PointCarteMembre> & { slug: string }): PointCarteMembre => ({
  firstName: p.slug.charAt(0).toUpperCase() + p.slug.slice(1),
  category: "apporteur",
  citySlug: null,
  afficherVille: true,
  locationLabel: "Lyon (69)",
  departmentCode: "69",
  latitude: null,
  longitude: null,
  ...p,
});

const membre = (slug: string): MembrePublic =>
  ({
    slug,
    category: "apporteur",
    firstName: slug,
    organizationName: null,
    jobTitle: "Collaboratrice",
    headline: "Elle met en relation.",
    bioMd: null,
    skills: [],
    languages: [],
    categoryAnswers: null,
    questionnaireVersion: null,
    linkedinUrl: null,
    websiteUrl: null,
    citySlug: null,
    afficherVille: true,
    departmentCode: "69",
    locationLabel: "Lyon (69)",
    latitude: null,
    longitude: null,
    showOnMap: true,
    photoKind: "avatar",
    photoUrl256: null,
    photoUrl1024: null,
    photoAlt: null,
    photoConsentAt: null,
    linkedinConsentAt: null,
    publishedAt: new Date("2026-12-01"),
    updatedAt: new Date("2026-12-02"),
  }) as unknown as MembrePublic;

describe("CARTE-1 · point et liste à la mise en ligne", () => {
  it("(1) publiée sans latitude, département 69 : un point", () => {
    expect(fichesCarteDepuisPoints([point({ slug: "camille" })]).map((f) => f.slug)).toEqual([
      "camille",
    ]);
  });

  it("(1 bis) ville non choisie : le point reste au département, sans « Lyon »", () => {
    const [f] = fichesCarteDepuisPoints([point({ slug: "camille", afficherVille: false })]);
    expect(f?.ville).toBeUndefined();
    expect(JSON.stringify(f)).not.toContain("Lyon");
  });

  it("(2) la ligne « williams » avec un lieu : aucun point", () => {
    expect(fichesCarteDepuisPoints([point({ slug: "williams", category: "direction" })])).toEqual(
      [],
    );
    const h = construireHubEquipe([], [point({ slug: "williams", category: "direction" })]);
    expect(h.fichesCarte).toEqual([]);
    expect("williamsSurCarte" in h).toBe(false);
  });

  it("(3) deux fiches d'une même ville : deux décalages non nuls", () => {
    const d = decalagesCouronne(2);
    expect(d).toHaveLength(2);
    expect(d?.every((c) => c.x !== 0 || c.y !== 0)).toBe(true);
  });

  it("(4) une fiche publiée figure dans la liste de la catégorie collaborateurs", () => {
    const h = construireHubEquipe([membre("camille")], [point({ slug: "camille" })]);
    const s = h.sections.find((x) => x.categorie.id === "apporteur");
    expect(s?.fiches.map((f) => f.slug)).toContain("camille");
  });

  it("(5) une fiche retirée (absente des lectures) n'est ni dans la liste ni sur la carte", () => {
    const h = construireHubEquipe([], []);
    expect(h.sections.flatMap((s) => s.fiches).map((f) => f.slug)).not.toContain("camille");
    expect(h.fichesCarte).toEqual([]);
  });
});
