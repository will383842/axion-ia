import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("publication : étiquettes sans course d'unicité", () => {
  const src = readFileSync("src/server/queue/workers/content-publish-worker.ts", "utf8");
  it("ne crée plus les étiquettes par upsert (P2002 annule la transaction)", () => {
    expect(src).not.toMatch(/tx\.articleTag\.upsert/);
  });
  it("crée avec skipDuplicates puis relit par slug", () => {
    expect(src).toMatch(/tx\.articleTag\.createMany\(\{[\s\S]*?skipDuplicates: true/);
    expect(src).toMatch(/tx\.articleTag\.findMany/);
  });
});
