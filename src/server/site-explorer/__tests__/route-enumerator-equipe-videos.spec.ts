// @vitest-environment node
/** V1-7 : fiches équipe publiées et vidéos publiées entrent dans SiteRoute (id + slug seulement). */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const teamFindMany = vi.fn();
const videoFindMany = vi.fn();
const authorFindMany = vi.fn();
const galleryFindMany = vi.fn();
const indexables = vi.fn();

vi.mock("@/lib/prisma", () => ({
  prisma: {
    author: { findMany: (a: unknown) => authorFindMany(a) },
    imageAssetTranslation: { findMany: (a: unknown) => galleryFindMany(a) },
    teamMember: { findMany: (a: unknown) => teamFindMany(a) },
    siteVideo: { findMany: (a: unknown) => videoFindMany(a) },
  },
}));
vi.mock("@/lib/equipe/collaborateurs", () => ({ listPublishedMembers: async () => [] }));
vi.mock("@/lib/equipe/hub", () => ({
  membresIndexablesEquipe: () => indexables().map((slug: string) => ({ slug })),
}));

import {
  dedoublonnerParChemin,
  enumAuthors,
  enumGallery,
  enumTeamMembers,
  enumVideos,
} from "../route-enumerator";

beforeEach(() => {
  teamFindMany.mockReset();
  videoFindMany.mockReset();
  authorFindMany.mockReset();
  indexables.mockReset().mockReturnValue([]);
});
afterEach(() => vi.unstubAllEnvs());

describe("enumTeamMembers", () => {
  it("fiche publiée → /fr/equipe/<slug>, id et slug seulement", async () => {
    teamFindMany.mockResolvedValue([{ id: "id-1", slug: "camille" }]);
    indexables.mockReturnValue(["camille"]);
    const r = await enumTeamMembers();
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({
      pathRendered: "/fr/equipe/camille",
      pathSlug: "camille",
      sourceDbTable: "team_members",
      sourceDbId: "id-1",
    });
    expect(r[0]!.articleTier).toBeUndefined();
    expect(teamFindMany.mock.calls[0]![0]).toMatchObject({
      where: { status: "publie", erasureRequestedAt: null },
      select: { id: true, slug: true },
    });
  });

  it("brouillon : la requête ne le demande pas, donc rien", async () => {
    teamFindMany.mockResolvedValue([]);
    expect(await enumTeamMembers()).toEqual([]);
  });

  it("fiche publiée mais non indexable → reste noindex", async () => {
    teamFindMany.mockResolvedValue([{ id: "id-2", slug: "paul" }]);
    const r = await enumTeamMembers();
    expect(r[0]!.articleTier).toBe("tier_2_noindex_follow");
  });

  it("Williams n'est jamais marqué noindex ; pas de doublon", async () => {
    teamFindMany.mockResolvedValue([
      { id: "a", slug: "williams" },
      { id: "b", slug: "williams" },
    ]);
    const r = await enumTeamMembers();
    expect(r).toHaveLength(1);
    expect(r[0]!.articleTier).toBeUndefined();
  });
});

describe("enumVideos", () => {
  it("interrupteur éteint → rien, sans lire la base", async () => {
    vi.stubEnv("VIDEOS_SITE_ENABLED", "false");
    expect(await enumVideos()).toEqual([]);
    expect(videoFindMany).not.toHaveBeenCalled();
  });

  it("interrupteur allumé → vidéos publiées, dédoublonnées", async () => {
    vi.stubEnv("VIDEOS_SITE_ENABLED", "true");
    videoFindMany.mockResolvedValue([
      { id: "v1", slug: "intro" },
      { id: "v2", slug: "intro" },
      { id: "v3", slug: "suite" },
    ]);
    const r = await enumVideos();
    expect(r.map((x) => x.pathRendered)).toEqual(["/fr/videos/intro", "/fr/videos/suite"]);
    expect(videoFindMany.mock.calls[0]![0]).toMatchObject({ where: { statut: "publiee" } });
  });
});

