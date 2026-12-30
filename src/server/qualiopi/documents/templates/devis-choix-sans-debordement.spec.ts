// @vitest-environment node

/**
 * Le bloc « Formule retenue par le client » ne doit JAMAIS être dans un cadre insécable
 * (`wrap={false}`) : un choix long (automatisations, lignes récurrentes) dépasserait la page
 * et serait rogné. Le « Bon pour accord » + signatures, eux, restent insécables.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const source = readFileSync(
  join(process.cwd(), "src/server/qualiopi/documents/templates/devis.tsx"),
  "utf8",
);

describe("devis.tsx — mise en page du choix retenu", () => {
  const titre = source.indexOf("Formule retenue par le client\n");

  it("le bloc « Formule retenue » est une carte SÉCABLE, hors du cadre insécable", () => {
    expect(titre).toBeGreaterThan(0);
    const debutChoix = source.lastIndexOf("<View style={s.carte}>", titre);
    expect(debutChoix).toBeGreaterThan(0);
    expect(source.slice(debutChoix, titre)).not.toContain("wrap={false}");
    // Quand un choix existe, ni les conditions ni l'accord ne sont enveloppés avec lui.
    const branche = source.lastIndexOf("data.choixRetenu === undefined ?", titre);
    const groupe = source.indexOf("<View wrap={false}>", branche);
    const finGroupe = source.indexOf(") : (", groupe);
    expect(branche).toBeGreaterThan(0);
    expect(finGroupe).toBeLessThan(debutChoix);
    // Le cadre « accord » vient APRÈS le choix.
    expect(source.indexOf("{accord}", titre)).toBeGreaterThan(titre);
  });

  it("le cadre « Bon pour accord » reste insécable", () => {
    expect(source).toContain("<View style={s.accord} wrap={false}>");
    expect(source).toContain('{"Bon pour "}');
  });
});
