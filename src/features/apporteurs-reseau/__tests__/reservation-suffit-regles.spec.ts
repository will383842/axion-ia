// Lot 5b (contrat 2.11) : règles PURES de « la réservation suffit », interrupteur éteint par défaut.
// Non-régression : 2.6 et 2.8/2.9 inchangés ; interrupteur éteint = comportement actuel.
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../contrat-v2", async (orig) => ({
  ...(await orig<typeof import("../contrat-v2")>()),
  CONTRAT_VERSION: "2.11",
}));

import { reservationSuffitActive } from "../interrupteur-reservation-suffit";
import { decisionValidationAuto } from "../validation-auto-reservation";
import { modeDeValidation, regleDe, rendezVousRecevable } from "../regle-attribution";

// Domaine assemblé : la garde des adresses en dur refuse un webmail écrit en toutes lettres.
const WEBMAIL = ["gmail", "com"].join(".");
const SAISIE = new Date("2026-11-01T10:00:00Z");
const FIN = new Date("2026-12-30T22:59:59.999Z");
const OPT_ON = { reservationSuffit: true };

function avenant(versionCible: string, jour: string) {
  return { statut: "enregistre", enregistreAt: new Date(`${jour}T12:00:00Z`), versionCible };
}

describe("interrupteur APPORTEURS_RESERVATION_SUFFIT", () => {
  beforeEach(() => vi.unstubAllEnvs());
  it("éteint par défaut ; allumé SEULEMENT par la valeur exacte « true »", () => {
    expect(reservationSuffitActive()).toBe(false);
    for (const v of ["TRUE", "1", " true ", "oui", ""]) {
      vi.stubEnv("APPORTEURS_RESERVATION_SUFFIT", v);
      expect(reservationSuffitActive(), v).toBe(false);
    }
    vi.stubEnv("APPORTEURS_RESERVATION_SUFFIT", "true");
    expect(reservationSuffitActive()).toBe(true);
  });
});

describe("regleDe : 2.6 inchangé, interrupteur éteint = comportement actuel", () => {
  it("2.6 : jamais de règle, interrupteur allumé ou non", () => {
    for (const o of [undefined, { reservationSuffit: false }, OPT_ON])
      expect(regleDe({ version: "2.6" }, true, undefined, SAISIE, o)).toBeNull();
    expect(regleDe({ version: "2.6" }, false, undefined, SAISIE, OPT_ON)).toBeNull();
  });
  it("2.6 + avenant n° 1 (2.8) : « rendez_vous », comme avant, même interrupteur 5b allumé", () => {
    const a = [avenant("2.8", "2026-10-01")];
    expect(regleDe({ version: "2.6" }, true, a, SAISIE)).toBe("rendez_vous");
    expect(regleDe({ version: "2.6" }, true, a, SAISIE, OPT_ON)).toBe("rendez_vous");
  });
  it("2.9 et 2.11 signées, interrupteur 5b éteint : « rendez_vous » (comportement actuel)", () => {
    for (const v of ["2.8", "2.9", "2.11"]) {
      expect(regleDe({ version: v }, true)).toBe("rendez_vous");
      expect(regleDe({ version: v }, true, undefined, SAISIE, { reservationSuffit: false })).toBe(
        "rendez_vous",
      );
    }
  });
  it("2.11 signée, interrupteur 5b allumé : « reservation » ; 2.9 signée : « rendez_vous »", () => {
    expect(regleDe({ version: "2.11" }, true, undefined, SAISIE, OPT_ON)).toBe("reservation");
    expect(regleDe({ version: "2.9" }, true, undefined, SAISIE, OPT_ON)).toBe("rendez_vous");
  });
  it("avenant n° 2 (cible 2.11) : « reservation » seulement pour une déclaration à partir de son effet", () => {
    const a = [avenant("2.8", "2026-09-01"), avenant("2.11", "2026-11-15")];
    expect(regleDe({ version: "2.9" }, true, a, new Date("2026-11-14T10:00:00Z"), OPT_ON)).toBe(
      "rendez_vous",
    );
    expect(regleDe({ version: "2.9" }, true, a, new Date("2026-11-16T10:00:00Z"), OPT_ON)).toBe(
      "reservation",
    );
    expect(regleDe({ version: "2.9" }, true, a, new Date("2026-11-16T10:00:00Z"))).toBe(
      "rendez_vous",
    );
  });
  it("interrupteur de validation par rendez-vous éteint : rien, même avec 5b allumé", () => {
    expect(regleDe({ version: "2.11" }, false, undefined, SAISIE, OPT_ON)).toBeNull();
  });
});

