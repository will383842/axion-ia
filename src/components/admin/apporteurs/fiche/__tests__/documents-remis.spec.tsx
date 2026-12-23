import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { DocumentsRemis } from "../DocumentsRemis";

const ligne = {
  documentId: "guide-demarrage",
  nom: "Guide de démarrage",
  versionNumero: 2,
  sha256: "b".repeat(64),
  quand: "Contrat signé",
  dernierEnvoi: new Date("2026-12-02T10:00:00Z"),
  versionRetrouvable: true,
};
const rendre = (p: Record<string, unknown>) =>
  renderToStaticMarkup(
    createElement(DocumentsRemis, {
      baseDocuments: "/fr/console/apporteurs/documents",
      peutOuvrir: true,
      documents: [ligne],
      panne: false,
      ...p,
    }),
  );

describe("bloc « Documents remis »", () => {
  it("montre le document, sa version, le contexte, la date et un lien « Ouvrir » vers cette version", () => {
    const html = rendre({});
    expect(html).toContain("Documents remis");
    expect(html).toContain("Guide de démarrage");
    expect(html).toContain("version 2");
    expect(html).toContain("Contrat signé");
    expect(html).toContain(
      `/fr/console/apporteurs/documents/guide-demarrage?version=${"b".repeat(64)}`,
    );
    expect(html).toContain("Ouvrir");
  });
  it("version disparue du registre : pas de lien, le texte le dit", () => {
    const html = rendre({
      documents: [{ ...ligne, versionNumero: null, versionRetrouvable: false }],
    });
    expect(html).not.toContain("?version=");
    expect(html).toContain("(version non conservée)");
  });
  it("rôle sans accès à la route : pas de lien", () => {
    expect(rendre({ peutOuvrir: false })).not.toContain("Ouvrir");
  });
  it("aucun document remis, et panne de lecture, se disent", () => {
    expect(rendre({ documents: [] })).toContain("Aucun document n&#x27;a encore été remis");
    expect(rendre({ documents: [], panne: true })).toContain("illisible");
  });
});
