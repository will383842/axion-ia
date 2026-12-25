/**
 * GAB-10a : métadonnées d'une fiche v2 — titre = H1, méta ≤ 155, og:type=profile, firstName seul,
 * pas d'hreflang `en`. Le vrai `buildProductMetadata` est utilisé.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const { resoudre } = vi.hoisted(() => ({ resoudre: vi.fn() }));
vi.mock("@/lib/equipe/collaborateurs", () => ({
  resoudreFicheEquipe: resoudre,
  lireReperesFiche: vi.fn(async () => null),
}));
vi.mock("@/server/equipe/textes/lecture", () => ({ lireTextesEnVigueur: vi.fn(async () => ({})) }));
vi.mock("next-intl", () => ({
  hasLocale: (locales: readonly string[], l: string) => locales.includes(l),
}));
vi.mock("next-intl/server", () => ({ setRequestLocale: vi.fn() }));
vi.mock("@/i18n/routing", () => ({ routing: { locales: ["fr", "en"], pathnames: {} } }));
vi.mock("@/components/equipe/ProfilCollaborateur", () => ({ ProfilCollaborateur: () => null }));
vi.mock("@/components/equipe/TransparenceIaAuteur", () => ({ TransparenceIaAuteur: () => null }));
vi.mock("@/components/equipe/SectionEquipeWilliams", () => ({
  SectionEquipeWilliams: () => null,
  chargerSectionEquipe: async () => [],
}));
vi.mock("@/components/marketing/JsonLd", () => ({ JsonLd: () => null }));
vi.mock("@/components/marketing/JsonLdGraph", () => ({ JsonLdGraph: () => null }));
vi.mock("@/components/nav/Breadcrumbs", () => ({ Breadcrumbs: () => null }));
vi.mock("@/components/equipe/hub-type/PageHubType", () => ({ PageHubType: () => null }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

import { contientInterditV3, metaBesoinVilleV3 } from "@/lib/equipe/titre-meta-v3";
import { CAMILLE_V2 } from "@/lib/equipe/__fixtures__/camille-v2";
import { generateMetadata } from "../page";

const D = new Date("2026-11-01T10:00:00Z");
const params = (slug: string) => Promise.resolve({ locale: "fr", slug });

function membre(sur: Record<string, unknown> = {}) {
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
    photoUrl256: "/api/equipe/photo/j/256",
    photoUrl1024: "/api/equipe/photo/j/1024",
    photoAlt: null,
    photoConsentAt: D,
    linkedinConsentAt: null,
    publishedAt: D,
    updatedAt: D,
    ...sur,
  };
}

beforeEach(() => vi.clearAllMocks());

async function meta(m = membre()) {
  resoudre.mockResolvedValue({ type: "membre", membre: m });
  return generateMetadata({ params: params(m.slug) });
}

describe("generateMetadata fiche v2", () => {
  it("titre absolu d'un collaborateur : « Prénom, collaboratrice Axion-IA.com à Ville », sans intitulé, ≤ 60", async () => {
    const m = await meta();
    const t = (m.title as { absolute: string }).absolute;
    expect(t).toBe("Camille, votre contact IA à Lyon · Axion-IA.com");
    expect(t).not.toContain(CAMILLE_V2.jobTitle);
    expect(t.length).toBeLessThanOrEqual(60);
  });

  it("méta besoin + ville : 140 à 158, ville, sans interdit", async () => {
    const m = await meta();
    const d = m.description!;
    expect(d).toBe(
      metaBesoinVilleV3({
        slug: "camille",
        nom: "Camille",
        fonction: "",
        ville: "Lyon",
        departement: "69",
      }),
    );
    expect(d).not.toContain(CAMILLE_V2.jobTitle);
    expect(d.length).toBeGreaterThanOrEqual(140);
    expect(d.length).toBeLessThanOrEqual(158);
    expect(d).toMatch(
      /^À Lyon, Camille vous met en relation avec Axion-IA\.com pour la Journée IA, la formation et l'intégration/,
    );
    expect(contientInterditV3(d)).toBe(false);
  });

  it("ville masquée : département seulement, jamais la ville ni « (69) »", async () => {
    const m = await meta(membre({ afficherVille: false }));
    const t = (m.title as { absolute: string }).absolute;
    expect(t).toMatch(/^Camille, votre contact IA dans le Rhône/);
    expect(t).not.toContain("Lyon");
    expect(m.description).toMatch(/^Dans le Rhône, Camille/);
    expect(m.description).not.toContain("Lyon");
    expect(m.description).not.toContain("(69)");
  });

  it("og:type=profile, firstName seul, og:title = titre, pas d'hreflang en", async () => {
    const m = await meta();
    const og = m.openGraph as Record<string, unknown>;
    expect(og.type).toBe("profile");
    expect(og.firstName).toBe("Camille");
    expect(og).not.toHaveProperty("lastName");
    expect(og.title).toBe((m.title as { absolute: string }).absolute);
    expect(m.alternates?.languages).not.toHaveProperty("en");
    expect(m.alternates?.languages).toHaveProperty("x-default");
    expect(m.alternates?.canonical).toBe("/fr/equipe/camille");
  });

  it("image de partage : alt = « Portrait de » + H1 ; image dédiée /api/og/equipe/{slug} (GAB-10b)", async () => {
    const m = await meta();
    const images = (m.openGraph as { images: Array<{ url: string; alt: string }> }).images;
    expect(images[0]!.alt).toBe("Portrait de Camille, collaboratrice Axion-IA.com à Lyon");
    expect(images[0]!.url).toMatch(/\/api\/og\/equipe\/camille$/);
  });

  it("titre : jamais « formation IA » ni « Journée IA » ; méta : Journée IA, formation et intégration", async () => {
    const m = await meta();
    expect((m.title as { absolute: string }).absolute).not.toMatch(/formation IA|Journée IA/i);
    expect(m.description).toMatch(/Journée IA, la formation et l'intégration/);
    const texte = `${(m.title as { absolute: string }).absolute} ${m.description}`;
    expect(texte).not.toMatch(/indépendant|freelance|apporteur d'affaires/i);
  });

  it("photo à jeton valide : l'image de partage porte ?v=<version de la photo>", async () => {
    const J = "1a2b3c4d" + "e".repeat(24);
    const m = await meta(
      membre({
        photoUrl256: `/api/equipe/photo/${J}/256`,
        photoUrl1024: `/api/equipe/photo/${J}/1024`,
      }),
    );
    const images = (m.openGraph as { images: Array<{ url: string }> }).images;
    expect(images[0]!.url).toMatch(/\/api\/og\/equipe\/camille\?v=1a2b3c4d$/);
  });

  it("openGraph COMPLET et twitter.images alignée (Next remplace l'openGraph parent en entier)", async () => {
    const m = await meta();
    const og = m.openGraph as Record<string, unknown> & {
      images: Array<{ url: string; width: number; height: number }>;
    };
    expect(og.type).toBe("profile");
    expect(og.title).toBe((m.title as { absolute: string }).absolute);
    expect(typeof og.description).toBe("string");
    expect(og.url).toMatch(/\/fr\/equipe\/camille$/);
    expect(og.locale).toBe("fr_FR");
    expect(og.siteName).toBe("Axion-IA.com");
    expect(og.images[0]).toMatchObject({ width: 1200, height: 630 });
    const tw = m.twitter as { images: Array<{ url: string }> };
    expect(tw.images[0]!.url).toBe(og.images[0]!.url);
  });

  it("fiche non v2 : page « profile » complète aussi", async () => {
    const m = await meta(
      membre({ category: "developpeur", questionnaireVersion: null, categoryAnswers: null }),
    );
    expect((m.openGraph as Record<string, unknown>).type).toBe("profile");
    expect((m.openGraph as Record<string, unknown>).siteName).toBe("Axion-IA.com");
  });
});
