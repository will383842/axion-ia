// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/features/commercial-application/appels-relance-actions", () => ({
  noterAppelAction: vi.fn(async () => ({ ok: true, message: "ok" })),
}));

import { noterAppelAction } from "@/features/commercial-application/appels-relance-actions";
import { DialogNoterAppel } from "./DialogNoterAppel";

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
  };
});
afterEach(cleanup);

describe("le dialogue « Noter l'appel »", () => {
  it("1er appel : trois décisions ; « Rappeler » propose J+3", () => {
    render(<DialogNoterAppel apporteurId="a" nom="Test" nombreAppels={0} onClose={() => {}} />);
    const options = screen.getAllByRole("option").map((o) => o.textContent);
    expect(options).toEqual(["Il va signer", "Rappeler le…", "Clore"]);
  });

  it("2e appel : pas de rappel, décision définitive annoncée", () => {
    render(<DialogNoterAppel apporteurId="a" nom="Test" nombreAppels={1} onClose={() => {}} />);
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual([
      "Il va signer",
      "Clore",
    ]);
    expect(screen.getByText(/décision est définitive/)).toBeTruthy();
  });

  it("Clore : motif obligatoire et phrase de réassurance ; bouton grisé sans motif", () => {
    render(<DialogNoterAppel apporteurId="a" nom="Test" nombreAppels={1} onClose={() => {}} />);
    fireEvent.change(screen.getByLabelText("Décision"), { target: { value: "clore" } });
    expect(screen.getByText(/Le lien cessera de fonctionner/)).toBeTruthy();
    const bouton = screen.getByRole("button", { name: "Enregistrer l'appel" }) as HTMLButtonElement;
    expect(bouton.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(/Motif/), { target: { value: "Ne veut pas" } });
    expect(bouton.disabled).toBe(false);
  });

  it("ok:true : le message du serveur est affiché, le dialogue ne se ferme qu'au clic sur Fermer", async () => {
    vi.mocked(noterAppelAction).mockResolvedValueOnce({
      ok: true,
      message: "Appel noté. Le lien expire le 19/12 : renvoyez-le.",
    });
    const onClose = vi.fn();
    render(<DialogNoterAppel apporteurId="a" nom="Test" nombreAppels={0} onClose={onClose} />);
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer l'appel" }));
    const statut = await waitFor(() => screen.getByRole("status"));
    expect(statut.textContent).toContain("Le lien expire le 19/12 : renvoyez-le.");
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Fermer" }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it("ok:false (autre date refusée sous 10 min) : le message s'affiche, le dialogue reste ouvert et modifiable", async () => {
    vi.mocked(noterAppelAction).mockResolvedValueOnce({
      ok: false,
      message:
        "Cet appel vient d'être noté (moins de 10 minutes) avec un rappel le 14/12 : la nouvelle date n'a pas été enregistrée. Réessayez dans quelques minutes.",
    });
    const onClose = vi.fn();
    render(<DialogNoterAppel apporteurId="a" nom="Test" nombreAppels={0} onClose={onClose} />);
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer l'appel" }));
    const alerte = await waitFor(() => screen.getByRole("alert"));
    expect(alerte.textContent).toContain("la nouvelle date n'a pas été enregistrée");
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.queryByRole("status")).toBeNull();
    const bouton = screen.getByRole("button", { name: "Enregistrer l'appel" }) as HTMLButtonElement;
    expect(bouton.disabled).toBe(false);
  });
});
