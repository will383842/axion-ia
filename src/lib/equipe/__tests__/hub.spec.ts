import { describe, expect, it } from "vitest";
import {
  fichesSitemapEquipe,
  fichesCarteDepuisPoints,
  construireHubEquipe,
  membresIndexablesEquipe,
} from "../hub";
import type { MembrePublic } from "../depuis-membre";
import type { PointCarteMembre } from "../collaborateurs";
import { CAMILLE_V2 } from "../__fixtures__/camille-v2";

const membre = (p: Partial<MembrePublic> & { slug: string }): MembrePublic => ({
  category: "developpeur",
  firstName: p.slug.charAt(0).toUpperCase() + p.slug.slice(1),
  organizationName: null,
  jobTitle: "Développeuse",
  headline: "Elle construit des outils pour les TPE.",
  bioMd: null,
  skills: [],
  languages: [],
  categoryAnswers: null,
  questionnaireVersion: null,
  linkedinUrl: null,
  websiteUrl: null,
  citySlug: null,
  afficherVille: true,
  departmentCode: null,
  locationLabel: null,
  latitude: null,
  longitude: null,
  showOnMap: false,
  photoKind: "avatar",
  photoUrl256: null,
  photoUrl1024: null,
  photoAlt: null,
  photoConsentAt: null,
  linkedinConsentAt: null,
  publishedAt: new Date("2026-11-01"),
  updatedAt: new Date("2026-11-02"),
  ...p,
});

const point = (p: Partial<PointCarteMembre> & { slug: string }): PointCarteMembre => ({
  firstName: p.slug.charAt(0).toUpperCase() + p.slug.slice(1),
  category: "developpeur",
  citySlug: null,
  afficherVille: true,
  locationLabel: "Lyon",
  departmentCode: "69",
  latitude: 45.7,
  longitude: 4.8,
  ...p,
});

describe("hub en stub (aucun collaborateur)", () => {
  it("Williams seul, en tête de Direction, sans point", () => {
    const h = construireHubEquipe([], []);
    expect(h.sections.map((s) => s.categorie.id)).toEqual(["direction"]);
    expect(h.sections[0]?.fiches.map((f) => f.slug)).toEqual(["williams"]);
    expect(h.fichesCarte).toEqual([]);
    expect(h.indexables.map((i) => i.slug)).toEqual(["williams"]);
  });
});

describe("hub avec collaborateurs", () => {
  it("Williams d'abord dans Direction ; catégorie vide absente ; prénom seul", () => {
    const h = construireHubEquipe(
      [
        membre({ slug: "camille" }),
        membre({ slug: "lea", category: "direction" }),
        membre({ slug: "noe", category: "apporteur" }),
      ],
      [],
    );
    expect(h.sections.map((s) => s.categorie.id)).toEqual([
      "direction",
      "developpeur",
      "apporteur",
    ]);
    expect(h.sections[0]?.fiches.map((f) => f.slug)).toEqual(["williams", "lea"]);
    expect(h.total).toBe(4);
  });

  it("une fiche pauvre est visible sur le hub ET dans le JSON-LD (jamais cachée)", () => {
    const h = construireHubEquipe([membre({ slug: "camille" })], []);
    expect(h.sections.flatMap((s) => s.fiches).map((f) => f.slug)).toContain("camille");
    expect(h.indexables.map((i) => i.slug)).toEqual(["williams", "camille"]);
  });
});

describe("points de carte", () => {
  it("sans lieu : écarté ; avec département : placé dans la couleur de sa catégorie", () => {
    const f = fichesCarteDepuisPoints([
      point({ slug: "camille" }),
      point({ slug: "paul", departmentCode: null, locationLabel: null }),
      point({
        slug: "ines",
        category: "specialiste_ia",
        departmentCode: "31",
        locationLabel: "Toulouse",
      }),
    ]);
    expect(f.map((x) => x.slug)).toEqual(["camille", "ines"]);
    expect(f.map((x) => x.categorie)).toEqual(["developpeur", "specialiste-ia"]);
    expect(f.every((x) => x.afficherSurCarte)).toBe(true);
  });

  it("la ligne « williams » ne donne jamais de point", () => {
    expect(
      fichesCarteDepuisPoints([
        point({ slug: "williams", category: "direction", firstName: "Intrus" }),
      ]),
    ).toEqual([]);
  });
});

