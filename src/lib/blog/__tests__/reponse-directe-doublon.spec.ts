import { describe, expect, it } from "vitest";
import { premierParagrapheNormalise, reponseDejaDansCorps } from "../reponse-directe-doublon";

const REP = "Un audit IA coûte entre 500 et 2 000 €.";

describe("reponseDejaDansCorps", () => {
  it("masque quand le corps commence par la réponse (balises, espaces, casse)", () => {
    const corps = `<p class="x">  <strong>un audit IA</strong>   coûte entre 500 et 2 000 €. </p><p>Suite</p>`;
    expect(reponseDejaDansCorps(corps, REP)).toBe(true);
  });
  it("affiche quand le premier paragraphe diffère", () => {
    expect(reponseDejaDansCorps("<p>Autre chose.</p><p>" + REP + "</p>", REP)).toBe(false);
  });
  it("comportement d'avant si corps vide ou réponse nulle", () => {
    expect(reponseDejaDansCorps("", REP)).toBe(false);
    expect(reponseDejaDansCorps(null, REP)).toBe(false);
    expect(reponseDejaDansCorps("<p>" + REP + "</p>", null)).toBe(false);
    expect(reponseDejaDansCorps("<h2>Titre</h2>", REP)).toBe(false);
  });
  it("accepte l'une des variantes de la réponse", () => {
    expect(reponseDejaDansCorps("<p>Variante</p>", REP, "variante")).toBe(true);
  });
  it("premierParagrapheNormalise", () => {
    expect(premierParagrapheNormalise("<h1>T</h1><P>A&nbsp; B</P>")).toBe("a b");
  });
});
