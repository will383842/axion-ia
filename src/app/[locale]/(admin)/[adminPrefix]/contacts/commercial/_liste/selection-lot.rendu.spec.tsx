// Sélection en lot : pas de sélection fantôme, dialogue remis à zéro, refus partiels dits par nom.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh, push: vi.fn() }) }));

const corbeille = vi.fn();
const effacer = vi.fn();
const archiver = vi.fn();
vi.mock("@/features/admin-submissions/reply-actions", () => ({
  bulkCorbeilleCandidatsAction: (...a: unknown[]) => corbeille(...a),
  bulkArchiveSubmissionsAction: (...a: unknown[]) => archiver(...a),
  bulkUnarchiveSubmissionsAction: vi.fn(),
  restoreSubmissionAction: vi.fn(),
}));
vi.mock("@/features/admin-submissions/actions", () => ({
  bulkEffacerCandidatsAction: (...a: unknown[]) => effacer(...a),
}));

import { SelectionCandidats } from "./SelectionCandidats";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const C = "33333333-3333-4333-8333-333333333333";

const Case = ({ id, nom }: { id: string; nom: string }) => (
  <input type="checkbox" data-selection-candidat={id} aria-label={`Sélectionner ${nom}`} />
);
const coche = (nom: string) =>
  fireEvent.click(screen.getByRole("checkbox", { name: `Sélectionner ${nom}` }));
const estCoche = (nom: string) =>
  (screen.getByRole("checkbox", { name: `Sélectionner ${nom}` }) as HTMLInputElement).checked;

beforeEach(() => {
  vi.clearAllMocks();
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function close() {
    this.removeAttribute("open");
    this.dispatchEvent(new Event("close"));
  };
});
afterEach(() => cleanup());

async function ouvrirEffacement() {
  fireEvent.click(screen.getByRole("button", { name: /Supprimer définitivement…/ }));
  return (await screen.findByRole("button", {
    name: "Supprimer définitivement",
  })) as HTMLButtonElement;
}
function remplir(motif = "test") {
  fireEvent.change(screen.getByLabelText("Motif"), { target: { value: motif } });
  fireEvent.change(screen.getByLabelText(/Tapez/), { target: { value: "EFFACER" } });
}

describe("pas de sélection fantôme", () => {
  it("l'action ne reçoit que les cases cochées ET affichées, jamais un ancien identifiant", async () => {
    archiver.mockResolvedValue({ archived: 1 });
    const { rerender } = render(
      <SelectionCandidats vue="actifs" peutEffacer={false}>
        <Case key={A} id={A} nom="Marie Durand" />
      </SelectionCandidats>,
    );
    coche("Marie Durand");
    // La page change : d'autres cases sont affichées, l'ancienne n'y est plus.
    rerender(
      <SelectionCandidats vue="actifs" peutEffacer={false}>
        <Case key={B} id={B} nom="Paul Roux" />
      </SelectionCandidats>,
    );
    // Aucune case cochée affichée : la barre a disparu.
    await waitFor(() => expect(screen.queryByRole("toolbar")).toBeNull());
    coche("Paul Roux");
    fireEvent.click(screen.getByRole("button", { name: "Archiver" }));
    await waitFor(() => expect(archiver).toHaveBeenCalledTimes(1));
    expect(archiver).toHaveBeenCalledWith([B]);
  });

  it("un archivage partiel relit la sélection et le dit", async () => {
    archiver.mockResolvedValue({ archived: 1 });
    render(
      <SelectionCandidats vue="actifs" peutEffacer={false}>
        <Case id={A} nom="Marie Durand" />
        <Case id={B} nom="Paul Roux" />
      </SelectionCandidats>,
    );
    coche("Marie Durand");
    coche("Paul Roux");
    fireEvent.click(screen.getByRole("button", { name: "Archiver" }));
    expect(await screen.findByText(/1 fiche sur 2/)).toBeTruthy();
    expect(archiver).toHaveBeenCalledWith([A, B]);
    expect(refresh).toHaveBeenCalled();
  });
});

