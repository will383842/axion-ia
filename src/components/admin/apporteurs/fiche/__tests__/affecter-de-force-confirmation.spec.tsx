// La case « Je confirme » ne survit ni à un changement de collaborateur ou de SIRET, ni à une nouvelle erreur.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const action = vi.hoisted(() => vi.fn());
vi.mock("@/features/apporteurs-reseau/actions-affectation-forcee", () => ({
  affecterDeForceAction: action,
}));

import { AffecterDeForce } from "../AffecterDeForce";

const COLLAB = [
  { id: "11111111-1111-4111-8111-111111111111", libelle: "Marie Dupont" },
  { id: "22222222-2222-4222-8222-222222222222", libelle: "Paul Durand" },
];
const MEME = {
  etat: "erreur",
  message: "Cette entreprise est celle du collaborateur lui-même.",
  code: "confirmation_meme_entreprise",
};

async function rendreAvecRefus() {
  action.mockResolvedValue({ ...MEME });
  const vue = render(
    <AffecterDeForce
      collaborateurs={COLLAB}
      collaborateurId={COLLAB[0]!.id}
      siret="73282932000074"
      demandeId="33333333-3333-4333-8333-333333333333"
    />,
  );
  fireEvent.change(screen.getByLabelText(/Motif/), {
    target: { value: "Entreprise connue avant la page." },
  });
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: /Attribuer l'entreprise/ }));
  });
  return vue;
}

const case_ = () => screen.getByRole("checkbox") as HTMLInputElement;

describe("AffecterDeForce : la confirmation est remise à zéro", () => {
  beforeEach(() => vi.clearAllMocks());

  it("changement de collaborateur : la case revient décochée", async () => {
    await rendreAvecRefus();
    fireEvent.click(case_());
    expect(case_().checked).toBe(true);
    fireEvent.change(screen.getByLabelText("Collaborateur"), {
      target: { value: COLLAB[1]!.id },
    });
    expect(case_().checked).toBe(false);
  });

  it("changement de SIRET : la case revient décochée", async () => {
    await rendreAvecRefus();
    fireEvent.click(case_());
    fireEvent.change(screen.getByLabelText("SIRET"), { target: { value: "73282932000082" } });
    expect(case_().checked).toBe(false);
  });

  it("nouvelle erreur : la case revient décochée", async () => {
    await rendreAvecRefus();
    fireEvent.click(case_());
    expect(case_().checked).toBe(true);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Attribuer l'entreprise/ }));
    });
    expect(case_().checked).toBe(false);
  });
});
