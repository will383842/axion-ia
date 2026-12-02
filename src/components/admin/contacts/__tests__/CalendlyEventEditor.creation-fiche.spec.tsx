// Fiche d'un appel apporteur non rattaché : le bouton « Créer la fiche et préparer
// le contrat » n'existe que si la fiche est proposée ET si la personne a le droit
// d'envoyer. Sans ce droit, seul « Créer seulement, aucun e-mail » reste.

import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/features/admin-calendly/actions", () => ({
  creerFicheDepuisRendezVousAction: vi.fn(),
  rechercherFichesRattachablesAction: vi.fn(),
  updateCalendlyEventAction: vi.fn(),
}));
vi.mock("@/components/admin/contacts/BoutonOuvrirDossierContrat", () => ({
  BoutonOuvrirDossierContrat: ({ libelle }: { libelle?: string }) => <button>{libelle}</button>,
}));

import { CalendlyEventEditor } from "../CalendlyEventEditor";

const initial = {
  inviteeName: "Alice",
  inviteeEmail: "a@x.fr",
  inviteePhone: null,
  startTime: null,
  endTime: null,
  location: null,
  status: "active",
  notes: null,
  linkedSubmissionId: null,
};
const creationFiche = { nom: "Alice", email: "a@x.fr", telephone: null };

describe("CalendlyEventEditor : création de la fiche", () => {
  it("🔴 avec fiche proposée ET droit d'envoyer : bouton unique + « Créer seulement »", () => {
    render(
      <CalendlyEventEditor id="e1" initial={initial} creationFiche={creationFiche} peutEnvoyer />,
    );
    expect(
      screen.getByRole("button", { name: "Créer la fiche et préparer le contrat" }),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: /Créer seulement, aucun e-mail/ })).toBeTruthy();
  });

  it("sans droit d'envoyer : seul « Créer seulement »", () => {
    render(<CalendlyEventEditor id="e1" initial={initial} creationFiche={creationFiche} />);
    expect(screen.queryByRole("button", { name: /préparer le contrat/ })).toBeNull();
    expect(screen.getByRole("button", { name: /Créer seulement, aucun e-mail/ })).toBeTruthy();
  });

  it("sans fiche proposée : aucun des deux", () => {
    render(<CalendlyEventEditor id="e1" initial={initial} peutEnvoyer />);
    expect(screen.queryByRole("button", { name: /préparer le contrat/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Créer seulement/ })).toBeNull();
  });
});
