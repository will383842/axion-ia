import { describe, expect, it } from "vitest";
import { apportsAConserver, lireApportsConserves } from "../apports";
import { evaluerB07 } from "../criteres/apport";
import { contenuDepuisSortie } from "../observation";
import { REGLAGES_PAR_DEFAUT } from "../reglages";
import { contenuValide, contexteValide } from "./fixtures";

const B =
  "<!--apport:B--><p>Selon l'<a href=\"https://www.insee.fr/x\">Insee</a> (2025), 18 % des PME utilisent l'IA.</p><!--/apport-->";
const C =
  "<!--apport:C--><p>L'AI Act concerne l'employeur qui fait utiliser un outil d'IA à ses équipes.</p><!--/apport-->";
const AVEC = `<h1>T</h1>${B}${C}`;
const SANS = AVEC.replace(/<!--[\s\S]*?-->/g, "");
const r = REGLAGES_PAR_DEFAUT;

describe("B07 : apports conservés dans la sortie du job (jamais dans le HTML publié)", () => {
  it("apportsAConserver relève les apports d'un HTML marqué, et le corps publié n'en a plus", () => {
    const a = apportsAConserver(AVEC);
    expect(a.map((x) => x.type)).toEqual(["B", "C"]);
    expect(SANS).not.toMatch(/apport/);
  });

  it("corps sans marqueur + apports conservés vérifiés : B07 ok", () => {
    const c = contenuValide({ corpsHtml: SANS, apportsConserves: apportsAConserver(AVEC) });
    expect(evaluerB07(c, contexteValide(), r).statut).toBe("ok");
  });

  it("sans apports conservés, le corps nu reste en échec (critère inchangé)", () => {
    const c = contenuValide({ corpsHtml: SANS });
    expect(evaluerB07(c, contexteValide(), r).raison).toContain("Aucun apport original marqué");
  });

  it("un apport conservé que le corps ne contient pas ne compte pas (aucune sortie forgée)", () => {
    const c = contenuValide({
      corpsHtml: "<h1>T</h1><p>Autre texte.</p>",
      apportsConserves: apportsAConserver(AVEC),
    });
    expect(evaluerB07(c, contexteValide(), r).statut).toBe("echec");
  });

  it("un apport conservé dont le lien n'est pas dans le corps ne compte pas", () => {
    const corps = SANS.replace('href="https://www.insee.fr/x"', 'href="https://www.insee.fr/y"');
    const c = contenuValide({ corpsHtml: corps, apportsConserves: apportsAConserver(AVEC) });
    expect(evaluerB07(c, contexteValide(), r).statut).toBe("echec");
  });

  it("un apport conservé qui échoue sa vérification ne compte pas", () => {
    const faux = [{ type: "B" as const, html: "<p>Un texte sans chiffre ni lien.</p>" }];
    const c = contenuValide({
      corpsHtml: "<h1>T</h1><p>Un texte sans chiffre ni lien.</p>",
      apportsConserves: faux,
    });
    expect(evaluerB07(c, contexteValide(), r).statut).toBe("echec");
  });

  it("contenuDepuisSortie lit `apportsMarques` ; une forme invalide est ignorée", () => {
    const base = { title: "T", bodyHtml: SANS, directAnswer: "d" };
    const ok = contenuDepuisSortie("blog_from_title", {
      ...base,
      apportsMarques: apportsAConserver(AVEC),
    });
    expect(ok?.apportsConserves).toHaveLength(2);
    const ko = contenuDepuisSortie("blog_from_title", {
      ...base,
      apportsMarques: [{ type: "Z", html: 3 }, "x"],
    });
    expect(ko?.apportsConserves ?? []).toHaveLength(0);
    expect(lireApportsConserves(undefined)).toEqual([]);
  });
});
