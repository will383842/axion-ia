/** SUJ-S3 : le volume de recherche passe avant « le plus ancien » dans le tri du vivier. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const queryRawMock = vi.fn<(...args: unknown[]) => Promise<unknown>>();
vi.mock("@/lib/prisma", () => ({
  prisma: { $queryRaw: (...args: unknown[]) => queryRawMock(...args) },
}));
vi.mock("../lib/mot-cle-deja-vise", async (orig) => ({
  ...(await orig<typeof import("../lib/mot-cle-deja-vise")>()),
  chargerMotsClesDejaVises: async () => ({ requetes: new Set(), titres: [], complet: true }),
}));
vi.mock("../lib/garde-doublon-campagne", () => ({
  chargerCorpusCampagne: async () => [],
  doublonDeCampagne: () => null,
}));

import { selectKeywordRich } from "../keyword-selector";

const ordre = async (): Promise<string> => {
  await selectKeywordRich({ vertical: "audits" });
  return (queryRawMock.mock.calls.at(-1)![0] as { sql: string }).sql
    .split("ORDER BY")[1]!
    .replace(/\s+/g, " ");
};

beforeEach(() => {
  queryRawMock.mockReset();
  queryRawMock.mockResolvedValue([
    { term: "audit IA pour TPE", search_intent: null, cluster_id: null },
  ]);
});
afterEach(() => vi.unstubAllEnvs());

describe("SUJ-S3 : volume avant ancienneté", () => {
  it("éteint : l'ordre actuel, inchangé", async () => {
    const o = await ordre();
    expect(o.indexOf("k.last_used_at ASC")).toBeLessThan(o.indexOf("k.search_volume DESC"));
    expect(o).not.toContain("k.search_volume > 0");
  });

  it("allumé : un volume connu et positif passe avant « le plus ancien »", async () => {
    vi.stubEnv("SUJETS_VOLUME_PRIORITAIRE_ENABLED", "true");
    const o = await ordre();
    expect(o.indexOf("k.search_volume > 0")).toBeGreaterThan(o.indexOf("c.cluster_last"));
    expect(o.indexOf("k.search_volume > 0")).toBeLessThan(o.indexOf("k.last_used_at ASC"));
  });

  it("allumé : un gros volume pris récemment ne revient pas en boucle", async () => {
    vi.stubEnv("SUJETS_VOLUME_PRIORITAIRE_ENABLED", "true");
    expect(await ordre()).toMatch(
      /k\.search_volume > 0 AND \(k\.last_used_at IS NULL OR k\.last_used_at < NOW\(\) - INTERVAL '90 days'\) THEN k\.search_volume END DESC NULLS LAST/,
    );
  });

  it("allumé : volume inconnu = rien inventé, l'ordre actuel reste derrière", async () => {
    const eteint = await ordre();
    vi.stubEnv("SUJETS_VOLUME_PRIORITAIRE_ENABLED", "true");
    const allume = await ordre();
    expect(allume).not.toContain("COALESCE");
    expect(allume.replace(/CASE WHEN k\.search_volume > 0 .*?NULLS LAST, /, "")).toBe(eteint);
  });
});
