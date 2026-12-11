// « Envoyer le contrat » sur la ligne de la liste : rien ne part, rien ne se charge
// avant le clic ; l'aperçu exact de l'e-mail vient avant tout envoi ; seul
// « Confirmer » envoie.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/components/admin/ui/LecteurEmail", () => ({
  LecteurEmail: ({ titre }: { titre: string }) => <div>{titre}</div>,
}));

const apercu = vi.fn();
const envoyer = vi.fn();
vi.mock("@/features/admin-rendezvous/apercu-contrat-apporteur", () => ({
  apercuContratApporteurAction: (...a: unknown[]) => apercu(...a),
}));
vi.mock("@/features/admin-rendezvous/issue-apporteur-actions", () => ({
  ouvrirDossierEtEnvoyerLienAction: (...a: unknown[]) => envoyer(...a),
  creerFicheEtPreparerContratAction: vi.fn(),
}));

import { BoutonContratLigne } from "../BoutonContratLigne";
import { AnnonceContratListe } from "../AnnonceContratListe";

beforeEach(() => {
  cleanup();
  vi.clearAllMocks();
  apercu.mockResolvedValue({
    etat: "apercu",
    sujet: "Votre contrat",
    destinataire: "a***@x.fr",
    apercu: {},
  });
  envoyer.mockResolvedValue({ etat: "ok", message: "Dossier ouvert. Lien envoyé." });
});

describe("BoutonContratLigne", () => {
  it("avant le clic : aucun appel serveur, aucun dialogue", () => {
    render(<BoutonContratLigne calendlyEventId="evt_9" nom="Jeanne Martin" />);
    expect(screen.getByRole("button", { name: "Envoyer le contrat" })).toBeTruthy();
    expect(screen.queryByText(/Contrat pour/)).toBeNull();
    expect(apercu).not.toHaveBeenCalled();
    expect(envoyer).not.toHaveBeenCalled();
  });

  it("le clic ouvre le dialogue, sans rien envoyer ni demander l'aperçu", async () => {
    render(<BoutonContratLigne calendlyEventId="evt_9" nom="Jeanne Martin" />);
    fireEvent.click(screen.getByRole("button", { name: "Envoyer le contrat" }));
    await screen.findByText("Contrat pour Jeanne Martin");
    await screen.findByRole("button", { name: "Voir l'aperçu de l'e-mail" });
    expect(apercu).not.toHaveBeenCalled();
    expect(envoyer).not.toHaveBeenCalled();
  });

  it("🔴 l'aperçu s'affiche d'abord ; seul « Confirmer » envoie, une fois", async () => {
    render(<BoutonContratLigne calendlyEventId="evt_9" nom="Jeanne Martin" />);
    fireEvent.click(screen.getByRole("button", { name: "Envoyer le contrat" }));
    fireEvent.click(await screen.findByRole("button", { name: "Voir l'aperçu de l'e-mail" }));
    await screen.findByText(/Aperçu : Votre contrat/);
    expect(apercu).toHaveBeenCalledWith({ calendlyEventId: "evt_9" });
    expect(envoyer).not.toHaveBeenCalled();
    fireEvent.click((await screen.findAllByRole("button", { name: /Confirmer/ }))[0]!);
    await waitFor(() => expect(envoyer).toHaveBeenCalledTimes(1));
    expect(envoyer).toHaveBeenCalledWith({ calendlyEventId: "evt_9" });
  });

  it("« Fermer » n'envoie rien", async () => {
    render(<BoutonContratLigne calendlyEventId="evt_9" nom="Jeanne Martin" />);
    fireEvent.click(screen.getByRole("button", { name: "Envoyer le contrat" }));
    await screen.findByText("Contrat pour Jeanne Martin");
    fireEvent.click(screen.getByRole("button", { name: "Fermer" }));
    expect(envoyer).not.toHaveBeenCalled();
    expect(apercu).not.toHaveBeenCalled();
  });

  it("le bouton × (fermer la fenêtre) ferme la fenêtre sans rien envoyer", async () => {
    render(<BoutonContratLigne calendlyEventId="evt_9" nom="Jeanne Martin" />);
    fireEvent.click(screen.getByRole("button", { name: "Envoyer le contrat" }));
    await screen.findByText("Contrat pour Jeanne Martin");
    fireEvent.click(screen.getByRole("button", { name: "Fermer la fenêtre" }));
    await waitFor(() => expect(screen.queryByText("Contrat pour Jeanne Martin")).toBeNull());
    expect(envoyer).not.toHaveBeenCalled();
  });

  it("Échap ferme la fenêtre", async () => {
    render(<BoutonContratLigne calendlyEventId="evt_9" nom="Jeanne Martin" />);
    fireEvent.click(screen.getByRole("button", { name: "Envoyer le contrat" }));
    const titre = await screen.findByText("Contrat pour Jeanne Martin");
    // Échap : le navigateur ferme le <dialog> et émet « close » ; jsdom ne le fait pas seul.
    const dialogue = titre.closest("dialog")!;
    fireEvent.keyDown(dialogue, { key: "Escape" });
    fireEvent(dialogue, new Event("cancel", { cancelable: true }));
    fireEvent(dialogue, new Event("close"));
    await waitFor(() => expect(screen.queryByText("Contrat pour Jeanne Martin")).toBeNull());
    expect(envoyer).not.toHaveBeenCalled();
  });

  it("🔴 un double clic sur Confirmer n'envoie qu'une fois (bouton désactivé pendant l'envoi)", async () => {
    let terminer: (v: unknown) => void = () => {};
    envoyer.mockImplementation(() => new Promise((r) => (terminer = r)));
    render(<BoutonContratLigne calendlyEventId="evt_9" nom="Jeanne Martin" />);
    fireEvent.click(screen.getByRole("button", { name: "Envoyer le contrat" }));
    fireEvent.click(await screen.findByRole("button", { name: "Voir l'aperçu de l'e-mail" }));
    const confirmer = (await screen.findAllByRole("button", { name: /Confirmer/ }))[0]!;
    fireEvent.click(confirmer);
    fireEvent.click(confirmer);
    await waitFor(() => expect(envoyer).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(
        (screen.getAllByRole("button", { name: /Envoi…/ })[0] as HTMLButtonElement).disabled,
      ).toBe(true),
    );
    terminer({ etat: "ok", message: "Dossier ouvert. Lien envoyé." });
    expect(envoyer).toHaveBeenCalledTimes(1);
  });

  it("après l'envoi, la confirmation reste au niveau de la liste même si la ligne disparaît", async () => {
    const { unmount } = render(
      <>
        <AnnonceContratListe />
        <BoutonContratLigne calendlyEventId="evt_9" nom="Jeanne Martin" />
      </>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Envoyer le contrat" }));
    fireEvent.click(await screen.findByRole("button", { name: "Voir l'aperçu de l'e-mail" }));
    fireEvent.click((await screen.findAllByRole("button", { name: /Confirmer/ }))[0]!);
    await waitFor(() => expect(envoyer).toHaveBeenCalledTimes(1));
    const zone = await screen.findByTestId("annonce-contrat-liste");
    await waitFor(() => expect(zone.textContent).toContain("Dossier ouvert. Lien envoyé."));
    expect(zone.getAttribute("role")).toBe("status");
    unmount();
  });
});
