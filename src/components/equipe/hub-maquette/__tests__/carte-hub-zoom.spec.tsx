// Zoom de la carte du hub (CARTE-14) : cadre, points et boutons fournis à l'îlot de zoom. Données FICTIVES.
// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

import type { FichePublique } from "@/lib/equipe";

import { CarteHub } from "../CarteHub";

class ObservateurFactice {
  observe() {}
  disconnect() {}
}
Object.defineProperty(globalThis, "ResizeObserver", {
  value: ObservateurFactice,
  configurable: true,
});
Object.defineProperty(HTMLElement.prototype, "clientWidth", { value: 560, configurable: true });
Object.defineProperty(window, "matchMedia", {
  value: (q: string) => ({
    matches: q.includes("reduce"),
    addEventListener() {},
    removeEventListener() {},
  }),
  configurable: true,
});

afterEach(cleanup);

const fiche = (slug: string, departement: string, accord: "f" | "m" | "n"): FichePublique => ({
  slug,
  categorie: "apporteur",
  estDirigeantPrincipal: false,
  accord,
  fonction: "",
  reponseQui: "",
  afficherSurCarte: true,
  nom: slug,
  initiales: "X",
  departement,
});

const FICHES = [fiche("alice", "38", "f"), fiche("bruno", "69", "m"), fiche("chloe", "13", "n")];

describe("CarteHub : zoom", () => {
  it("la zone de zoom contient le calque : le tracé et les points du serveur", () => {
    const { container } = render(<CarteHub fiches={FICHES} jsonLd={false} />);
    const zone = container.querySelector<HTMLElement>(".carte[data-zone-carte]");
    expect(zone).not.toBeNull();
    const calque = zone!.querySelector<HTMLElement>(":scope > [data-cadre-carte]");
    expect(calque).not.toBeNull();
    expect(calque!.querySelector(":scope > svg.fr")).not.toBeNull();
    expect(calque!.querySelectorAll(".pt[data-point]")).toHaveLength(FICHES.length);
  });

  it("à la première interaction, les trois boutons apparaissent et Zoomer déplace le calque (jamais le viewBox)", async () => {
    const { container } = render(<CarteHub fiches={FICHES} jsonLd={false} />);
    const zone = container.querySelector<HTMLElement>("[data-zone-carte]")!;
    const calque = zone.querySelector<HTMLElement>("[data-cadre-carte]")!;
    const viewBox = calque.querySelector("svg")!.getAttribute("viewBox");
    fireEvent.pointerEnter(zone);
    fireEvent.focusIn(zone);
    const zoomer = await screen.findByRole("button", { name: "Zoomer" });
    expect(screen.getByRole("button", { name: "Dézoomer" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Recentrer" })).toBeTruthy();
    fireEvent.click(zoomer);
    expect(calque.style.transform).toContain("scale(2.0000)");
    expect(zone.hasAttribute("data-zoome")).toBe(true);
    expect(calque.querySelector("svg")!.getAttribute("viewBox")).toBe(viewBox);
    fireEvent.click(screen.getByRole("button", { name: "Recentrer" }));
    expect(calque.style.transform).toBe("");
  });

  it("les libellés des points suivent le genre connu, et gardent la forme double si inconnu", () => {
    const { container } = render(<CarteHub fiches={FICHES} jsonLd={false} />);
    const noms = (s: string) =>
      container.querySelector(`[data-point="${s}"] a.dot`)!.getAttribute("aria-label")!;
    expect(noms("alice")).toContain("Collaboratrice,");
    expect(noms("bruno")).toContain("Collaborateur,");
    expect(noms("chloe")).toContain("Collaboratrice ou collaborateur");
  });
});
