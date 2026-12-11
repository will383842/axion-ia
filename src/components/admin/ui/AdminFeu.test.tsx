import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { AdminFeu, type AdminFeuEtat } from "./AdminFeu";
import { AdminFeu as AdminFeuBarrel } from "./index";

const ATTENDUS: Array<[AdminFeuEtat, string, string]> = [
  ["ok", "●", "En règle"],
  ["attention", "▲", "À surveiller"],
  ["alerte", "■", "En panne"],
  ["perime", "▲", "Périmé"],
  ["indisponible", "○", "Indisponible"],
];

describe("AdminFeu", () => {
  it.each(ATTENDUS)("état %s : forme %s + mot « %s »", (etat, forme, mot) => {
    render(<AdminFeu etat={etat} />);
    expect(screen.getByText(mot)).toBeDefined();
    const glyphe = document.querySelector("[data-forme]");
    expect(glyphe?.textContent).toBe(forme);
  });

  it("la forme est décorative (aria-hidden), le mot reste lisible", () => {
    render(<AdminFeu etat="alerte" />);
    const glyphe = document.querySelector("[data-forme]");
    expect(glyphe?.getAttribute("aria-hidden")).toBe("true");
    expect(screen.getByText("En panne").closest("[aria-hidden]")).toBeNull();
  });

  it("jamais la couleur seule : les cinq états ont un mot non vide et une forme", () => {
    for (const [etat] of ATTENDUS) {
      const { container, unmount } = render(<AdminFeu etat={etat} />);
      expect(container.querySelector("[data-forme]")?.textContent).toMatch(/\S/);
      const mot = container.querySelector(".admin-badge-v2 > span:last-child");
      expect(mot?.textContent).toMatch(/\S/);
      unmount();
    }
  });

  it("utilise uniquement les jetons de couleur admin (pas de hex)", () => {
    const { container, unmount } = render(<AdminFeu etat="ok" />);
    expect(container.innerHTML).toContain("--color-admin-success");
    expect(container.innerHTML).not.toMatch(/#[0-9a-f]{3,6}/i);
    unmount();
  });

  it("un libellé personnalisé remplace le mot, un libellé vide retombe sur le mot par défaut", () => {
    const { unmount } = render(<AdminFeu etat="attention" libelle="3 nouvelles" />);
    expect(screen.getByText("3 nouvelles")).toBeDefined();
    unmount();
    render(<AdminFeu etat="attention" libelle="  " />);
    expect(screen.getByText("À surveiller")).toBeDefined();
  });

  it("est exporté depuis l'index ui", () => {
    expect(AdminFeuBarrel).toBe(AdminFeu);
  });
});
