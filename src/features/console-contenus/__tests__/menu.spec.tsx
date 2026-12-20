// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ENTREES_MENU, Menu } from "../Menu";

const P = "pfx-essai";

describe("Menu de la console contenus", () => {
  it("6 entrées, dans l'ordre des maquettes", () => {
    expect(ENTREES_MENU.map((e) => e.libelle)).toEqual([
      "Accueil",
      "À relire",
      "Campagnes",
      "Calendrier",
      "Publiés",
      "Réglages",
    ]);
  });

  it("liens vers les six pages, retour vers la console Axion-IA.com en dernier", () => {
    render(
      <Menu adminPrefix={P} actif="accueil" compteurs={{ aRelire: 0, campagnesEnCours: 0 }} />,
    );
    const nav = screen.getByRole("navigation", { name: "Menu de la console contenus" });
    const hrefs = within(nav)
      .getAllByRole("link")
      .map((a) => a.getAttribute("href"));
    expect(hrefs).toEqual([
      `/fr/${P}/contenus`,
      `/fr/${P}/contenus/relire`,
      `/fr/${P}/contenus/campagnes`,
      `/fr/${P}/contenus/calendrier`,
      `/fr/${P}/contenus/publies`,
      `/fr/${P}/contenus/reglages`,
      `/fr/${P}`,
    ]);
    expect(within(nav).getByText("← Console Axion-IA.com")).toBeTruthy();
  });

  it("aria-current=page sur la seule entrée active", () => {
    render(
      <Menu adminPrefix={P} actif="calendrier" compteurs={{ aRelire: 0, campagnesEnCours: 0 }} />,
    );
    const actifs = screen
      .getAllByRole("link")
      .filter((a) => a.getAttribute("aria-current") === "page");
    expect(actifs).toHaveLength(1);
    expect(actifs[0]?.textContent).toContain("Calendrier");
  });

  it("pastilles « À relire » et « Campagnes » avec texte masqué ; rien à zéro", () => {
    const { rerender } = render(
      <Menu adminPrefix={P} actif="accueil" compteurs={{ aRelire: 12, campagnesEnCours: 3 }} />,
    );
    expect(screen.getByText("12 à relire")).toBeTruthy();
    expect(screen.getByText("3 en cours")).toBeTruthy();
    expect(screen.getByText("12 à relire").className).toContain("cc-sr");
    rerender(
      <Menu adminPrefix={P} actif="accueil" compteurs={{ aRelire: 0, campagnesEnCours: 0 }} />,
    );
    expect(screen.queryByText(/à relire$/)).toBeNull();
    expect(screen.queryByText(/en cours$/)).toBeNull();
  });
});
