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
  it("le cadre porte data-cadre-carte, le tracé et les points du serveur", () => {
    const { container } = render(<CarteHub fiches={FICHES} jsonLd={false} />);
    const cadre = container.querySelector<HTMLElement>("[data-cadre-carte]");
    expect(cadre).not.toBeNull();
    expect(cadre!.querySelector(":scope > svg")).not.toBeNull();
    expect(cadre!.querySelectorAll(".pt[data-point]")).toHaveLength(FICHES.length);
  });

  it("à la première interaction, les trois boutons apparaissent et Zoomer change le viewBox", async () => {
    const { container } = render(<CarteHub fiches={FICHES} jsonLd={false} />);
    const cadre = container.querySelector<HTMLElement>("[data-cadre-carte]")!;
    const avant = cadre.querySelector(":scope > svg")!.getAttribute("viewBox");
    fireEvent.pointerEnter(cadre);
    fireEvent.focusIn(cadre);
    const zoomer = await screen.findByRole("button", { name: "Zoomer" });
    expect(screen.getByRole("button", { name: "Dézoomer" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Vue d'ensemble" })).toBeTruthy();
    fireEvent.click(zoomer);
    expect(cadre.querySelector(":scope > svg")!.getAttribute("viewBox")).not.toBe(avant);
  });

  it("les libellés des points suivent le genre connu, et disent « Collaborateur » si inconnu", () => {
    const { container } = render(<CarteHub fiches={FICHES} jsonLd={false} />);
    const noms = (s: string) =>
      container.querySelector(`[data-point="${s}"] a.dot`)!.getAttribute("aria-label")!;
    expect(noms("alice")).toContain("Collaboratrice,");
    expect(noms("bruno")).toContain("Collaborateur,");
    expect(noms("chloe")).toContain("Collaborateur,");
    expect(noms("chloe")).not.toMatch(/collaboratrice/i);
  });
});
