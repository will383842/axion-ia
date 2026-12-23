// Chargement de l'îlot de zoom : même HTML qu'avant, déclencheurs, arrêt au démontage.
// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ChargeurZoom } from "../ChargeurZoom";

vi.mock("../ZoomCarte", () => ({ default: () => <b>îlot</b> }));

const observateurs: Observateur[] = [];
class Observateur {
  observe = vi.fn();
  disconnect = vi.fn();
  constructor(
    readonly signaler: (e: { isIntersecting: boolean }[]) => void,
    readonly options: unknown,
  ) {
    observateurs.push(this);
  }
}

const attendre = () => act(() => new Promise((r) => setTimeout(r, 50)));
const monter = () =>
  render(
    <div data-testid="cadre">
      <ChargeurZoom points={[]} />
    </div>,
  );

beforeEach(() => {
  observateurs.length = 0;
  vi.stubGlobal("IntersectionObserver", Observateur);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("ChargeurZoom", () => {
  it("rend côté serveur la seule ancre cachée", () => {
    expect(renderToStaticMarkup(<ChargeurZoom points={[]} />)).toBe('<span hidden=""></span>');
  });

  it("charge l'îlot quand la carte approche de l'écran, pas avant", async () => {
    monter();
    await vi.waitFor(() => expect(observateurs).toHaveLength(1));
    const io = observateurs[0]!;
    expect(io.observe).toHaveBeenCalledWith(screen.getByTestId("cadre"));
    expect(io.options).toEqual({ rootMargin: "200px" });
    io.signaler([{ isIntersecting: false }]);
    await attendre();
    expect(screen.queryByText("îlot")).toBeNull();
    io.signaler([{ isIntersecting: true }]);
    expect(await screen.findByText("îlot")).toBeTruthy();
    expect(io.disconnect).toHaveBeenCalled();
  });

  it.each(["pointerDown", "focusIn", "keyDown", "pointerEnter"] as const)(
    "%s dès le montage, avant l'arrivée du module partagé, n'est pas perdu",
    async (geste) => {
      monter();
      fireEvent[geste](screen.getByTestId("cadre"));
      expect(await screen.findByText("îlot")).toBeTruthy();
    },
  );

  it("au démontage, l'observateur s'arrête", async () => {
    const { unmount } = monter();
    await vi.waitFor(() => expect(observateurs).toHaveLength(1));
    unmount();
    expect(observateurs[0]!.disconnect).toHaveBeenCalled();
  });
});
