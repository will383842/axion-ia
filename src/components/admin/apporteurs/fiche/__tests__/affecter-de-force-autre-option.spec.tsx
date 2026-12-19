// « Un autre apporteur suit cette demande » : le refus est annoncé tel quel, sans case ni bouton de confirmation,
// et aucun champ de confirmation n'est jamais envoyé.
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
const REFUS = {
  etat: "erreur",
  message: "Un autre apporteur suit cette demande jusqu'au samedi 19 décembre à 18 h.",
  code: "option_autre_en_cours",
};

async function rendreAvecRefus() {
  action.mockResolvedValueOnce({ ...REFUS });
  render(
    <AffecterDeForce
      collaborateurs={COLLAB}
      collaborateurId={COLLAB[0]!.id}
      siret="73282932000074"
      demandeId="33333333-3333-4333-8333-333333333333"
    />,
  );
  fireEvent.change(screen.getByLabelText(/Motif/), {
    target: { value: "Décision prise avec la direction." },
  });
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Attribuer l'entreprise" }));
  });
}

const champ = () => document.querySelector('input[name="confirmeAutreOption"]');

describe("AffecterDeForce : l'option d'un autre apporteur", () => {
  beforeEach(() => vi.clearAllMocks());

  it("annonce le refus, sans case à cocher ni bouton de confirmation", async () => {
    await rendreAvecRefus();
    expect(screen.getByRole("alert").textContent).toBe(REFUS.message);
    expect(screen.getAllByRole("button")).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Attribuer l'entreprise" })).toBeTruthy();
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(screen.queryByText(/quand même/)).toBeNull();
    expect(champ()).toBeNull();
  });

  it("le focus va au résultat", async () => {
    await rendreAvecRefus();
    expect(document.activeElement).toBe(screen.getByRole("alert").parentElement);
  });

  it("un nouvel envoi après le refus ne porte aucune confirmation d'option", async () => {
    await rendreAvecRefus();
    action.mockResolvedValueOnce({ ...REFUS });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Attribuer l'entreprise" }));
    });
    for (const appel of action.mock.calls) {
      expect((appel[1] as FormData).get("confirmeAutreOption")).toBeNull();
    }
  });

  it("refus « même entreprise » puis refus d'option : la case « même entreprise » n'est pas gardée", async () => {
    action.mockResolvedValueOnce({
      etat: "erreur",
      message: "Cette entreprise est celle du collaborateur lui-même.",
      code: "confirmation_meme_entreprise",
    });
    render(
      <AffecterDeForce
        collaborateurs={COLLAB}
        collaborateurId={COLLAB[0]!.id}
        siret="73282932000074"
        demandeId="33333333-3333-4333-8333-333333333333"
      />,
    );
    fireEvent.change(screen.getByLabelText(/Motif/), {
      target: { value: "Décision prise avec la direction." },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Attribuer l'entreprise" }));
    });
    fireEvent.click(screen.getByLabelText(/Je confirme l'attribution/));
    action.mockResolvedValueOnce({ ...REFUS });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Attribuer l'entreprise" }));
    });
    const envoi2 = action.mock.calls[1]![1] as FormData;
    expect(envoi2.get("confirmeMemeEntreprise")).toBe("oui");
    expect(envoi2.get("confirmeAutreOption")).toBeNull();
    // Le refus d'option remet la confirmation à zéro : aucune case, aucun champ caché.
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(document.querySelector('input[name="confirmeMemeEntreprise"]')).toBeNull();
    expect(screen.getByRole("alert").textContent).toBe(REFUS.message);
  });

  it("le bloc résultat garde un anneau de focus visible", async () => {
    await rendreAvecRefus();
    const bloc = screen.getByRole("alert").parentElement!;
    expect(bloc.className).toContain("focus:ring-2");
    expect(bloc.className).not.toMatch(/(^|\s)outline-none/);
  });
});