describe("sitemap", () => {
  it("toutes les fiches publiées entrent (pauvres ou semblables comprises) ; jamais questionnaire ni retrait", () => {
    const riche = membre({
      slug: "riche",
      photoKind: "reelle",
      photoConsentAt: new Date("2026-10-01"),
      photoUrl256: "https://x/256.avif",
      photoUrl1024: "https://x/1024.avif",
      bioMd: "x".repeat(320),
      skills: ["a", "b", "c"],
      websiteUrl: "https://exemple.fr",
    });
    const pauvre = membre({ slug: "pauvre" });
    const slugRefuse = membre({ ...riche, slug: "Slug Invalide" });
    const reserves = [
      membre({ slug: "questionnaire", photoKind: "reelle" }),
      membre({ slug: "retrait" }),
    ];
    const s = fichesSitemapEquipe([riche, pauvre, slugRefuse, ...reserves]);
    expect(s.map((x) => x.slug)).toEqual(["riche", "pauvre"]);
    // C3 : le filtre est partagé ; `fichesSitemapEquipe` n'en est que la projection.
    const m = membresIndexablesEquipe([riche, pauvre, slugRefuse, ...reserves]);
    expect(m.map((x) => x.slug)).toEqual(["riche", "pauvre"]);
    expect(s).toEqual(m.map((x) => ({ slug: x.slug, lastModified: x.updatedAt })));
  });
});

describe("[DUP-1b] plan du site et similarité", () => {
  const riche = {
    photoKind: "reelle",
    photoConsentAt: new Date("2026-10-01"),
    photoUrl256: "https://x/256.avif",
    photoUrl1024: "https://x/1024.avif",
    bioMd: "x".repeat(320),
    skills: ["a", "b", "c"],
    websiteUrl: "https://exemple.fr",
  };
  it("une fiche au-dessus du seuil de ressemblance reste dans le plan du site (doublons tolérés)", () => {
    const proche = membre({ ...riche, slug: "proche", similariteMax: 0.31 });
    const loin = membre({ ...riche, slug: "loin", similariteMax: 0.29 });
    expect(fichesSitemapEquipe([proche, loin]).map((x) => x.slug)).toEqual(["proche", "loin"]);
  });

  it("1 seul élément propre et 60 % de ressemblance : dans le plan du site, le plan des images et llms.txt", () => {
    const pauvreEtSemblable = membre({
      slug: "semblable",
      photoKind: "reelle",
      photoConsentAt: new Date("2026-10-01"),
      photoUrl256: "https://x/256.avif",
      photoUrl1024: "https://x/1024.avif",
      skills: ["a", "b", "c"],
      similariteMax: 0.6,
    });
    // Plan du site, plan des images (images-equipe) et llms.txt (_llms/collaborateurs) lisent TOUS ce filtre unique.
    expect(membresIndexablesEquipe([pauvreEtSemblable]).map((x) => x.slug)).toEqual(["semblable"]);
    expect(fichesSitemapEquipe([pauvreEtSemblable]).map((x) => x.slug)).toEqual(["semblable"]);
  });
});

describe("collaborateur : l'intitulé libre ne sort jamais sur le hub ni sur la carte", () => {
  const apporteuse = membre({
    slug: "camille",
    category: "apporteur",
    jobTitle: "Apporteuse d'affaires IA",
    questionnaireVersion: "v2",
    citySlug: "lyon",
    locationLabel: "Lyon",
    departmentCode: "69",
    showOnMap: true,
    categoryAnswers: {
      ...CAMILLE_V2.categoryAnswers,
      categorie: { ...CAMILLE_V2.categoryAnswers.categorie, intitule: "Apporteuse d'affaires IA" },
    } as unknown as MembrePublic["categoryAnswers"],
  });

  it("hub et carte de France : libelleRole, jamais « apporteuse »", () => {
    const h = construireHubEquipe(
      [apporteuse],
      [point({ slug: "camille", category: "apporteur" })],
    );
    const fiches = [...h.sections.flatMap((x) => x.fiches), ...h.fichesCarte];
    expect(fiches.some((f) => f.slug === "camille")).toBe(true);
    expect(fiches.map((f) => f.ligneCarte ?? "").join("|")).not.toMatch(/apporteu/i);
    const carte = fichesCarteDepuisPoints(
      [point({ slug: "camille", category: "apporteur" })],
      [apporteuse],
    );
    expect(carte.map((f) => f.ligneCarte ?? "").join("|")).not.toMatch(/apporteu/i);
  });
});
