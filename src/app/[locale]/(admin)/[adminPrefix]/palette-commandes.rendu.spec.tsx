// @vitest-environment jsdom
/**
 * La recherche de la console (Ctrl K) s'affichait transparente : `Command.Dialog` la posait sur
 * <body>, hors de `.admin-layout-v2`, seul endroit où les jetons `--*-admin-*` existent.
 */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { AdminCommandPalette } from "./AdminCommandPalette";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/server/actions/admin-recherche", () => ({ rechercheGlobaleAction: vi.fn() }));

beforeAll(() => {
  globalThis.ResizeObserver = class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  };
  Element.prototype.scrollIntoView = vi.fn();
});

beforeEach(() => {
  document.body.innerHTML = "";
});

function monter(): HTMLElement {
  const racine = document.body.appendChild(document.createElement("div"));
  racine.className = "admin-layout-v2";
  render(<AdminCommandPalette adminPrefix="adm" />, {
    container: racine.appendChild(document.createElement("div")),
  });
  return racine;
}

describe("AdminCommandPalette — fenêtre", () => {
  it("s'affiche dans le cadre de la console, avec un voile", async () => {
    const racine = monter();
    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    const dialogue = await screen.findByRole("dialog");
    expect(racine.contains(dialogue)).toBe(true);
    const voile = document.querySelector("[cmdk-overlay]");
    expect(voile?.className).toBe("admin-cmdk-overlay");
    expect(racine.contains(voile)).toBe(true);
  });

  it("rend le curseur au bouton à la fermeture par Échap", async () => {
    monter();
    const bouton = screen.getByRole("button", { name: /palette de commandes/ });
    bouton.focus();
    fireEvent.click(bouton);
    await screen.findByRole("dialog");
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("combobox")));
    fireEvent.keyDown(screen.getByRole("combobox"), { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await new Promise((r) => setTimeout(r, 20));
    expect(document.activeElement).toBe(bouton);
  });
});
