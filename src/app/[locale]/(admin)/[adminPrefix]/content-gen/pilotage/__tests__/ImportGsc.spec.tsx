import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/actions/content-gen/pilotage-import-gsc", () => ({
  importerExportGsc: async () => {},
}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { ImportGscVue } from "../_v2/ImportGsc";

describe("ImportGscVue", () => {
  it("éteint : pas de formulaire, message clair", () => {
    const h = renderToStaticMarkup(<ImportGscVue actif={false} autorise dernier={null} />);
    expect(h).not.toContain("<form");
    expect(h).toContain("éteint");
  });
  it("allumé : un seul formulaire natif avec un champ fichier", () => {
    const h = renderToStaticMarkup(<ImportGscVue actif autorise dernier={null} />);
    expect(h).toContain('type="file"');
    expect(h.match(/<form/g)).toHaveLength(1);
    expect(h).toContain("Aucun export déposé");
  });
  it("dernier dépôt affiché ; illisible = « indisponible », jamais 0", () => {
    const h = renderToStaticMarkup(
      <ImportGscVue
        actif
        autorise
        dernier={{
          importeLe: "2026-12-07T10:00:00.000Z",
          type: "gsc_pages_motif",
          motif: "introuvable_404",
        }}
      />,
    );
    expect(h).toContain("motif d&#x27;exclusion");
    expect(h).not.toContain("introuvable_404"); // libellé français, jamais le code brut
    expect(renderToStaticMarkup(<ImportGscVue actif autorise dernier="indisponible" />)).toContain(
      "indisponible",
    );
  });
  it("hors administrateur : aucun formulaire, même allumé", () => {
    const h = renderToStaticMarkup(<ImportGscVue actif dernier={null} />);
    expect(h).not.toContain("<form");
    expect(h).not.toContain('type="file"');
    expect(h).toContain("réservé aux administrateurs");
  });
});