describe("le dialogue d'effacement", () => {
  it("est remis à zéro après un succès : bouton grisé, champs vides", async () => {
    effacer.mockResolvedValue({ ok: true, details: [{ id: A, ok: true }] });
    render(
      <SelectionCandidats vue="corbeille" peutEffacer>
        <Case id={A} nom="Marie Durand" />
        <Case id={B} nom="Paul Roux" />
      </SelectionCandidats>,
    );
    coche("Marie Durand");
    let confirmer = await ouvrirEffacement();
    remplir("autre");
    fireEvent.change(screen.getByLabelText(/Détail/), {
      target: { value: "demande de la personne" },
    });
    expect(confirmer.disabled).toBe(false);
    fireEvent.click(confirmer);
    await waitFor(() => expect(effacer).toHaveBeenCalled());
    expect(effacer).toHaveBeenCalledWith([A], "autre", "EFFACER", "demande de la personne");
    await waitFor(() => expect(screen.queryByRole("dialog", { hidden: true })).toBeNull());

    coche("Paul Roux");
    confirmer = await ouvrirEffacement();
    expect(confirmer.disabled).toBe(true);
    expect((screen.getByLabelText("Motif") as HTMLSelectElement).value).toBe("");
    expect((screen.getByLabelText(/Tapez/) as HTMLInputElement).value).toBe("");
  });

  it("est remis à zéro après Annuler", async () => {
    render(
      <SelectionCandidats vue="corbeille" peutEffacer>
        <Case id={A} nom="Marie Durand" />
      </SelectionCandidats>,
    );
    coche("Marie Durand");
    await ouvrirEffacement();
    remplir();
    fireEvent.click(screen.getByRole("button", { name: "Annuler" }));
    await waitFor(() => expect(screen.queryByLabelText("Motif")).toBeNull());
    const confirmer = await ouvrirEffacement();
    expect(confirmer.disabled).toBe(true);
    expect((screen.getByLabelText(/Tapez/) as HTMLInputElement).value).toBe("");
  });

  it("un refus de droit reste dans le dialogue", async () => {
    effacer.mockResolvedValue({
      ok: false,
      details: [{ id: A, ok: false, raison: "Effacement RGPD réservé super_admin." }],
    });
    render(
      <SelectionCandidats vue="corbeille" peutEffacer>
        <Case id={A} nom="Marie Durand" />
      </SelectionCandidats>,
    );
    coche("Marie Durand");
    const confirmer = await ouvrirEffacement();
    remplir();
    fireEvent.click(confirmer);
    expect((await screen.findByRole("alert")).textContent).toContain("réservé super_admin");
  });

  it("un effacement partiellement refusé liste la fiche refusée par son nom et la garde cochée", async () => {
    effacer.mockResolvedValue({
      ok: false,
      details: [
        { id: A, ok: true },
        { id: B, ok: false, raison: "Candidat retenu : archivez la fiche" },
      ],
    });
    render(
      <SelectionCandidats vue="corbeille" peutEffacer>
        <Case id={A} nom="Marie Durand" />
        <Case id={B} nom="Paul Roux" />
      </SelectionCandidats>,
    );
    coche("Marie Durand");
    coche("Paul Roux");
    const confirmer = await ouvrirEffacement();
    remplir();
    fireEvent.click(confirmer);
    expect(await screen.findByText(/Paul Roux : Candidat retenu/)).toBeTruthy();
    expect(estCoche("Paul Roux")).toBe(true);
    expect(estCoche("Marie Durand")).toBe(false);
  });

  it("une fiche seule refusée pour un dossier est nommée, pas affichée en message global", async () => {
    effacer.mockResolvedValue({
      ok: false,
      details: [{ id: C, ok: false, raison: "Dossier apporteur ouvert : archivez la fiche" }],
    });
    render(
      <SelectionCandidats vue="corbeille" peutEffacer>
        <Case id={C} nom="Léa Martin" />
      </SelectionCandidats>,
    );
    coche("Léa Martin");
    const confirmer = await ouvrirEffacement();
    remplir();
    fireEvent.click(confirmer);
    expect(await screen.findByText(/Léa Martin : Dossier apporteur ouvert/)).toBeTruthy();
  });
});
