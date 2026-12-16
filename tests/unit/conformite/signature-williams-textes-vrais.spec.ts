import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const lire = (p: string) => readFileSync(p, "utf8");

describe("signature Williams : textes de conformité vrais (relecture c6)", () => {
  it("les mentions légales renvoient à /transparence, plus à la fiche Manon", () => {
    const legal = lire("src/content/legal.ts");
    expect(legal).not.toMatch(/voir la fiche transparence sur \/equipe\/manon/);
    expect(legal).not.toMatch(/transparency notice at \/equipe\/manon/);
    expect(legal).toMatch(/voir la page \/transparence/);
    expect(legal).toMatch(/transparency notice at \/transparence/);
  });

  it("la fiche de Williams affiche réellement la mention IA (la charte la promet)", () => {
    const page = lire("src/app/[locale]/equipe/[slug]/page.tsx");
    expect(page).toContain("TransparenceIaAuteur");
    const bloc = lire("src/components/equipe/TransparenceIaAuteur.tsx");
    expect(bloc).toMatch(/aide de l(&apos;|')IA/);
    expect(bloc).toMatch(/\/transparence/);
    expect(bloc).toMatch(/sans relecture humaine systématique/);
  });

  it("QAPage.usageInfo pointe /transparence, pas une fiche", () => {
    const f = lire("src/lib/seo-content-gen-factories.ts");
    expect(f).not.toMatch(/usageInfo: `\$\{SITE_URL\}\/\$\{input\.locale\}\/equipe/);
  });

  it("la fiche Manon n'est plus indexable", () => {
    const page = lire("src/app/[locale]/equipe/[slug]/page.tsx");
    expect(page).toMatch(/SLUG_PLUME_IA\) \{[\s\S]{0,400}index: false/);
  });

  it("la signature des connaissances garde une mention IA visible en tête", () => {
    const page = lire("src/app/[locale]/connaissances/[slug]/page.tsx");
    expect(page).toMatch(/aide de l(&apos;|')IA/);
  });

  it("marque : « Axion-IA.com » dans les textes visibles de /transparence et de la charte", () => {
    const t = lire("src/app/[locale]/transparence/page.tsx");
    expect(t).not.toMatch(/fondateur d'Axion-IA,/);
    expect(t).not.toMatch(/founder of Axion-IA,/);
    expect(t).not.toMatch(/IA-assistés Axion-IA :/);
    expect(t).not.toMatch(/fondateur et auteur des articles/);
    const c = lire("src/app/[locale]/charte-editoriale/page.tsx");
    expect(c).not.toMatch(/fondateur d'Axion-IA\.(?!com)/);
    expect(c).not.toMatch(/founder of Axion-IA\.(?!com)/);
  });
});