describe("enumAuthors : williams et manon restent recensés", () => {
  it("la table authors alimente /fr/equipe/williams et /fr/equipe/manon", async () => {
    authorFindMany.mockResolvedValue([
      { id: "a1", slug: "williams" },
      { id: "a2", slug: "manon" },
      { id: "a3", slug: null },
    ]);
    const r = await enumAuthors();
    expect(r.map((x) => x.pathRendered)).toEqual(["/fr/equipe/williams", "/fr/equipe/manon"]);
    expect(r.every((x) => x.sourceDbTable === "authors")).toBe(true);
  });

  it("une fiche team_members publiée est recensée aussi, en plus des authors", async () => {
    authorFindMany.mockResolvedValue([{ id: "a1", slug: "williams" }]);
    teamFindMany.mockResolvedValue([{ id: "t1", slug: "camille" }]);
    indexables.mockReturnValue(["camille"]);
    const tous = dedoublonnerParChemin([...(await enumAuthors()), ...(await enumTeamMembers())]);
    expect(tous.map((x) => x.pathRendered)).toEqual(["/fr/equipe/williams", "/fr/equipe/camille"]);
  });
});

describe("dedoublonnerParChemin", () => {
  it("garde la première source (authors) et journalise chaque doublon écarté", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    authorFindMany.mockResolvedValue([{ id: "a1", slug: "williams" }]);
    teamFindMany.mockResolvedValue([
      { id: "t1", slug: "williams" },
      { id: "t2", slug: "paul" },
    ]);
    const r = dedoublonnerParChemin([...(await enumAuthors()), ...(await enumTeamMembers())]);
    expect(r.map((x) => `${x.pathRendered}|${x.source}`)).toEqual([
      "/fr/equipe/williams|prisma:authors",
      "/fr/equipe/paul|prisma:team_members",
    ]);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]![0]).toContain("/fr/equipe/williams");
    expect(warn.mock.calls[0]![0]).toContain("prisma:team_members");
    warn.mockRestore();
  });

  it("aucune route de chemin distinct n'est supprimée", () => {
    const mk = (p: string, source: string) =>
      ({
        pathPattern: p,
        pathRendered: p,
        pathSlug: "x",
        type: "dynamic_db",
        section: "s",
        source,
      }) as never;
    const r = dedoublonnerParChemin([mk("/a", "s1"), mk("/b", "s2"), mk("/c", "s3")]);
    expect(r).toHaveLength(3);
  });
});

describe("enumGallery : photos du fondateur hors Google", () => {
  const image = (slug: string, tr: string[] = []) => ({
    slug,
    filePath: `/image-bank/${slug}/hd.webp`,
    translations: tr.map((s) => ({ slug: s })),
  });

  it("énumère la fiche mais PAS /telecharger pour une photo du fondateur", async () => {
    galleryFindMany.mockResolvedValue([
      { slug: "williams-jullin-portrait", imageId: "a", image: image("williams-jullin-portrait") },
      { slug: "atelier-audit", imageId: "b", image: image("atelier-audit") },
    ]);
    const chemins = (await enumGallery()).map((r) => r.pathRendered);
    expect(chemins).toContain("/fr/galerie/williams-jullin-portrait");
    expect(chemins).not.toContain("/fr/galerie/williams-jullin-portrait/telecharger");
    expect(chemins).toContain("/fr/galerie/atelier-audit");
    expect(chemins).toContain("/fr/galerie/atelier-audit/telecharger");
  });

  it("slug FR neutre mais slug EN préfixé : pas de /telecharger non plus", async () => {
    galleryFindMany.mockResolvedValue([
      {
        slug: "portrait-atelier",
        imageId: "c",
        image: image("portrait-atelier", ["williams-jullin-portrait-en"]),
      },
    ]);
    const chemins = (await enumGallery()).map((r) => r.pathRendered);
    expect(chemins).toEqual(["/fr/galerie/portrait-atelier"]);
  });
});
