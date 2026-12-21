// Carte « appel » : fin réelle de la réservation après un contact, et pause posée après l'arrivée de l'offre.
import { describe, expect, it } from "vitest";

import { construireAppel, type EntreeAppel } from "../appel/construire-appel";
import { bandeauResultat, vueCarteAppel } from "../appel/appel-vue";
import { TEXTES_APPEL } from "../appel/textes-appel";

const MAINT = new Date("2026-12-21T11:00:00Z");
const GARDE = new Date("2026-12-21T12:00:00Z");
const COORD = {
  entreprise: "Société Exemple",
  contact: null,
  telephone: null,
  email: null,
  ville: null,
  message: null,
};
const base = (o: Partial<EntreeAppel> = {}): EntreeAppel => ({
  regime: "appel_v4",
  appelEtat: null,
  appelPrisAt: null,
  appelJusquAt: null,
  appelProlongations: null,
  appelContactId: null,
  repriseAt: null,
  test: false,
  coordonnees: COORD,
  faits: null,
  creeAt: new Date("2026-12-21T10:00:00Z"),
  gardeJusquAt: GARDE,
  promesseClientAt: new Date("2026-12-21T10:05:00Z"),
  ...o,
});
const contact = (o: Partial<EntreeAppel> = {}): EntreeAppel =>
  base({
    appelEtat: "option",
    appelPrisAt: new Date("2026-12-21T10:10:00Z"),
    appelJusquAt: GARDE,
    appelProlongations: 0,
    appelContactId: "c1",
    journal: { contactAt: new Date("2026-12-21T10:30:00Z"), premierEssaiAt: null } as never,
    ...o,
  });

describe("contact noté : fin de la réservation", () => {
  it("réservation lue : « reste à vous jusqu'au… » avec la vraie date", () => {
    const fin = new Date("2027-02-19T10:30:00Z");
    const a = construireAppel(contact({ reserveeJusqua: fin }), MAINT);
    expect(a?.contact).toEqual({
      faitAt: new Date("2026-12-21T10:30:00Z"),
      reserveeJusqua: fin,
      suite: "reservee",
    });
    const v = vueCarteAppel(a!, MAINT, true);
    expect(v.contact?.suite).toBe("reservee");
    expect(v.contact?.jusqua).toMatch(/\d/);
  });

  it("réservation non lue (champ absent) : texte prudent", () => {
    expect(construireAppel(contact(), MAINT)?.contact).toMatchObject({ suite: "a_trancher" });
  });

  it.each([null, new Date("pas une date")])(
    "réservation introuvable ou illisible (%s) : texte prudent d'aujourd'hui",
    (reserveeJusqua) => {
      const a = construireAppel(contact({ reserveeJusqua }), MAINT);
      expect(a?.contact).toMatchObject({ reserveeJusqua: null, suite: "a_trancher" });
      expect(vueCarteAppel(a!, MAINT, true).contact?.suite).toBe("a_trancher");
    },
  );
});

describe("pause posée après l'arrivée de l'offre", () => {
  it("offre vivante + pause : état « pause », ni bouton ni coordonnées", () => {
    const a = construireAppel(base({ pause: true }), MAINT);
    expect(a?.etat).toBe("pause");
    expect(a?.coordonnees).toBeNull();
    const v = vueCarteAppel(a!, MAINT, true);
    expect(v.etat).toBe("pause");
    expect(v.principal).toBeNull();
    expect(v.actif).toBe(false);
  });

  it("sans pause : offre habituelle", () => {
    expect(construireAppel(base({ pause: false }), MAINT)?.etat).toBe("offre");
    expect(construireAppel(base(), MAINT)?.etat).toBe("offre");
  });

  it("heure limite passée : la carte reprend son chemin (trop tard), la pause n'y change rien", () => {
    const a = construireAppel(base({ pause: true }), GARDE);
    const v = vueCarteAppel(a!, GARDE, true);
    expect(v.etat).toBe("trop_tard");
  });

  it("déjà prise avant la pause : l'état « pris » continue, coordonnées visibles", () => {
    const a = construireAppel(
      base({
        pause: true,
        appelEtat: "option",
        appelPrisAt: new Date("2026-12-21T10:10:00Z"),
        appelJusquAt: GARDE,
        appelProlongations: 0,
      }),
      MAINT,
    );
    expect(a?.etat).toBe("pris");
    expect(a?.coordonnees).not.toBeNull();
  });
});

describe("refus « conflit » hors contact", () => {
  const pris = construireAppel(
    base({
      appelEtat: "option",
      appelPrisAt: new Date("2026-12-21T10:10:00Z"),
      appelJusquAt: GARDE,
      appelProlongations: 0,
    }),
    MAINT,
  )!;

  it("phrase simple, en alerte", () => {
    const b = bandeauResultat({ refus: "conflit" }, vueCarteAppel(pris, MAINT, true));
    expect(b).toEqual({ role: "alert", texte: TEXTES_APPEL.refus.pageEnRetard });
    expect(b?.texte).toBe("Cette page n'était plus à jour. Vérifiez, puis recommencez si besoin.");
  });

  it("après un contact à trancher : le texte d'avant reste", () => {
    const a = construireAppel(contact(), MAINT)!;
    expect(bandeauResultat({ refus: "conflit" }, vueCarteAppel(a, MAINT, true))?.texte).toBe(
      TEXTES_APPEL.refus.conflit,
    );
  });
});
