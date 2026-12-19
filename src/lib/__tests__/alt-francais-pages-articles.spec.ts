import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * F118 : les textes alternatifs anglais des articles en ligne sont remplacés au rendu
 * (franciserAlts pour le corps, altFrOuNull pour l'image principale). Rien en base.
 */
const lire = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

const BLOG = "src/app/[locale]/blog/[slug]/page.tsx";
const GUIDE = "src/app/[locale]/guides/[slug]/page.tsx";
const ACTU = "src/app/[locale]/actualites/[slug]/page.tsx";
const CORPS = "src/app/[locale]/actualites/[slug]/_v2027/Corps.tsx";

describe("alts en français sur les pages d'articles (F118)", () => {
  it.each([BLOG, GUIDE, ACTU, CORPS])("%s francise les images du corps", (f) => {
    const src = lire(f);
    expect(src).toMatch(
      /import \{[^}]*franciserAlts[^}]*\} from "@\/server\/content-gen\/blog\/transformations"/,
    );
    expect(src).toMatch(/franciserAlts\(/);
  });

  it.each([ACTU, CORPS])("%s francise l'image principale", (f) => {
    const src = lire(f);
    expect(src).toMatch(/altFrOuNull\(/);
    expect(src).not.toMatch(/article\.featuredImageAltFr \?\? t\.title/);
  });

  it("le corps francisé passe avant le préfixage des liens, titre de repli = titre", () => {
    expect(lire(GUIDE)).toMatch(/franciserAlts\([\s\S]*?guide\.title/);
    expect(lire(BLOG)).toMatch(/franciserAlts\([\s\S]*?view\.title/);
    expect(lire(ACTU)).toMatch(/franciserAlts\([\s\S]*?t\.title/);
    expect(lire(CORPS)).toMatch(/franciserAlts\([\s\S]*?t\.title/);
  });
});
