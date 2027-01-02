// Corrections E, point 5 (C15, « Un mot par idée ») : « Mes » dans les menus et les titres, « vous » dans
// les phrases.
import { describe, expect, it } from "vitest";

import { TEXTES_ACCUEIL_V10 } from "../textes-v10/accueil";
import { TEXTES_AIDE_V10 } from "../textes-v10/aide";
import { TEXTES_CHALLENGE_V10 } from "../textes-v10/challenge";
import { TEXTES_COMMISSIONS_V10, TEXTES_GRILLE_V10 } from "../textes-v10/commissions";
import { TEXTES_BANQUE_V10, TEXTES_FIN_V10 } from "../textes-v10/fin";
import { TEXTES_KIT } from "../textes-v10/kit-imprimer";
import { TEXTES_OUTILS } from "../textes-v10/outils";

describe("un mot par idée", () => {
  it("les titres disent « Mes »", () => {
    expect(TEXTES_CHALLENGE_V10.titre).toBe("Mes challenges");
    const fin = JSON.stringify(TEXTES_FIN_V10);
    expect(fin).toContain('"titre":"Mes commissions restent"');
    expect(fin).toContain('"titre":"Mes documents"');
  });

  it("« Aide » et « Retour à l'accueil »", () => {
    expect(TEXTES_ACCUEIL_V10.raccourciEcrire).toBe("Aide");
    expect(TEXTES_FIN_V10.aide).toBe("Aide");
    expect(TEXTES_BANQUE_V10.nousEcrire).toBe("Aide");
    expect(TEXTES_KIT.tete.ecrire).toBe("Aide");
    expect(TEXTES_AIDE_V10.retour).toBe("Retour à l'accueil");
    expect(TEXTES_GRILLE_V10.retourEspace).toBe("Retour à l'accueil");
  });

  it("« images » et « déclarée »", () => {
    expect(TEXTES_OUTILS.visuels).toBe("Images à publier");
    expect(TEXTES_COMMISSIONS_V10.autresEntreprisesTitre).toBe("Autres entreprises déclarées");
  });
});
