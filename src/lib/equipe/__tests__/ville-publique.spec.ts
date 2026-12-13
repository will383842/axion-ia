import { describe, expect, it } from "vitest";
import { buildGrapheCollaborateur } from "@/lib/seo/collaborateur-jsonld";
import { evaluerIndexabilite } from "../donnees/indexabilite";
import { fichePublique } from "../regles";
import { ficheDepuisMembre, villePublique, type MembrePublic } from "../depuis-membre";
import { fichesCarteDepuisPoints } from "../hub";
import type { PointCarteMembre } from "../collaborateurs";

const D = new Date("2026-11-01T10:00:00Z");

function membre(sur: Partial<MembrePublic> = {}): MembrePublic {
  return {
    slug: "camille",
    category: "apporteur",
    firstName: "Camille",
    organizationName: null,
    jobTitle: "Collaboratrice indépendante du réseau",
    headline: "Camille aide les TPE et PME à démarrer avec l'IA, sur leurs propres dossiers.",
    bioMd: null,
    skills: [],
    languages: [],
    categoryAnswers: null,
    questionnaireVersion: null,
    linkedinUrl: null,
    websiteUrl: null,
    citySlug: null,
    afficherVille: false,
    departmentCode: "69",
    locationLabel: "Lyon (69)",
    latitude: 45.76,
    longitude: 4.84,
    showOnMap: true,
    photoKind: "avatar",
    photoUrl256: null,
    photoUrl1024: null,
    photoAlt: null,
    photoConsentAt: null,
    linkedinConsentAt: null,
    publishedAt: D,
    updatedAt: D,
    ...sur,
  };
}

function graphe(m: MembrePublic) {
  const { fiche, contenu } = ficheDepuisMembre(m);
  const publique = fichePublique(fiche)!;
  const g = buildGrapheCollaborateur(publique, contenu, {
    indexable: evaluerIndexabilite(m).indexable,
  });
  return { fiche, contenu, g };
}

const point = (p: Partial<PointCarteMembre>): PointCarteMembre => ({
  slug: "camille",
  firstName: "Camille",
  category: "apporteur",
  citySlug: null,
  afficherVille: false,
  locationLabel: "Lyon (69)",
  departmentCode: "69",
  latitude: 45.7,
  longitude: 4.8,
  ...p,
});

describe("LIEU-1 : la ville n'apparaît que si la personne l'a choisie", () => {
  it("(1) apporteur sans choix : pas de ville, département lu, aucun « Lyon »", () => {
    const { fiche, contenu, g } = graphe(membre());
    expect(fiche.ville).toBeUndefined();
    expect(fiche.departement).toBe("69");
    expect(JSON.stringify({ contenu, g })).not.toContain("Lyon");
  });

  it("(2) apporteur avec choix et ville reconnue : « Lyon » sans l'étiquette brute « Lyon (69) » (le département s'écrit en toutes lettres)", () => {
    const { fiche } = ficheDepuisMembre(membre({ afficherVille: true, citySlug: "lyon" }));
    expect(fiche.ville).toBe("Lyon");
    expect(
      JSON.stringify(ficheDepuisMembre(membre({ afficherVille: true, citySlug: "lyon" }))),
    ).not.toContain("Lyon (69)");
  });

  it("(3) partenaire sans choix : ville gardée, sans parenthèse", () => {
    const { fiche } = ficheDepuisMembre(
      membre({ category: "partenaire", locationLabel: "Lyon (69)" }),
    );
    expect(fiche.ville).toBe("Lyon");
  });

  it("(4) la carte suit la même règle", () => {
    const [masquee] = fichesCarteDepuisPoints([point({})]);
    expect(masquee?.ville).toBeUndefined();
    expect(masquee?.departement).toBe("69");
    const [choisie] = fichesCarteDepuisPoints([point({ afficherVille: true, citySlug: "lyon" })]);
    expect(choisie?.ville).toBe("Lyon");
  });

  it("(5) le graphe d'une fiche sans ville affichée ne contient pas « Lyon »", () => {
    expect(JSON.stringify(graphe(membre()).g)).not.toContain("Lyon");
  });

  it("(6) apporteur avec choix mais sans ville reconnue : département seul", () => {
    const m = membre({ afficherVille: true, citySlug: null, locationLabel: "Rhône (69)" });
    expect(villePublique(m)).toBeNull();
    const { fiche } = ficheDepuisMembre(m);
    expect(fiche.ville).toBeUndefined();
    expect(fiche.departement).toBe("69");
  });

  it("(7) apporteur avec ville reconnue mais sans choix : ville masquée partout", () => {
    const m = membre({ afficherVille: false, citySlug: "lyon" });
    expect(villePublique(m)).toBeNull();
    const { fiche, contenu, g } = graphe(m);
    expect(fiche.ville).toBeUndefined();
    expect(fiche.departement).toBe("69");
    expect(JSON.stringify({ contenu, g })).not.toContain("Lyon");
    const [carte] = fichesCarteDepuisPoints([point({ afficherVille: false, citySlug: "lyon" })]);
    expect(carte?.ville).toBeUndefined();
    expect(carte?.departement).toBe("69");
  });
});

describe("commune absente de City (CommuneGeo, citySlug null)", () => {
  it("apporteur qui a choisi d'afficher sa ville : la ville s'affiche", () => {
    const m = membre({
      afficherVille: true,
      citySlug: null,
      locationLabel: "Le Pin (44)",
      departmentCode: "44",
    });
    expect(villePublique(m)).toBe("Le Pin");
  });
  it("même commune, ville masquée : rien", () => {
    const m = membre({
      afficherVille: false,
      citySlug: null,
      locationLabel: "Le Pin (44)",
      departmentCode: "44",
    });
    expect(villePublique(m)).toBeNull();
  });
});
