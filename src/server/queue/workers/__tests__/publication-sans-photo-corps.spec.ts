import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

// Audit G1 : plus aucune photo de banque dans le corps d'un nouvel article. Le circuit
// `injectBodyImages` ne doit plus être appelé par le worker de publication.
describe("audit G1 : le worker de publication n'injecte plus de photo dans le corps", () => {
  const src = readFileSync(
    join(process.cwd(), "src/server/queue/workers/content-publish-worker.ts"),
    "utf8",
  );
  it("n'importe ni n'appelle injectBodyImages", () => {
    expect(src).not.toMatch(/injectBodyImages\s*\(/);
    expect(src).not.toMatch(/import[^;]*injectBodyImages/);
  });
  it("le contrôle SEO avant publication est branché sans drapeau (audit § 6)", () => {
    expect(src).toMatch(/appliquerSeoAvantPublication\(\{/);
    const i = src.indexOf("appliquerSeoAvantPublication({");
    expect(src.slice(Math.max(0, i - 200), i)).not.toMatch(/process\.env|Actif\(/);
  });
  it("l'ancien optimiseur d'images (code mort, audit P15) n'existe plus", () => {
    expect(() =>
      readFileSync(join(process.cwd(), "src/server/content-gen/images/image-optimizer.ts")),
    ).toThrow();
  });
});
