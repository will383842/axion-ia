// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { FormulaireAvecRefus } from "./FormulaireAvecRefus";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const MOTIF = "un motif de vingt caractères";

function monter(
  action: Parameters<typeof FormulaireAvecRefus>[0]["action"],
  confirmation?: string,
) {
  render(
    <FormulaireAvecRefus action={action} {...(confirmation ? { confirmation } : {})}>
      <label htmlFor="m">Motif</label>
      <input id="m" name="motif" />
      <button type="submit" name="intention" value="publier">
        Publier
      </button>
    </FormulaireAvecRefus>,
  );
  return screen.getByLabelText("Motif") as HTMLInputElement;
}

describe("FormulaireAvecRefus", () => {
  it("après un refus, le motif tapé reste dans le champ et le refus s'affiche", async () => {
    const action = vi.fn().mockResolvedValue({ ok: false, message: "Refusé : note trop basse." });
    const champ = monter(action);
    fireEvent.change(champ, { target: { value: MOTIF } });
    fireEvent.click(screen.getByRole("button", { name: "Publier" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("note trop basse"));
    await waitFor(() => expect(champ.value).toBe(MOTIF));
    expect(MOTIF.length).toBeGreaterThanOrEqual(20);
  });

  it("au succès, la saisie est vidée", async () => {
    const action = vi.fn().mockResolvedValue({ ok: true });
    const champ = monter(action);
    fireEvent.change(champ, { target: { value: MOTIF } });
    fireEvent.click(screen.getByRole("button", { name: "Publier" }));
    await waitFor(() => expect(action).toHaveBeenCalled());
    await waitFor(() => expect(champ.value).toBe(""));
  });

  it("le bouton d'envoi d'origine (nom et valeur) est transmis dans le FormData", async () => {
    const action = vi.fn().mockResolvedValue({ ok: true });
    const champ = monter(action);
    fireEvent.change(champ, { target: { value: MOTIF } });
    fireEvent.click(screen.getByRole("button", { name: "Publier" }));
    await waitFor(() => expect(action).toHaveBeenCalled());
    const donnees = action.mock.calls[0]![1] as FormData;
    expect(donnees.get("motif")).toBe(MOTIF);
    expect(donnees.get("intention")).toBe("publier");
  });

  it("confirm à false : rien n'est envoyé et la saisie reste", () => {
    vi.spyOn(window, "confirm").mockReturnValue(false);
    const action = vi.fn();
    const champ = monter(action, "Sûr ?");
    fireEvent.change(champ, { target: { value: MOTIF } });
    fireEvent.click(screen.getByRole("button", { name: "Publier" }));
    expect(action).not.toHaveBeenCalled();
    expect(champ.value).toBe(MOTIF);
  });
});
