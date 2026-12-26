/** Liste filtrée « Contrats sans preuve » : les administrateurs seulement voient des noms. */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ListeContratsSansPreuve } from "@/components/admin/apporteurs/v10/ListeContratsSansPreuve";

describe("liste des contrats sans preuve", () => {
  it("vide : le dit", () => {
    expect(renderToStaticMarkup(<ListeContratsSansPreuve base="/b" lignes={[]} />)).toContain(
      "Rien à traiter",
    );
  });
  it("deux apporteurs : chacun mène à SA fiche, onglet Contrat", () => {
    const html = renderToStaticMarkup(
      <ListeContratsSansPreuve
        base="/b"
        lignes={[
          { id: "a1", nom: "Alpha Un", etat: "Actif" },
          { id: "a2", nom: "Beta Deux", etat: "Terminé" },
        ]}
      />,
    );
    expect(html).toContain('href="/b/a1?onglet=contrat"');
    expect(html).toContain('href="/b/a2?onglet=contrat"');
  });
});
