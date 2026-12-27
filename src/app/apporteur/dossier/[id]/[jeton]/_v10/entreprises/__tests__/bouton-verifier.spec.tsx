/** Après la réponse, le clavier et le lecteur d'écran arrivent sur elle ; l'attente se voit. */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ pending: false }));
vi.mock("react-dom", async (vrai) => ({
  ...(await vrai<typeof import("react-dom")>()),
  useFormStatus: () => ({ pending: h.pending }),
}));

import { BoutonVerifier } from "../BoutonVerifier";

const page = (repondu: boolean) => (
  <form onSubmit={(e) => e.preventDefault()}>
    <p id="verifier-reponse" tabIndex={-1} />
    <BoutonVerifier repondu={repondu} />
  </form>
);
const reponse = () => document.getElementById("verifier-reponse");

afterEach(() => {
  cleanup();
  h.pending = false;
});

describe("BoutonVerifier", () => {
  it("sans réponse, le focus n'est pas déplacé", () => {
    render(page(false));
    expect(document.activeElement).toBe(document.body);
  });

  it("page affichée avec une réponse : le focus est sur elle", () => {
    render(page(true));
    expect(document.activeElement).toBe(reponse());
  });

  it("pendant l'envoi le bouton le dit sans perdre le focus ; ensuite il va à la réponse", () => {
    const vue = render(page(false));
    const bouton = screen.getByRole("button");
    bouton.focus();
    h.pending = true;
    vue.rerender(page(false));
    expect(bouton.textContent).toBe("Vérification en cours…");
    expect(bouton.getAttribute("aria-disabled")).toBe("true");
    expect(document.activeElement).toBe(bouton);
    // Un second appui est ignoré.
    expect(fireEvent.click(bouton)).toBe(false);
    h.pending = false;
    vue.rerender(page(true));
    expect(bouton.textContent).toBe("Vérifier");
    expect(document.activeElement).toBe(reponse());
  });

  it("deux fois la même réponse : le focus y revient", () => {
    const vue = render(page(true));
    screen.getByRole("button").focus();
    h.pending = true;
    vue.rerender(page(true));
    h.pending = false;
    vue.rerender(page(true));
    expect(document.activeElement).toBe(reponse());
  });
});
