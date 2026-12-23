/**
 * La page de connexion de la console ne déclare pas de titre propre.
 *
 * Le titre d'onglet ne doit pas dépendre de la validité du préfixe d'adresse
 * (`src/lib/titre-console.ts`). Un titre posé par la page passerait devant celui
 * du layout.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const PAGE = join(process.cwd(), "src/app/[locale]/(admin)/[adminPrefix]/login/page.tsx");

describe("page de connexion de la console", () => {
  it("n'exporte ni `metadata` ni `generateMetadata`", () => {
    expect(readFileSync(PAGE, "utf8")).not.toMatch(
      /export\s+(async\s+)?(const|function)\s+(metadata|generateMetadata)\b/,
    );
  });
});
