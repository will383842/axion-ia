import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

const lire = vi.hoisted(() => vi.fn());
vi.mock("@/server/actions/qualiopi/devis-deduction", () => ({
  lireDeductionJourneeIaAction: lire,
}));

import { DeductionJourneeIaBloc } from "./DeductionJourneeIaBloc";
import { EncartDeductionJourneeIa } from "./EncartDeductionJourneeIa";

const PROPOSITION = {
  data: {
    actif: true,
    journees: [{ journeeDevisId: "j1", numero: "AXI-DEV-2026-041", dateJournee: "2026-11-14" }],
    proposition: {
      applicable: true,
      journeeDevisId: "j1",
      numero: "AXI-DEV-2026-041",
      dateJournee: "2026-11-14",
      libelle: "Déduction Journée IA du 14/11/2026 (AXI-DEV-2026-041) — CGV art. 47.7",
      montantCents: 149_000,
      baseMiseEnPlaceCents: 650_000,
      dateLimite: "2027-01-13",
      conditionnelle: false,
      avertissements: [],
    },
  },
};
const props = {
  clientId: "c1",
  lignes: [],
  activite: "implementation",
  journeeIa: false,
  existante: null,
};

describe("DeductionJourneeIaBloc", () => {
  it("interrupteur éteint : rien ne s'affiche", async () => {
    lire.mockResolvedValue({ data: { actif: false, journees: [], proposition: null } });
    const { container } = render(<DeductionJourneeIaBloc {...props} onChange={vi.fn()} />);
    await new Promise((r) => setTimeout(r, 600));
    expect(container.innerHTML).toBe("");
  });

  it("proposition : case cochée par défaut, ligne négative rendue à l'éditeur, motif exigé si le montant change", async () => {
    lire.mockResolvedValue(PROPOSITION);
    const onChange = vi.fn();
    render(<DeductionJourneeIaBloc {...props} onChange={onChange} />);
    const case_ = await screen.findByRole("checkbox", {
      name: /Déduire la Journée IA du 14\/11\/2026/,
    });
    expect((case_ as HTMLInputElement).checked).toBe(true);
    await waitFor(() => {
      const v = onChange.mock.calls.at(-1)?.[0];
      expect(v.ligne).toMatchObject({
        prixUnitaireHtCents: -149_000,
        type: "deduction_journee_ia",
      });
    });
    fireEvent.change(screen.getByLabelText(/Montant déduit/), { target: { value: "1000" } });
    await waitFor(() => expect(onChange.mock.calls.at(-1)?.[0].erreur).toMatch(/motif/));
    expect(screen.getByLabelText(/Motif/)).toBeTruthy();
    fireEvent.click(case_);
    await waitFor(() => expect(onChange.mock.calls.at(-1)?.[0].ligne).toBeNull());
  });
});

describe("DeductionJourneeIaBloc : réouverture d'un brouillon forcé", () => {
  const REFUSEE = {
    data: {
      actif: true,
      journees: [{ journeeDevisId: "j1", numero: "AXI-DEV-2026-041", dateJournee: "2026-11-14" }],
      proposition: {
        applicable: false,
        raison: "sous_le_seuil",
        texte: "Le prix de mise en place est sous le seuil de déduction.",
        detail: "d",
        forcable: true,
        dateRequise: false,
        forcage: {
          journeeDevisId: "j1",
          numero: "AXI-DEV-2026-041",
          dateJournee: "2026-11-14",
          libelle: "Déduction Journée IA du 14/11/2026 (AXI-DEV-2026-041) — CGV art. 47.7",
          montantCents: 100_000,
          baseMiseEnPlaceCents: 450_000,
        },
      },
    },
  };
  it("le forçage est repris et le motif prérempli : rien n'est retiré sans que l'admin l'ait voulu", async () => {
    lire.mockResolvedValue(REFUSEE);
    const onChange = vi.fn();
    render(
      <DeductionJourneeIaBloc
        {...props}
        existante={{
          journeeDevisId: "j1",
          montantCents: 100_000,
          motif: "Projet recommandé dans le rapport",
        }}
        onChange={onChange}
      />,
    );
    await waitFor(() => {
      const v = onChange.mock.calls.at(-1)?.[0];
      expect(v.erreur).toBeNull();
      expect(v.ligne).toMatchObject({ prixUnitaireHtCents: -100_000 });
      expect(v.motifDeduction).toBe("Projet recommandé dans le rapport");
    });
    expect((screen.getByLabelText(/Ajouter quand même/) as HTMLInputElement).checked).toBe(true);
  });
  it("devis neuf, case décochée : aucun champ motif (rien n'est écrit, rien à justifier)", async () => {
    lire.mockResolvedValue(PROPOSITION);
    render(<DeductionJourneeIaBloc {...props} onChange={vi.fn()} />);
    const case_ = await screen.findByRole("checkbox", { name: /Déduire la Journée IA/ });
    fireEvent.click(case_);
    await waitFor(() => expect(screen.queryByLabelText(/Motif/)).toBeNull());
  });
});

describe("EncartDeductionJourneeIa", () => {
  const ligne = {
    id: "l1",
    statut: "acquise",
    montantRetenuCents: 149_000,
    montantProposeCents: 149_000,
    dateJournee: new Date("2026-11-14T00:00:00Z"),
    dateLimite: new Date("2027-01-13T00:00:00Z"),
    motif: null,
    conditionnelle: false,
    acquiseLe: new Date("2026-12-01T10:00:00Z"),
    repriseMotif: null,
    journeeNumero: "AXI-DEV-2026-041",
  };
  it("rien sans déduction ni avec seulement une ligne remplacée", () => {
    expect(render(<EncartDeductionJourneeIa lignes={[]} />).container.innerHTML).toBe("");
    expect(
      render(<EncartDeductionJourneeIa lignes={[{ ...ligne, statut: "remplacee" }]} />).container
        .innerHTML,
    ).toBe("");
  });
  it("état, montant, journée, date limite et motif", () => {
    render(
      <EncartDeductionJourneeIa
        lignes={[
          { ...ligne, statut: "modifiee", montantRetenuCents: 100_000, motif: "Geste commercial" },
        ]}
      />,
    );
    expect(screen.getByText(/Proposée, montant ou conditions modifiés/)).toBeTruthy();
    expect(screen.getByText(/proposé :/)).toBeTruthy();
    expect(screen.getByText(/13\/01\/2027/)).toBeTruthy();
    expect(screen.getByText("Geste commercial")).toBeTruthy();
  });
});
