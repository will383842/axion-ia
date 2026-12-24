// @vitest-environment node
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ChampsIdentite } from "../ChampsIdentite";

describe("les deux formulaires d'ajout d'une personne", () => {
  it.each(["dossier-client/Onglets.tsx", "visio/VueCompteRendu.tsx"])("%s", (f) => {
    expect(readFileSync(`src/components/admin/${f}`, "utf8")).toMatch(/<ChampsIdentite\s/);
  });
});

it("les trois champs sont facultatifs", () => {
  const html = renderToStaticMarkup(<ChampsIdentite champ="c" etiquette="e" />);
  for (const nom of ["civilite", "prenom", "nomFamille"]) expect(html).toContain(`name="${nom}"`);
  expect(html).not.toContain("required");
});
