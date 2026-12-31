// @vitest-environment jsdom
/**
 * La recherche de la console (Ctrl K) s'affichait transparente : `Command.Dialog` la posait sur
 * <body>, hors de `.admin-layout-v2`, seul endroit où les jetons `--*-admin-*` existent.
 */
import { readFileSync } from "node:fs";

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

  // Une fenêtre modale rend le reste inerte : la recherche s'ouvrait derrière elle, invisible, et
  // coupait les clics de la fenêtre du dessus.
  it.each([
    ["<dialog open>", () => Object.assign(document.createElement("dialog"), { open: true })],
    [
      "role=dialog aria-modal",
      () => {
        const d = document.createElement("div");
        d.setAttribute("role", "dialog");
        d.setAttribute("aria-modal", "true");
        return d;
      },
    ],
  ])("ne s'ouvre pas par-dessous une fenêtre déjà ouverte (%s)", async (_nom, fenetre) => {
    const racine = monter();
    const dessus = racine.appendChild(fenetre());
    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    expect(document.querySelector("[cmdk-dialog]")).toBeNull();

    dessus.remove();
    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    await waitFor(() => expect(document.querySelector("[cmdk-dialog]")).not.toBeNull());
    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    await waitFor(() => expect(document.querySelector("[cmdk-dialog]")).toBeNull());
  });

  it("une fenêtre ouverte par-dessus la recherche garde ses clics (règle de style)", () => {
    const css = readFileSync("src/app/admin.css", "utf8");
    expect(css).toMatch(/\.admin-layout-v2 dialog:modal \{\s*pointer-events: auto;/);
  });
});
