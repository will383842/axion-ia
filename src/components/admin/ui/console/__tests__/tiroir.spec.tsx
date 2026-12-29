// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Tiroir } from "../Tiroir";

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});
afterEach(cleanup);

describe("tiroir de la console", () => {
  it("s'ouvre, se ferme par la croix, par Échap et par le fond, pas par un clic dedans", () => {
    const fermer = vi.fn();
    render(
      <Tiroir titre="Garage Mercier" ouvert fermer={fermer}>
        <p>détail</p>
      </Tiroir>,
    );
    const dialogue = screen.getByRole("dialog", { name: "Garage Mercier" });
    expect((dialogue as HTMLDialogElement).open).toBe(true);
    fireEvent.click(screen.getByText("détail"));
    expect(fermer).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Fermer" }));
    fireEvent(dialogue, new Event("cancel", { cancelable: true }));
    fireEvent.click(dialogue);
    expect(fermer).toHaveBeenCalledTimes(3);
  });

  it("annuler le choix d'un fichier dans le tiroir ne le ferme pas", () => {
    const fermer = vi.fn();
    render(
      <Tiroir titre="Pièce" ouvert fermer={fermer}>
        <input type="file" aria-label="Pièce à déposer" />
      </Tiroir>,
    );
    fireEvent(
      screen.getByLabelText("Pièce à déposer"),
      new Event("cancel", { bubbles: true, cancelable: false }),
    );
    expect(fermer).not.toHaveBeenCalled();
  });

  it("fermé : le dialogue n'est pas ouvert", () => {
    const { container } = render(
      <Tiroir titre="T" ouvert={false} fermer={() => {}}>
        x
      </Tiroir>,
    );
    expect(container.querySelector("dialog")!.open).toBe(false);
  });
});
