// @vitest-environment jsdom
/**
 * `toast()` était appelé par la console sans qu'aucun `<Toaster>` soit monté : réussites et erreurs
 * étaient invisibles (devis, sessions, campagnes).
 */
import { act, fireEvent, render, screen } from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { ConsoleToaster, DUREE_MESSAGE_MS } from "../ConsoleToaster";

beforeAll(() => {
  window.matchMedia ??= (() => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  })) as unknown as typeof window.matchMedia;
});

beforeEach(() => {
  vi.useFakeTimers();
  render(<ConsoleToaster />);
});

afterEach(() => {
  act(() => {
    toast.dismiss();
    vi.advanceTimersByTime(1000);
  });
  vi.useRealTimers();
});

const avancer = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

describe("ConsoleToaster", () => {
  it("affiche une erreur, l'annonce et la garde jusqu'à sa fermeture", () => {
    act(() => void toast.error("La raison sociale est requise"));
    avancer(50);
    const message = screen.getByText("La raison sociale est requise");
    expect(message.closest("[aria-live]")?.getAttribute("aria-live")).toBe("polite");
    expect(screen.getByRole("region", { name: /Notifications/ })).toBeTruthy();

    avancer(10 * 60_000);
    expect(screen.queryByText("La raison sociale est requise")).not.toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Fermer" }));
    avancer(1000);
    expect(screen.queryByText("La raison sociale est requise")).toBeNull();
  });

  it("laisse une réussite au moins 6 secondes puis la retire", () => {
    expect(DUREE_MESSAGE_MS).toBeGreaterThanOrEqual(6000);
    act(() => void toast.success("Client CLI-1 créé"));
    avancer(5900);
    expect(screen.queryByText("Client CLI-1 créé")).not.toBeNull();
    avancer(2000);
    expect(screen.queryByText("Client CLI-1 créé")).toBeNull();
  });

  it("la même erreur répétée ne s'empile pas, et revient après avoir été fermée", () => {
    act(() => {
      toast.error("Choisissez une offre");
      toast.error("Choisissez une offre");
      toast.error("Renseignez les dates");
    });
    avancer(50);
    expect(screen.getAllByText("Choisissez une offre")).toHaveLength(1);
    expect(screen.getAllByText("Renseignez les dates")).toHaveLength(1);

    const message = screen.getByText("Choisissez une offre").closest("[data-sonner-toast]");
    fireEvent.click(message!.querySelector("[data-close-button]")!);
    avancer(1000);
    expect(screen.queryByText("Choisissez une offre")).toBeNull();
    act(() => void toast.error("Choisissez une offre"));
    avancer(50);
    expect(screen.getAllByText("Choisissez une offre")).toHaveLength(1);
  });

  it("n'enveloppe `toast.error` qu'une fois, même si le module est rechargé à chaud", async () => {
    const enveloppe = toast.error;
    // Le rechargement à chaud rejoue le module sur le MÊME objet `toast`.
    vi.resetModules();
    vi.doMock("sonner", () => ({ toast, Toaster: () => null }));
    await import("../ConsoleToaster");
    vi.doUnmock("sonner");
    expect(toast.error).toBe(enveloppe);
  });
});
