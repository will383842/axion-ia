// Sans jeton anti-robot (bloqueur, délai), l'envoi part quand même : le serveur le marque.

import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AjoutObservatoire } from "../AjoutObservatoire";

const ajouter = vi.hoisted(() => vi.fn(async (_input: unknown) => ({ ok: true as const })));

vi.mock("@/server/actions/score-ia-pme/ajouter-a-l-observatoire", () => ({
  ajouterALObservatoire: ajouter,
}));
vi.mock("@/components/forms/TurnstileWidget", () => ({
  useTurnstileToken: () => ({ widget: null, reset: vi.fn(), attendreJeton: async () => null }),
}));
vi.mock("@/lib/analytics/plausible-tracker", () => ({ trackEvent: vi.fn() }));

describe("envoi sans jeton anti-robot", () => {
  it("appelle quand même l'action et montre le code de retrait", async () => {
    const user = userEvent.setup();
    render(
      <AjoutObservatoire
        reponses={{}}
        debutParcours={0}
        encadre={["x"]}
        hrefConfidentialite="/x"
      />,
    );
    await user.click(screen.getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: "Ajouter mes réponses" }));

    expect(ajouter).toHaveBeenCalledTimes(1);
    expect(ajouter.mock.calls[0]![0]).toMatchObject({ turnstileToken: "" });
    expect(screen.getByRole("button", { name: /copier/i })).toBeTruthy();
  });
});
