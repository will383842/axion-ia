// Branchement du relevé élargi dans le worker : les lectures Bing réelles sont passées à la tâche.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

const tache = vi.hoisted(() => vi.fn(async (_deps: unknown) => undefined));
vi.mock("../releve-elargi", () => ({ tacheBingElargi: tache }));
vi.mock("@/lib/prisma", () => ({ prisma: { marque: "prisma" } }));
const client = vi.hoisted(() => ({
  bingWmtEtatCle: vi.fn(),
  bingWmtGetLinkCounts: vi.fn(),
  bingWmtGetReglage: vi.fn(),
  bingWmtGetPageRequete: vi.fn(),
  bingWmtGetQueryStats: vi.fn(async () => [
    { cle: "a", impressions: 1 },
    { cle: "b", impressions: 5 },
    { cle: "a", impressions: 2 },
  ]),
}));
vi.mock("@/server/content-gen/seo/bing-wmt-client", () => client);

import { brancherBingElargi } from "../brancher-elargi";
import type { LecturesBingElargies } from "../releve-elargi";

describe("branchement du relevé élargi", () => {
  it("lectures réelles, requêtes triées par impressions cumulées, pages transmises", async () => {
    await brancherBingElargi(["https://exemple.test/p"]);
    const deps = tache.mock.calls[0]![0] as { lire: LecturesBingElargies; pages: string[] };
    expect(deps.pages).toEqual(["https://exemple.test/p"]);
    expect(deps.lire.etatCle).toBe(client.bingWmtEtatCle);
    expect(deps.lire.liens).toBe(client.bingWmtGetLinkCounts);
    expect(deps.lire.reglage).toBe(client.bingWmtGetReglage);
    expect(deps.lire.pageRequete).toBe(client.bingWmtGetPageRequete);
    expect(await deps.lire.requetes()).toEqual(["b", "a"]);
  });

  it("le worker branche ce relevé élargi", () => {
    const worker = readFileSync(join(process.cwd(), "src/server/queue/worker.ts"), "utf8");
    expect(worker).toMatch(/elargi: async \(pages\) =>[\s\S]{0,200}brancherBingElargi\(pages\)/);
  });
});
