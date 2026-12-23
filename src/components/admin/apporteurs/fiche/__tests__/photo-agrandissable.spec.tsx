import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { PhotoAgrandissable } from "../PhotoAgrandissable";

afterEach(cleanup);

function monter() {
  render(
    <PhotoAgrandissable src="/x/pieces/p1" prenom="Awa" alt="Photo de Awa Diop" taille={96} />,
  );
  return screen.getByRole("button", { name: "Agrandir la photo de Awa" });
}

describe("PhotoAgrandissable", () => {
  it("s'ouvre au clic dans un dialogue modal et met le focus dans la fenêtre", () => {
    const vignette = monter();
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(vignette);
    const d = screen.getByRole("dialog");
    expect(d.getAttribute("aria-modal")).toBe("true");
    expect(d.getAttribute("aria-label")).toContain("Awa");
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Fermer" }));
  });

  it("se ferme à Échap et rend le focus à la vignette", () => {
    const vignette = monter();
    fireEvent.click(vignette);
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(vignette);
  });

  it("se ferme au bouton Fermer et rend le focus", () => {
    const vignette = monter();
    fireEvent.click(vignette);
    fireEvent.click(screen.getByRole("button", { name: "Fermer" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(vignette);
  });

  it("se ferme au clic sur le fond mais pas sur la photo", () => {
    fireEvent.click(monter());
    fireEvent.click(screen.getAllByRole("img")[1]!);
    expect(screen.getByRole("dialog")).toBeTruthy();
    fireEvent.click(screen.getByTestId("fond-photo"));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
