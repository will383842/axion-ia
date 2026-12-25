// IMG-01 — le worker lancé après un import demande le mode « auto » (n'écrase rien).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

describe("IMG-01 : worker d'enrichissement", () => {
  it("appelle enrichAndSave en mode auto, jamais regenerate", () => {
    const src = readFileSync(
      join(process.cwd(), "src/server/queue/workers/image-bank-enrich-worker.ts"),
      "utf8",
    );
    expect(src).toMatch(/enrichAndSave\(\{[^}]*mode: "auto"/);
    expect(src).not.toMatch(/mode: "regenerate"/);
  });
});
