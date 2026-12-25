// Attribuer de nouveau au collaborateur de la demande : la console dit que ses coordonnées redeviennent visibles.
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/features/apporteurs-reseau/actions-affectation-forcee", () => ({
  affecterDeForceAction: vi.fn(),
}));

import { AffecterDeForce } from "../AffecterDeForce";

const COLLAB = [
  { id: "11111111-1111-4111-8111-111111111111", libelle: "Marie Dupont" },
  { id: "22222222-2222-4222-8222-222222222222", libelle: "Paul Durand" },
];
const PHRASE = "Ses coordonnées redeviendront visibles pour ce collaborateur.";

describe("AffecterDeForce : même collaborateur", () => {
  it("annonce que les coordonnées redeviennent visibles, et seulement pour ce collaborateur", () => {
    render(
      <AffecterDeForce
        collaborateurs={COLLAB}
        collaborateurId={COLLAB[0]!.id}
        siret="73282932000074"
        demandeId="33333333-3333-4333-8333-333333333333"
      />,
    );
    expect(screen.getByText(PHRASE)).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Collaborateur"), { target: { value: COLLAB[1]!.id } });
    expect(screen.queryByText(PHRASE)).toBeNull();
  });
});
