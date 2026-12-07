// @vitest-environment node
/** V1-7 : fiches équipe publiées et vidéos publiées entrent dans SiteRoute (id + slug seulement). */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const teamFindMany = vi.fn();
const videoFindMany = vi.fn();
const indexables = vi.fn();

vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamMember: { findMany: (a: unknown) => teamFindMany(a) },
    siteVideo: { findMany: (a: unknown) => videoFindMany(a) },
  },
}));
vi.mock("@/lib/equipe/collaborateurs", () => ({ listPublishedMembers: async () => [] }));
vi.mock("@/lib/equipe/hub", () => ({
  membresIndexablesEquipe: () => indexables().map((slug: string) => ({ slug })),
}));

import { enumTeamMembers, enumVideos } from "../route-enumerator";

beforeEach(() => {
  teamFindMany.mockReset();
  videoFindMany.mockReset();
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
