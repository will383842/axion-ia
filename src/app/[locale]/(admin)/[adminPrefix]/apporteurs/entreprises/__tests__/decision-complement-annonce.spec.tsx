// @vitest-environment jsdom
// La carte quitte la liste après la décision : la confirmation doit survivre dans la zone de la page.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

vi.mock("@/features/apporteurs-reseau/completer/actions", () => ({
  validerComplementAction: async () => ({ etat: "ok", message: "Complément validé." }),
  refuserComplementAction: async () => ({ etat: "erreur", message: "Déjà traité." }),
}));

import {
  FournisseurConfirmation,
  ZoneConfirmation,
} from "@/components/admin/apporteurs/entreprises/ConfirmationReponse";
import { DecisionComplement } from "../_completer/DecisionComplement";

afterEach(cleanup);

const Ecran = ({ carte }: { carte: boolean }) => (
  <FournisseurConfirmation onglet="toutes">
    {carte ? <DecisionComplement id="c1" /> : null}
    <ZoneConfirmation />
  </FournisseurConfirmation>
);

it("« Complément validé. » reste à l'écran quand la carte est partie", async () => {
  const { rerender } = render(<Ecran carte />);
  await act(async () => void fireEvent.click(screen.getByText("Valider")));
  rerender(<Ecran carte={false} />);
  expect(screen.getByText("Complément validé.")).toBeTruthy();
});

it("une erreur reste dans la carte", async () => {
  render(<Ecran carte />);
  await act(async () => void fireEvent.click(screen.getByText("Refuser")));
  expect(screen.getByRole("alert").textContent).toBe("Déjà traité.");
});
