// @vitest-environment jsdom
/** Après émission, le palier change : le pourcentage suit, le message de réussite reste. */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  generer: vi.fn(),
  apercu: vi.fn(async () => ({
    data: {
      pourcentage: 40,
      htCents: 40000,
      ttcCents: 48000,
      dejaFactureHtCents: 30000,
      clientNom: "Essai",
    },
  })),
}));
// jsdom n'implémente pas <dialog>.showModal / close.
HTMLDialogElement.prototype.showModal = function showModal() {
  this.open = true;
};
HTMLDialogElement.prototype.close = function close() {
  this.open = false;
};

/** Clic « Facturer l'acompte », puis confirmation dans le dialogue. */
async function facturerEtConfirmer() {
  fireEvent.click(screen.getByRole("button", { name: "Facturer l'acompte" }));
  fireEvent.click(await screen.findByRole("button", { name: "Émettre la facture" }));
}

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/server/actions/qualiopi/facturation-hub", () => ({
  genererFactureDepuisDevisAction: (...a: unknown[]) => h.generer(...a),
  apercuFactureDepuisDevisAction: () => h.apercu(),
}));

import { FacturerDevisButtons } from "./FacturerDevisButtons";

afterEach(cleanup);

const palier = (rang: number, pourcentage: number) => ({
  rang,
  libelle: `Palier ${rang}`,
  pourcentage,
  estSolde: false,
  montantHtCents: pourcentage * 1000,
  nbPaliers: 3,
});
const props = { devisId: "d-1", dejaFactureHtCents: 30000, totalDevisHtCents: 100000 };

describe("FacturerDevisButtons — palier suivant", () => {
  it("nouveau palier : nouveau pourcentage, envoyé tel quel, message conservé", async () => {
    h.generer.mockResolvedValue({ data: { numero: "F-TEST-1", chorusProRequis: false } });
    const { rerender } = render(<FacturerDevisButtons {...props} palierSuivant={palier(1, 40)} />);
    await facturerEtConfirmer();
    expect(await screen.findByText("Facture F-TEST-1 émise.")).toBeTruthy();

    rerender(<FacturerDevisButtons {...props} palierSuivant={palier(2, 20)} />);
    expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe("20");
    expect(screen.getByText("Facture F-TEST-1 émise.")).toBeTruthy();

    await facturerEtConfirmer();
    await vi.waitFor(() => expect(h.generer).toHaveBeenCalledTimes(2));
    expect(h.generer).toHaveBeenLastCalledWith({
      devisId: "d-1",
      nature: "acompte",
      acomptePercent: 20,
      palierRang: 2,
      montantHtConfirmeCents: 40000,
      montantTtcConfirmeCents: 48000,
      dejaFactureConfirmeCents: 30000,
    });
  });

  it("sans palier : la saisie libre est gardée", () => {
    const { rerender } = render(<FacturerDevisButtons {...props} />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "45" } });
    rerender(<FacturerDevisButtons {...props} dejaFactureHtCents={100} />);
    expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe("45");
  });
});
