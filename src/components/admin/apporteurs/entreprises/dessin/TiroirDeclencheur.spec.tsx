// @vitest-environment jsdom
// Un geste réussi referme le tiroir : sans cela le message de la page resterait caché derrière.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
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

  it("repart d'un contenu neuf après une réussite : pas de tiroir vide au second passage", () => {
    function Unique() {
      const c = useConfirmation();
      const [fait, setFait] = useState(false);
      if (fait) return null;
      return (
        <button
          type="button"
          onClick={() => {
            setFait(true);
            c?.annoncer("Pris en charge.");
          }}
        >
          Prendre
        </button>
      );
    }
    render(
      <FournisseurConfirmation onglet="a">
        <ZoneConfirmation />
        <TiroirDeclencheur declencheur={{ type: "bouton", libelle: "Ouvrir" }} titre="Titre">
          <Unique />
        </TiroirDeclencheur>
      </FournisseurConfirmation>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Ouvrir" }));
    fireEvent.click(screen.getByRole("button", { name: "Prendre", hidden: true }));
    fireEvent.click(screen.getByRole("button", { name: "Ouvrir" }));
    expect(screen.getByRole("button", { name: "Prendre", hidden: true })).toBeTruthy();
  });

  it("fermer « Répondre » laisse ouverte la fiche de l'entreprise", () => {
    render(
      <TiroirDeclencheur declencheur={{ type: "bouton", libelle: "Fiche" }} titre="Fiche">
        <TiroirDeclencheur declencheur={{ type: "bouton", libelle: "Répondre" }} titre="Réponse">
          <p>formulaire</p>
        </TiroirDeclencheur>
      </TiroirDeclencheur>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Fiche" }));
    fireEvent.click(screen.getByRole("button", { name: "Répondre", hidden: true }));
    const [fiche, reponse] = document.querySelectorAll("dialog");
    // Le navigateur émet `close` sur le tiroir du dedans ; React le fait remonter au premier.
    fireEvent(reponse!, new Event("close"));
    expect(reponse!.open).toBe(false);
    expect(fiche!.open).toBe(true);
  });
});

describe("message écrit sur la page après une redirection", () => {
  // Un objet neuf par réponse du serveur : deux refus identiques ferment tous les deux le tiroir.
  const refus = () => ({ message: "Refusé." });
  it("son arrivée ferme la fenêtre qui le cachait, à chaque fois", () => {
    const vue = (r: { message: string } | null) => (
      <TiroirDeclencheur declencheur={{ type: "bouton", libelle: "Ouvrir" }} titre="T" retour={r}>
        x
      </TiroirDeclencheur>
    );
    const { rerender } = render(vue(null));
    const d = document.querySelector("dialog")!;
    for (let i = 0; i < 2; i++) {
      fireEvent.click(screen.getByRole("button", { name: "Ouvrir" }));
      expect(d.open).toBe(true);
      rerender(vue(refus()));
      expect(d.open).toBe(false);
    }
  });
});
