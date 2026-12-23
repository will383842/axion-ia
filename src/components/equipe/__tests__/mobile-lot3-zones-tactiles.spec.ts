/**
 * Mobile lot 3 : zones tactiles de 44 px minimum (pastilles de villes de la fiche, lien de titre de rôle du hub)
 * et libellé « Autre sujet » du formulaire. Gabarit commun à toutes les fiches : la feuille ne dépend d'aucun
 * profil (féminin, masculin, neutre, hors France), seul le texte change ; on vérifie donc que la règle laisse
 * passer un prénom ou une ville longs (retour à la ligne, largeur bornée) plutôt que de les couper.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CSS_FICHE_V4_AJOUTS } from "../fiche-v4-ajouts-css";
import { CSS_HUB } from "../hub-maquette/hub-maquette-css";

function regle(css: string, selecteur: string): string {
  const i = css.indexOf(selecteur + "{");
  const j = css.indexOf(selecteur + " {");
  const debut = i >= 0 ? i : j;
  expect(debut, `règle ${selecteur}`).toBeGreaterThanOrEqual(0);
  return css.slice(debut, css.indexOf("}", debut));
}
const px = (r: string, prop: string) => Number(new RegExp(`${prop}:\\s*(\\d+)px`).exec(r)?.[1]);

describe("mobile lot 3 : zones tactiles", () => {
  it("pastille de ville de la fiche : 44 px, bornée à la largeur, retour à la ligne permis", () => {
    const r = regle(CSS_FICHE_V4_AJOUTS, ".fv4 .zp .pil");
    expect(px(r, "min-height")).toBeGreaterThanOrEqual(44);
    expect(r).toContain("max-width:100%");
    expect(r).toContain("overflow-wrap:anywhere");
    expect(r).not.toContain("nowrap");
    expect(CSS_FICHE_V4_AJOUTS).toContain(".fv4 .zp li{max-width:100%}");
  });

  it("lien de titre de rôle du hub : 44 px", () => {
    const r = regle(CSS_HUB, ".hubm .pgrid > .role-t a");
    expect(px(r, "min-height")).toBeGreaterThanOrEqual(44);
    expect(r).toContain("inline-flex");
  });

  it("liens de fiche, de carrières et des DROM du hub : 44 px", () => {
    for (const s of [".hubm .rc a", ".hubm .rej .lien-carrieres", ".hubm .om .reu .nom"]) {
      expect(px(regle(CSS_HUB, s), "min-height"), s).toBeGreaterThanOrEqual(44);
    }
  });

  it("« Autre sujet » : zone de 44 px, jamais tronqué ni sur une seule ligne forcée", () => {
    const src = readFileSync(
      join(process.cwd(), "src/components/forms/UnifiedContactForm.tsx"),
      "utf8",
    );
    const i = src.indexOf('aria-controls="unified-type-more"');
    const bouton = src.slice(i, src.indexOf(">", src.indexOf("className=", i)));
    expect(bouton).toContain("min-h-11");
    expect(bouton).toContain("max-w-full");
    expect(bouton).not.toMatch(/truncate|whitespace-nowrap|overflow-hidden|text-ellipsis/);
    expect(bouton).not.toContain("text-[13px]");
  });
});
