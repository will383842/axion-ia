// Fiche d'un appel apporteur non rattaché : « Créer seulement, aucun e-mail » n'est
// proposé que si la fiche l'est ; le bouton principal est dans `CreerFicheEtContrat`.

import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/features/admin-calendly/actions", () => ({
  creerFicheDepuisRendezVousAction: vi.fn(),
  rechercherFichesRattachablesAction: vi.fn(),
  updateCalendlyEventAction: vi.fn(),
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
  it("fiche proposée : « Créer seulement » est là, sans bouton de contrat", () => {
    render(
      <CalendlyEventEditor id="e1" initial={initial} creationFiche={creationFiche} peutEnvoyer />,
    );
    expect(screen.getByRole("button", { name: /Créer seulement, aucun e-mail/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /préparer le contrat/ })).toBeNull();
  });

  it("sans droit d'envoyer : « Créer seulement » reste", () => {
    render(<CalendlyEventEditor id="e1" initial={initial} creationFiche={creationFiche} />);
    expect(screen.getByRole("button", { name: /Créer seulement, aucun e-mail/ })).toBeTruthy();
  });

  it("sans fiche proposée : rien", () => {
    render(<CalendlyEventEditor id="e1" initial={initial} peutEnvoyer />);
    expect(screen.queryByRole("button", { name: /Créer seulement/ })).toBeNull();
  });
});
