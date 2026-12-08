// Le badge « Interdit de réservation » sur la ligne, et le bouton du menu selon le droit.

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/features/admin-submissions/reply-actions", () => ({}));
vi.mock("@/features/admin-submissions/actions", () => ({ eraseSubmissionAction: vi.fn() }));
vi.mock("@/features/admin-calendly/interdictions-actions", () => ({
  interdireAdresseAction: vi.fn(),
  leverInterdictionAction: vi.fn(),
}));
vi.mock("@/components/admin/contacts/BoutonContratLigne", () => ({
  BoutonContratLigne: () => null,
}));

import { ligneCandidat, type DonneesLigne } from "./LigneCandidat";

function donnees(extra: Partial<DonneesLigne>): DonneesLigne {
  return {
    adminPrefix: "admin",
    item: {
      id: "s1",
      contactName: "Marie Durand",
      contactEmail: "marie.test@example.com",
      contactPhone: null,
      prenomSeul: false,
      lignesDeLaPersonne: 1,
      submittedAt: new Date("2026-12-01T10:00:00Z"),
      archivedAt: null,
      sansSuiteAt: null,
      messageExtrait: null,
    } as never,
    etape: { type: "candidat", motif: null } as never,
    onglet: "nouveaux",
    suivi: null,
    dossier: null,
    maintenant: new Date("2026-12-08T10:00:00Z"),
    peutEnvoyerContrat: false,
    peutEffacer: false,
    corbeille: false,
    ...extra,
  };
}
const personne = (d: DonneesLigne) => ligneCandidat(d).cells[1];
afterEach(cleanup);

describe("badge « Interdit de réservation »", () => {
  it("affiché quand l'adresse est interdite", () => {
    render(<>{personne(donnees({ interditId: "i1" }))}</>);
    expect(screen.getByText("Interdit de réservation")).toBeTruthy();
  });

  it("absent sinon", () => {
    render(<>{personne(donnees({}))}</>);
    expect(screen.queryByText("Interdit de réservation")).toBeNull();
  });
});
