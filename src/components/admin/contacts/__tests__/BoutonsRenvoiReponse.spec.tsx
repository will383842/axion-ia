/**
 * Lot L4c — boutons « Renvoyer » et « Renvoyer à une autre adresse ».
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor } from "@testing-library/react";

const renvoyer = vi.fn();
vi.mock("@/features/admin-submissions/reply-actions", () => ({
  renvoyerReponseAction: (...a: unknown[]) => renvoyer(...a),
}));

import { BoutonsRenvoiReponse } from "../BoutonsRenvoiReponse";

afterEach(() => {
  cleanup();
  renvoyer.mockReset();
});

describe("BoutonsRenvoiReponse", () => {
  it("« Renvoyer » appelle l'action avec la réponse et un jeton, sans autre adresse", async () => {
    renvoyer.mockResolvedValue({ ok: true, replyId: "n1" });
    render(<BoutonsRenvoiReponse replyId="r1" />);
    fireEvent.click(screen.getByRole("button", { name: "Renvoyer" }));
    await waitFor(() => expect(renvoyer).toHaveBeenCalledTimes(1));
    const arg = renvoyer.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(arg["replyId"]).toBe("r1");
    expect(String(arg["jeton"]).length).toBeGreaterThanOrEqual(8);
    expect(arg).not.toHaveProperty("autreAdresse");
    expect(await screen.findByText(/Nouvelle réponse enregistrée/)).toBeTruthy();
  });

  it("🔴 un refus du pré-vol s'écrit en français simple, et le geste garde son jeton", async () => {
    renvoyer.mockResolvedValue({ ok: false, error: "adresse_en_rebond_dur" });
    render(<BoutonsRenvoiReponse replyId="r1" />);
    fireEvent.click(screen.getByRole("button", { name: "Renvoyer" }));
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toContain("a déjà refusé un message");
    fireEvent.click(screen.getByRole("button", { name: "Renvoyer" }));
    await waitFor(() => expect(renvoyer).toHaveBeenCalledTimes(2));
    const jetons = renvoyer.mock.calls.map((c) => (c[0] as { jeton: string }).jeton);
    expect(jetons[0]).toBe(jetons[1]);
  });

  it("« autre adresse » : champ, puis l'adresse part à l'action", async () => {
    renvoyer.mockResolvedValue({ ok: true, replyId: "n1" });
    render(<BoutonsRenvoiReponse replyId="r1" />);
    expect(screen.queryByLabelText("Autre adresse e-mail")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Renvoyer à une autre adresse" }));
    const champ = screen.getByLabelText("Autre adresse e-mail");
    const envoyer = screen.getByRole("button", { name: "Envoyer à cette adresse" });
    expect((envoyer as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(champ, { target: { value: "autre@exemple.invalid" } });
    fireEvent.click(envoyer);
    await waitFor(() => expect(renvoyer).toHaveBeenCalledTimes(1));
    expect(renvoyer.mock.calls[0]?.[0]).toMatchObject({
      replyId: "r1",
      autreAdresse: "autre@exemple.invalid",
    });
  });

  it("🔴 une ligne restée en échec : le geste suivant prend un NOUVEAU jeton", async () => {
    renvoyer.mockResolvedValue({ ok: false, error: "enqueue_failed", replyId: "n1" });
    render(<BoutonsRenvoiReponse replyId="r1" />);
    fireEvent.click(screen.getByRole("button", { name: "Renvoyer" }));
    await screen.findByRole("alert");
    fireEvent.click(screen.getByRole("button", { name: "Renvoyer" }));
    await waitFor(() => expect(renvoyer).toHaveBeenCalledTimes(2));
    const jetons = renvoyer.mock.calls.map((c) => (c[0] as { jeton: string }).jeton);
    expect(jetons[0]).not.toBe(jetons[1]);
  });

  it("adresse inexistante : seule « autre adresse » est proposée", () => {
    render(<BoutonsRenvoiReponse replyId="r1" memeAdresse={false} />);
    expect(screen.queryByRole("button", { name: "Renvoyer" })).toBeNull();
    expect(screen.getByRole("button", { name: "Renvoyer à une autre adresse" })).toBeTruthy();
  });
});
