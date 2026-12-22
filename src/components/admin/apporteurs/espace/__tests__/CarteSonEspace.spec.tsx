/** IMP-25 : la carte « Son espace » de la fiche. */
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/features/apporteurs-reseau/emprunt/commandes", () => ({
  ouvrirEmpruntEnActionAction: vi.fn(),
  prolongerEmpruntAction: vi.fn(),
  quitterEmpruntAction: vi.fn(),
}));

import { CarteSonEspace, heureEmprunt } from "../CarteSonEspace";

describe("CarteSonEspace", () => {
  it("propose « Agir comme lui… », motif obligatoire et case de confirmation", () => {
    render(<CarteSonEspace apporteurId="a" nomComplet="Camille Roux" emprunt={null} />);
    expect(screen.getByText("Agir comme lui…")).toBeTruthy();
    expect((screen.getByLabelText(/Motif/) as HTMLSelectElement).required).toBe(true);
    expect((screen.getByRole("checkbox") as HTMLInputElement).required).toBe(true);
    expect(screen.queryByText("Prolonger 30 min")).toBeNull();
  });
  it("pendant un emprunt : heure d'échéance, Prolonger 30 min, Terminer l'emprunt", () => {
    const expireA = Math.floor(new Date("2026-12-17T13:30:00Z").getTime() / 1000);
    render(
      <CarteSonEspace
        apporteurId="a"
        nomComplet="Camille Roux"
        emprunt={{ mode: "action", expireA }}
      />,
    );
    expect(heureEmprunt(expireA)).toBe("14 h 30");
    expect(screen.getByText("Prolonger 30 min")).toBeTruthy();
    expect(screen.getByText("Terminer l'emprunt")).toBeTruthy();
    expect(document.body.textContent).toContain("vous agissez comme Camille Roux");
  });
});
