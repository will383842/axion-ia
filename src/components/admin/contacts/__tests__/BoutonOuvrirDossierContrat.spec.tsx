// « Ouvrir le dossier et envoyer le contrat » : JAMAIS d'envoi en un clic.
// Le 1er clic n'appelle que l'aperçu (lecture seule) ; seul « Confirmer » envoie.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/components/admin/ui/LecteurEmail", () => ({
  LecteurEmail: ({ titre }: { titre: string }) => <div>{titre}</div>,
}));

const apercu = vi.fn();
const envoyer = vi.fn();
const creer = vi.fn();
vi.mock("@/features/admin-rendezvous/apercu-contrat-apporteur", () => ({
  apercuContratApporteurAction: (...a: unknown[]) => apercu(...a),
}));
vi.mock("@/features/admin-rendezvous/issue-apporteur-actions", () => ({
  ouvrirDossierEtEnvoyerLienAction: (...a: unknown[]) => envoyer(...a),
  creerFicheEtPreparerContratAction: (...a: unknown[]) => creer(...a),
}));

import { BoutonOuvrirDossierContrat } from "../BoutonOuvrirDossierContrat";

const OK_APERCU = {
  etat: "apercu",
  sujet: "Votre dossier",
  destinataire: "a***@x.fr",
  apercu: {},
};

async function cliquerSurLeBouton(): Promise<void> {
  render(<BoutonOuvrirDossierContrat calendlyEventId="evt_1" />);
  fireEvent.click(screen.getByRole("button", { name: /Ouvrir le dossier et envoyer le contrat/ }));
}

beforeEach(() => {
  vi.clearAllMocks();
  apercu.mockResolvedValue(OK_APERCU);
  envoyer.mockResolvedValue({ etat: "ok", message: "Dossier ouvert. Lien envoyé." });
  creer.mockResolvedValue({ ...OK_APERCU, ficheCreee: true });
});

