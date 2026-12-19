// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { refreshArticleIdDe } from "@/server/content-gen/lib/refresh";

describe("refreshArticleIdDe", () => {
  it("reconnaît un refresh, rien d'autre", () => {
    expect(refreshArticleIdDe({ refreshArticleId: "a1" })).toBe("a1");
    expect(refreshArticleIdDe({ refreshArticleId: "" })).toBeNull();
    expect(refreshArticleIdDe({ title: "x" })).toBeNull();
    expect(refreshArticleIdDe(null)).toBeNull();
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
});
