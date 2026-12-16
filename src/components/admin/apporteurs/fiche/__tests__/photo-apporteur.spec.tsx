import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/dynamic", () => ({ default: () => () => null }));
vi.mock("@/features/apporteurs-reseau/actions-apporteurs", () => ({
  deposerPieceAdminAction: vi.fn(),
}));
vi.mock("../PhotoAgrandissable", () => ({
  PhotoAgrandissable: ({ src }: { src: string }) => <a href={src}>photo</a>,
}));

import { PhotoApporteur } from "../PhotoApporteur";

afterEach(cleanup);

const base = { apporteurId: "a", prenom: "Awa", nom: "Diop" };

describe("PhotoApporteur", () => {
  it("sans photo : cercle d'initiales et bouton « Ajouter une photo »", () => {
    render(<PhotoApporteur {...base} lienPhoto={null} peutDeposer />);
    expect(screen.getByText("AD")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Ajouter une photo" })).toBeTruthy();
  });

  it("avec photo et droit de déposer : lien protégé et « Remplacer la photo »", () => {
    render(<PhotoApporteur {...base} lienPhoto="/x/pieces/p1" peutDeposer />);
    expect(screen.getByRole("link").getAttribute("href")).toBe("/x/pieces/p1");
    expect(screen.getByRole("button", { name: "Remplacer la photo" })).toBeTruthy();
  });

  it("sans droit de déposer : initiales seules, ni lien ni bouton", () => {
    render(<PhotoApporteur {...base} lienPhoto="/x/pieces/p1" peutDeposer={false} />);
    expect(screen.getByText("AD")).toBeTruthy();
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });
});
