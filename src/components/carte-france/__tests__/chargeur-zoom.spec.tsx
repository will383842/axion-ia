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

  it.each(["../attendre-carte", "../ZoomCarte"])(
    "%s injoignable : aucun rejet non géré, le geste suivant réessaie, puis tout s'arrête",
    async (morceau) => {
      const rejet = vi.fn();
      process.on("unhandledRejection", rejet);
      const poses = vi.spyOn(EventTarget.prototype, "addEventListener");
      try {
        vi.resetModules();
        const panne = vi.fn(() => {
          throw new Error("ChunkLoadError");
        });
        vi.doMock(morceau, panne);
        monter();
        await attendre();
        const cadre = screen.getByTestId("cadre");
        fireEvent.pointerDown(cadre);
        await attendre();
        expect(panne).toHaveBeenCalled();
        expect(screen.queryByText("îlot")).toBeNull();

        // Le réseau revient : le geste suivant suffit.
        if (morceau === "../ZoomCarte") vi.doMock(morceau, () => ({ default: () => <b>îlot</b> }));
        else vi.doUnmock(morceau);
        vi.resetModules();
        fireEvent.pointerDown(cadre);
        expect(await screen.findByText("îlot")).toBeTruthy();
        expect(rejet).not.toHaveBeenCalled();

        // Aucune fuite : un seul jeu d'écoutes sur le cadre, arrêté, et tout observateur débranché.
        const signaux = poses.mock.calls
          .filter((_, i) => poses.mock.contexts[i] === cadre)
          .map(([, , o]) => (o as AddEventListenerOptions).signal!);
        expect(signaux).toHaveLength(4);
        expect(signaux.every((s) => s.aborted)).toBe(true);
        for (const io of observateurs) expect(io.disconnect).toHaveBeenCalled();
      } finally {
        poses.mockRestore();
        process.off("unhandledRejection", rejet);
        vi.doUnmock("../attendre-carte");
        vi.doMock("../ZoomCarte", () => ({ default: () => <b>îlot</b> }));
        vi.resetModules();
      }
    },
  );

  it("page quittée avant l'arrivée de `attendre-carte` : aucun observateur n'est créé", async () => {
    let livrer = () => {};
    const attente = new Promise<void>((r) => (livrer = r));
    const arrivee = vi.fn();
    vi.resetModules();
    vi.doMock("../attendre-carte", async (original) => {
      await attente;
      const vrai = await original<typeof import("../attendre-carte")>();
      return {
        attendreCarte: (...a: Parameters<typeof vrai.attendreCarte>) => {
          arrivee();
          vrai.attendreCarte(...a);
        },
      };
    });
    try {
      const { unmount } = monter();
      unmount();
      livrer();
      await vi.waitFor(() => expect(arrivee).toHaveBeenCalled());
      expect(observateurs).toHaveLength(0);
    } finally {
      vi.doUnmock("../attendre-carte");
      vi.resetModules();
    }
  });

  it("au démontage, l'observateur s'arrête", async () => {
    const { unmount } = monter();
    await vi.waitFor(() => expect(observateurs).toHaveLength(1));
    unmount();
    expect(observateurs[0]!.disconnect).toHaveBeenCalled();
  });
});