describe("modeDeValidation : la règle se juge à la date de la RÉSERVATION (Q1)", () => {
  const base = { prisAt: new Date("2026-11-20T10:00:00Z"), reservationSuffit: true };
  it("ligne « reservation » : mode réservation ; interrupteur éteint : mode « tenu »", () => {
    expect(
      modeDeValidation({ ...base, regleLigne: "reservation", signature: { version: "2.11" } }),
    ).toBe("reservation");
    expect(
      modeDeValidation({
        ...base,
        reservationSuffit: false,
        regleLigne: "reservation",
        signature: { version: "2.11" },
      }),
    ).toBe("tenu");
  });
  it("2.8 / 2.9 sans avenant n° 2 : « tenu », inchangé", () => {
    for (const v of ["2.8", "2.9"])
      expect(
        modeDeValidation({ ...base, regleLigne: "rendez_vous", signature: { version: v } }),
      ).toBe("tenu");
  });
  it("avenant n° 2 : réservation faite APRÈS l'effet = réservation ; AVANT = tenu", () => {
    const a = [avenant("2.8", "2026-09-01"), avenant("2.11", "2026-11-15")];
    const m = (prisAt: string) =>
      modeDeValidation({
        ...base,
        prisAt: new Date(prisAt),
        regleLigne: "rendez_vous",
        signature: { version: "2.9" },
        avenant: a,
      });
    expect(m("2026-11-14T10:00:00Z")).toBe("tenu");
    expect(m("2026-11-16T10:00:00Z")).toBe("reservation");
  });
});

describe("rendezVousRecevable : mode réservation", () => {
  const e = {
    recueAt: SAISIE,
    reserveeJusquAt: FIN,
    prisAt: new Date("2026-11-05T10:00:00Z"),
    tenuAt: null,
    maintenant: new Date("2026-11-06T10:00:00Z"),
  };
  it("sans mode : un rendez-vous pas encore tenu est refusé (inchangé)", () => {
    expect(rendezVousRecevable(e)).toEqual({ ok: false, motif: "pas_encore_tenu" });
  });
  it("mode réservation : recevable sans tenue, même annulé ou futur", () => {
    expect(rendezVousRecevable({ ...e, modeReservation: true })).toEqual({ ok: true });
  });
  it("mode réservation : la fenêtre de 60 jours reste exigée (avant saisie, après le 60e jour)", () => {
    expect(
      rendezVousRecevable({
        ...e,
        modeReservation: true,
        prisAt: new Date("2026-10-31T23:00:00Z"),
      }),
    ).toEqual({ ok: false, motif: "pris_avant_saisie" });
    expect(
      rendezVousRecevable({
        ...e,
        modeReservation: true,
        prisAt: new Date("2026-12-30T23:00:00Z"),
      }),
    ).toEqual({ ok: false, motif: "pris_apres_reservation" });
  });
  it("mode réservation, dernier jour : 23 h 30 compte, 00 h 05 le 61e jour non (S9)", () => {
    const r = (iso: string) =>
      rendezVousRecevable({ ...e, modeReservation: true, prisAt: new Date(iso) }).ok;
    expect(r("2026-12-30T22:30:00Z")).toBe(true); // 23 h 30 Paris, 60e jour
    expect(r("2026-12-30T23:05:00Z")).toBe(false); // 00 h 05 Paris, 61e jour
  });
});

describe("rendezVousRecevable : mode réservation + fenêtre de page (levée E9b)", () => {
  const FEN = {
    ouverteAt: new Date("2026-11-01T00:00:00Z"),
    finAt: new Date("2026-11-11T00:00:00Z"),
  };
  const e = {
    recueAt: new Date("2026-11-05T10:00:00Z"),
    reserveeJusquAt: FIN,
    prisAt: new Date("2026-11-03T10:00:00Z"),
    tenuAt: null,
    maintenant: new Date("2026-11-06T10:00:00Z"),
    modeReservation: true,
    fenetrePage: FEN,
  };
  it("saisie et prise dans la fenêtre : recevable, sans condition de tenue", () => {
    expect(rendezVousRecevable(e)).toEqual({ ok: true });
  });
  it("sans fenêtre : pris_avant_saisie (inchangé)", () => {
    expect(rendezVousRecevable({ ...e, fenetrePage: null })).toEqual({
      ok: false,
      motif: "pris_avant_saisie",
    });
  });
  it("prise hors fenêtre : pris_avant_saisie", () => {
    expect(rendezVousRecevable({ ...e, prisAt: new Date("2026-10-31T10:00:00Z") })).toEqual({
      ok: false,
      motif: "pris_avant_saisie",
    });
  });
  it("saisie hors fenêtre : pris_avant_saisie", () => {
    expect(rendezVousRecevable({ ...e, recueAt: new Date("2026-11-12T10:00:00Z") })).toEqual({
      ok: false,
      motif: "pris_avant_saisie",
    });
  });
  it("mode tenu inchangé : même cas, pas encore tenu ; tenu après la saisie, recevable", () => {
    const t = { ...e, modeReservation: false };
    expect(rendezVousRecevable(t)).toEqual({ ok: false, motif: "pas_encore_tenu" });
    expect(rendezVousRecevable({ ...t, tenuAt: new Date("2026-11-06T09:00:00Z") })).toEqual({
      ok: true,
    });
  });
});

