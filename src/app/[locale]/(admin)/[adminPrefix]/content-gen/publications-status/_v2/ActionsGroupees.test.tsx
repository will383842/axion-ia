// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ActionsGroupees } from "./ActionsGroupees";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const resultat = (message: string) => ({ ok: true as const, message });

describe("ActionsGroupees", () => {
  it("les deux champs sont obligatoires, par pas de 1", () => {
    render(<ActionsGroupees approuver={vi.fn()} rejeter={vi.fn()} limite={20} />);
    for (const nom of ["Score min", "Score max"]) {
      const champ = screen.getByLabelText(nom) as HTMLInputElement;
      expect(champ.required).toBe(true);
      expect(champ.step).toBe("1");
    }
  });

  it("la confirmation cite le score saisi", () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const approuver = vi.fn();
    render(<ActionsGroupees approuver={approuver} rejeter={vi.fn()} limite={20} />);
    fireEvent.change(screen.getByLabelText("Score min"), { target: { value: "82" } });
    fireEvent.click(screen.getByRole("button", { name: /Approuver/ }));
    expect(confirm.mock.calls[0]?.[0]).toContain("82");
    expect(approuver).not.toHaveBeenCalled();
  });

  it("affiche la phrase d'approbation renvoyée", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const approuver = vi
      .fn()
      .mockResolvedValue(
        resultat(
          "12 articles approuvés. Ils partiront en publication selon les contrôles habituels.",
        ),
      );
    render(<ActionsGroupees approuver={approuver} rejeter={vi.fn()} limite={20} />);
    fireEvent.click(screen.getByRole("button", { name: /Approuver/ }));
    await waitFor(() =>
      expect(
        screen.getByText(
          "12 articles approuvés. Ils partiront en publication selon les contrôles habituels.",
        ),
      ).toBeTruthy(),
    );
  });

  it("affiche le refus du serveur", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const rejeter = vi.fn().mockResolvedValue({
      ok: false,
      message: "Indiquez un score entre 0 et 100. Rien n'a été modifié.",
    });
    render(<ActionsGroupees approuver={vi.fn()} rejeter={rejeter} limite={20} />);
    fireEvent.click(screen.getByRole("button", { name: /Rejeter/ }));
    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toContain("Rien n'a été modifié"),
    );
  });
});
