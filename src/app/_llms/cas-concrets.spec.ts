/**
 * `/llms.txt` annonce le hub des cas concrets quand il est ouvert, et seulement alors ; jamais comme des missions
 * réalisées (les pages sont des exemples types).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({ hub: false }));

vi.mock("@/lib/cas-concrets/cle", () => ({ casConcretsAllumes: () => etat.hub }));
vi.mock("@/server/videos/lecture", () => ({ videosPubliees: async () => [] }));
vi.mock("@/server/reviews/presence", () => ({ avisPublies: async () => false }));
vi.mock("@/app/_llms/blog", async (original) => ({
  ...(await original<typeof import("@/app/_llms/blog")>()),
  articlesBlogPourLlms: async () => [],
  actualitesPourLlms: async () => [],
}));
vi.mock("@/app/_llms/infographies", async (original) => ({
  ...(await original<typeof import("@/app/_llms/infographies")>()),
  pagesAvecInfographiesPourLlms: async () => [],
}));
vi.mock("@/app/_llms/collaborateurs", async (original) => ({
  ...(await original<typeof import("@/app/_llms/collaborateurs")>()),
  collaborateursPourLlms: async () => [],
  hubsTypePourLlms: async () => [],
}));

import { construireLlmsTxt } from "./llms-txt-court";

const ligne = async () =>
  (await construireLlmsTxt()).texte.split("\n").filter((l) => /\/fr\/cas-concrets\)/.test(l));

describe("/llms.txt et le hub des cas concrets", () => {
  beforeEach(() => {
    etat.hub = false;
  });

  it("hub fermé : aucune ligne", async () => {
    expect(await ligne()).toEqual([]);
  });

  it("hub ouvert : une ligne, qui dit « exemples types, non tirés de clients réels »", async () => {
    etat.hub = true;
    const lignes = await ligne();
    expect(lignes).toHaveLength(1);
    expect(lignes[0]).toContain("non tirés de clients réels");
    expect(lignes[0]).not.toMatch(/missions/i);
  });
});
