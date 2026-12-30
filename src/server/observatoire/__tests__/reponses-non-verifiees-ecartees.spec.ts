/**
 * @vitest-environment node
 *
 * Les réponses reçues sans vérification anti-robot sont enregistrées mais n'entrent dans aucun
 * chiffre publié : agrégats, segments et compteur d'intégrité.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const { queryRawMock, countMock } = vi.hoisted(() => ({
  queryRawMock: vi.fn<(q: { sql: string; values: unknown[] }) => Promise<unknown[]>>(),
  countMock: vi.fn<(a?: { where?: Record<string, unknown> }) => Promise<number>>(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: { $queryRaw: queryRawMock, barometerResponse: { count: countMock } },
}));

import { aggregateAllSegments, aggregateBarometer, countRealResponses } from "../snapshot";

describe("réponses non vérifiées", () => {
  beforeEach(() => {
    queryRawMock.mockReset().mockResolvedValue([]);
    countMock.mockReset();
  });

  it.each([
    ["agrégats", () => aggregateBarometer()],
    ["agrégats filtrés", () => aggregateBarometer({ companySize: "PME", sansSeed: true })],
    ["segments", () => aggregateAllSegments()],
  ])("%s : chaque requête les écarte, et garde les lignes sans source", async (_n, lancer) => {
    await lancer();
    expect(queryRawMock.mock.calls.length).toBeGreaterThan(0);
    for (const [q] of queryRawMock.mock.calls) {
      expect(q.sql).toContain("source IS DISTINCT FROM");
      expect(q.values).toContain("score-ia-pme-nv");
    }
  });

  it("compteur d'intégrité : total moins démonstration moins non vérifiées", async () => {
    countMock.mockImplementation(async (a) =>
      a?.where?.["source"] === "score-ia-pme-nv" ? 3 : a?.where ? 2 : 10,
    );
    expect(await countRealResponses()).toBe(5);
  });
});
