/** Dossiers accordés sans montant : la saisie part en centimes, l'écran dit le résultat. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const a = vi.hoisted(() => ({ saisir: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: a.refresh }) }));
vi.mock("@/server/actions/qualiopi/facturation-hub", () => ({
  enregistrerMontantAccordeAction: (...x: unknown[]) => a.saisir(...x),
}));

import { MontantsAccordesASaisir } from "../MontantsAccordesASaisir";

const dossiers = [
  { id: "d-1", client: "Acme (essai)", financeur: "Atlas", montantDemandeCents: 100_000 },
  { id: "d-2", client: null, financeur: null, montantDemandeCents: null },
];
const enregistrer = (saisie: string) => {
  render(<MontantsAccordesASaisir dossiers={dossiers} canWrite />);
  fireEvent.change(screen.getByLabelText(/Montant accordé.*Acme/), { target: { value: saisie } });
  fireEvent.click(screen.getAllByRole("button", { name: "Enregistrer" })[0]!);
};

/** L'alerte s'affiche un rendu AVANT que le bouton ne redevienne actif : un clic trop tôt est ignoré. */
const recalculer = async () => {
  const bouton = screen.getByRole<HTMLButtonElement>("button", { name: "Recalculer les parts" });
  await waitFor(() => expect(bouton.disabled).toBe(false));
  fireEvent.click(bouton);
};

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe("MontantsAccordesASaisir", () => {
  it("aucun dossier : rien d'affiché", () => {
    const { container } = render(<MontantsAccordesASaisir dossiers={[]} canWrite />);
    expect(container.innerHTML).toBe("");
  });

  it("montant en euros, virgule comprise → centimes, puis la page se recharge", async () => {
    a.saisir.mockResolvedValue({ data: { dossierId: "d-1" } });
    enregistrer("600,50");
    expect((await screen.findByRole("status")).textContent).toContain("Montant accordé enregistré");
    expect(a.saisir.mock.calls).toEqual([[{ dossierId: "d-1", montantAccordeCents: 60_050 }]]);
    expect(a.refresh).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it.each(["", "0", "abc"])("saisie « %s » : refusée sans appel", (saisie) => {
    enregistrer(saisie);
    expect(screen.getByRole("alert").textContent).toContain("Montant accordé invalide");
    expect(a.saisir).not.toHaveBeenCalled();
  });

  it("refus du serveur : l'erreur s'affiche", async () => {
    a.saisir.mockResolvedValue({ error: "Le dossier vient de changer." });
    enregistrer("600");
    expect((await screen.findByRole("alert")).textContent).toBe("Le dossier vient de changer.");
    expect(a.refresh).not.toHaveBeenCalled();
  });

  it("parts non recalculées : l'avertissement s'ajoute à la confirmation", async () => {
    a.saisir.mockResolvedValue({
      data: { dossierId: "d-1", avertissement: "Parts à vérifier." },
    });
    enregistrer("600");
    expect((await screen.findByRole("alert")).textContent).toBe("Parts à vérifier.");
    expect(screen.getByRole("status")).toBeTruthy();
  });

  it("parts non recalculées : la ligne reste, « Recalculer les parts » rejoue le même montant", async () => {
    const echec = { data: { dossierId: "d-1", avertissement: "Parts à vérifier." } };
    a.saisir.mockResolvedValue(echec);
    const un = [dossiers[0]!];
    const { rerender } = render(<MontantsAccordesASaisir dossiers={un} canWrite />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "600" } });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    await screen.findByRole("alert");
    // La page rechargée ne liste plus le dossier : son montant est enregistré.
    rerender(<MontantsAccordesASaisir dossiers={[]} canWrite />);
    expect(screen.getByText(/Acme \(essai\).*accordé 600,00/)).toBeTruthy();
    expect(screen.queryByRole("textbox")).toBeNull();

    // Nouvel échec : la ligne reste, rien n'annonce un succès.
    await recalculer();
    await screen.findByRole("alert");
    expect(screen.queryByRole("status")).toBeNull();

    a.saisir.mockResolvedValue({ data: { dossierId: "d-1" } });
    await recalculer();
    expect((await screen.findByRole("status")).textContent).toBe("Parts du dossier recalculées.");
    expect(screen.queryByRole("button")).toBeNull();
    expect(a.saisir.mock.calls).toEqual(
      Array.from({ length: 3 }, () => [{ dossierId: "d-1", montantAccordeCents: 60_000 }]),
    );
  });

  it("lecture seule : la liste sans champ ni bouton", () => {
    render(<MontantsAccordesASaisir dossiers={dossiers} canWrite={false} />);
    expect(screen.getByText(/Acme \(essai\)/)).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
  });
});
