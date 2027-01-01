// « Proposer à tous » : aperçu, double confirmation, puis envoi — les actions serveur sont mockées.
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  apercu: vi.fn(),
  proposer: vi.fn(),
}));
vi.mock("@/features/apporteurs-reseau/avenant/console-actions", () => ({
  apercuTousEligiblesAction: m.apercu,
  proposerAvenantATousAction: m.proposer,
}));

import { ProposerAvenantATous } from "../ProposerAvenantATous";

beforeEach(() => {
  m.apercu.mockReset().mockResolvedValue({
    ok: true,
    eligibles: [{ id: "a1", nom: "Alice", versionSignee: "2.7" }],
  });
  m.proposer.mockReset().mockResolvedValue({ ok: true, message: "1 avenant proposé." });
});

describe("ProposerAvenantATous", () => {
  it("aperçu puis envoi : le bouton reste fermé tant que les deux cases ne sont pas cochées", async () => {
    render(<ProposerAvenantATous />);
    fireEvent.click(screen.getByRole("button", { name: /Aperçu des éligibles/ }));
    await waitFor(() => expect(screen.getByText(/Alice/)).toBeTruthy());
    expect(m.apercu).toHaveBeenCalledTimes(1);

    const envoyer = screen.getByRole("button", { name: /Proposer l'avenant à tous/ });
    expect((envoyer as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByLabelText(/relu la liste/));
    expect((envoyer as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByLabelText(/e-mail « avenant proposé »/));
    expect((envoyer as HTMLButtonElement).disabled).toBe(false);
    expect(m.proposer).not.toHaveBeenCalled();

    fireEvent.click(envoyer);
    await waitFor(() => expect(m.proposer).toHaveBeenCalledTimes(1));
    expect(m.proposer).toHaveBeenCalledWith();
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("1 avenant"));
  });

  it("sans e-mail : la confirmation est redemandée, puis le choix part avec le numéro", async () => {
    render(<ProposerAvenantATous numero={4} />);
    fireEvent.click(screen.getByRole("button", { name: /Aperçu des éligibles/ }));
    await waitFor(() => expect(screen.getByText(/Alice/)).toBeTruthy());
    fireEvent.click(screen.getByLabelText(/relu la liste/));
    fireEvent.click(screen.getByLabelText(/e-mail « avenant proposé »/));
    fireEvent.click(screen.getByLabelText(/déposer seulement dans leur espace/));
    const deposer = screen.getByRole("button", { name: /à tous/ }) as HTMLButtonElement;
    expect(deposer.disabled).toBe(true);
    fireEvent.click(screen.getByLabelText(/apparaîtra dans l'espace de chacun, sans e-mail/));
    fireEvent.click(deposer);
    await waitFor(() => expect(m.proposer).toHaveBeenCalledWith(4, true));
  });

  it("aperçu en échec : le message s'affiche et rien n'est proposé", async () => {
    m.apercu.mockResolvedValue({ ok: false, message: "Accès refusé." });
    render(<ProposerAvenantATous />);
    fireEvent.click(screen.getByRole("button", { name: /Aperçu/ }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("Accès refusé"));
    expect(m.proposer).not.toHaveBeenCalled();
  });
});
