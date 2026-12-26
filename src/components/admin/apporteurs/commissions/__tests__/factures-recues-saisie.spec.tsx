// @vitest-environment jsdom
/** Lot 4-F1 : un refus du serveur ne vide pas le formulaire. Données INVENTÉES. */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const refus = vi.fn(async (..._a: unknown[]) => ({ etat: "erreur", message: "Montant faux." }));
vi.mock("@/features/apporteurs-reseau/actions-facture-recue", () => ({
  enregistrerFactureAction: (...a: unknown[]) => refus(...a),
  declarerConformeAction: vi.fn(),
  refuserFactureAction: vi.fn(),
  detailEnvoyeAction: vi.fn(),
}));

import { ControlerFacture, EnregistrerFacture } from "../FacturesRecues";

afterEach(cleanup);

describe("saisie d'une facture reçue", () => {
  it("garde la saisie et la case après un refus", async () => {
    const { container } = render(
      <EnregistrerFacture apporteurId="a" primes={[{ commissionId: "c", libelle: "Prime" }]} />,
    );
    const champ = (nom: string) => container.querySelector<HTMLInputElement>(`[name="${nom}"]`)!;
    fireEvent.change(champ("numero"), { target: { value: "F-1" } });
    fireEvent.click(screen.getByRole("checkbox", { hidden: true }));
    fireEvent.submit(container.querySelector("form")!);
    await waitFor(() => expect(container.textContent).toContain("Montant faux."));
    expect(refus).toHaveBeenCalledTimes(1);
    expect(champ("numero").value).toBe("F-1");
    expect(champ("commissionId").checked).toBe(true);
  });

  it("fichier effacé : seul « Facture à refaire » reste proposé", () => {
    const { container } = render(
      <ControlerFacture id="f" fichierPresent={false} cases={[]} motifs={[]} />,
    );
    const [controle, aRefaire] = [...container.querySelectorAll("details")];
    expect(controle!.hidden).toBe(true);
    expect(aRefaire!.hidden).toBe(false);
  });
});
