// Un lien inerte n'est jamais un <a> : il ne peut donc pas porter de jeton.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { LienInerte } from "./LienInerte";

describe("LienInerte", () => {
  it("rend le texte puis la mention, sans lien", () => {
    const html = renderToStaticMarkup(<LienInerte texte="Contrat signé (PDF)" />);
    const doc = new DOMParser().parseFromString(html, "text/html");
    expect(doc.body.textContent).toBe("Contrat signé (PDF) (lien actif pour l'apporteur)");
    expect(doc.querySelectorAll("a, button, form, input")).toHaveLength(0);
    expect(html).not.toContain("href");
    expect(html).not.toContain("/apporteur/dossier/");
  });
});
