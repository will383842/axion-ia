// Sélection en lot : gestes interrompus, effacement en cours, motif « Autre », accords au pluriel.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh, push: vi.fn() }) }));

const corbeille = vi.fn();
const effacer = vi.fn();
const archiver = vi.fn();
const desarchiver = vi.fn();
const restaurer = vi.fn();
vi.mock("@/features/admin-submissions/reply-actions", () => ({
  bulkCorbeilleCandidatsAction: (...a: unknown[]) => corbeille(...a),
  bulkArchiveSubmissionsAction: (...a: unknown[]) => archiver(...a),
  bulkUnarchiveSubmissionsAction: (...a: unknown[]) => desarchiver(...a),
  restoreSubmissionAction: (...a: unknown[]) => restaurer(...a),
}));
vi.mock("@/features/admin-submissions/actions", () => ({
  bulkEffacerCandidatsAction: (...a: unknown[]) => effacer(...a),
}));

import { SelectionCandidats } from "./SelectionCandidats";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const INTERROMPU =
  "Le geste a été interrompu : la page est rechargée pour montrer ce qui est parti.";

const Case = ({ id, nom }: { id: string; nom: string }) => (
  <input type="checkbox" data-selection-candidat={id} aria-label={`Sélectionner ${nom}`} />
);
const coche = (nom: string) =>
  fireEvent.click(screen.getByRole("checkbox", { name: `Sélectionner ${nom}` }));

