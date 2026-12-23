/**
 * C3 : `ImageObject` complet du portrait dans le nœud Person v2 (propriétés exactes, aucune licence).
 */
import { describe, expect, it } from "vitest";
import { BRAND } from "@/lib/brand";
import { urlLicenceDesImages } from "@/lib/licence-images";
import { fichePublique } from "@/lib/equipe";
import { CAMILLE_V2 } from "@/lib/equipe/__fixtures__/camille-v2";
import { ficheDepuisMembre, type MembrePublic } from "@/lib/equipe/depuis-membre";
import { buildPersonCollaborateurJsonLd } from "@/lib/seo/collaborateur-jsonld";

const J = "1a2b3c4d" + "e".repeat(24);
const D = new Date("2026-11-01T10:00:00Z");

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
    languages: [],
    categoryAnswers: CAMILLE_V2.categoryAnswers,
    questionnaireVersion: "v2",
    linkedinUrl: null,
    websiteUrl: null,
    citySlug: "lyon",
    afficherVille: true,
    departmentCode: "69",
    locationLabel: "Lyon",
    latitude: null,
    longitude: null,
    showOnMap: true,
    photoKind: "reelle",
    photoUrl256: `/api/equipe/photo/${J}/256`,
    photoUrl1024: `/api/equipe/photo/${J}/1024`,
    photoAlt: null,
    photoConsentAt: D,
    linkedinConsentAt: null,
    publishedAt: D,
    updatedAt: D,
    ...sur,
  };
}

function personne(m: MembrePublic, logoPhoto = false) {
  const { fiche, contenu } = ficheDepuisMembre(m, { logoPhoto });
  const publique = fichePublique(fiche);
  if (!publique) throw new Error("fiche refusée");
  return buildPersonCollaborateurJsonLd(publique, contenu) as Record<string, unknown>;
}

describe("ImageObject du portrait (fiche v2)", () => {
  it("interrupteur éteint : l'adresse d'avant, sans `l2`", () => {
    const image = personne(membre()).image as { url: string; contentUrl: string };
    const adresse = `${BRAND.url}/equipe/photo/camille-collaboratrice-axion-ia-1a2b3c4d-1024.webp`;
    expect([image.url, image.contentUrl]).toEqual([adresse, adresse]);
  });

  it("propriétés exactes (interrupteur allumé)", () => {
    const adresse = `${BRAND.url}/equipe/photo/camille-collaboratrice-axion-ia-1a2b3c4d-l2-1024.webp`;
    expect(personne(membre(), true).image).toEqual({
      "@type": "ImageObject",
      "@id": `${BRAND.url}/fr/equipe/camille#portrait`,
      url: adresse,
      contentUrl: adresse,
      width: 1024,
      height: 1280,
      encodingFormat: "image/webp",
      caption: "Portrait de Camille, collaboratrice Axion-IA.com à Lyon",
      name: "Camille, collaboratrice Axion-IA.com à Lyon",
      creditText: "Axion-IA.com",
      copyrightNotice: "© Axion-IA.com, réutilisation sur demande",
      license: urlLicenceDesImages(),
      acquireLicensePage: `${BRAND.url}/fr/contact`,
      representativeOfPage: true,
      contentLocation: { "@type": "City", name: "Lyon", containedInPlace: expect.any(Object) },
    });
  });

  it("pas de dateCreated : la date de consentement n'est pas celle de la prise de vue", () => {
    expect(personne(membre()).image).not.toHaveProperty("dateCreated");
  });

  it("licence « © Axion-IA.com, réutilisation sur demande », jamais de creator", () => {
    const image = personne(membre()).image as Record<string, unknown>;
    expect(image["license"]).toBe(urlLicenceDesImages());
    expect(String(image["license"])).toContain("#licence-des-images");
    expect(image["acquireLicensePage"]).toBe(`${BRAND.url}/fr/contact`);
    expect(image).not.toHaveProperty("creator");
  });

  it("ville masquée : contentLocation = département, jamais la ville", () => {
    const image = personne(membre({ afficherVille: false })).image as Record<string, unknown>;
    expect(JSON.stringify(image)).not.toContain("Lyon");
    expect(image["contentLocation"]).toEqual({ "@type": "AdministrativeArea", name: "Rhône" });
  });

  it("sans photo publique : pas d'image", () => {
    const person = personne(
      membre({ photoKind: "avatar", photoUrl256: null, photoUrl1024: null, photoConsentAt: null }),
    );
    expect(person).not.toHaveProperty("image");
  });
});
