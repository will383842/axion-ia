/** Demande RGPD d'un stagiaire : un refus ou une panne s'affiche, jamais « Suppression effectuée ». */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

import { RgpdDemandeActions } from "../RgpdDemandeActions";

const traiter = vi.fn();

describe("RgpdDemandeActions : suppression", () => {
  beforeEach(() => vi.clearAllMocks());

  it.each([
    [
      "trace non préparée",
      () => traiter.mockResolvedValue({ error: "Rien n'a été effacé." }),
      "Rien n'a été effacé.",
    ],
    [
      "panne en cours",
      () => traiter.mockRejectedValue(new Error("base coupée")),
      "Traitement interrompu. Rechargez la page avant de réessayer.",
    ],
  ])("%s : le message s'affiche", async (_n, preparer, message) => {
    preparer();
    render(<RgpdDemandeActions demandeId="d-1" type="suppression" traiterAction={traiter} />);
    fireEvent.click(screen.getByRole("button", { name: "Traiter (suppression)" }));
    expect((await screen.findByRole("alert")).textContent).toBe(message);
    expect(screen.queryByRole("status")).toBeNull();
    expect(refresh).not.toHaveBeenCalled();
  });
});
