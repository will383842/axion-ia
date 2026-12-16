import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { HistoriquePieces, type PieceHistoriqueAffichee } from "../HistoriquePieces";

afterEach(cleanup);

const base: PieceHistoriqueAffichee = {
  id: "p1",
  type: "identite",
  libelle: null,
  statut: "conforme",
  nomFichier: "carte-identite-dupont.jpg",
  deposeeLe: "01/12/2026",
  remplaceeLe: null,
  purgee: false,
  deposeePar: null,
  lienOuvrir: "/x/pieces/p1",
};

describe("HistoriquePieces", () => {
  it("une version remplacée s'affiche avec « Ouvrir »", () => {
    render(<HistoriquePieces pieces={[{ ...base, remplaceeLe: "02/12/2026" }]} />);
    expect(screen.getByText(/remplacée le 02\/12\/2026/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Ouvrir" }).getAttribute("href")).toBe("/x/pieces/p1");
  });

  it("une version courante n'est pas répétée : elle est dans la liste des pièces", () => {
    const { container } = render(<HistoriquePieces pieces={[base]} />);
    expect(container.innerHTML).toBe("");
  });

  it("une version purgée n'a pas de lien", () => {
    render(<HistoriquePieces pieces={[{ ...base, remplaceeLe: "02/12/2026", purgee: true }]} />);
    expect(screen.queryByRole("link", { name: "Ouvrir" })).toBeNull();
    expect(screen.getByText("Fichier effacé")).toBeTruthy();
  });

  it("dit qui a déposé, et ne montre aucun nom de fichier", () => {
    const { container } = render(
      <HistoriquePieces
        pieces={[
          {
            ...base,
            type: "autre",
            libelle: "Procuration",
            deposeePar: "Alice Admin",
            remplaceeLe: "02/12/2026",
          },
        ]}
      />,
    );
    expect(screen.getByText(/par Alice Admin/)).toBeTruthy();
    expect(screen.getByText(/Autre : Procuration/)).toBeTruthy();
    expect(container.innerHTML).not.toContain("carte-identite-dupont");
  });

  it("une photo n'affiche pas « à vérifier »", () => {
    render(
      <HistoriquePieces
        pieces={[{ ...base, type: "photo", statut: "deposee", remplaceeLe: "02/12/2026" }]}
      />,
    );
    expect(screen.queryByText(/à vérifier/i)).toBeNull();
  });
});
