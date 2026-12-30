import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * `blog/[slug]` a DEUX rendus (plan § 3.2) : l'ancien (anglais) et celui de 2027 (français).
 * Un test chacun, car poser le bloc sur l'un seul laisserait l'autre muet.
 */
const page = readFileSync(join(process.cwd(), "src/app/[locale]/blog/[slug]/page.tsx"), "utf8");

describe("blog/[slug], rendu V1 (ancien)", () => {
  it("le composant est posé hors de la colonne de lecture, avant les articles connexes, avec le chemin du slug", () => {
    const v1 = page.slice(
      page.indexOf("return (\n    <>", page.indexOf("if (gabaritsV2Actifs())")),
    );
    const pos = v1.indexOf("<InfographiesDeLaPage");
    expect(pos).toBeGreaterThan(-1);
    expect(v1.slice(pos, pos + 120)).toContain("chemin={`/fr/blog/${slug}`}");
    expect(pos).toBeGreaterThan(v1.indexOf("<ArticleSources"));
    expect(pos).toBeLessThan(v1.indexOf("<SuggestedContent"));
  });
});

describe("blog/[slug], rendu 2027", () => {
  it("la page passe `infographies` au rendu 2027", () => {
    const debut = page.indexOf("<CorpsArticle2027");
    const v2027 = page.slice(debut, page.indexOf("/>\n    );", debut));
    expect(v2027).toMatch(
      /infographies: <InfographiesDeLaPage chemin=\{`\/fr\/blog\/\$\{slug\}`\}/,
    );
  });
});
