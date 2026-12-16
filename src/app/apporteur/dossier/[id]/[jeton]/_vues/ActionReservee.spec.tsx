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

// Contraste : l'encart pose son PROPRE fond (blanc) et son propre texte (jeton --color-fg,
// brun très foncé, environ 17:1), donc il reste lisible même posé sur un fond terracotta ou foncé. Un texte
// gris (text-fg-muted) sans fond propre devenait illisible sur ces fonds.
describe("ActionReservee — contraste", () => {
  const html = renderToStaticMarkup(<ActionReservee libelle="Déclarer une entreprise" />);
  const classes = new DOMParser()
    .parseFromString(html, "text/html")
    .querySelector("[data-action-reservee]")!
    .className.split(/\s+/);

  it("porte son propre fond et un texte foncé, indépendants du fond parent", () => {
    expect(classes).toContain("bg-paper");
    expect(classes).toContain("text-fg");
  });

  it("n'utilise plus un texte atténué qui dépend du fond parent", () => {
    expect(classes).not.toContain("text-fg-muted");
    expect(classes).not.toContain("text-fg-soft");
  });
});