describe("BoutonOuvrirDossierContrat", () => {
  it("🔴 le 1er clic demande l'aperçu et N'ENVOIE JAMAIS", async () => {
    await cliquerSurLeBouton();
    await screen.findByText(/Aperçu : Votre dossier/);
    expect(apercu).toHaveBeenCalledWith({ calendlyEventId: "evt_1" });
    expect(envoyer).not.toHaveBeenCalled();
  });

  it("🔴 « Confirmer » est rendu AVANT l'aperçu (visible sans descendre) ; l'autre barre reste en bas", async () => {
    await cliquerSurLeBouton();
    const apercuTexte = await screen.findByText(/Aperçu : Votre dossier/);
    const confirmer = await screen.findAllByRole("button", { name: /Confirmer/ });
    expect(confirmer).toHaveLength(2);
    // Précède le nœud de l'aperçu dans le DOM (haut), et le suit pour la barre du bas.
    expect(
      confirmer[0]!.compareDocumentPosition(apercuTexte) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      confirmer[1]!.compareDocumentPosition(apercuTexte) & Node.DOCUMENT_POSITION_PRECEDING,
    ).toBeTruthy();
    expect(envoyer).not.toHaveBeenCalled();
  });

  it("seul « Confirmer » envoie", async () => {
    await cliquerSurLeBouton();
    fireEvent.click((await screen.findAllByRole("button", { name: /Confirmer/ }))[0]!);
    await waitFor(() => expect(envoyer).toHaveBeenCalledTimes(1));
    expect(envoyer).toHaveBeenCalledWith({ calendlyEventId: "evt_1" });
    await waitFor(() => expect(refresh).toHaveBeenCalled());
  });

  it("« Annuler » n'envoie rien et ramène le bouton initial", async () => {
    await cliquerSurLeBouton();
    // L'aperçu s'affiche avant la fin de la transition : « Annuler » reste désactivé
    // jusque-là, et un clic sur un bouton désactivé est ignoré.
    const annuler = (await screen.findAllByRole("button", { name: "Annuler" }))[0]!;
    await waitFor(() => expect((annuler as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(annuler);
    expect(envoyer).not.toHaveBeenCalled();
    expect(
      await screen.findByRole("button", { name: /Ouvrir le dossier et envoyer le contrat/ }),
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Confirmer/ })).toBeNull();
  });

  it("une erreur d'aperçu n'affiche pas « Confirmer »", async () => {
    apercu.mockResolvedValue({ etat: "erreur", message: "Un dossier existe déjà." });
    await cliquerSurLeBouton();
    await screen.findByText("Un dossier existe déjà.");
    expect(screen.queryByRole("button", { name: /Confirmer/ })).toBeNull();
    expect(envoyer).not.toHaveBeenCalled();
  });

  describe("avec creerAvant", () => {
    const LIBELLE = /Créer la fiche et préparer le contrat/;
    async function confirmer(): Promise<void> {
      const b = (await screen.findAllByRole("button", { name: /Confirmer/ }))[0]!;
      await waitFor(() => expect((b as HTMLButtonElement).disabled).toBe(false));
      fireEvent.click(b);
    }
    function rendre(): void {
      render(
        <BoutonOuvrirDossierContrat
          calendlyEventId="evt_1"
          creerAvant
          libelle="Créer la fiche et préparer le contrat"
        />,
      );
    }

    it("🔴 le 1er clic crée la fiche et montre l'aperçu, SANS rien envoyer", async () => {
      rendre();
      fireEvent.click(screen.getByRole("button", { name: LIBELLE }));
      await screen.findByText(/Aperçu : Votre dossier/);
      expect(creer).toHaveBeenCalledWith({ calendlyEventId: "evt_1" });
      expect(apercu).not.toHaveBeenCalled();
      expect(envoyer).not.toHaveBeenCalled();
    });

    it("seul « Confirmer » envoie", async () => {
      rendre();
      fireEvent.click(screen.getByRole("button", { name: LIBELLE }));
      await confirmer();
      await waitFor(() => expect(envoyer).toHaveBeenCalledTimes(1));
      expect(envoyer).toHaveBeenCalledWith({ calendlyEventId: "evt_1" });
      await waitFor(() => expect(refresh).toHaveBeenCalled());
    });

    it("le bouton est désactivé pendant l'appel", async () => {
      let fin: (v: unknown) => void = () => undefined;
      creer.mockReturnValue(new Promise((r) => (fin = r)));
      rendre();
      fireEvent.click(screen.getByRole("button", { name: LIBELLE }));
      const b = await screen.findByRole("button", { name: /Préparation/ });
      expect((b as HTMLButtonElement).disabled).toBe(true);
      fin({ ...OK_APERCU, ficheCreee: true });
      await screen.findByText(/Aperçu : Votre dossier/);
    });

    it("fiche créée mais e-mail en échec : « Fiche créée, lien non parti » et renvoi possible", async () => {
      envoyer.mockResolvedValue({ etat: "erreur", message: "Envoi impossible." });
      rendre();
      fireEvent.click(screen.getByRole("button", { name: LIBELLE }));
      await confirmer();
      await screen.findByText(/Fiche créée, lien non parti/);
      expect(envoyer).toHaveBeenCalledTimes(1);
      expect(await screen.findByRole("button", { name: /Réessayer l'envoi du lien/ })).toBeTruthy();
    });

    it("« Annuler » en mode creerAvant : ni envoi ni nouvelle création, le bouton revient", async () => {
      rendre();
      fireEvent.click(screen.getByRole("button", { name: LIBELLE }));
      // L'aperçu s'affiche avant la fin de la transition : « Annuler » reste désactivé
      // jusque-là, et un clic sur un bouton désactivé est ignoré.
      const annuler = (await screen.findAllByRole("button", { name: "Annuler" }))[0]!;
      await waitFor(() => expect((annuler as HTMLButtonElement).disabled).toBe(false));
      fireEvent.click(annuler);
      expect(envoyer).not.toHaveBeenCalled();
      expect(creer).toHaveBeenCalledTimes(1);
      const b = await screen.findByRole("button", { name: /Réessayer l'envoi du lien/ });
      await waitFor(() => expect(document.activeElement).toBe(b));
    });

    it("refus de la création sans fiche : message tel quel, pas de « Fiche créée »", async () => {
      creer.mockResolvedValue({
        etat: "erreur",
        message: "Rendez-vous annulé.",
        ficheCreee: false,
      });
      rendre();
      fireEvent.click(screen.getByRole("button", { name: LIBELLE }));
      await screen.findByText("Rendez-vous annulé.");
      expect(screen.queryByRole("button", { name: /Confirmer/ })).toBeNull();
      // Le message précède la fin de la transition : le bouton est d'abord « Préparation… ».
      expect(await screen.findByRole("button", { name: LIBELLE })).toBeTruthy();
      expect(envoyer).not.toHaveBeenCalled();
    });

    it("refus avec fiche créée : préfixe unique, sans doublon", async () => {
      creer.mockResolvedValue({
        etat: "erreur",
        message: "Fiche créée, mais le rendez-vous est déjà rattaché ailleurs.",
        ficheCreee: true,
      });
      rendre();
      fireEvent.click(screen.getByRole("button", { name: LIBELLE }));
      const m = await screen.findByText(/Fiche créée, mais le rendez-vous/);
      expect(m.textContent).not.toContain("lien non parti");
      expect(envoyer).not.toHaveBeenCalled();
    });

    it("le réessai passe par l'aperçu : ni création ni envoi", async () => {
      envoyer.mockResolvedValue({ etat: "erreur", message: "Envoi impossible." });
      rendre();
      fireEvent.click(screen.getByRole("button", { name: LIBELLE }));
      await confirmer();
      const b = await screen.findByRole("button", { name: /Réessayer l'envoi du lien/ });
      await waitFor(() => expect((b as HTMLButtonElement).disabled).toBe(false));
      fireEvent.click(b);
      await screen.findByText(/Aperçu : Votre dossier/);
      expect(apercu).toHaveBeenCalledTimes(1);
      expect(creer).toHaveBeenCalledTimes(1);
      expect(envoyer).toHaveBeenCalledTimes(1);
    });
  });
});
