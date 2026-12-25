// Lot I (point 2 et 3) : à 390 et 360 px le formulaire d'un challenge ne fait pas défiler la page. Le <fieldset> des cartes
// de l'affiche a une largeur minimale « au contenu » par défaut : la liste « point de départ du délai » (longues options)
// l'élargissait au-delà de l'écran. Mesuré en navigateur : 447 px de large pour 390 avant, 390 après.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/features/apporteurs-reseau/actions-challenges-console", () => ({
  enregistrerBrouillonAction: vi.fn(),
}));

import { FormulaireChallenge } from "../FormulaireChallenge";

describe("FormulaireChallenge à l'écran étroit", () => {
  const html = renderToStaticMarkup(
    <FormulaireChallenge
      initial={{
        titre: "",
        debutLe: "",
        finLe: "",
        paiementJusquAu: "",
        produit: "journee-ia",
        critere: "facturees_dans_la_periode",
        seuil: "",
        primeHt: "",
        reglement: "",
      }}
    />,
  );

  it("le cadre des cartes peut rétrécir sous la largeur de ses options", () => {
    expect(html).toMatch(/<fieldset[^>]*class="[^"]*\bmin-w-0\b/);
  });

  it("la liste du point de départ peut rétrécir aussi", () => {
    expect(html).toMatch(/<select[^>]*class="[^"]*\bmin-w-0\b/);
  });
});
