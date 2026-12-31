// Une seule règle dit quand le flyer 2027 remplace l'affiche « La Journée IA » ; l'aide ne montre que des
// fiches « Pour moi », qu'aucun flyer ne remplace.
import { afterEach, describe, expect, it, vi } from "vitest";

import { CLE_AFFICHE_JOURNEE_IA, ficheServie } from "../catalogue";
import { flyerALaPlaceDeLAffiche, flyerPropose } from "../flyers-2027/remplacement";

afterEach(() => vi.unstubAllEnvs());

describe("flyer à la place de l'affiche", () => {
  it("réglage des prix allumé et téléphone : le flyer ; sinon l'affiche", () => {
    expect(flyerALaPlaceDeLAffiche("06 00 00 00 00")).toBeNull();
    vi.stubEnv("APPORTEUR_FLYERS_PRIX_ENABLED", "true");
    expect(flyerALaPlaceDeLAffiche("06 00 00 00 00")?.cle).toBe(CLE_AFFICHE_JOURNEE_IA);
    expect(flyerALaPlaceDeLAffiche(null)).toBeNull();
  });

  it("la même règle que « Mes supports »", () => {
    expect(flyerPropose(CLE_AFFICHE_JOURNEE_IA, false, true)).toBe(false);
    expect(flyerPropose(CLE_AFFICHE_JOURNEE_IA, true, true)).toBe(true);
    expect(flyerPropose("audit", false, true)).toBe(true);
  });

  it("les vignettes de l'aide sont des fiches « Pour moi »", () => {
    for (const cle of ["aide-memoire", "paiement"])
      expect(ficheServie(cle)?.audience).toBe("apporteur");
  });
});
