// Carte « appel » : l'offre éteinte par la fin de l'avenant ou du contrat ne montre plus « Je prends ».
import { describe, expect, it } from "vitest";

import { construireAppel, type EntreeAppel } from "../appel/construire-appel";
import { vueCarteAppel } from "../appel/appel-vue";

const MAINT = new Date("2026-12-21T11:00:00Z");
const GARDE = new Date("2026-12-21T12:00:00Z");
const base = (o: Partial<EntreeAppel> = {}): EntreeAppel => ({
  regime: "appel_v4",
  appelEtat: null,
  appelPrisAt: null,
  appelJusquAt: null,
  appelProlongations: null,
  appelContactId: null,
  repriseAt: null,
  test: false,
  coordonnees: {
    entreprise: "Société Exemple",
    contact: null,
    telephone: null,
    email: null,
    ville: null,
    message: null,
  },
  faits: null,
  creeAt: new Date("2026-12-21T10:00:00Z"),
  gardeJusquAt: GARDE,
  promesseClientAt: new Date("2026-12-21T10:05:00Z"),
  ...o,
});

describe("offre éteinte (fin de l'avenant ou du contrat)", () => {
  it("témoin : offre vivante, le bouton « Je prends » est là", () => {
    const a = construireAppel(base(), MAINT);
    expect(a?.etat).toBe("offre");
    expect(vueCarteAppel(a!, MAINT, true).principal).not.toBeNull();
  });

  it("offre non prise + offreEteinte : « plus disponible », ni bouton ni coordonnées", () => {
    const a = construireAppel(base({ offreEteinte: true }), MAINT);
    expect(a?.etat).toBe("plus_disponible");
    expect(a?.coordonnees).toBeNull();
    const v = vueCarteAppel(a!, MAINT, true);
    expect(v.etat).toBe("plus_disponible");
    expect(v.principal).toBeNull();
  });

  it("option posée mais non prise + offreEteinte : « plus disponible » aussi", () => {
    const a = construireAppel(
      base({ appelEtat: "option", appelJusquAt: GARDE, appelProlongations: 0, offreEteinte: true }),
      MAINT,
    );
    expect(a?.etat).toBe("plus_disponible");
  });

  it("option DÉJÀ PRISE : elle se poursuit, la fin de l'avenant ne la touche pas", () => {
    const a = construireAppel(
      base({
        appelEtat: "option",
        appelPrisAt: new Date("2026-12-21T10:10:00Z"),
        appelJusquAt: GARDE,
        appelProlongations: 0,
        offreEteinte: true,
      }),
      MAINT,
    );
    expect(a?.etat).toBe("pris");
  });
});
