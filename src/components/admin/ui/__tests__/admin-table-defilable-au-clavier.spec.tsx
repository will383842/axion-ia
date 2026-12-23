// Un tableau qui déborde en largeur (téléphone) défile : il doit donc être atteignable au clavier
// (axe `scrollable-region-focusable`, impact « serious »).
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { AdminTable } from "../AdminTable";

const rendu = (caption?: string): string =>
  renderToStaticMarkup(
    <AdminTable
      columns={[{ key: "a", header: "A", cell: (l: { id: string }) => l.id }]}
      rows={[{ id: "1" }]}
      getRowId={(l) => l.id}
      {...(caption === undefined ? {} : { caption })}
    />,
  );

describe("AdminTable : zone défilante au clavier", () => {
  it("le conteneur défilant reçoit le focus et porte le nom du tableau", () => {
    const html = rendu("Dépenses par poste");
    expect(html).toMatch(/^<div[^>]*role="group"/);
    expect(html).toMatch(/^<div[^>]*aria-label="Dépenses par poste"/);
    expect(html).toMatch(/^<div[^>]*tabindex="0"/);
  });

  it("sans légende, il reste nommé", () => {
    expect(rendu()).toMatch(/^<div[^>]*aria-label="Tableau"/);
  });
});
