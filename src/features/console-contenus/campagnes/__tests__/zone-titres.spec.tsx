// @vitest-environment jsdom
// La zone « Sujets des articles » doit se voir comme un champ : même bordure et même fond que les
// autres champs du formulaire. Les règles sont lues dans les feuilles et appliquées au rendu réel.
import { readFileSync } from "node:fs";
import path from "node:path";
import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TitresNouvelle } from "../Titres";

vi.mock("../titres.css", () => ({}));
vi.mock("../titres-actions", () => ({ creerBrouillonTitres: vi.fn(), enregistrerTitres: vi.fn() }));

const css = ["../../contenus.css", "../campagnes.css", "../titres.css"]
  .map((f) => readFileSync(path.join(__dirname, f), "utf8"))
  .join("\n")
  .replace(/\/\*[\s\S]*?\*\//g, "");

/** Déclaration `prop` posée sur `el` par les règles des feuilles (la dernière qui s'applique). */
function declare(el: Element, prop: string): string | undefined {
  let valeur: string | undefined;
  for (const [, selecteurs, corps] of css.matchAll(/([^{}@]+)\{([^{}]*)\}/g)) {
    const vise = selecteurs!.split(",").some((s) => !s.includes("::") && el.matches(s.trim()));
    if (!vise) continue;
    const m = new RegExp(`(?:^|;)\\s*${prop}\\s*:\\s*([^;]+)`).exec(corps!);
    if (m) valeur = m[1]!.trim();
  }
  return valeur;
}

describe("zone de titres", () => {
  it("a la bordure et le fond des autres champs, et le contour au focus de la console", () => {
    const { container } = render(
      <div className="cc-app">
        <TitresNouvelle
          entrees={{
            theme: "offre:journee-ia",
            familles: ["guides"],
            region: null,
            nombre: 3,
            rythme: 1,
            debut: "2027-01-04",
          }}
          peutLancer
        />
        <section className="cc-nv">
          <select />
        </section>
      </div>,
    );
    const zone = container.querySelector("textarea")!;
    const champ = container.querySelector("select")!;
    for (const prop of ["border", "border-radius", "background", "color"]) {
      expect(declare(champ, prop)).toBeDefined();
      expect(declare(zone, prop)).toBe(declare(champ, prop));
    }
    expect(css).toMatch(/\.cc-app :focus-visible\s*\{\s*outline: 3px solid/);
  });
});
