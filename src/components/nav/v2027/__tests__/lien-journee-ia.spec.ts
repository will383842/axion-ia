/**
 * L'offre phare est reliée depuis la navigation.
 *
 * Depuis la refonte v5 du 2026-12-09, « La Journée IA » est la 1re entrée de la barre, la carte vedette du menu
 * téléphone et du panneau « Prestations », et la tête du groupe « Prestations » du pied de page. Les trois
 * lisent la MÊME entrée du registre `nav-registre.ts`.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("lien « La Journée IA »", () => {
  it("le registre porte l'entrée (nom officiel, adresse)", () => {
    const src = readFileSync("src/components/nav/v2027/nav-registre.ts", "utf8");
    expect(src).toContain('href: "/journee-ia"');
    expect(src).toContain('fr: "La Journée IA"');
  });

  it("figure dans l'en-tête (barre, panneau et menu téléphone) depuis la même entrée", () => {
    const src = readFileSync("src/components/nav/v2027/HeaderV2027.tsx", "utf8");
    expect(src).toMatch(/<NavLink href=\{JOURNEE_IA\.href\} className="nv-ni nv-rel">/);
    expect(src).toMatch(/<Link href=\{JOURNEE_IA\.href as never\} className="nv-feature">/);
    expect(src).toMatch(/<NavLink\s+href=\{JOURNEE_IA\.href\}\s+className="nv-d-vedette"/);
  });

  it("figure dans le pied de page, en tête de « Prestations »", () => {
    const src = readFileSync("src/components/nav/v2027/nav-registre.ts", "utf8");
    expect(src).toMatch(/PIED_PRESTATIONS[^=]*=\s*\[JOURNEE_IA,/);
  });
});

describe("panneau « Prestations »", () => {
  it("« Audit IA » : même phrase que la carte de l'accueil", () => {
    const src = readFileSync("src/components/nav/v2027/nav-registre.ts", "utf8");
    expect(src).toContain('descFr: "Où votre entreprise gagne de la marge et du temps."');
    expect(src).toContain('descCourteFr: "Où gagner de la marge et du temps."');
    expect(src).not.toContain("Où vous perdez du temps.");
    expect(readFileSync("src/app/[locale]/_v2027/Corps.tsx", "utf8")).toContain(
      "où votre entreprise gagne de la marge et du temps.",
    );
  });
});
