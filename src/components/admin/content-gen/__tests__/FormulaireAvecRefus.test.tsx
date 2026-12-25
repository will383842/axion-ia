// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { FormulaireAvecRefus } from "../FormulaireAvecRefus";

describe("FormulaireAvecRefus", () => {
  it("affiche à l'écran le refus renvoyé par l'action", async () => {
    const action = vi.fn(async () => ({ ok: false as const, message: "Déjà en cours." }));
    render(
      <FormulaireAvecRefus action={action}>
        <button type="submit">Rejouer</button>
      </FormulaireAvecRefus>,
    );
    expect(screen.queryByRole("alert")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Rejouer" }));
    const alerte = await waitFor(() => screen.getByRole("alert"));
    expect(alerte.textContent).toBe("Déjà en cours.");
  });

  it("un succès n'affiche rien", async () => {
    const action = vi.fn(async () => ({ ok: true as const }));
    render(
      <FormulaireAvecRefus action={action}>
        <button type="submit">Rejouer</button>
      </FormulaireAvecRefus>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Rejouer" }));
    await waitFor(() => expect(action).toHaveBeenCalled());
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
