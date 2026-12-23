/**
 * Décision du propriétaire : les pages villes ne parlent ni de déplacement ni de
 * frais de déplacement, et ne lient pas la politique de déplacement (elle reste
 * accessible comme page légale, hors pages villes). Commentaires ignorés.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const RACINE = process.cwd();
const dossiers = ["src/content/villes/copy", "src/content/villes/fiches-locales"];
const FICHIERS: string[] = [
  ...dossiers.flatMap((d) =>
    readdirSync(join(RACINE, d))
      .filter((n) => n.endsWith(".ts"))
      .map((n) => `${d}/${n}`),
  ),
  "src/content/villes/journee-ia-locale.ts",
  "src/components/ville/VilleFicheLocale.tsx",
  "src/components/sections/VilleServicePageTemplate.tsx",
];
const estCommentaire = (l: string) => /^\s*(\/\/|\/?\*)/.test(l);

describe("pages villes : aucun lien vers la politique de déplacement", () => {
  it("ne référence ni /politique-deplacement ni travelPolicy", () => {
    const fautes: string[] = [];
    for (const f of FICHIERS)
      readFileSync(join(RACINE, f), "utf8")
        .split("\n")
        .forEach((l, i) => {
          if (
            !estCommentaire(l) &&
            /politique-deplacement|travelPolicy|politique de d[ée]placement/iu.test(l)
          )
            fautes.push(`${f}:${i + 1}`);
        });
    expect(fautes).toEqual([]);
  });
});
