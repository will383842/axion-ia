import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const lire = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");

describe("lots 2 et 5 : branchement de `propositions` (et `auto-borne` à sa suite)", () => {
  const bootstrap = lire("../../queue/worker.ts");
  const fichierWorker = lire("../../queue/workers/seo-pilotage-worker.ts");

  it("worker.ts injecte la tâche `propositions` par import paresseux", () => {
    expect(bootstrap).toMatch(/propositions:\s*async[\s\S]{0,200}actions\/proposer-tache/);
  });

  it("le fichier du worker n'importe ni Claude ni la porte de coût (injection seulement)", () => {
    expect(fichierWorker).not.toMatch(/content-gen\/providers|proposer-reel|proposer-tache/);
  });

  it("P14 et P16 ne sont appelés que par la tâche, jamais ailleurs dans le worker", () => {
    expect(fichierWorker).not.toMatch(/traiterPropositionsAutoBornees|proposerModifications/);
  });

  it("aucune écriture hors base : ni fichier ni .github dans les modules des lots 2 et 5", () => {
    for (const f of ["proposer-reel", "proposer-tache", "auto-borne-tache"]) {
      const src = lire(`../actions/${f}.ts`);
      expect(src).not.toMatch(/node:fs|writeFile|child_process/);
    }
  });
});
