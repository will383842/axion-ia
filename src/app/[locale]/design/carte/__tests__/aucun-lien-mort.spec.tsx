// Les fiches de la démonstration sont fictives : aucun lien ne doit mener à une page `/fr/equipe/demo-*` (404).
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import Page from "../page";

describe("démonstration de la carte de France", () => {
  it("ne lie aucune fiche fictive à une page qui n'existe pas", () => {
    const html = renderToStaticMarkup(<Page />);
    // Contre-témoin : les fiches fictives sont bien rendues, sinon la garde ne regarde rien.
    expect(html).toContain('href="#demo-ana"');
    expect(html).not.toMatch(/href="[^"]*\/equipe\/demo-/);
  });
});
