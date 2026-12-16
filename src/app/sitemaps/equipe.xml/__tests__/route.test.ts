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

function fiche(
  slug: string,
  prenom: string,
  presentee: string | null,
  maj: string,
  ville = "Lyon",
) {
  return {
    slug,
    category: "apporteur",
    firstName: prenom,
    organizationName: null,
    jobTitle: "Collaboratrice",
    headline: `Il ou elle fait connaître Axion-IA.com aux dirigeants de ${ville}.`,
    bioMd: "x".repeat(320),
    skills: ["a", "b", "c"],
    languages: [],
    categoryAnswers: presentee ? { commun: { presenteeComme: presentee } } : {},
    questionnaireVersion: "v2",
    linkedinUrl: null,
    websiteUrl: "https://exemple.fr",
    citySlug: "lyon",
    afficherVille: true,
    departmentCode: "69",
    locationLabel: ville,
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
    updatedAt: new Date(maj),
    apporteurReseauId: "app-1",
    photoValideeAt: new Date("2026-10-02"),
  };
}

const PROFILS = [
  fiche("camille-lyon", "Camille", "collaboratrice", "2026-12-01T10:00:00Z"),
  fiche("thomas-paris", "Thomas", "collaborateur", "2026-11-20T08:30:00Z", "Paris"),
  fiche("alex-nantes", "Alex", null, "2026-12-10T09:00:00Z", "Nantes"),
  fiche(
    "maria-de-la-cruz-y-fernandez-ouagadougou",
    "Maria-de-la-Concepción-Alexandra",
    "collaboratrice",
    "2026-12-12T07:00:00Z",
    "Saint-Rémy-lès-Chevreuse-en-Yvelines",
  ),
];

beforeEach(() => {
  base.findMany.mockReset();
  delete process.env["DATABASE_URL"];
});

describe("GET /sitemaps/equipe.xml", () => {
  it("en-têtes XML, cache de plan, Williams toujours présent", async () => {
    base.findMany.mockResolvedValue([]);
    const r = await GET();
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toContain("xml");
    expect(r.headers.get("cache-control")).toBe(
      "public, max-age=3600, stale-while-revalidate=86400",
    );
    const xml = await r.text();
    expect(xml).toContain(`<loc>${SITE_URL}/fr/equipe/williams</loc>`);
    expect(xml).not.toContain("image:");
  });

  it("multi-profils : féminin, masculin, neutre, prénom et ville longs, chacun avec son lastmod réel", async () => {
    base.findMany.mockResolvedValue(PROFILS);
    const xml = await (await GET()).text();
    for (const m of PROFILS) {
      expect(xml).toContain(
        `<loc>${SITE_URL}/fr/equipe/${m.slug}</loc>\n    <lastmod>${m.updatedAt.toISOString()}</lastmod>`,
      );
    }
    expect(xml.match(/<url>/g)).toHaveLength(PROFILS.length + 1);
  });

  it("une même adresse n'apparaît qu'une fois", async () => {
    base.findMany.mockResolvedValue([PROFILS[0], PROFILS[0]]);
    const xml = await (await GET()).text();
    expect(xml.match(/camille-lyon/g)).toHaveLength(1);
  });

  it("une fiche non publiée ou écartée du plan des fiches n'y figure pas", async () => {
    base.findMany.mockResolvedValue([{ ...PROFILS[0], slug: "manon" }]);
    const xml = await (await GET()).text();
    expect(xml).not.toContain("/fr/equipe/manon");
  });

  it("base du build (stub) : Williams seul, sans appeler la base", async () => {
    process.env["DATABASE_URL"] = "postgresql://stub:stub@stub.invalid:5432/stub";
    const xml = await (await GET()).text();
    expect(xml).toContain("/fr/equipe/williams");
    expect(base.findMany).not.toHaveBeenCalled();
  });

  it("panne de base → 503 + Retry-After + no-store, sans <url>", async () => {
    base.findMany.mockRejectedValue(Object.assign(new Error("injoignable"), { code: "P1001" }));
    const r = await GET();
    expect(r.status).toBe(503);
    expect(r.headers.get("Retry-After")).toBe("300");
    expect(r.headers.get("Cache-Control")).toBe("no-store");
    expect(await r.text()).not.toContain("<url>");
  });

  it("erreur ordinaire (pas une panne) → l'erreur remonte", async () => {
    base.findMany.mockRejectedValue(new Error("bug de requête"));
    await expect(GET()).rejects.toThrow("bug de requête");
  });
});
