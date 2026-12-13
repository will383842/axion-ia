/**
 * Lot R6 : la taille d'audience envoyée aux prompts est la taille réelle (toutes les organisations).
 */
import { describe, it, expect } from "vitest";
import { taillePourPrompt } from "../positionnement";

describe("taillePourPrompt", () => {
  it("rend la taille réelle : ETI et grande entreprise ne sont plus ramenées à PME", () => {
    expect(taillePourPrompt("ETI")).toBe("ETI");
    expect(taillePourPrompt("GRANDE_ENTREPRISE")).toBe("GRANDE_ENTREPRISE");
  });
  it("garde TPE et PME", () => {
    expect(taillePourPrompt("TPE")).toBe("TPE");
    expect(taillePourPrompt("PME")).toBe("PME");
  });
  it("prend la valeur par défaut quand rien n'est donné", () => {
    expect(taillePourPrompt(undefined)).toBe("PME");
    expect(taillePourPrompt(undefined, "entreprise")).toBe("entreprise");
  });
});
