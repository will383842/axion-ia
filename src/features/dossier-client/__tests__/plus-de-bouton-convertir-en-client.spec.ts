/**
 * Cliquet (lot L1a) : le bouton « Convertir en client » n'existe plus dans le code.
 * Un prospect devient client tout seul quand un devis est accepté.
 */
import { describe, it, expect } from "vitest";
import { execFileSync } from "node:child_process";

describe("fin de « Convertir en client »", () => {
  it("le libellé n'apparaît plus hors des tests", () => {
    let sortie = "";
    try {
      sortie = execFileSync(
        "grep",
        [
          "-rln",
          "Convertir en client",
          "src",
          "--include=*.ts",
          "--include=*.tsx",
          "--exclude-dir=__tests__",
          "--exclude=*.spec.ts",
          "--exclude=*.spec.tsx",
          "--exclude=*.test.ts",
          "--exclude=*.test.tsx",
        ],
        { encoding: "utf8" },
      );
    } catch {
      sortie = ""; // grep rend 1 quand il ne trouve rien
    }
    expect(sortie.trim()).toBe("");
  });
});
