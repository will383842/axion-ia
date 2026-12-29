// Recette CRM, défauts 11 et 13 : la question du V10 avant de se déconnecter ; le lien fermé le dit.
import { afterEach, describe, expect, it, vi } from "vitest";

import { TEXTES_CADRE } from "../../_v10/textes-v10/cadre";
import { TEXTES_COMPTE_V10 } from "../../_v10/textes-v10/compte";
import { TEXTES_ESPACE } from "../../textes-espace";
import { demanderAvantDeconnexion, LIBELLES_DECONNEXION } from "../GardeDeconnexion";
import { TEXTES_ACCES } from "../textes-acces";

afterEach(() => vi.unstubAllGlobals());

function envoyer(libelle: string, reponse: boolean, avecJeton = true) {
  const confirm = vi.fn(() => reponse);
  vi.stubGlobal("window", { confirm });
  const preventDefault = vi.fn();
  demanderAvantDeconnexion({
    submitter: { textContent: libelle },
    target: { querySelector: () => (avecJeton ? {} : null) },
    preventDefault,
  } as unknown as Event);
  return { confirm, preventDefault };
}

describe("déconnexion", () => {
  it("la question du V10 ; « Annuler » ne déconnecte pas, « OK » déconnecte", () => {
    for (const libelle of [TEXTES_ESPACE.quitter, TEXTES_ESPACE.quitterCourt]) {
      const non = envoyer(libelle, false);
      expect(non.confirm).toHaveBeenCalledWith(
        `${TEXTES_CADRE.deconnexionQuestion}\n${TEXTES_CADRE.deconnexionExplication}`,
      );
      expect(non.preventDefault).toHaveBeenCalled();
      expect(envoyer(libelle, true).preventDefault).not.toHaveBeenCalled();
    }
  });
  it("seuls les deux boutons de l'espace actuel : ni un autre envoi, ni le nouvel espace", () => {
    expect(LIBELLES_DECONNEXION).toEqual([TEXTES_ESPACE.quitter, TEXTES_ESPACE.quitterCourt]);
    expect(envoyer("Envoyer", false).confirm).not.toHaveBeenCalled();
    expect(envoyer(TEXTES_ESPACE.quitter, false, false).confirm).not.toHaveBeenCalled();
    expect(envoyer(TEXTES_CADRE.deconnexionConfirmer, false).confirm).not.toHaveBeenCalled();
    expect(envoyer(TEXTES_COMPTE_V10.securite.confirmer, false).confirm).not.toHaveBeenCalled();
  });
  it("le lien mal formé dit aussi que l'accès a pu prendre fin", () => {
    expect(TEXTES_ACCES.malForme.phrase).toContain("ou votre accès a pris fin");
  });
});
