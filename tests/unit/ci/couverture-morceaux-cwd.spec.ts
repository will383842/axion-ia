import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { fichiersDeTest } from "../../../scripts/ci/couverture-morceaux.mjs";

describe("couverture-morceaux : fichiersDeTest(cwd)", () => {
  it("cherche vitest.mjs sous le `cwd` passé, pas sous la racine du dépôt", () => {
    const vide = mkdtempSync(path.join(tmpdir(), "cwd-sans-vitest-"));
    try {
      // Aucun node_modules/vitest sous ce dossier : l'appel doit échouer, pas retomber sur la racine.
      expect(() => fichiersDeTest(vide)).toThrow();
    } finally {
      rmSync(vide, { recursive: true, force: true });
    }
  });
});
