// @vitest-environment node
// L'adresse d'une page du portail porte souvent un jeton : seule l'origine part dans le référent.
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { metadata } from "../layout";

const RACINE = resolve(process.cwd(), "src/app/[locale]/portail");
const fichiers = readdirSync(RACINE, { recursive: true, encoding: "utf8" })
  .map((f) => f.replaceAll("\\", "/"))
  .filter((f) => /(^|\/)(page|layout|not-found|error)\.tsx$/.test(f));

describe("référent des pages du portail", () => {
  it("le layout pose `strict-origin`", () => {
    expect(metadata.referrer).toBe("strict-origin");
  });

  it("aucune page enfant ne redéfinit la politique", () => {
    expect(fichiers.length).toBeGreaterThan(8);
    const fautifs = fichiers.filter(
      (f) => f !== "layout.tsx" && /\breferrer\s*:/.test(readFileSync(join(RACINE, f), "utf8")),
    );
    expect(fautifs).toEqual([]);
  });
});
