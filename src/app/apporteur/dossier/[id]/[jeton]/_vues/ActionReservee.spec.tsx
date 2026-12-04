// L'encart « action réservée » : du texte seulement, rien à cliquer ni à envoyer.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ActionReservee } from "./ActionReservee";

describe("ActionReservee", () => {
  const html = renderToStaticMarkup(<ActionReservee libelle="Déclarer une entreprise" />);
  const doc = new DOMParser().parseFromString(html, "text/html");

  it("dit en français simple ce que l'apporteur voit", () => {
    expect(doc.body.textContent).toBe(
      "Ici, l'apporteur voit le bouton « Déclarer une entreprise ». Il ne fonctionne pas dans la vue administrateur.",
    );
  });

  it("ne contient aucun élément interactif", () => {
    expect(
      doc.querySelectorAll("button, a, input, form, select, textarea, [tabindex], [onclick]"),
    ).toHaveLength(0);
  });
});
