/** Le haut de page montre une grande scène : une par page, jamais deux fois la même. */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { SceneHumaine } from "../illustrations/SceneHumaine";
import { SCENES_HUMAINES } from "../illustrations/scenes-humaines";
import { REGISTRE } from "../registre";

describe("grandes scènes du haut de page", () => {
  it("chaque page du registre a la sienne, et aucune scène n'est orpheline", () => {
    expect(Object.keys(SCENES_HUMAINES).sort()).toEqual(REGISTRE.map((e) => e.slug).sort());
  });

  it("aucune scène en double", () => {
    const lignes = Object.values(SCENES_HUMAINES).map((l) => l.join("|"));
    expect(new Set(lignes).size).toBe(lignes.length);
  });

  it("chaque scène se dessine, avec une description propre", () => {
    const dessins = REGISTRE.map((e) => renderToStaticMarkup(<SceneHumaine slug={e.slug} />));
    expect(new Set(dessins).size).toBe(dessins.length);
    for (const d of dessins) expect(d).toMatch(/<svg[^>]*(role="img"|aria-hidden="true")/);
  });
});
