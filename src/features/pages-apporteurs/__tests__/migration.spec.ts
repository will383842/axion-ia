// @vitest-environment node
/** La migration (plan envie-2027, § 6) : les 104 contenus sont à jour, et le script rejoué ne change rien. */
import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";

import { RACINE, contenusPresents } from "./essais";

describe("migration « envie »", () => {
  it("les 104 contenus portent une accroche et une vitrine", () => {
    const pages = contenusPresents();
    expect(pages).toHaveLength(104);
    for (const { slug, brut } of pages) {
      expect(brut, slug).toHaveProperty("accroche");
      expect(brut, slug).toHaveProperty("vitrine");
    }
  });

  it("le script rejoué ne change rien", () => {
    const sortie = execFileSync(
      process.execPath,
      ["scripts/pages-apporteurs/migrer-envie.mjs", "--verifier"],
      { cwd: RACINE, encoding: "utf8" },
    );
    expect(sortie).toContain("104 contenus, 0 à mettre à jour, 0 sans texte.");
  }, 60_000);
});
