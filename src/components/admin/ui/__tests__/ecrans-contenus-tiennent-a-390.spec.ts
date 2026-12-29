// Défauts relevés en jouant la console en 390 px : la page entière défilait en largeur.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const lire = (chemin: string) => readFileSync(chemin, "utf8");
const ECRANS = "src/app/[locale]/(admin)/[adminPrefix]/content-gen";

describe("écrans du générateur sur téléphone", () => {
  it("le conteneur d'un tableau retient ses libellés en position absolue", () => {
    expect(lire("src/app/admin.css")).toMatch(
      /\.admin-table-wrapper\s*\{[^}]*position:\s*relative;/,
    );
  });

  it("la file des titres 2027 défile dans son conteneur", () => {
    expect(lire(`${ECRANS}/plan-2027/page.tsx`)).toMatch(
      /admin-table-wrapper overflow-x-auto[\s\S]{0,200}<table>/,
    );
  });

  it("les formulaires d'approbation et de rejet en masse vont à la ligne", () => {
    const source = lire(`${ECRANS}/publications-status/_v2/ActionsGroupees.tsx`);
    expect(source).not.toMatch(/className="flex items-center/);
  });

  it("le texte de llms.txt coupe les adresses longues", () => {
    expect(lire(`${ECRANS}/settings/llms-txt/_v2/LlmsTxtV2.tsx`)).toContain(
      'overflowWrap: "anywhere"',
    );
  });

  it("l'accueil des contenus nomme l'arrêt d'urgence en français", () => {
    expect(lire(`${ECRANS}/_v2/ContentGenDashboardV2.tsx`)).not.toContain(">Kill switch</Link>");
  });
});

describe("mots anglais relevés à l'écran", () => {
  it.each([
    [`${ECRANS}/geo/_v2/GeoCockpitV2.tsx`, /\n\s+Batch\n/],
    [`${ECRANS}/news/_v2/NewsControlV2.tsx`, /dans Policies/],
    ["src/components/admin/content-gen/GeoEventsBanner.tsx", /\(poll toutes/],
  ])("%s ne les porte plus", (chemin, motAnglais) => {
    expect(lire(chemin)).not.toMatch(motAnglais);
  });
});
