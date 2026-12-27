/** Une ligne d'annuaire que le serveur refuse de supprimer : le motif s'affiche, rien ne se recharge. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const supprimer = vi.fn();
const refresh = vi.fn();
vi.mock("@/server/actions/intervention-documents/recipients.actions", () => ({
  createRecipientAction: vi.fn(),
  toggleRecipientAction: vi.fn(),
  deleteRecipientAction: (...a: unknown[]) => supprimer(...a),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

import { RecipientManager } from "../RecipientManager";

const ligne = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "camille@exemple-fictif.fr",
  nom: "Camille Fictive",
  role: "formateur",
  famille: null,
  interventionSlug: null,
  actif: true,
};

describe("RecipientManager : suppression", () => {
  beforeEach(() => vi.clearAllMocks());

  it("affiche le refus et ne recharge pas la liste", async () => {
    supprimer.mockResolvedValue({ ok: false, error: "Rien n'a été supprimé." });
    render(<RecipientManager recipients={[ligne]} />);
    fireEvent.click(screen.getByRole("button", { name: /supprimer/i }));
    expect(await screen.findByText("Rien n'a été supprimé.")).toBeTruthy();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("recharge la liste quand la ligne est supprimée", async () => {
    supprimer.mockResolvedValue({ ok: true });
    render(<RecipientManager recipients={[ligne]} />);
    fireEvent.click(screen.getByRole("button", { name: /supprimer/i }));
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
  });
});
