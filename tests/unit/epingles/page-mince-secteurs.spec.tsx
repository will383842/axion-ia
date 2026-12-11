import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Plan § 3.1, « page mince » : sur le hub `/fr/secteurs` (220 lignes, peu de blocs), le bloc
 * « Infographies » ne doit pas devenir le contenu principal. Garde STRUCTURELLE (vitest n'a pas de
 * mise en page, donc pas de mesure en pixels) : le bloc est le DERNIER élément éditorial de la
 * page, après la grille des secteurs et après les crédits photo ; il n'est jamais dans le héros
 * (`media`) ni avant lui, donc sous la première hauteur d'écran (768 px) dès que la grille des dix
 * secteurs est rendue.
 */
const code = readFileSync(join(process.cwd(), "src/app/[locale]/secteurs/page.tsx"), "utf8");
const rendu = code.slice(code.indexOf("return (\n    <>"));

describe("hub /fr/secteurs : place du bloc « Infographies »", () => {
  it("la page importe et rend le composant avec son chemin FR", () => {
    expect(code).toMatch(
      /import \{ InfographiesDeLaPage \} from "@\/components\/epingles\/InfographiesDeLaPage"/,
    );
    expect(rendu).toMatch(/<InfographiesDeLaPage[^>]*chemin="\/fr\/secteurs"/);
  });

  it("il est APRÈS le dernier bloc éditorial (dernière section) et le bouton collant", () => {
    const pos = rendu.indexOf("<InfographiesDeLaPage");
    expect(pos).toBeGreaterThan(rendu.lastIndexOf("</Section>"));
    expect(pos).toBeGreaterThan(rendu.indexOf("<StickyMobileCta"));
  });

  it("il n'est pas dans le héros ni avant la grille des secteurs", () => {
    const pos = rendu.indexOf("<InfographiesDeLaPage");
    expect(pos).toBeGreaterThan(rendu.indexOf("CLIENT_SECTORS.map"));
    expect(pos).toBeGreaterThan(rendu.indexOf("Photos d'illustration"));
    expect(rendu.slice(0, rendu.indexOf("<Section"))).not.toContain("InfographiesDeLaPage");
  });

  it("la page garde son ISR (jamais dynamique)", () => {
    expect(code).toMatch(/^export const revalidate = 3600;/m);
  });
});
