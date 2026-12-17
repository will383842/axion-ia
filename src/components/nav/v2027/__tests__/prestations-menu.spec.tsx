// @vitest-environment jsdom
/**
 * Menu déroulant « Prestations » (modèle disclosure) : `aria-expanded`, Échap rend le focus au bouton,
 * Tab hors du panneau le ferme.
 */
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/i18n/navigation", () => ({ usePathname: () => "/" }));

import { PrestationsMenu } from "../PrestationsMenu";

afterEach(cleanup);

function monter() {
  render(
    <div>
      <PrestationsMenu label="Prestations" panelLabel="Menu Prestations">
        <a href="#formations">Formations</a>
        <a href="#conseil">Conseil</a>
      </PrestationsMenu>
      <a href="#tarifs">Tarifs</a>
    </div>,
  );
  return screen.getByRole("button", { name: /Prestations/ });
}

describe("PrestationsMenu", () => {
  it("aria-expanded suit l'ouverture, le panneau fermé est hidden", async () => {
    const user = userEvent.setup();
    const bouton = monter();
    const panneau = document.querySelector<HTMLElement>("[aria-label='Menu Prestations']")!;
    expect(bouton.getAttribute("aria-expanded")).toBe("false");
    expect(panneau.hidden).toBe(true);
    expect(bouton.getAttribute("aria-controls")).toBe(panneau.id);
    await user.click(bouton);
    expect(bouton.getAttribute("aria-expanded")).toBe("true");
    expect(panneau.hidden).toBe(false);
    await user.click(bouton);
    expect(bouton.getAttribute("aria-expanded")).toBe("false");
  });

  it("Échap ferme le panneau et rend le focus au bouton", async () => {
    const user = userEvent.setup();
    const bouton = monter();
    await user.click(bouton);
    screen.getByRole("link", { name: "Formations" }).focus();
    await user.keyboard("{Escape}");
    expect(bouton.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(bouton);
  });

  it("Tab hors du panneau le ferme ; Tab dans le panneau le garde ouvert", async () => {
    const user = userEvent.setup();
    const bouton = monter();
    await user.click(bouton);
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole("link", { name: "Formations" }));
    expect(bouton.getAttribute("aria-expanded")).toBe("true");
    await user.tab();
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole("link", { name: "Tarifs" }));
    expect(bouton.getAttribute("aria-expanded")).toBe("false");
  });
});
