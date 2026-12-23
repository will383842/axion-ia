// Le message déplié d'une ligne : panneau fixe (jamais rogné par le wrapper du tableau),
// lien vers la fiche, fermeture au clavier, au clic extérieur et au défilement.

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { MessageCandidat } from "./MessageCandidat";

function monter() {
  return render(
    <div>
      <MessageCandidat extrait="Bonjour, je candidate." nom="Marie Durand" fiche="/fr/x/fiche/s1" />
      <p>dehors</p>
    </div>,
  );
}
const ouvrir = () => fireEvent.click(screen.getByRole("button", { name: /Message de Marie/ }));

afterEach(cleanup);

describe("message d'une ligne", () => {
  it("fermé par défaut, ouvert au clic, en position fixe avec le lien « Voir la fiche »", () => {
    monter();
    expect(screen.queryByRole("dialog")).toBeNull();
    ouvrir();
    const panneau = screen.getByRole("dialog");
    expect(panneau.className).toContain("fixed");
    expect(panneau.className).not.toContain("absolute");
    expect(panneau.textContent).toContain("Bonjour, je candidate.");
    expect(screen.getByRole("link", { name: "Voir la fiche" }).getAttribute("href")).toBe(
      "/fr/x/fiche/s1",
    );
  });

  it("se ferme sur Échap, clic extérieur, défilement et redimensionnement", () => {
    monter();
    ouvrir();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    ouvrir();
    fireEvent.mouseDown(screen.getByText("dehors"));
    expect(screen.queryByRole("dialog")).toBeNull();
    ouvrir();
    fireEvent.scroll(window);
    expect(screen.queryByRole("dialog")).toBeNull();
    ouvrir();
    fireEvent(window, new Event("resize"));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("s'ouvre vers le haut quand le bas de l'écran manque de place", () => {
    monter();
    const bouton = screen.getByRole("button", { name: /Message de Marie/ });
    bouton.getBoundingClientRect = () =>
      ({ top: 700, bottom: 720, left: 50, right: 200, width: 150, height: 20 }) as DOMRect;
    Object.defineProperty(window, "innerHeight", { value: 768, configurable: true });
    fireEvent.click(bouton);
    expect(screen.getByRole("dialog").style.transform).toContain("translateY(-100%)");
  });
});
