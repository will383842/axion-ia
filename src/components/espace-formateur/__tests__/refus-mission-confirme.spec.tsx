/**
 * Y22 · G7 — après un refus depuis l'espace connecté, on va à la page de confirmation :
 * recharger la fiche de la session donnait « page introuvable ».
 */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  refresh: vi.fn(),
  replace: vi.fn(),
  connecte: vi.fn(),
  jeton: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: h.refresh, replace: h.replace }),
}));
vi.mock("@/server/actions/qualiopi/mission-formateur", () => ({
  repondreMissionFormateurAction: h.connecte,
  repondreMissionParJetonAction: h.jeton,
}));

import { MissionReponseForm, type MissionReponseCible } from "../MissionReponseForm";

function monter(cible: MissionReponseCible) {
  render(<MissionReponseForm cible={cible} resume="Une mission" motifMin={3} />);
}

async function refuser() {
  fireEvent.click(screen.getByRole("button", { name: /je refuse/i }));
  fireEvent.change(screen.getByLabelText(/motif du refus/i), { target: { value: "Indisponible" } });
  fireEvent.click(screen.getByRole("button", { name: /confirmer le refus/i }));
}

describe("réponse à une mission", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.connecte.mockResolvedValue({ data: { sessionId: "s1" } });
    h.jeton.mockResolvedValue({ data: {} });
  });

  it("refus connecté : page de confirmation, sans recharger la fiche", async () => {
    monter({ missionId: "m1" });
    await refuser();
    await waitFor(() =>
      expect(h.replace).toHaveBeenCalledWith("/fr/espace-formateur/sessions/s1/refus"),
    );
    expect(h.refresh).not.toHaveBeenCalled();
  });

  it("refus refusé par le serveur : on reste sur place", async () => {
    h.connecte.mockResolvedValue({ error: "Données invalides" });
    monter({ missionId: "m1" });
    await refuser();
    await screen.findByRole("alert");
    expect(h.replace).not.toHaveBeenCalled();
  });

  it("refus par le lien reçu : la page du lien est relue", async () => {
    monter({ token: "t" });
    await refuser();
    await waitFor(() => expect(h.refresh).toHaveBeenCalled());
    expect(h.replace).not.toHaveBeenCalled();
  });

  it("accord connecté : la fiche est relue", async () => {
    monter({ missionId: "m1" });
    fireEvent.click(screen.getByRole("button", { name: /j’accepte|j'accepte/i }));
    await waitFor(() => expect(h.refresh).toHaveBeenCalled());
    expect(h.replace).not.toHaveBeenCalled();
  });
});
