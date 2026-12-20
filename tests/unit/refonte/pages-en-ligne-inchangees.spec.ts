/**
 * Les pages déjà à « nouvelle » (accueil, journee-ia, tarifs) ne changent pas quand on prépare d'autres pages :
 * les règles ajoutées au socle les excluent, et leurs corps gardent leurs cartes d'origine.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const lire = (p: string) => readFileSync(resolve(__dirname, "../../..", p), "utf8");
const EXCLUSION =
  ':not([data-page="accueil"]):not([data-page="journee-ia"]):not([data-page="tarifs"])';

describe("pages en ligne inchangées", () => {
  it("socle-2027.css : police, boutons et couleurs partagées excluent les trois pages en ligne", () => {
    const css = lire("public/refonte/socle-2027.css");
    for (const motif of [
      '--font-sans: "Manrope 2027"',
      ".p27-btn:not(.btn-p) {",
      ".p27-btn:not(.btn-p)::after",
      ".bg-primary {",
      ".text-primary {",
    ]) {
      const i = css.indexOf(motif);
      expect(i, motif).toBeGreaterThan(-1);
      const debut = css.lastIndexOf("\n", css.lastIndexOf("\n", i) - 1);
      expect(css.slice(debut, i + motif.length), motif).toContain(EXCLUSION);
    }
  });

  it("accueil et journee-ia gardent leurs cartes d'origine", () => {
    expect(lire("src/app/[locale]/_v2027/Corps.tsx")).toContain(
      'import { CarteFrance } from "@/components/equipe/CarteFrance"',
    );
    const j = lire("src/app/[locale]/journee-ia/_v2027/Corps.tsx");
    expect(j).toContain("<CarteHub");
    expect(j).toContain("depuis=journee-ia-carte");
  });
});
