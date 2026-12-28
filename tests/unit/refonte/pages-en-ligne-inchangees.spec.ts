/**
 * Les pages déjà à « nouvelle » (accueil, journee-ia, tarifs) ne changent pas quand on prépare d'autres pages :
 * les règles ajoutées au socle les excluent, et leurs corps gardent leurs cartes d'origine.
 * Exception : la POLICE. L'accueil reçoit « Manrope 2027 » comme les autres pages (le site ne déclare que 400 et 600,
 * ses titres en 800 sortaient en 600). journee-ia et tarifs restent exclus : leur feuille la déclare déjà.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const EXCLUSION_POLICE = '.p27:not([data-page="journee-ia"]):not([data-page="tarifs"]) {';
const lire = (p: string) => readFileSync(resolve(__dirname, "../../..", p), "utf8");
const EXCLUSION =
  ':not([data-page="accueil"]):not([data-page="journee-ia"]):not([data-page="tarifs"])';

describe("pages en ligne inchangées", () => {
  it("socle-2027.css : « Manrope 2027 » atteint l'accueil, avec les graisses 200 à 800", () => {
    const css = lire("public/refonte/socle-2027.css");
    const regle = /([^{}]+)\{[^{}]*--font-sans: "Manrope 2027"/.exec(
      css.replace(/\/\*[\s\S]*?\*\//g, ""),
    );
    expect(regle?.[1]?.trim()).toBe(EXCLUSION_POLICE.slice(0, -2));
    expect(css).toMatch(/font-family: "Manrope 2027";[^}]*font-weight: 200 800;/);
    // Sans déclaration propre dans sa feuille, l'accueil ne tient sa police que du socle.
    expect(lire("public/refonte/pages/accueil.css")).not.toMatch(/--font-sans\s*:/);
  });

  it("socle-2027.css : boutons et couleurs partagées excluent les trois pages en ligne", () => {
    const css = lire("public/refonte/socle-2027.css");
    for (const motif of [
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

  it("accueil et journee-ia portent la carte unique (PR 4138, branchée sur la branche qualité B)", () => {
    expect(lire("src/app/[locale]/_v2027/Corps.tsx")).toContain(
      'import { CarteFranceUnique } from "@/components/carte-france/CarteFranceUnique"',
    );
    const j = lire("src/app/[locale]/journee-ia/_v2027/Corps.tsx");
    expect(j).toContain("<CarteFranceUnique");
  });
});
