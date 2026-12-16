/**
 * GAB-10a : nœud Person et ProfilePage d'une fiche v2 (propriétés exactes, 7 propriétés interdites).
 */
import { describe, expect, it } from "vitest";
import { SECTEURS_CHOIX_V2 } from "@/lib/equipe/donnees/questionnaires";
import { BRAND } from "@/lib/brand";
import { fichePublique } from "@/lib/equipe";
import { CAMILLE_V2 } from "@/lib/equipe/__fixtures__/camille-v2";
import { ficheDepuisMembre, type MembrePublic } from "@/lib/equipe/depuis-membre";
import {
  buildPersonCollaborateurJsonLd,
  buildProfilePageCollaborateurJsonLd,
} from "@/lib/seo/collaborateur-jsonld";

const D = new Date("2026-11-01T10:00:00Z");
const P = new Date("2026-10-20T08:00:00Z");

function membre(sur: Partial<MembrePublic> = {}): MembrePublic {
  return {
    slug: "camille",
    category: "apporteur",
    firstName: "Camille",
    organizationName: null,
    jobTitle: CAMILLE_V2.jobTitle,
    headline: null,
    bioMd: CAMILLE_V2.bioMd,
    skills: [],
    languages: ["Anglais"],
    categoryAnswers: CAMILLE_V2.categoryAnswers,
    questionnaireVersion: "v2",
    linkedinUrl: "https://www.linkedin.com/in/camille",
    websiteUrl: "https://exemple.invalid",
    citySlug: "lyon",
    afficherVille: true,
    departmentCode: "69",
    locationLabel: "Lyon",
    latitude: null,
    longitude: null,
    showOnMap: true,
    photoKind: "avatar",
    photoUrl256: null,
    photoUrl1024: null,
    photoAlt: null,
    photoConsentAt: null,
    linkedinConsentAt: D,
    publishedAt: P,
    updatedAt: D,
    ...sur,
  };
}

function noeuds(m: MembrePublic) {
  const { fiche, contenu } = ficheDepuisMembre(m);
  const publique = fichePublique(fiche);
  if (!publique) throw new Error("fiche refusée");
  return {
    publique,
    contenu,
    person: buildPersonCollaborateurJsonLd(publique, contenu) as Record<string, unknown>,
    page: buildProfilePageCollaborateurJsonLd(publique, contenu) as Record<string, unknown>,
  };
}

const INTERDITES = [
  "sameAs",
  "worksFor",
  "employee",
  "disambiguatingDescription",
  "PostalAddress",
  "email",
  "telephone",
  "address",
];

describe("Person v2", () => {
  it("propriétés exactes : prénom seul, affiliation, ville + région", () => {
    const { person, contenu } = noeuds(membre());
    expect(person.name).toBe("Camille");
    expect(person.givenName).toBe("Camille");
    expect(person).not.toHaveProperty("familyName");
    expect(person.jobTitle).toBe("Collaboratrice d'Axion-IA.com");
    expect(person.description).toBe(noeuds(membre()).publique.reponseQui);
    expect(person.affiliation).toEqual({ "@id": `${BRAND.url}/#organization` });
    // L'indépendant fait partie de l'équipe sans être employé : memberOf oui, worksFor/employee jamais (ADR A11).
    expect(person.memberOf).toMatchObject({
      "@type": "OrganizationRole",
      memberOf: { "@id": `${BRAND.url}/#organization` },
      roleName: "Collaboratrice d'Axion-IA.com",
    });
    expect(JSON.stringify(person)).not.toMatch(/worksFor|"employee"/);
    expect(person.workLocation).toEqual({
      "@type": "City",
      name: "Lyon",
      containedInPlace: {
        "@type": "AdministrativeArea",
        name: "Rhône",
        containedInPlace: { "@type": "AdministrativeArea", name: "Auvergne-Rhône-Alpes" },
      },
    });
    expect(person.knowsAbout).toEqual([
      "IA en entreprise",
      "formation à l'IA",
      "automatisation",
      ...contenu.v2!.secteurs.map((s) => s.nom),
    ]);
  });

  it("jobTitle : « .com » présent, sans « réseau », aux trois accords", () => {
    expect(noeuds(membre()).person.jobTitle).toContain(".com");
    expect(noeuds(membre()).person.jobTitle).not.toContain("réseau");
    const hom = membre({
      categoryAnswers: { commun: { presenteeComme: "collaborateur" }, categorie: {} },
    });
    expect(noeuds(hom).person.jobTitle).toBe("Collaborateur d'Axion-IA.com");
    const n = membre({ categoryAnswers: { commun: {}, categorie: {} } });
    expect(noeuds(n).person.jobTitle).toBe("Collaboratrice ou collaborateur d'Axion-IA.com");
  });

  it("knowsLanguage égal aux langues affichées", () => {
    const { person, contenu } = noeuds(
      membre({ categoryAnswers: { commun: { presenteeComme: "collaboratrice" }, categorie: {} } }),
    );
    expect(person.knowsLanguage).toEqual(contenu.v2!.langues);
    expect(person.knowsLanguage).toEqual(["Anglais"]);
  });

  it("ville masquée : département seul, aucun nom de ville", () => {
    const { person } = noeuds(membre({ afficherVille: false }));
    expect(person.workLocation).toEqual({ "@type": "AdministrativeArea", name: "Rhône" });
    // Lyon reste une GRANDE ville de la région (donnée publique), jamais la ville de la personne.
    expect(person.description).not.toContain("Lyon");
  });

  it("région inconnue : pas de containedInPlace", () => {
    const { person } = noeuds(membre({ departmentCode: "00" }));
    expect(person.workLocation).toEqual({ "@type": "City", name: "Lyon" });
  });

  it("image : @id #portrait quand la photo est publique", () => {
    const m = membre({
      photoKind: "reelle",
      photoUrl256: "/api/equipe/photo/j/256",
      photoUrl1024: "/api/equipe/photo/j/1024",
      photoConsentAt: D,
    });
    const { person } = noeuds(m);
    expect((person.image as Record<string, unknown>)["@id"]).toBe(
      `${BRAND.url}/fr/equipe/camille#portrait`,
    );
  });

  it("aucune des propriétés interdites", () => {
    const { person } = noeuds(membre());
    const json = JSON.stringify(person);
    for (const mot of INTERDITES) expect(json).not.toContain(mot);
  });
});

