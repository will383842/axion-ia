// @vitest-environment jsdom
/** Facture éteinte par avoir : plus d'encaissement proposé, le reste ne change pas. */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/server/actions/qualiopi/facturation-hub", () => ({
  enregistrerPaiementFactureAction: vi.fn(),
  genererAvoirAction: vi.fn(),
  emettreFactureBrouillonAction: vi.fn(),
}));
vi.mock("@/server/actions/qualiopi/facturation-emails", () => ({
  envoyerFactureEmailAction: vi.fn(),
}));

import { enregistrerPaiementFactureAction } from "@/server/actions/qualiopi/facturation-hub";

import { FactureFormationActions } from "./FactureFormationActions";

afterEach(cleanup);

const props = {
  factureId: "f-1",
  statut: "emise" as const,
  resteDuCents: 1,
  montantHtCents: 10003,
  estAvoir: false,
  contactEmail: null,
  canWrite: true,
};
const bouton = (name: RegExp) => screen.queryByRole("button", { name });

describe("FactureFormationActions — facture éteinte par avoir", () => {
  it("par défaut : « Marquer payé » proposé", () => {
    render(<FactureFormationActions {...props} />);
    expect(bouton(/Marquer payé/)).not.toBeNull();
  });

  it("éteinte : « Marquer payé » masqué, avoir et envoi conservés", () => {
    render(<FactureFormationActions {...props} eteinteParAvoir />);
    expect(bouton(/Marquer payé/)).toBeNull();
    expect(bouton(/Envoyer par email/)).not.toBeNull();
    expect(bouton(/Émettre un avoir/)).not.toBeNull();
  });
});

describe("FactureFormationActions — plus rien à réclamer", () => {
  it("« Marquer payé » masqué, avoir et envoi conservés", () => {
    render(<FactureFormationActions {...props} statut="en_retard" rienAReclamer />);
    expect(bouton(/Marquer payé/)).toBeNull();
    expect(bouton(/Envoyer par email/)).not.toBeNull();
    expect(bouton(/Émettre un avoir/)).not.toBeNull();
  });

  it("brouillon : « Émettre la facture » conservé", () => {
    render(<FactureFormationActions {...props} statut="brouillon" rienAReclamer />);
    expect(bouton(/Émettre la facture/)).not.toBeNull();
  });
});

describe("FactureFormationActions — payée sans encaissement qui la couvre", () => {
  it("un reste dû : « Marquer payé » proposé (lien « Ne pas virer » des commissions)", () => {
    render(<FactureFormationActions {...props} statut="payee" />);
    expect(bouton(/Marquer payé/)).not.toBeNull();
  });
  it("couverte : « Marquer payé » masqué", () => {
    render(<FactureFormationActions {...props} statut="payee" resteDuCents={0} rienAReclamer />);
    expect(bouton(/Marquer payé/)).toBeNull();
  });
});

describe("FactureFormationActions — paiement partiel d'une facture déjà « Payée »", () => {
  it("dit ce qui reste dû, jamais « soldée » (le serveur rend un reste nul)", async () => {
    vi.mocked(enregistrerPaiementFactureAction).mockResolvedValue({
      data: { paymentId: "p-1", statut: "payee", resteACents: 0 },
    });
    render(<FactureFormationActions {...props} statut="payee" resteDuCents={240_000} />);
    fireEvent.click(bouton(/Marquer payé/)!);
    fireEvent.change(screen.getByLabelText(/Montant/), { target: { value: "1000" } });
    fireEvent.click(bouton(/Enregistrer le paiement/)!);
    expect(await screen.findByText(/reste dû 1\s?400/)).toBeTruthy();
    expect(screen.queryByText(/facture soldée/)).toBeNull();
  });
});
