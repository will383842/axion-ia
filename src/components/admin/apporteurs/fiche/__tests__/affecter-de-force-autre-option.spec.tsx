// « Un autre collaborateur a pris cette demande » : l'avertissement est annoncé, le MÊME bouton confirme,
// et la confirmation ne survit ni à un changement de collaborateur ou de SIRET, ni à une nouvelle réponse.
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
const AVERTISSEMENT = {
  etat: "erreur",
  message: "Lucie a pris cette demande jusqu'à 18 h. Attribuer met fin à sa priorité.",
  code: "confirmation_autre_option",
};

async function rendreAvecAvertissement() {
  action.mockResolvedValueOnce({ ...AVERTISSEMENT });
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

describe("AffecterDeForce : l'option d'un autre collaborateur", () => {
  beforeEach(() => vi.clearAllMocks());

  it("annonce l'avertissement, garde UN seul bouton et le fait confirmer", async () => {
    await rendreAvecAvertissement();
    expect(screen.getByRole("alert").textContent).toContain("Lucie a pris cette demande");
    expect(screen.getAllByRole("button")).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Oui, attribuer quand même" })).toBeTruthy();
    expect((champ() as HTMLInputElement).value).toBe("oui");
  });

  it("le focus va au résultat", async () => {
    await rendreAvecAvertissement();
    expect(document.activeElement).toBe(screen.getByRole("alert").parentElement);
  });

  it("changement de collaborateur ou de SIRET : le bouton redevient « Attribuer l'entreprise »", async () => {
    await rendreAvecAvertissement();
    fireEvent.change(screen.getByLabelText("Collaborateur"), { target: { value: COLLAB[1]!.id } });
    expect(champ()).toBeNull();
    expect(screen.getByRole("button", { name: "Attribuer l'entreprise" })).toBeTruthy();
  });

  it("le résultat suivant efface la confirmation", async () => {
    await rendreAvecAvertissement();
    action.mockResolvedValueOnce({ etat: "ok", message: "Entreprise attribuée à Marie." });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Oui, attribuer quand même" }));
    });
    expect(champ()).toBeNull();
    expect(screen.getByRole("status").textContent).toContain("Entreprise attribuée");
  });

  it("deux refus à la suite : la confirmation « même entreprise » reste envoyée avec celle de l'autre option", async () => {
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
    // 2e envoi : le serveur demande maintenant la confirmation de l'autre option.
    action.mockResolvedValueOnce({ ...AVERTISSEMENT });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Attribuer l'entreprise" }));
    });
    const envoi2 = action.mock.calls[1]![1] as FormData;
    expect(envoi2.get("confirmeMemeEntreprise")).toBe("oui");
    expect(champ()).not.toBeNull();
    // 3e envoi : les DEUX confirmations partent, la case n'est plus redemandée.
    action.mockResolvedValueOnce({ etat: "ok", message: "Entreprise attribuée à Marie." });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Oui, attribuer quand même" }));
    });
    const envoi3 = action.mock.calls[2]![1] as FormData;
    expect(envoi3.get("confirmeMemeEntreprise")).toBe("oui");
    expect(envoi3.get("confirmeAutreOption")).toBe("oui");
    expect(screen.getByRole("status").textContent).toContain("Entreprise attribuée");
  });

  it("le bloc résultat garde un anneau de focus visible", async () => {
    await rendreAvecAvertissement();
    const bloc = screen.getByRole("alert").parentElement!;
    expect(bloc.className).toContain("focus:ring-2");
    expect(bloc.className).not.toMatch(/(^|\s)outline-none/);
  });
});
