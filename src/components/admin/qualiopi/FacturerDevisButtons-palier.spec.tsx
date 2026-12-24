// @vitest-environment jsdom
/** Après émission, le palier change : le pourcentage suit, le message de réussite reste. */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ generer: vi.fn() }));

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/server/actions/qualiopi/facturation-hub", () => ({
  genererFactureDepuisDevisAction: (...a: unknown[]) => h.generer(...a),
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
const props = { devisId: "d-1", dejaFactureHtCents: 0, totalDevisHtCents: 100000 };

describe("FacturerDevisButtons — palier suivant", () => {
  it("nouveau palier : nouveau pourcentage, envoyé tel quel, message conservé", async () => {
    h.generer.mockResolvedValue({ data: { numero: "F-TEST-1", chorusProRequis: false } });
    const { rerender } = render(<FacturerDevisButtons {...props} palierSuivant={palier(1, 40)} />);
    fireEvent.click(screen.getByRole("button", { name: "Facturer l'acompte" }));
    expect(await screen.findByText("Facture F-TEST-1 émise.")).toBeTruthy();

    rerender(<FacturerDevisButtons {...props} palierSuivant={palier(2, 20)} />);
    expect((screen.getByRole("spinbutton") as HTMLInputElement).value).toBe("20");
    expect(screen.getByText("Facture F-TEST-1 émise.")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Facturer l'acompte" }));
    await screen.findByText("Facture F-TEST-1 émise.");
    expect(h.generer).toHaveBeenLastCalledWith({
      devisId: "d-1",
      acomptePercent: 20,
      palierRang: 2,
    });
  });

  it("sans palier : la saisie libre est gardée", () => {
    const { rerender } = render(<FacturerDevisButtons {...props} />);
    fireEvent.change(screen.getByRole("spinbutton"), { target: { value: "45" } });
    rerender(<FacturerDevisButtons {...props} dejaFactureHtCents={100} />);
    expect((screen.getByRole("spinbutton") as HTMLInputElement).value).toBe("45");
  });
});
