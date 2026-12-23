// « Créer la fiche et préparer le contrat » : affiché seulement si la fiche est
// proposée ET si la personne peut envoyer ; une fois lancé, il RESTE monté quand la
// page revalidée ne propose plus la création (sinon « Confirmer » disparaît).

import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/components/admin/ui/LecteurEmail", () => ({
  LecteurEmail: ({ titre }: { titre: string }) => <div>{titre}</div>,
}));
const creer = vi.fn();
vi.mock("@/features/admin-rendezvous/apercu-contrat-apporteur", () => ({
  apercuContratApporteurAction: vi.fn(),
}));
vi.mock("@/features/admin-rendezvous/issue-apporteur-actions", () => ({
  ouvrirDossierEtEnvoyerLienAction: vi.fn(),
  creerFicheEtPreparerContratAction: (...a: unknown[]) => creer(...a),
}));

import { CreerFicheEtContrat } from "../CreerFicheEtContrat";

const LIBELLE = "Créer la fiche et préparer le contrat";

beforeEach(() => {
  vi.clearAllMocks();
  creer.mockResolvedValue({
    etat: "apercu",
    sujet: "Votre dossier",
    destinataire: "a***@x.fr",
    apercu: {},
    ficheCreee: true,
  });
});

describe("CreerFicheEtContrat", () => {
  it("🔴 affiché seulement si fiche proposée ET droit d'envoyer", () => {
    const { rerender } = render(
      <CreerFicheEtContrat calendlyEventId="e1" creationPossible peutEnvoyer />,
    );
    expect(screen.getByRole("button", { name: LIBELLE })).toBeTruthy();
    rerender(<CreerFicheEtContrat calendlyEventId="e1" creationPossible peutEnvoyer={false} />);
    expect(screen.queryByRole("button", { name: LIBELLE })).toBeNull();
    rerender(<CreerFicheEtContrat calendlyEventId="e1" creationPossible={false} peutEnvoyer />);
    expect(screen.queryByRole("button", { name: LIBELLE })).toBeNull();
  });

  it("🔴 une fois lancé, l'aperçu et « Confirmer » restent quand la page ne propose plus la création", async () => {
    const { rerender } = render(
      <CreerFicheEtContrat calendlyEventId="e1" creationPossible peutEnvoyer />,
    );
    fireEvent.click(screen.getByRole("button", { name: LIBELLE }));
    await screen.findByText(/Aperçu : Votre dossier/);
    // L'aperçu s'affiche avant la fin de la transition : « Confirmer » y est encore
    // « Envoi… » (désactivé). On attend l'état stable avant de faire revalider la page.
    const confirmer = (await screen.findAllByRole("button", { name: /Confirmer/ }))[0]!;
    await waitFor(() => expect((confirmer as HTMLButtonElement).disabled).toBe(false));
    // La page revalidée : la fiche est créée, `creationFiche` devient nul.
    rerender(<CreerFicheEtContrat calendlyEventId="e1" creationPossible={false} peutEnvoyer />);
    expect(screen.getByText(/Aperçu : Votre dossier/)).toBeTruthy();
    expect(screen.getAllByRole("button", { name: /Confirmer/ })[0]!).toBeTruthy();
  });
});
