import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PAGES_STRATEGIQUES } from "../priorites";

const RACINE = join(process.cwd(), "src", "app", "[locale]");

/** `/fr/a/b` → `src/app/[locale]/a/b/page.tsx` (`/fr` → page d'accueil). */
function fichierPage(chemin: string): string {
  const [, locale, ...reste] = chemin.split("/");
  expect(locale).toBe("fr");
  return join(RACINE, ...reste, "page.tsx");
}

describe("pages stratégiques : uniquement de vraies pages", () => {
  it.each(PAGES_STRATEGIQUES)("%s correspond à un page.tsx existant", (chemin) => {
    expect(existsSync(fichierPage(chemin))).toBe(true);
  });

  it("n'a pas de doublon", () => {
    expect(new Set(PAGES_STRATEGIQUES).size).toBe(PAGES_STRATEGIQUES.length);
  });

  it("écarte les chemins qui ne sont pas des pages (tunnel /reserver retiré, redirections, routes absentes)", () => {
    for (const absent of [
      "/fr/reserver",
      "/fr/interventions",
      "/fr/interventions/essentielle",
      "/fr/audit/flash",
    ]) {
      expect(PAGES_STRATEGIQUES).not.toContain(absent);
    }
  });
});
