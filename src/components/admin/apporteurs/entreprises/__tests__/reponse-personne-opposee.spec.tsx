// Recette CRM, défaut 5 : « Sans suite » n'est proposée que pour une personne opposée, sans « Bien reçu ».
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/features/apporteurs-reseau/actions-presentations", () => ({
  apercuReponseAction: vi.fn(),
  repondreAction: vi.fn(),
}));

import { ReponsePresentation } from "../ReponsePresentation";

describe("réponses de la console", () => {
  it("personne opposée : « Sans suite » remplace « Bien reçu »", () => {
    const opposee = renderToStaticMarkup(
      <ReponsePresentation id="p1" nomFamilleSuggere="" opposee />,
    );
    expect(opposee).toContain("Sans suite");
    expect(opposee).not.toContain("Bien reçu");
    const autre = renderToStaticMarkup(<ReponsePresentation id="p1" nomFamilleSuggere="" />);
    expect(autre).not.toContain("Sans suite");
    expect(autre).toContain("Bien reçu");
  });
});
