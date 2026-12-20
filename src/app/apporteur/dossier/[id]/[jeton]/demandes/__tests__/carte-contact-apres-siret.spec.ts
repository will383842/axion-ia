// Carte « appel » d'un contact noté sans SIRET : elle suit l'état réel une fois le SIRET ajouté par l'équipe.
import { describe, expect, it } from "vitest";

import { vueCarteAppel } from "../appel/appel-vue";
import { construireAppel, type EntreeAppel } from "../appel/construire-appel";

const MAINT = new Date("2026-12-24T11:00:00Z");
const GARDE = new Date("2026-12-21T12:00:00Z");
const CONTACT_AT = new Date("2026-12-21T10:45:00Z");
const base = (o: Partial<EntreeAppel> = {}): EntreeAppel => ({
  regime: "appel_v4",
  appelEtat: "contact",
  appelPrisAt: new Date("2026-12-21T10:10:00Z"),
  appelJusquAt: GARDE,
  appelProlongations: 0,
  appelContactId: "c1",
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
  journal: { contactAt: CONTACT_AT, premierEssaiAt: null } as never,
  ...o,
});
const suite = (o: Partial<EntreeAppel> = {}) =>
  vueCarteAppel(construireAppel(base(o), MAINT)!, MAINT, true).contact?.suite;

describe("carte d'un contact noté sans SIRET, avant et après l'ajout du SIRET", () => {
  it("avant : texte prudent (jamais « fiche à compléter ») ; la carte n'offre aucun bouton", () => {
    const v = vueCarteAppel(construireAppel(base(), MAINT)!, MAINT, true);
    expect(v.contact?.suite).toBe("a_trancher");
    expect(v.principal).toBeNull();
  });

  it("après, réservation posée : « reste à vous jusqu'au… », datée depuis le contact", () => {
    const fin = new Date("2027-02-19T10:45:00Z");
    const v = vueCarteAppel(construireAppel(base({ reserveeJusqua: fin }), MAINT)!, MAINT, true);
    expect(v.contact?.suite).toBe("reservee");
    expect(v.contact?.jusqua).toBe("19/02/2027");
    expect(v.contact?.faitLe).toBe("21/12");
  });

  it("après, rien de réservé (à trancher) : la carte reste sur le texte prudent, jamais « fiche à compléter »", () => {
    expect(suite({ reserveeJusqua: null })).toBe("a_trancher");
    expect(suite({ reserveeJusqua: null })).not.toBe("fiche_a_completer");
  });

  it("réservation déjà finie à la lecture : texte prudent (la présentation vivante manque)", () => {
    expect(suite({ reserveeJusqua: null, appelEtat: "contact" })).toBe("a_trancher");
  });
});
