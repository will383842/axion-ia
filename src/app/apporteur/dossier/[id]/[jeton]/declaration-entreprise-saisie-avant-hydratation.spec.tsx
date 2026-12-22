// Défaut signalé : l'envoi est parfois refusé (« Indiquez le nom de l'entreprise. ») alors que le champ
// était rempli. Hypothèse : nom et adresse sont des champs CONTRÔLÉS (`value={…}` initialisé à ""),
// donc ce qui est tapé avant l'hydratation (HTML serveur déjà affiché, JavaScript pas encore arrivé)
// est écrasé par l'état vide de React. Ce test rejoue exactement cela : rendu serveur, saisie dans le
// DOM, puis hydratation.
import { act } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("./actions-declaration", () => ({
  declarerEntrepriseAction: vi.fn(),
  rechercherEntrepriseDeclarationAction: vi.fn(),
}));

import { DeclarationEntreprise } from "./DeclarationEntreprise";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => {
  document.body.innerHTML = "";
});

describe("saisie faite avant l'hydratation", () => {
  it("le nom et l'adresse tapés avant l'hydratation sont gardés", async () => {
    const conteneur = document.createElement("div");
    document.body.appendChild(conteneur);
    conteneur.innerHTML = renderToString(
      <DeclarationEntreprise id="i" jeton="j" lignesComment={["a"]} />,
    );
    const champs = {
      denomination: "Boulangerie Durand",
      adresseRue: "12 rue des Lilas",
      adresseCodePostal: "69003",
      adresseVille: "Lyon",
    };
    for (const [nom, valeur] of Object.entries(champs)) {
      const el = conteneur.querySelector<HTMLInputElement>(`input[name="${nom}"]`)!;
      el.value = valeur;
    }
    await act(async () => {
      hydrateRoot(conteneur, <DeclarationEntreprise id="i" jeton="j" lignesComment={["a"]} />);
    });
    for (const [nom, valeur] of Object.entries(champs)) {
      expect(conteneur.querySelector<HTMLInputElement>(`input[name="${nom}"]`)!.value, nom).toBe(
        valeur,
      );
    }
  });
});