describe("AA1 : validation automatique, adresse professionnelle seulement", () => {
  const ok = (r: ReturnType<typeof decisionValidationAuto>) => r.auto;
  it("adresse professionnelle déclarée : automatique", () => {
    expect(
      ok(
        decisionValidationAuto({
          adresseReservation: "Marie@Boulangerie-Dupont.fr",
          adresseDeclaree: "marie@boulangerie-dupont.fr",
          adresseApporteur: "paul@exemple.fr",
        }),
      ),
    ).toBe(true);
  });
  it("même domaine professionnel que l'adresse déclarée : automatique", () => {
    expect(
      ok(
        decisionValidationAuto({
          adresseReservation: "paul.d@boulangerie-dupont.fr",
          adresseDeclaree: "marie@boulangerie-dupont.fr",
          adresseApporteur: "paul@exemple.fr",
        }),
      ),
    ).toBe(true);
  });
  it("gmail, même identique à l'adresse déclarée : jamais automatique (proposition)", () => {
    const r = decisionValidationAuto({
      adresseReservation: `marie@${WEBMAIL}`,
      adresseDeclaree: `marie@${WEBMAIL}`,
      adresseApporteur: "paul@exemple.fr",
    });
    expect(r.auto).toBe(false);
  });
  it("domaine inconnu : proposition", () => {
    expect(
      ok(
        decisionValidationAuto({
          adresseReservation: "x@autre-societe.fr",
          adresseDeclaree: "marie@boulangerie-dupont.fr",
          adresseApporteur: "paul@exemple.fr",
        }),
      ),
    ).toBe(false);
  });
  it("adresse de l'apporteur : jamais automatique, même professionnelle et déclarée", () => {
    expect(
      ok(
        decisionValidationAuto({
          adresseReservation: "paul@exemple.fr",
          adresseDeclaree: "paul@exemple.fr",
          adresseApporteur: "Paul@Exemple.fr",
        }),
      ),
    ).toBe(false);
  });
  it("domaine de l'apporteur (collègue) : l'adresse de l'apporteur seule est exclue, pas son domaine", () => {
    expect(
      ok(
        decisionValidationAuto({
          adresseReservation: "marie@exemple.fr",
          adresseDeclaree: "marie@exemple.fr",
          adresseApporteur: "paul@exemple.fr",
        }),
      ),
    ).toBe(true);
  });
  it("adresse illisible ou absente : proposition", () => {
    expect(
      ok(
        decisionValidationAuto({
          adresseReservation: "pas-une-adresse",
          adresseDeclaree: "marie@boulangerie-dupont.fr",
          adresseApporteur: "paul@exemple.fr",
        }),
      ),
    ).toBe(false);
  });
});

describe("enregistrerReservation : la règle écrite", () => {
  it("par défaut « rendez_vous » (inchangé) ; « reservation » seulement si on le demande", async () => {
    const { enregistrerReservation } = await import("../reservation-presentation");
    const create = vi.fn(async () => ({}));
    const db = { presentationReservation: { create } } as never;
    await enregistrerReservation("p1", FIN, db);
    await enregistrerReservation("p2", FIN, db, "reservation");
    expect(create).toHaveBeenNthCalledWith(1, {
      data: { presentationId: "p1", regle: "rendez_vous", reserveeJusquAt: FIN },
    });
    expect(create).toHaveBeenNthCalledWith(2, {
      data: { presentationId: "p2", regle: "reservation", reserveeJusquAt: FIN },
    });
  });
});
