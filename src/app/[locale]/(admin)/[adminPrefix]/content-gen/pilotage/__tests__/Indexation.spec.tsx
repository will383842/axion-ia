import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Indexation, SitemapsSante } from "../_v2/Indexation";

describe("Indexation", () => {
  it("source illisible : « indisponible », pas 0", () => {
    render(<Indexation donnees={null} />);
    expect(screen.getByText("indisponible")).toBeTruthy();
  });
  it("affiche les groupes, les canoniques et les erreurs enrichies", () => {
    render(
      <Indexation
        donnees={{
          total: 1,
          parCouverture: [{ cle: "explore_non_indexe", nombre: 1, exemples: ["/fr/blog/a"] }],
          parType: [{ type: "article", total: 1, nonIndexees: 1 }],
          canoniquesDivergentes: [
            {
              chemin: "/fr/blog/a",
              canoniqueGoogle: "https://x/g",
              canoniqueDeclaree: "https://x/d",
            },
          ],
          enrichis: [
            {
              chemin: "/fr/blog/a",
              resumes: [{ type: "FAQ", elements: 1, erreurs: 2, avertissements: 0 }],
            },
          ],
        }}
      />,
    );
    expect(screen.getByText("Vues par Google mais pas retenues")).toBeTruthy();
    expect(screen.getByText("https://x/g")).toBeTruthy();
    expect(screen.getByText("2 erreur(s)")).toBeTruthy();
  });
});

describe("SitemapsSante", () => {
  it("éteint : n'invente aucun chiffre", () => {
    render(<SitemapsSante donnees={{ etat: "eteint" }} />);
    expect(screen.getByText(/lecture des plans du site est éteinte/)).toBeTruthy();
  });
  it("plus de colonne « présentes dans Google » : seulement les adresses envoyées, avec renvoi aux raisons ; lecture inconnue « indisponible »", () => {
    render(
      <SitemapsSante
        donnees={{
          etat: "ok",
          sitemaps: [
            {
              chemin: "https://axion-ia.com/s.xml",
              erreurs: 0,
              avertissements: 0,
              enAttente: false,
              estIndex: false,
              derniereLecture: null,
              contenus: [{ type: "web", soumises: 10 }],
            },
          ],
        }}
      />,
    );
    expect(screen.queryByText("Adresses présentes dans Google")).toBeNull();
    expect(screen.getByText("Adresses envoyées")).toBeTruthy();
    expect(screen.getByText("10")).toBeTruthy();
    expect(screen.getByText(/raison par raison/)).toBeTruthy();
    // Dernière lecture inconnue : « indisponible », jamais une date inventée.
    expect(screen.getByText("indisponible")).toBeTruthy();
  });
});
