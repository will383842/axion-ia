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

  it("le score saisi reste après un succès (le formulaire n'est pas remis à 75)", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const approuver = vi.fn().mockResolvedValue(resultat("3 articles approuvés."));
    render(<ActionsGroupees approuver={approuver} rejeter={vi.fn()} limite={20} />);
    const champ = screen.getByLabelText("Score min") as HTMLInputElement;
    fireEvent.change(champ, { target: { value: "90" } });
    fireEvent.click(screen.getByRole("button", { name: /Approuver/ }));
    await waitFor(() => expect(screen.getByText("3 articles approuvés.")).toBeTruthy());
    expect(champ.value).toBe("90");
  });

  it("la saisie reste après un refus du serveur", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const rejeter = vi.fn().mockResolvedValue({ ok: false, message: "Refusé." });
    render(<ActionsGroupees approuver={vi.fn()} rejeter={rejeter} limite={20} />);
    const champ = screen.getByLabelText("Score max") as HTMLInputElement;
    fireEvent.change(champ, { target: { value: "30" } });
    fireEvent.click(screen.getByRole("button", { name: /Rejeter/ }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("Refusé."));
    expect(champ.value).toBe("30");
  });

  it("le bouton de rejet dit « ≤ max », comme le serveur (lte)", () => {
    render(<ActionsGroupees approuver={vi.fn()} rejeter={vi.fn()} limite={20} />);
    const bouton = screen.getByRole("button", { name: /Rejeter/ });
    expect(bouton.textContent).toContain("≤ max");
    expect(bouton.textContent).not.toContain("< max");
  });

  it("la confirmation du rejet cite le score saisi", () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    render(<ActionsGroupees approuver={vi.fn()} rejeter={vi.fn()} limite={20} />);
    fireEvent.change(screen.getByLabelText("Score max"), { target: { value: "37" } });
    fireEvent.click(screen.getByRole("button", { name: /Rejeter/ }));
    expect(confirm.mock.calls[0]?.[0]).toContain("37");
    expect(confirm.mock.calls[0]?.[0]).toContain("inférieur ou égal");
  });

  it("confirm à false : aucun envoi, ni approbation ni rejet", () => {
    vi.spyOn(window, "confirm").mockReturnValue(false);
    const approuver = vi.fn();
    const rejeter = vi.fn();
    render(<ActionsGroupees approuver={approuver} rejeter={rejeter} limite={20} />);
    fireEvent.click(screen.getByRole("button", { name: /Approuver/ }));
    fireEvent.click(screen.getByRole("button", { name: /Rejeter/ }));
    expect(approuver).not.toHaveBeenCalled();
    expect(rejeter).not.toHaveBeenCalled();
  });

  it.each(["", "150", "-3"])("aucune confirmation si le champ vaut %j", (valeur) => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    const approuver = vi.fn();
    render(<ActionsGroupees approuver={approuver} rejeter={vi.fn()} limite={20} />);
    fireEvent.change(screen.getByLabelText("Score min"), { target: { value: valeur } });
    fireEvent.click(screen.getByRole("button", { name: /Approuver/ }));
    expect(confirm).not.toHaveBeenCalled();
    expect(approuver).not.toHaveBeenCalled();
  });

  it("la zone de résultat existe avant tout envoi (aria-live), puis se remplit", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const approuver = vi.fn().mockResolvedValue(resultat("Fait."));
    render(<ActionsGroupees approuver={approuver} rejeter={vi.fn()} limite={20} />);
    const zone = screen.getAllByTestId("resultat-groupe")[0]!;
    expect(zone.getAttribute("aria-live")).toBe("polite");
    expect(zone.textContent).toBe("");
    fireEvent.click(screen.getByRole("button", { name: /Approuver/ }));
    await waitFor(() => expect(zone.textContent).toBe("Fait."));
    expect(screen.getAllByTestId("resultat-groupe")[0]).toBe(zone);
  });

  it("champs et boutons sont désactivés pendant l'envoi", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    let fin!: (r: { ok: true; message: string }) => void;
    const approuver = vi.fn().mockReturnValue(new Promise((r) => (fin = r)));
    render(<ActionsGroupees approuver={approuver} rejeter={vi.fn()} limite={20} />);
    fireEvent.click(screen.getByRole("button", { name: /Approuver/ }));
    await waitFor(() => expect(screen.getByRole("button", { name: /en cours/ })).toBeTruthy());
    for (const nom of ["Score min", "Score max"]) {
      expect((screen.getByLabelText(nom) as HTMLInputElement).disabled).toBe(true);
    }
    for (const b of screen.getAllByRole("button"))
      expect((b as HTMLButtonElement).disabled).toBe(true);
    fin(resultat("ok"));
    await waitFor(() =>
      expect((screen.getByLabelText("Score min") as HTMLInputElement).disabled).toBe(false),
    );
  });
});
