// Recette CRM, défauts 11 et 13 : la question du V10 avant de se déconnecter ; le lien fermé le dit.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../../actions-deconnexion", () => ({ seDeconnecterAction: "/__se-deconnecter" }));
vi.mock("../FormDeconnexionConfirmee", async (original) => {
  const vrai = await original<typeof import("../FormDeconnexionConfirmee")>();
  return {
    FormDeconnexionConfirmee: vi.fn(vrai.FormDeconnexionConfirmee),
  };
});

import { TEXTES_CADRE } from "../../_v10/textes-v10/cadre";
import { EspaceCadre } from "../../EspaceCadre";
import { FormDeconnexionConfirmee } from "../FormDeconnexionConfirmee";
import { TEXTES_ACCES } from "../textes-acces";

afterEach(() => vi.unstubAllGlobals());

async function envoyer(reponse: boolean) {
  const vrai = await vi.importActual<typeof import("../FormDeconnexionConfirmee")>(
    "../FormDeconnexionConfirmee",
  );
  const confirm = vi.fn(() => reponse);
  vi.stubGlobal("window", { confirm });
  const preventDefault = vi.fn();
  vrai.FormDeconnexionConfirmee({ children: null }).props.onSubmit({ preventDefault });
  return { confirm, preventDefault };
}

describe("déconnexion", () => {
  it("la question du V10 ; « Annuler » ne déconnecte pas, « OK » déconnecte", async () => {
    const non = await envoyer(false);
    expect(non.confirm).toHaveBeenCalledWith(
      `${TEXTES_CADRE.deconnexionQuestion}\n${TEXTES_CADRE.deconnexionExplication}`,
    );
    expect(non.preventDefault).toHaveBeenCalled();
    expect((await envoyer(true)).preventDefault).not.toHaveBeenCalled();
  });
  it("les deux boutons de l'espace actuel passent par la confirmation", () => {
    renderToStaticMarkup(
      <EspaceCadre actif="accueil" base="/b" id="i" jeton="j" prenom="Camille" titre="T">
        x
      </EspaceCadre>,
    );
    expect(vi.mocked(FormDeconnexionConfirmee)).toHaveBeenCalledTimes(2);
  });
  it("le lien mal formé dit aussi que l'accès a pu prendre fin", () => {
    expect(TEXTES_ACCES.malForme.phrase).toContain("ou votre accès a pris fin");
  });
});
