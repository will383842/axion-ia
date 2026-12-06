/**
 * Toute page de personne, de toute catégorie (présentes ET futures), émet `ProfilePage`
 * (mainEntity = la personne) et figure au plan du site quand elle est indexable. La liste des
 * catégories est celle du code (`CATEGORIES_IDS`), jamais une liste écrite ici.
 */
import { describe, expect, it } from "vitest";
import { CATEGORIES_IDS, estIndexable, fichePublique, ficheDepuisWilliams } from "@/lib/equipe";
import { evaluerIndexabilite } from "@/lib/equipe/donnees/indexabilite";
import { ficheDepuisMembre, type MembrePublic } from "@/lib/equipe/depuis-membre";
import { fichesSitemapEquipe } from "@/lib/equipe/hub";
import {
  buildGrapheCollaborateur,
  buildProfilePageAuteurJsonLd,
  idPersonne,
} from "@/lib/seo/collaborateur-jsonld";
import { idNoeudPlumeIa } from "@/lib/seo/plume-ia";
import { BRAND } from "@/lib/brand";

const D = new Date("2026-11-01T10:00:00Z");

function membre(category: string): MembrePublic {
  return {
    slug: `personne-${category}`,
    category,
    firstName: "Alex",
    organizationName: null,
    jobTitle: "Spécialiste de terrain",
    headline: "Alex accompagne des dirigeants de TPE dans leurs premiers usages de l'IA.",
    bioMd: "x".repeat(320),
    skills: ["Python", "Automatisation", "Formation"],
    languages: ["Anglais"],
    categoryAnswers: null,
    questionnaireVersion: null,
    linkedinUrl: null,
    websiteUrl: "https://exemple.invalid",
    citySlug: null,
    afficherVille: true,
    departmentCode: "69",
    locationLabel: "Lyon",
    latitude: null,
    longitude: null,
    showOnMap: true,
    photoKind: "reelle",
    photoUrl256: "/api/equipe/photo/j/256",
    photoUrl1024: "/api/equipe/photo/j/1024",
    photoAlt: null,
    photoConsentAt: D,
    linkedinConsentAt: null,
    publishedAt: D,
    updatedAt: D,
  };
}

describe("ProfilePage pour chaque catégorie", () => {
  it("la liste des catégories n'est pas vide", () => {
    expect(CATEGORIES_IDS.length).toBeGreaterThan(0);
  });

  for (const categorie of CATEGORIES_IDS) {
    it(`${categorie} : le graphe porte un ProfilePage dont mainEntity est la personne`, () => {
      const m = membre(categorie);
      const { fiche, contenu } = ficheDepuisMembre(m);
      const publique = fichePublique(fiche);
      expect(publique, "fiche refusée par les règles publiques").not.toBeNull();
      const graphe = buildGrapheCollaborateur(publique!, contenu, {
        indexable: evaluerIndexabilite(m).indexable,
      });
      const page = graphe.find((n) => n["@type"] === "ProfilePage");
      expect(page, `aucun ProfilePage pour « ${categorie} »`).toBeDefined();
      expect(page!.mainEntity).toEqual({ "@id": idPersonne(m.slug) });
      expect(graphe.some((n) => n["@type"] === "Person" && n["@id"] === idPersonne(m.slug))).toBe(
        true,
      );
    });

    it(`${categorie} : indexable, la fiche figure au plan du site`, () => {
      const m = membre(categorie);
      expect(evaluerIndexabilite(m).indexable).toBe(true);
      expect(fichesSitemapEquipe([m]).map((f) => f.slug)).toEqual([m.slug]);
    });
  }

  it("le dirigeant principal (Williams) émet aussi un ProfilePage", () => {
    const { fiche, contenu } = ficheDepuisWilliams();
    const publique = fichePublique(fiche)!;
    const graphe = buildGrapheCollaborateur(publique, contenu, { indexable: estIndexable(fiche) });
    expect(graphe.some((n) => n["@type"] === "ProfilePage")).toBe(true);
  });

  it("la page de la plume IA (base « auteur ») émet un ProfilePage vers son nœud", () => {
    const page = buildProfilePageAuteurJsonLd({
      slug: "manon",
      displayName: "Manon",
      updatedAt: D,
    });
    expect(page["@type"]).toBe("ProfilePage");
    expect(page.url).toBe(`${BRAND.url}/fr/equipe/manon`);
    expect(page.mainEntity).toEqual({ "@id": idNoeudPlumeIa(BRAND.url) });
  });
});
