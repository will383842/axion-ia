// Corrections E, point 4 (I7) : le formulaire « Déclarer » sur deux colonnes dès 900 px.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync("src/app/apporteur/espace-apporteur.css", "utf8");

describe("« Déclarer » à l'ordinateur", () => {
  const bloc = css.slice(css.indexOf("Corrections E, point 4"));

  it("tout est sous min-width 900px : le téléphone ne change pas", () => {
    expect(bloc).toContain("@media (min-width: 900px)");
  });
  it("deux colonnes, champs courts limités, bouton à la largeur du texte", () => {
    expect(bloc).toMatch(/\[data-declarer-b\] form fieldset \{[^}]*repeat\(2, minmax\(0, 1fr\)\)/);
    for (const nom of ["siret", "adresseCodePostal", "dateContact", "personneTelephone"])
      expect(bloc).toContain(`input[name="${nom}"]`);
    expect(bloc).toMatch(/button\[type="submit"\] \{[^}]*justify-self: start/);
  });
});
