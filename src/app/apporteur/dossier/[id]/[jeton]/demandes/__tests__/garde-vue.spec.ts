import { describe, expect, it } from "vitest";

import { vueCarteGarde, type GardeEspace } from "../garde-vue";

const base: GardeEspace = {
  id: "d1",
  majAt: new Date("2026-12-16T09:00:00Z"),
  regime: "garde_v3",
  gardeJusquAt: new Date("2026-12-16T17:00:00Z"), // 18 h Paris
  promesseClientAt: new Date("2026-12-16T18:00:00Z"),
  rappelPersonneAt: null,
  rappelPersonneIssue: null,
  repriseAt: null,
  repriseMotif: null,
};
const recue = new Date("2026-12-16T09:05:00Z"); // 10 h 05 Paris

describe("vueCarteGarde", () => {
  it("offre en cours : heure limite, bouton, frise au point 1", () => {
    const v = vueCarteGarde(base, recue, new Date("2026-12-16T13:45:00Z"), true);
    expect(v.etat).toBe("GARDEE");
    expect(v.limite).toBe("18 h 00");
    expect(v.pointFrise).toBe(1);
    expect(v.boutons).toBe(true);
  });
  it("un DOUBLON (sans promesse client) : ni heure limite ni bouton", () => {
    const v = vueCarteGarde(
      { ...base, promesseClientAt: null },
      recue,
      new Date("2026-12-16T13:45:00Z"),
      true,
    );
    expect(v.etat).toBe("GARDEE");
    expect(v.limite).toBeNull();
    expect(v.boutons).toBe(false);
  });
  it("limite un autre jour : le jour est nommé", () => {
    const g = { ...base, gardeJusquAt: new Date("2026-12-17T10:00:00Z") }; // 11 h Paris, lendemain
    expect(vueCarteGarde(g, recue, new Date("2026-12-16T13:45:00Z"), true).limite).toBe(
      "demain 11 h 00",
    );
  });
  it("heure passée : plus de bouton, plus de limite", () => {
    const v = vueCarteGarde(base, recue, new Date("2026-12-16T17:00:00Z"), true);
    expect(v.boutons).toBe(false);
    expect(v.limite).toBeNull();
  });
  it("en console (lecture seule) : jamais de bouton", () => {
    expect(vueCarteGarde(base, recue, new Date("2026-12-16T13:00:00Z"), false).boutons).toBe(false);
  });
  it("acceptée : point 2, réservation de 60 jours depuis l'ACCEPTATION (avenant [X].4), pas depuis la réception", () => {
    const g = {
      ...base,
      rappelPersonneAt: new Date("2026-12-16T13:00:00Z"),
      rappelPersonneIssue: "acceptee",
    };
    const v = vueCarteGarde(g, recue, new Date("2026-12-16T14:00:00Z"), true);
    expect(v.etat).toBe("RESERVEE");
    expect(v.pointFrise).toBe(2);
    expect(v.boutons).toBe(false);
    // Acceptée le 16/12 : le 16/12 est le jour 1, la réservation va jusqu'à la fin du 13/02/2027 (Paris).
    expect(v.reserveeJusqua?.toISOString().slice(0, 10)).toBe("2027-02-13");
    // Reçue le 10/12 mais acceptée le 16/12 : la date de fin ne bouge pas avec la réception.
    const tot = vueCarteGarde(
      g,
      new Date("2026-12-10T09:00:00Z"),
      new Date("2026-12-16T14:00:00Z"),
      true,
    );
    expect(tot.reserveeJusqua?.getTime()).toBe(v.reserveeJusqua?.getTime());
  });
  it("offre caduque : aucune frise, aucun bouton", () => {
    const g = { ...base, repriseAt: base.gardeJusquAt, repriseMotif: "garde_echue" };
    const v = vueCarteGarde(g, recue, new Date("2026-12-16T18:30:00Z"), true);
    expect(v.etat).toBe("REPRISE");
    expect(v.pointFrise).toBeNull();
    expect(v.boutons).toBe(false);
  });

  // Verdict n° 2, B2 : « SIRET à trouver » se déduit de l'absence de SIREN, pas de l'absence de présentation.
  describe("B2 : SIRET à trouver ou déjà réservée", () => {
    const acceptee = {
      ...base,
      rappelPersonneAt: new Date("2026-12-16T13:00:00Z"),
      rappelPersonneIssue: "acceptee",
    };
    const maintenant = new Date("2026-12-16T14:00:00Z");

    it("sans SIREN : « SIRET à trouver », jamais « réservée »", () => {
      const v = vueCarteGarde(
        { ...acceptee, siren: null, presentationId: null },
        recue,
        maintenant,
        true,
      );
      expect(v.siretATrouver).toBe(true);
      expect(v.dejaReservee).toBe(false);
      expect(v.reserveeJusqua).toBeNull();
    });

    it("C1 : `siren` OMIS (champ facultatif de LigneGarde) vaut « absent » : SIRET à trouver, pas « déjà réservée »", () => {
      const { siren: _omis, ...sansSiren } = { ...acceptee, siren: null, presentationId: null };
      const v = vueCarteGarde(sansSiren, recue, maintenant, true);
      expect(v.siretATrouver).toBe(true);
      expect(v.dejaReservee).toBe(false);
    });

    it("SIREN connu mais demande non rattachée (déjà réservée par l'apporteur) : PAS « SIRET à trouver »", () => {
      const v = vueCarteGarde(
        { ...acceptee, siren: "123456789", presentationId: null },
        recue,
        maintenant,
        true,
      );
      expect(v.siretATrouver).toBe(false);
      expect(v.dejaReservee).toBe(true);
      expect(v.reserveeJusqua).toBeNull();
    });

    it("SIREN connu et présentation rattachée : date de réservation, ni l'un ni l'autre", () => {
      const v = vueCarteGarde(
        { ...acceptee, siren: "123456789", presentationId: "p1" },
        recue,
        maintenant,
        true,
      );
      expect(v.siretATrouver).toBe(false);
      expect(v.dejaReservee).toBe(false);
      expect(v.reserveeJusqua?.toISOString().slice(0, 10)).toBe("2027-02-13");
    });

    it("hors acceptation : aucun des deux", () => {
      const v = vueCarteGarde(
        { ...base, siren: null, presentationId: null },
        recue,
        maintenant,
        true,
      );
      expect(v.siretATrouver).toBe(false);
      expect(v.dejaReservee).toBe(false);
    });
  });
});