function monter(vue: "actifs" | "archives" | "corbeille") {
  return render(
    <SelectionCandidats vue={vue} peutEffacer>
      <Case id={A} nom="Marie Durand" />
      <Case id={B} nom="Paul Roux" />
    </SelectionCandidats>,
  );
}
async function ouvrirEffacement() {
  fireEvent.click(screen.getByRole("button", { name: /Supprimer définitivement…/ }));
  return (await screen.findByRole("button", {
    name: "Supprimer définitivement",
  })) as HTMLButtonElement;
}
function remplir(motif = "test", detail?: string) {
  fireEvent.change(screen.getByLabelText("Motif"), { target: { value: motif } });
  if (detail !== undefined)
    fireEvent.change(screen.getByLabelText(/Détail/), { target: { value: detail } });
  fireEvent.change(screen.getByLabelText(/Tapez/), { target: { value: "EFFACER" } });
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

describe("un geste interrompu", () => {
  it.each([
    ["actifs", "Archiver", () => archiver.mockRejectedValue(new Error("réseau"))],
    ["archives", "Désarchiver", () => desarchiver.mockRejectedValue(new Error("réseau"))],
    ["corbeille", "Restaurer", () => restaurer.mockRejectedValue(new Error("réseau"))],
  ] as const)("%s : « %s » dit l'interruption et recharge la page", async (vue, bouton, rate) => {
    rate();
    monter(vue);
    coche("Marie Durand");
    fireEvent.click(screen.getByRole("button", { name: bouton }));
    expect(await screen.findByText(INTERROMPU)).toBeTruthy();
    expect(refresh).toHaveBeenCalled();
  });

  it("la corbeille en lot : même message, même rechargement", async () => {
    corbeille.mockRejectedValue(new Error("réseau"));
    monter("actifs");
    coche("Marie Durand");
    fireEvent.click(screen.getByRole("button", { name: "Mettre à la corbeille" }));
    const boutons = await screen.findAllByRole("button", {
      name: "Mettre à la corbeille",
      hidden: true,
    });
    fireEvent.click(boutons[boutons.length - 1]!);
    expect(await screen.findByText(INTERROMPU)).toBeTruthy();
    expect(refresh).toHaveBeenCalled();
  });

  it("l'effacement : le message reste dans le dialogue et la page est rechargée", async () => {
    effacer.mockRejectedValue(new Error("réseau"));
    monter("corbeille");
    coche("Marie Durand");
    const confirmer = await ouvrirEffacement();
    remplir();
    fireEvent.click(confirmer);
    expect((await screen.findByRole("alert")).textContent).toBe(INTERROMPU);
    expect(refresh).toHaveBeenCalled();
  });
});

describe("effacement en cours", () => {
  it("« Annuler » est grisé, Échap et la fermeture sont ignorés", async () => {
    let fin: (v: unknown) => void = () => {};
    effacer.mockReturnValue(new Promise((r) => (fin = r)));
    monter("corbeille");
    coche("Marie Durand");
    const confirmer = await ouvrirEffacement();
    remplir();
    fireEvent.click(confirmer);
    const annuler = screen.getByRole("button", { name: "Annuler" }) as HTMLButtonElement;
    await waitFor(() => expect(annuler.disabled).toBe(true));
    const dialogue = screen.getByRole("dialog", { hidden: true });
    const cancel = new Event("cancel", { cancelable: true });
    dialogue.dispatchEvent(cancel);
    expect(cancel.defaultPrevented).toBe(true);
    dialogue.dispatchEvent(new Event("close"));
    expect(screen.getByRole("dialog", { hidden: true })).toBeTruthy();
    fin({ ok: true, details: [{ id: A, ok: true }] });
    await waitFor(() => expect(screen.queryByRole("dialog", { hidden: true })).toBeNull());
  });
});

describe("motif « Autre »", () => {
  it("reste grisé tant que le détail (espaces ôtés) a moins de DETAIL_AUTRE_MIN caractères", async () => {
    monter("corbeille");
    coche("Marie Durand");
    const confirmer = await ouvrirEffacement();
    remplir("autre", "  ab  ");
    expect(confirmer.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(/Détail/), { target: { value: "  abc " } });
    expect(confirmer.disabled).toBe(false);
  });
});

describe("le compte rendu s'accorde", () => {
  it("« 2 fiches effacées » et « 1 fiche effacée »", async () => {
    effacer.mockResolvedValue({
      ok: true,
      details: [
        { id: A, ok: true },
        { id: B, ok: true },
      ],
    });
    monter("corbeille");
    coche("Marie Durand");
    coche("Paul Roux");
    const confirmer = await ouvrirEffacement();
    remplir();
    fireEvent.click(confirmer);
    expect(await screen.findByText("2 fiches effacées.")).toBeTruthy();
  });

  it("« 1 fiche effacée »", async () => {
    effacer.mockResolvedValue({ ok: true, details: [{ id: A, ok: true }] });
    monter("corbeille");
    coche("Marie Durand");
    const confirmer = await ouvrirEffacement();
    remplir();
    fireEvent.click(confirmer);
    expect(await screen.findByText("1 fiche effacée.")).toBeTruthy();
  });

  it("« 2 fiches restaurées »", async () => {
    restaurer.mockResolvedValue({ ok: true });
    monter("corbeille");
    coche("Marie Durand");
    coche("Paul Roux");
    fireEvent.click(screen.getByRole("button", { name: "Restaurer" }));
    expect(await screen.findByText("2 fiches restaurées.")).toBeTruthy();
  });

  it("restaurer affiche le message du serveur quand il existe", async () => {
    restaurer.mockResolvedValue({ ok: false, message: "Déjà restaurée par un collègue." });
    monter("corbeille");
    coche("Marie Durand");
    fireEvent.click(screen.getByRole("button", { name: "Restaurer" }));
    expect(await screen.findByText(/Marie Durand : Déjà restaurée par un collègue\./)).toBeTruthy();
  });

  it("« 2 fiches mises à la corbeille »", async () => {
    corbeille.mockResolvedValue({
      details: [
        { id: A, ok: true },
        { id: B, ok: true },
      ],
    });
    monter("actifs");
    coche("Marie Durand");
    coche("Paul Roux");
    fireEvent.click(screen.getByRole("button", { name: "Mettre à la corbeille" }));
    const boutons = await screen.findAllByRole("button", {
      name: "Mettre à la corbeille",
      hidden: true,
    });
    fireEvent.click(boutons[boutons.length - 1]!);
    expect(await screen.findByText("2 fiches mises à la corbeille.")).toBeTruthy();
  });
});