describe("Person v2 : zone servie (lot 11)", () => {
  it("ville affichée : ville, département, région, puis France ; jamais de LocalBusiness", () => {
    const { person } = noeuds(membre());
    expect(person.areaServed).toEqual([
      { "@type": "City", name: "Lyon" },
      { "@type": "AdministrativeArea", name: "Rhône" },
      { "@type": "AdministrativeArea", name: "Auvergne-Rhône-Alpes" },
      { "@type": "City", name: "Saint-Étienne" },
      { "@type": "City", name: "Villeurbanne" },
      { "@type": "City", name: "Clermont-Ferrand" },
      { "@type": "City", name: "Annecy" },
      { "@type": "City", name: "Vénissieux" },
      { "@type": "City", name: "Valence" },
      { "@type": "City", name: "Chambéry" },
      { "@type": "Country", name: "France" },
    ]);
    expect(JSON.stringify(person)).not.toContain("LocalBusiness");
  });

  it("Paris (75) : la ville et le département portent le même nom, une seule entrée « Paris »", () => {
    const { person } = noeuds(
      membre({ citySlug: "paris", departmentCode: "75", locationLabel: "Paris" }),
    );
    expect(person.areaServed).toEqual([
      { "@type": "City", name: "Paris" },
      { "@type": "AdministrativeArea", name: "Île-de-France" },
      { "@type": "City", name: "Saint-Denis" },
      { "@type": "City", name: "Boulogne-Billancourt" },
      { "@type": "City", name: "Montreuil" },
      { "@type": "City", name: "Argenteuil" },
      { "@type": "City", name: "Nanterre" },
      { "@type": "City", name: "Vitry-sur-Seine" },
      { "@type": "City", name: "Asnières-sur-Seine" },
      { "@type": "Country", name: "France" },
    ]);
  });

  it("ville masquée : région et grandes villes, mais pas la ville personnelle en tête", () => {
    const { person } = noeuds(membre({ afficherVille: false }));
    expect(person.areaServed).toEqual([
      { "@type": "AdministrativeArea", name: "Rhône" },
      { "@type": "AdministrativeArea", name: "Auvergne-Rhône-Alpes" },
      { "@type": "City", name: "Lyon" },
      { "@type": "City", name: "Saint-Étienne" },
      { "@type": "City", name: "Villeurbanne" },
      { "@type": "City", name: "Clermont-Ferrand" },
      { "@type": "City", name: "Annecy" },
      { "@type": "City", name: "Vénissieux" },
      { "@type": "City", name: "Valence" },
      { "@type": "City", name: "Chambéry" },
      { "@type": "Country", name: "France" },
    ]);
    const noms = (person.areaServed as Array<{ name: string }>).map((z) => z.name);
    expect(new Set(noms).size).toBe(noms.length);
  });
});

describe("ProfilePage v2", () => {
  it("dateCreated = publishedAt ; absente si null", () => {
    expect(noeuds(membre()).page.dateCreated).toBe(P.toISOString());
    expect(noeuds(membre({ publishedAt: null })).page).not.toHaveProperty("dateCreated");
  });

  it("mainEntity = la personne, dateModified, speakable", () => {
    const { page } = noeuds(membre());
    expect(page["@type"]).toBe("ProfilePage");
    expect(page.mainEntity).toEqual({ "@id": `${BRAND.url}/fr/equipe/camille#person` });
    expect(page.dateModified).toBe(D.toISOString());
    expect(page).toHaveProperty("speakable");
  });

  it("knowsAbout contient tous les secteurs, au-delà des 5 détaillés", () => {
    const base = membre();
    const brutes = (base.categoryAnswers as { categorie: Record<string, string> }).categorie;
    const m = membre({
      categoryAnswers: {
        categorie: {
          ...brutes,
          secteurs_choix: SECTEURS_CHOIX_V2.filter((s) => s !== "Autre").join(" ; "),
        },
      },
    });
    const { person } = noeuds(m);
    const savoir = person.knowsAbout as string[];
    for (const s of SECTEURS_CHOIX_V2.filter((x) => x !== "Autre")) expect(savoir).toContain(s);
  });
});
