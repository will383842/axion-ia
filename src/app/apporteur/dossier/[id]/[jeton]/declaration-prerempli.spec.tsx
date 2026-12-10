// Demande déjà remplie : adresse cherchée au registre à l'ouverture, nom découpé ou en indice.
import { cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ declarer: vi.fn(), rechercher: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("./actions-declaration", () => ({
  declarerEntrepriseAction: (...a: unknown[]) => h.declarer(...a),
  rechercherEntrepriseDeclarationAction: (...a: unknown[]) => h.rechercher(...a),
}));

import { DeclarationEntreprise, decouperNomEvident } from "./DeclarationEntreprise";

const base = {
  demandeId: "d1",
  siret: "73282932000074",
  denomination: "Boulangerie Martin",
  personneNom: "Claire Durand",
  personneEmail: "claire@exemple.fr",
  personneTelephone: "0639981234",
};
const champ = (c: HTMLElement, n: string) =>
  c.querySelector(`input[name="${n}"]`) as HTMLInputElement;

beforeEach(() => {
  vi.clearAllMocks();
  h.rechercher.mockResolvedValue({
    ok: true,
    denomination: "Boulangerie Martin",
    adresse: { rue: "12 rue des Fleurs", codePostal: "75001", ville: "Paris" },
  });
});
afterEach(cleanup);

describe("DeclarationEntreprise préremplie", () => {
  it("cherche l'adresse au registre dès l'ouverture", async () => {
    const { container } = render(
      <DeclarationEntreprise id="i" jeton="j" lignesComment={[]} prerempli={base} />,
    );
    await waitFor(() => expect(champ(container, "adresseRue").value).toBe("12 rue des Fleurs"));
    expect(h.rechercher).toHaveBeenCalledWith("i", "j", "73282932000074");
  });

  it("sans demande préremplie, aucune recherche à l'ouverture", () => {
    render(<DeclarationEntreprise id="i" jeton="j" lignesComment={[]} />);
    expect(h.rechercher).not.toHaveBeenCalled();
  });

  it("deux mots : prénom et nom préremplis", () => {
    const { container } = render(
      <DeclarationEntreprise id="i" jeton="j" lignesComment={[]} prerempli={base} />,
    );
    expect(champ(container, "personnePrenom").value).toBe("Claire");
    expect(champ(container, "personneNomFamille").value).toBe("Durand");
  });

  it("découpage douteux : champs vides, nom affiché en indice", () => {
    const { container } = render(
      <DeclarationEntreprise
        id="i"
        jeton="j"
        lignesComment={[]}
        prerempli={{ ...base, personneNom: "Jean Pierre Martin" }}
      />,
    );
    expect(champ(container, "personnePrenom").value).toBe("");
    expect(champ(container, "personneNomFamille").value).toBe("");
    expect(container.textContent).toContain("Jean Pierre Martin");
  });

  it("decouperNomEvident", () => {
    expect(decouperNomEvident("Claire Durand")).toEqual({ prenom: "Claire", nomFamille: "Durand" });
    expect(decouperNomEvident("Durand")).toBeNull();
    expect(decouperNomEvident("A B C")).toBeNull();
    expect(decouperNomEvident("Claire 2")).toBeNull();
  });
});
