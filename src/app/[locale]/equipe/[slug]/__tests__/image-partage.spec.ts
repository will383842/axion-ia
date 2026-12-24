import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

const membre = vi.hoisted(() => ({
  findFirst: vi.fn(async (_q?: unknown): Promise<unknown> => null),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamMember: { findFirst: membre.findFirst },
    // Lecture de la date de contresignature et des textes en vigueur : une lecture en échec remonte désormais.
    apporteurReseau: { findUnique: vi.fn(async () => null) },
    teamMemberTexte: { findMany: vi.fn(async () => []) },
    authorProfile: {
      findUnique: vi.fn(async ({ where }: { where: { slug: string } }) => ({
        slug: where.slug,
        isActive: true,
        displayName: "Manon",
        jobTitle: "Rédactrice",
        personaDisclaimer: null,
      })),
    },
  },
}));

vi.mock("next-intl", () => ({
  hasLocale: (locales: readonly string[], l: string) => locales.includes(l),
}));
vi.mock("next-intl/server", () => ({ setRequestLocale: () => undefined }));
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
vi.mock("@/i18n/routing", () => ({
  routing: { locales: ["fr", "en"], pathnames: {} },
}));

// Refonte 2027 : la clé « equipe-williams » reste éteinte ; la route ne charge pas l'aperçu admin (auth) ici.
vi.mock("@/lib/refonte/choix", () => ({
  pageNouvelle: async () => false,
  avecApercu: (_: string, meta: unknown) => meta,
}));

import { generateMetadata } from "../page";

const params = (slug: string) => ({ params: Promise.resolve({ locale: "fr", slug }) });
const urlsOg = (m: Awaited<ReturnType<typeof generateMetadata>>) =>
  JSON.stringify(m.openGraph?.images ?? []);

describe("image de partage des fiches équipe", () => {
  it("le portrait ne s'applique qu'au slug williams", async () => {
    const m = await generateMetadata(params("williams"));
    expect(urlsOg(m)).toContain("/api/og/equipe-williams");
    expect(JSON.stringify(m.twitter?.images ?? [])).toContain("/api/og/equipe-williams");
  });

  it("manon garde l'image de partage générique", async () => {
    const m = await generateMetadata(params("manon"));
    expect(urlsOg(m)).not.toContain("equipe-williams");
    expect(urlsOg(m)).toContain("/api/og");
  });

  it("la fiche d'un collaborateur v2 pointe vers /api/og/equipe/{slug} (1200 × 630)", async () => {
    const J = "1a2b3c4d" + "e".repeat(24);
    membre.findFirst.mockResolvedValue({
      slug: "camille-lyon",
      category: "apporteur",
      firstName: "Camille",
      organizationName: null,
      jobTitle: "Collaboratrice",
      headline: null,
      bioMd: "",
      skills: [],
      languages: [],
      categoryAnswers: { commun: { presenteeComme: "collaboratrice" } },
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
      photoConsentAt: new Date(),
      linkedinConsentAt: null,
      publishedAt: new Date(),
      updatedAt: new Date(),
      apporteurReseauId: "app-1",
      photoValideeAt: new Date(),
    });
    try {
      const m = await generateMetadata(params("camille-lyon"));
      expect(urlsOg(m)).toContain("/api/og/equipe/camille-lyon");
      expect(urlsOg(m)).not.toContain("equipe-williams");
      expect(JSON.stringify(m.twitter?.images ?? [])).toContain("/api/og/equipe/camille-lyon");
      expect(urlsOg(m)).toContain('"width":1200');
      expect(urlsOg(m)).toContain('"height":630');
    } finally {
      membre.findFirst.mockResolvedValue(null);
    }
  });

  it("aucun fichier opengraph-image dans le segment [slug] (il s'appliquerait à tous les slugs)", () => {
    const segment = join(process.cwd(), "src/app/[locale]/equipe/[slug]");
    expect(existsSync(join(segment, "opengraph-image.tsx"))).toBe(false);
  });

  it("le fil d'Ariane vise une route existante : /equipe (page + routing)", async () => {
    const source = readFileSync(join(process.cwd(), "src/i18n/routing.ts"), "utf8");
    expect(source).toMatch(/"\/equipe": \{ fr: "\/equipe"/);
    expect(existsSync(join(process.cwd(), "src/app/[locale]/equipe/page.tsx"))).toBe(true);
  });
});
