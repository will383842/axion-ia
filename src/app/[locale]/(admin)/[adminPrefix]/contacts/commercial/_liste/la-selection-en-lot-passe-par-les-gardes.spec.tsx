// La sélection en lot : la barre n'apparaît qu'avec des cases cochées, chaque geste
// passe par l'action serveur en lot (donc par ses gardes), et un refus est DIT.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh, push: vi.fn() }) }));

const corbeille = vi.fn();
const effacer = vi.fn();
const archiver = vi.fn();
const restaurer = vi.fn();
vi.mock("@/features/admin-submissions/reply-actions", () => ({
  bulkCorbeilleCandidatsAction: (...a: unknown[]) => corbeille(...a),
  bulkArchiveSubmissionsAction: (...a: unknown[]) => archiver(...a),
  bulkUnarchiveSubmissionsAction: vi.fn(),
  restoreSubmissionAction: (...a: unknown[]) => restaurer(...a),
}));
vi.mock("@/features/admin-submissions/actions", () => ({
  bulkEffacerCandidatsAction: (...a: unknown[]) => effacer(...a),
}));

import { SelectionCandidats } from "./SelectionCandidats";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";

function rendre(vue: "actifs" | "archives" | "corbeille" = "actifs", peutEffacer = false) {
  render(
    <SelectionCandidats vue={vue} peutEffacer={peutEffacer}>
      <input type="checkbox" data-selection-candidat={A} aria-label="Sélectionner Marie Durand" />
      <input type="checkbox" data-selection-candidat={B} aria-label="Sélectionner Paul Roux" />
    </SelectionCandidats>,
  );
}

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

describe("la barre de sélection", () => {
  it("rien n'est affiché tant que rien n'est coché", () => {
    rendre();
    expect(screen.queryByRole("toolbar")).toBeNull();
  });

  it("« 2 sélectionnés » avec Archiver et Mettre à la corbeille, et ✕ pour vider", () => {
    rendre();
    fireEvent.click(screen.getByRole("checkbox", { name: "Sélectionner Marie Durand" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Sélectionner Paul Roux" }));
    const barre = screen.getByRole("toolbar");
    expect(barre.textContent).toContain("2");
    expect(barre.textContent).toContain("sélectionnés");
    expect(screen.getByRole("button", { name: "Archiver" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Mettre à la corbeille" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Supprimer définitivement/ })).toBeNull();
  });

  it("en corbeille : Restaurer, et Supprimer définitivement… seulement pour le super_admin", () => {
    rendre("corbeille", false);
    fireEvent.click(screen.getByRole("checkbox", { name: "Sélectionner Marie Durand" }));
    expect(screen.getByRole("button", { name: "Restaurer" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Supprimer définitivement/ })).toBeNull();
    cleanup();
    rendre("corbeille", true);
    fireEvent.click(screen.getByRole("checkbox", { name: "Sélectionner Marie Durand" }));
    expect(screen.getByRole("button", { name: /Supprimer définitivement/ })).toBeTruthy();
  });
});

describe("les gestes en lot", () => {
  it("la corbeille passe par l'action en lot, et un refus est dit avec le nom de la fiche", async () => {
    corbeille.mockResolvedValue({
      ok: false,
      details: [
        { id: A, ok: true },
        { id: B, ok: false, raison: "Dossier sous contrat : archivez-le." },
      ],
    });
    rendre();
    fireEvent.click(screen.getByRole("checkbox", { name: "Sélectionner Marie Durand" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Sélectionner Paul Roux" }));
    fireEvent.click(screen.getByRole("button", { name: "Mettre à la corbeille" }));
    // Le dialogue de confirmation a son propre bouton « Mettre à la corbeille » : le dernier.
    const boutons = await screen.findAllByRole("button", { name: "Mettre à la corbeille" });
    expect(boutons).toHaveLength(2);
    fireEvent.click(boutons[boutons.length - 1]!);
    expect(await screen.findByText(/Paul Roux : Dossier sous contrat/)).toBeTruthy();
    expect(corbeille).toHaveBeenCalledWith([A, B]);
    // La fiche refusée reste cochée, la réussie est décochée.
    expect(
      (screen.getByRole("checkbox", { name: "Sélectionner Paul Roux" }) as HTMLInputElement)
        .checked,
    ).toBe(true);
    expect(
      (screen.getByRole("checkbox", { name: "Sélectionner Marie Durand" }) as HTMLInputElement)
        .checked,
    ).toBe(false);
  });

  it("l'effacement exige un motif ET le mot EFFACER avant de partir", async () => {
    effacer.mockResolvedValue({ ok: true, details: [{ id: A, ok: true }] });
    rendre("corbeille", true);
    fireEvent.click(screen.getByRole("checkbox", { name: "Sélectionner Marie Durand" }));
    fireEvent.click(screen.getByRole("button", { name: /Supprimer définitivement…/ }));
    const confirmer = await screen.findByRole("button", { name: "Supprimer définitivement" });
    expect((confirmer as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Motif"), { target: { value: "test" } });
    expect((confirmer as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(/Tapez/), { target: { value: "EFFACER" } });
    expect((confirmer as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(confirmer);
    await vi.waitFor(() => expect(effacer).toHaveBeenCalledWith([A], "test", "EFFACER", undefined));
  });

  it("le motif « Autre » exige un détail", async () => {
    rendre("corbeille", true);
    fireEvent.click(screen.getByRole("checkbox", { name: "Sélectionner Marie Durand" }));
    fireEvent.click(screen.getByRole("button", { name: /Supprimer définitivement…/ }));
    const confirmer = await screen.findByRole("button", { name: "Supprimer définitivement" });
    fireEvent.change(screen.getByLabelText("Motif"), { target: { value: "autre" } });
    fireEvent.change(screen.getByLabelText(/Tapez/), { target: { value: "EFFACER" } });
    expect((confirmer as HTMLButtonElement).disabled).toBe(true);
  });
});
