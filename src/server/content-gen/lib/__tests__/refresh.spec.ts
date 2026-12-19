// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  conditionsHorsRefresh,
  exclusionRefreshDe,
  refreshArticleIdDe,
} from "@/server/content-gen/lib/refresh";

describe("refreshArticleIdDe", () => {
  it("reconnaît un refresh, rien d'autre", () => {
    expect(refreshArticleIdDe({ refreshArticleId: "a1" })).toBe("a1");
    expect(refreshArticleIdDe({ refreshArticleId: "" })).toBeNull();
    expect(refreshArticleIdDe({ title: "x" })).toBeNull();
    expect(refreshArticleIdDe(null)).toBeNull();
  });
});

describe("exclusions des corpus (F130)", () => {
  it("refresh : l'article et le job source sont exclus", () => {
    const ex = exclusionRefreshDe({ refreshArticleId: "a1" }, "job-src");
    expect(conditionsHorsRefresh(ex)).toEqual([{ id: "a1" }, { generatedByJobId: "job-src" }]);
  });
  it("refresh sans job source : seul l'article est exclu", () => {
    expect(conditionsHorsRefresh(exclusionRefreshDe({ refreshArticleId: "a1" }, null))).toEqual([
      { id: "a1" },
    ]);
  });
  it("hors refresh : aucune exclusion, les contrôles restent actifs", () => {
    expect(exclusionRefreshDe({ title: "x" }, "job-src")).toBeNull();
    expect(conditionsHorsRefresh(null)).toEqual([]);
  });
});

describe("worker de génération : le refresh saute le contrôle de doublon (F130)", () => {
  const src = readFileSync("src/server/queue/workers/content-gen-worker.ts", "utf8");
  it("checkDedup n'est appelé que hors refresh", () => {
    expect(src).toMatch(
      /if \(title && !refreshArticleIdDe\(inputPayload\)\) \{\s*const dedup = await checkDedup\(/,
    );
    expect(src).toContain("Dedup ignoré : régénération en place");
  });
  it("les trois corpus reçoivent l'exclusion du refresh", () => {
    expect(src).toMatch(/loadPlagiarismCorpus\([^)]*exclusionRefresh,?\s*\)/s);
    expect(src).toMatch(/checkOutlineDedup\(\{[^}]*exclusionRefresh/s);
    expect(src).toContain("...conditionsHorsRefresh(exclusionRefresh)");
  });
});
