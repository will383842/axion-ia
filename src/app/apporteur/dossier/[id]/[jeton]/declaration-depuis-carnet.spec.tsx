// I2 : « Déclarer » depuis le carnet reprend la personne notée ; s'il y en a plusieurs, l'apporteur
// choisit. Rien n'est envoyé sans son geste.
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ declarer: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("./actions-declaration", () => ({
  declarerEntrepriseAction: (...a: unknown[]) => h.declarer(...a),
  rechercherEntrepriseDeclarationAction: vi.fn(async () => ({ ok: false })),
}));

import { DeclarationEntreprise } from "./DeclarationEntreprise";

const CAMILLE = {
  prenom: "Camille",
  nom: "Exemplaire",
  fonction: "Gérance",
  email: "camille@exemple.invalid",
  telephone: "06 39 98 00 01",
};
const DOMINIQUE = {
  prenom: "Dominique",
  nom: "Modèle",
  fonction: null,
  email: null,
  telephone: null,
};
const CHAMPS = [
  "personnePrenom",
  "personneNomFamille",
  "personneFonction",
  "personneEmail",
  "personneTelephone",
];
const rendre = (personnes: Array<Record<string, string | null>>) =>
  render(
    <DeclarationEntreprise
      id="i"
      jeton="j"
      lignesComment={[]}
      depuisCarnet={{
        siret: "",
        denomination: "Atelier",
        ville: "",
        personnes: personnes as never,
      }}
    />,
  );
const valeurs = (c: HTMLElement) =>
  CHAMPS.map((n) => (c.querySelector(`input[name="${n}"]`) as HTMLInputElement).value);
const choix = (c: HTMLElement) => c.querySelector("select");

afterEach(cleanup);

describe("la personne du carnet dans la déclaration", () => {
  it("une seule personne : ses cinq champs sont repris, sans choix, sans envoi", () => {
    const { container } = rendre([CAMILLE]);
    expect(valeurs(container)).toEqual(Object.values(CAMILLE));
    expect(choix(container)).toBeNull();
    expect(h.declarer).not.toHaveBeenCalled();
  });

  it("plusieurs : rien d'écrit avant le choix ; le choix remplace les cinq champs, sans mélange", () => {
    const { container } = rendre([CAMILLE, DOMINIQUE]);
    expect(valeurs(container)).toEqual(["", "", "", "", ""]);
    const select = choix(container)!;
    // Sans nom : il ne part pas avec le formulaire.
    expect(select.getAttribute("name")).toBeNull();
    expect(container.querySelector(`label[for="${select.id}"]`)?.textContent).toBe(
      "Quelle personne de votre carnet ?",
    );
    fireEvent.change(select, { target: { value: "0" } });
    expect(valeurs(container)).toEqual(Object.values(CAMILLE));
    fireEvent.change(select, { target: { value: "1" } });
    expect(valeurs(container)).toEqual(["Dominique", "Modèle", "", "", ""]);
  });
});
