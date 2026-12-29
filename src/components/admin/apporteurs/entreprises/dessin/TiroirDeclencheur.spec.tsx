// @vitest-environment jsdom
// Un geste réussi referme le tiroir : sans cela le message de la page resterait caché derrière.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { FournisseurConfirmation, useConfirmation, ZoneConfirmation } from "../ConfirmationReponse";
import { TiroirDeclencheur } from "./TiroirDeclencheur";

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function Geste() {
  const c = useConfirmation();
  return (
    <button type="button" onClick={() => c?.annoncer("Note enregistrée.")}>
      Enregistrer
    </button>
  );
}

describe("tiroir et confirmation de la page", () => {
  it("se referme quand le geste est annoncé, et le message reçoit le focus", () => {
    vi.useFakeTimers();
    render(
      <FournisseurConfirmation onglet="a">
        <ZoneConfirmation />
        <TiroirDeclencheur declencheur={{ type: "bouton", libelle: "Ouvrir" }} titre="Titre">
          <Geste />
        </TiroirDeclencheur>
      </FournisseurConfirmation>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Ouvrir" }));
    const dialogue = document.querySelector("dialog")!;
    expect(dialogue.open).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer", hidden: true }));
    act(() => vi.runAllTimers());
    expect(dialogue.open).toBe(false);
    expect(document.activeElement?.textContent).toBe("Note enregistrée.");
  });
});
