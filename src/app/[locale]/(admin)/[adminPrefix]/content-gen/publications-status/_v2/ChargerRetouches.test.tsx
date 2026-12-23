// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const { apercevoir, appliquer } = vi.hoisted(() => ({ apercevoir: vi.fn(), appliquer: vi.fn() }));
vi.mock("@/server/actions/content-gen/chargement-retouches", () => ({
  apercevoirRetouches: (...a: unknown[]) => apercevoir(...a),
  appliquerRetouches: (...a: unknown[]) => appliquer(...a),
}));

import { ChargerRetouches } from "./ChargerRetouches";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const bilan = (sansProbleme: boolean) => ({
  ok: true as const,
  bilan: { lignes: [], ecrites: 0, sansProbleme },
});

describe("ChargerRetouches : bouton « Appliquer »", () => {
  it("grisé tant qu'aucun aperçu sans problème n'a été fait", () => {
    render(<ChargerRetouches />);
    expect((screen.getByRole("button", { name: "Appliquer" }) as HTMLButtonElement).disabled).toBe(
      true,
    );
  });

  it("grisé après un aperçu avec problème, actif après un aperçu propre, grisé de nouveau si le JSON change", async () => {
    render(<ChargerRetouches />);
    const zone = screen.getByLabelText("JSON des retouches");
    const appliquerBtn = screen.getByRole("button", { name: "Appliquer" }) as HTMLButtonElement;
    fireEvent.change(zone, { target: { value: "[]" } });

    apercevoir.mockResolvedValueOnce(bilan(false));
    fireEvent.click(screen.getByRole("button", { name: /Aperçu/ }));
    await waitFor(() => expect(apercevoir).toHaveBeenCalledTimes(1));
    const apercuBtn = screen.getByRole("button", { name: /Aperçu/ }) as HTMLButtonElement;
    await waitFor(() => expect(apercuBtn.disabled).toBe(false)); // transition terminée
    expect(appliquerBtn.disabled).toBe(true);

    apercevoir.mockResolvedValueOnce(bilan(true));
    fireEvent.click(apercuBtn);
    await waitFor(() => expect(appliquerBtn.disabled).toBe(false));

    fireEvent.change(zone, { target: { value: "[ ]" } });
    expect(appliquerBtn.disabled).toBe(true);
  });
});
