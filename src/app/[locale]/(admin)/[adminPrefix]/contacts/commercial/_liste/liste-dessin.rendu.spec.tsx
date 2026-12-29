import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { CompteursParOnglet } from "@/features/commercial-application/liste-apporteurs-par-etape";

import { BarreEtapes, ListeDessin } from "./ListeDessin";

const compteurs = {
  "a-faire": 3,
  "a-appeler": 0,
  nouveaux: 2,
  "lien-envoye": 1,
  "sans-nouvelles": 1,
  "echange-reserve": 0,
  "a-noter": 0,
  "contrat-a-envoyer": 0,
  "contrat-envoye": 0,
  "a-contresigner": 1,
  signes: 0,
  clos: 4,
} as unknown as CompteursParOnglet;

describe("liste des candidats au nouveau dessin", () => {
  it("la barre additionne les étapes d'une famille, sans « À faire » ni « À appeler »", () => {
    const html = renderToStaticMarkup(
      <BarreEtapes compteurs={compteurs} lien={(o) => `?o=${o}`} />,
    );
    expect(html).toContain('aria-label="Nouveau : 2"');
    expect(html).toContain('aria-label="Échange : 2"');
    expect(html).toContain('aria-label="Clos : 4"');
    // Une famille vide n'a pas de segment à toucher ; elle reste dite dans la légende.
    expect(html).not.toContain('aria-label="Signés : 0"');
    expect(html).toContain("Signés");
    expect(html).toContain('href="?o=lien-envoye"');
  });

  it("chaque ligne garde les six cellules : case, personne, étape, date, message, action", () => {
    const cells = ["case", "personne", "etape", "date", "message", "action"].map((c) => (
      <span key={c}>cellule-{c}</span>
    ));
    const html = renderToStaticMarkup(
      <ListeDessin
        lignes={[{ id: "1", nom: "Camille Exemple", onglet: "nouveaux", cells }]}
        vide={<p>vide</p>}
      />,
    );
    for (const c of ["case", "personne", "etape", "date", "message", "action"]) {
      expect(html).toContain(`cellule-${c}`);
    }
    expect(html).not.toContain("<p>vide</p>");
    const sansMessage = renderToStaticMarkup(
      <ListeDessin
        lignes={[
          { id: "1", nom: "Camille Exemple", onglet: "nouveaux", avecMessage: false, cells },
        ]}
        vide={null}
      />,
    );
    expect(sansMessage).not.toContain("cellule-message");
    expect(sansMessage).toContain("cellule-action");
  });

  it("aucune ligne : l'état vide", () => {
    expect(renderToStaticMarkup(<ListeDessin lignes={[]} vide={<p>vide</p>} />)).toBe(
      "<p>vide</p>",
    );
  });
});
