// @vitest-environment jsdom
// Relecture 510 : arrêt d'urgence sans raison = refus AVANT la question de confirmation.
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const activer = vi.fn(async (_raison: string) => ({ ok: true }));
vi.mock("@/server/actions/content-gen/kill-switch", () => ({
  activateKillSwitch: (r: string) => activer(r),
  deactivateKillSwitch: async () => ({ ok: true }),
}));

import { KillSwitchV2 } from "../KillSwitchV2";

const ouvrir = (accord: boolean) => {
  const question = vi.spyOn(window, "confirm").mockReturnValue(accord);
  render(<KillSwitchV2 state={{ active: false, activatedAt: null, reason: null }} />);
  return {
    question,
    raison: screen.getByLabelText(/Raison/),
    bouton: screen.getByRole("button", { name: "Arrêter les générations" }),
  };
};

afterEach(() => {
  vi.restoreAllMocks();
  activer.mockClear();
});

describe("arrêt d'urgence : raison obligatoire", () => {
  it.each(["", "   ", " a "])("raison %j : ni question, ni arrêt", (valeur) => {
    const { question, raison, bouton } = ouvrir(true);
    if (valeur) fireEvent.change(raison, { target: { value: valeur } });
    fireEvent.click(bouton);
    expect(question).not.toHaveBeenCalled();
    expect(activer).not.toHaveBeenCalled();
  });

  it("une vraie raison, même après un refus : question, puis arrêt", async () => {
    const { question, raison, bouton } = ouvrir(true);
    fireEvent.change(raison, { target: { value: "   " } });
    fireEvent.click(bouton);
    fireEvent.change(raison, { target: { value: "incident" } });
    fireEvent.click(bouton);
    expect(question).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(activer).toHaveBeenCalledWith("incident"));
  });

  it("question refusée : aucun arrêt", () => {
    const { question, raison, bouton } = ouvrir(false);
    fireEvent.change(raison, { target: { value: "incident" } });
    fireEvent.click(bouton);
    expect(question).toHaveBeenCalledTimes(1);
    expect(activer).not.toHaveBeenCalled();
  });
});
