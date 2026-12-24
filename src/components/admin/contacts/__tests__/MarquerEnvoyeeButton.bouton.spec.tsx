// Le VRAI bouton « Marquer comme envoyée » : la confirmation, l'action appelée selon le gabarit
// et le message de refus.
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, cleanup, fireEvent, screen, waitFor, act } from "@testing-library/react";

const message = vi.fn();
const candidature = vi.fn();
vi.mock("@/features/admin-submissions/reply-actions", () => ({
  marquerReponseEnvoyeeAction: (...a: unknown[]) => message(...a),
}));
vi.mock("@/features/admin-job-applications/reply-actions", () => ({
  marquerReponseCandidatureEnvoyeeAction: (...a: unknown[]) => candidature(...a),
}));

import { MarquerEnvoyeeButton, TEXTE_CONFIRMATION_MARQUAGE } from "../MarquerEnvoyeeButton";

const CAS = [
  { gabarit: "submission-reply", attendue: message, autre: candidature },
  { gabarit: "candidature-reponse", attendue: candidature, autre: message },
] as const;

const cliquer = () =>
  fireEvent.click(screen.getByRole("button", { name: "Marquer comme envoyée" }));

beforeEach(() => {
  message.mockReset();
  candidature.mockReset();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe.each(CAS)("MarquerEnvoyeeButton ($gabarit)", ({ gabarit, attendue, autre }) => {
  it("annuler la confirmation → aucun appel", async () => {
    const confirmer = vi.spyOn(window, "confirm").mockReturnValue(false);
    const onDone = vi.fn();
    render(<MarquerEnvoyeeButton replyId="r1" gabarit={gabarit} onDone={onDone} />);
    cliquer();
    await act(() => new Promise((r) => setTimeout(r, 50)));
    expect(confirmer).toHaveBeenCalledWith(TEXTE_CONFIRMATION_MARQUAGE);
    expect(TEXTE_CONFIRMATION_MARQUAGE).toContain("pas en rebond");
    expect(message).not.toHaveBeenCalled();
    expect(candidature).not.toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
  });

  it("confirmer → la bonne action, une fois", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    attendue.mockResolvedValue({ ok: true });
    const onDone = vi.fn();
    render(<MarquerEnvoyeeButton replyId="r1" gabarit={gabarit} onDone={onDone} />);
    cliquer();
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    expect(attendue).toHaveBeenCalledTimes(1);
    expect(attendue).toHaveBeenCalledWith("r1");
    expect(autre).not.toHaveBeenCalled();
    expect(screen.getByRole("status").textContent).toContain("notée comme envoyée");
  });

  it("refus → le message est affiché", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    attendue.mockResolvedValue({ ok: false, error: "etat_change" });
    const onDone = vi.fn();
    render(<MarquerEnvoyeeButton replyId="r1" gabarit={gabarit} onDone={onDone} />);
    cliquer();
    const alerte = await screen.findByRole("alert");
    expect(alerte.textContent).toContain("changé d'état");
    expect(onDone).not.toHaveBeenCalled();
  });
});
