/**
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const base = vi.hoisted(() => ({ findMany: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { teamMember: { findMany: base.findMany } } }));

import { SITE_URL } from "@/lib/seo";
import { GET } from "../route";

const J = "1a2b3c4d" + "e".repeat(24);
const MAJ = new Date("2026-12-01T10:00:00Z");

// Fiche v2 indexable : vraie photo + au moins trois éléments propres (présentation, compétences, lien public).
const indexable = {
  slug: "camille-lyon",
  category: "apporteur",
  firstName: "Camille",
  organizationName: null,
  jobTitle: "Collaboratrice",
  headline: "Elle fait connaître Axion-IA.com aux dirigeants du Rhône.",
  bioMd: "x".repeat(320),
  skills: ["a", "b", "c"],
  languages: [],
  categoryAnswers: { commun: { presenteeComme: "collaboratrice" } },
  questionnaireVersion: "v2",
  linkedinUrl: null,
  websiteUrl: "https://exemple.fr",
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
  photoConsentAt: new Date("2026-10-01"),
  linkedinConsentAt: null,
  publishedAt: new Date("2026-10-02"),
  updatedAt: MAJ,
  apporteurReseauId: "app-1",
  photoValideeAt: new Date("2026-10-02"),
};
// Visible mais non indexable : aucun élément propre.
const nonIndexable = {
  ...indexable,
  slug: "paul-nantes",
  firstName: "Paul",
  bioMd: "court",
  skills: [],
  websiteUrl: null,
};

beforeEach(() => {
  base.findMany.mockReset();
  delete process.env["DATABASE_URL"];
});

describe("GET /sitemaps/images-equipe.xml", () => {
  it("1 fiche indexable : l'URL de la page et son <image:loc> exact (adresse 1024 WebP)", async () => {
    base.findMany.mockResolvedValue([indexable]);
    const r = await GET();
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toContain("xml");
    expect(r.headers.get("cache-control")).toBe(
      "public, max-age=3600, stale-while-revalidate=86400",
    );
    const xml = await r.text();
    expect(xml).toContain('xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"');
    expect(xml).toContain(`<loc>${SITE_URL}/fr/equipe/camille-lyon</loc>`);
    expect(xml).toContain("<lastmod>2026-12-01T10:00:00.000Z</lastmod>");
    expect(xml).toContain(
      `<image:loc>${SITE_URL}/equipe/photo/camille-lyon-collaboratrice-axion-ia-1a2b3c4d-1024.webp</image:loc>`,
    );
    expect(xml).toContain(`<image:loc>${SITE_URL}/equipe/photo/`);
  });

  it("aucune balise title, caption ni license (dépréciées)", async () => {
    base.findMany.mockResolvedValue([indexable]);
    const xml = await (await GET()).text();
    expect(xml).not.toMatch(/<image:(title|caption|license|geo_location)/);
  });

  it("une fiche non indexable est absente", async () => {
    base.findMany.mockResolvedValue([indexable, nonIndexable]);
    const xml = await (await GET()).text();
    expect(xml).toContain("camille-lyon");
    expect(xml).not.toContain("paul-nantes");
  });

  it("une fiche indexable sans photo validée n'a pas d'entrée", async () => {
    base.findMany.mockResolvedValue([{ ...indexable, photoValideeAt: null }]);
    expect((await GET()).status).toBe(404);
  });

  it("0 fiche : 404", async () => {
    base.findMany.mockResolvedValue([]);
    expect((await GET()).status).toBe(404);
    base.findMany.mockResolvedValue([nonIndexable]);
    expect((await GET()).status).toBe(404);
  });

  it("base du build (stub) : 404 sans appeler la base", async () => {
    process.env["DATABASE_URL"] = "postgresql://stub:stub@stub.invalid:5432/stub";
    expect((await GET()).status).toBe(404);
    expect(base.findMany).not.toHaveBeenCalled();
  });
});
