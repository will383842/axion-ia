// Le formulaire d'acceptation de l'avenant : les 2 cases de l'article 7 sont obligatoires
// pour « J'accepte » ; « garder ma version » reste possible sans case ; chaque bouton appelle
// la bonne action et rafraîchit la page.
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  accepter: vi.fn(),
  decliner: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: h.refresh }) }));
vi.mock("./actions", () => ({
  accepterAvenantAction: (...a: unknown[]) => h.accepter(...a),
  declinerAvenantAction: (...a: unknown[]) => h.decliner(...a),
}));

import { AcceptationAvenant } from "./AcceptationAvenant";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("AcceptationAvenant", () => {
  it("« J'accepte » reste désactivé tant que les deux cases ne sont pas cochées", () => {
    render(<AcceptationAvenant id="ID" jeton="J" empreinteLue="SHA" />);
    expect(screen.getByRole("button", { name: "J'accepte" })).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Je préfère garder ma version actuelle" }),
    ).toBeEnabled();
    expect(screen.getAllByRole("checkbox")).toHaveLength(2);
  });

  it("les deux cases cochées activent « J'accepte » et l'action est appelée", async () => {
    h.accepter.mockResolvedValue({ ok: true });
    render(<AcceptationAvenant id="ID" jeton="J" empreinteLue="SHA" />);
    for (const c of screen.getAllByRole("checkbox")) fireEvent.click(c);
    const bouton = screen.getByRole("button", { name: "J'accepte" });
    expect(bouton).toBeEnabled();
    fireEvent.click(bouton);
    await screen.findByText("Votre acceptation est enregistrée");
    expect(h.accepter).toHaveBeenCalledTimes(1);
    expect(h.refresh).toHaveBeenCalled();
  });

  it("« garder ma version » envoie sans exiger de case", async () => {
    h.decliner.mockResolvedValue({ ok: true });
    render(<AcceptationAvenant id="ID" jeton="J" empreinteLue="SHA" />);
    fireEvent.click(screen.getByRole("button", { name: "Je préfère garder ma version actuelle" }));
    await screen.findByText("Vous gardez votre version actuelle");
    // Article 8.4 : le refus n'est pas définitif, l'écran le dit.
    expect(screen.getByText(/nous vous proposerons à nouveau la mise à jour/)).toBeInTheDocument();
    expect(h.decliner).toHaveBeenCalledTimes(1);
  });
});
