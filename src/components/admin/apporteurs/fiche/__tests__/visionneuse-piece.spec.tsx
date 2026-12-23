// Lot 39 — la console ouvre la pièce en grand : zoom (boutons, molette), ajuster, PDF en lien (pas d'iframe).
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";

import { VisionneusePiece, estImageDepuisNom } from "../VisionneusePiece";

beforeAll(() => {
  // jsdom ne connaît pas <dialog>.showModal
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function close() {
    this.removeAttribute("open");
    this.dispatchEvent(new Event("close"));
  };
});
afterEach(cleanup);

describe("VisionneusePiece", () => {
  it("reconnaît les images par leur nom", () => {
    expect(estImageDepuisNom("cni.JPG")).toBe(true);
    expect(estImageDepuisNom("kbis.pdf")).toBe(false);
  });

  it("image : Agrandir ouvre la visionneuse, + / − / Ajuster / molette changent le zoom", () => {
    render(<VisionneusePiece lien="/x/pieces/1" nomFichier="cni.jpg" libelle="Pièce d'identité" />);
    fireEvent.click(screen.getByRole("button", { name: "Agrandir" }));
    const img = screen.getByAltText(/Pièce d'identité/) as HTMLImageElement;
    expect(img.getAttribute("src")).toBe("/x/pieces/1");
    expect(screen.getByText("100 %")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Zoom avant" }));
    expect(screen.getByText("140 %")).toBeTruthy();
    fireEvent.wheel(screen.getByRole("application"), { deltaY: -100 });
    expect(screen.getByText(/^1(6[0-9]|5[0-9]) %$/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Ajuster" }));
    expect(screen.getByText("100 %")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Zoom arrière" }));
    expect(screen.getByText("100 %")).toBeTruthy(); // jamais sous 100 %
  });

  it("PDF : lien nouvel onglet, aucun iframe, sans boutons de zoom d'image", () => {
    render(<VisionneusePiece lien="/x/pieces/2" nomFichier="kbis.pdf" libelle="Kbis" />);
    fireEvent.click(screen.getByRole("button", { name: "Agrandir" }));
    const lien = screen.getByRole("link", { name: "Ouvrir dans un nouvel onglet" });
    expect(lien.getAttribute("href")).toBe("/x/pieces/2");
    expect(lien.getAttribute("target")).toBe("_blank");
    expect(lien.getAttribute("rel")).toContain("noopener");
    expect(document.querySelector("iframe")).toBeNull();
    expect(screen.queryByRole("button", { name: "Zoom avant" })).toBeNull();
  });
});
