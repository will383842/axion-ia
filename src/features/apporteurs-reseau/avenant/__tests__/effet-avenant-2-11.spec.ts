/**
 * EFFET de l'avenant n° 2 (2.11) enregistré : la validation par la RÉSERVATION ne vaut que pour un rendez-vous
 * réservé à compter de sa date d'effet (article 3 de l'avenant) ; la grille, les taux et la part de parrainage lus
 * sont ceux que le texte annonce (« la grille de commissions ne change pas ») ; les commissions déjà nées ne changent
 * pas.
 *
 * Mutations qui font rougir : juger le mode à la date de la déclaration au lieu de celle de la réservation (test
 * « réservé avant ») ; laisser la règle de la réservation sans base quand le contrat 2.11 est allumé (test « allumé »).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ allume: true }));
vi.mock("../../interrupteur-contrat-2-11", () => ({ contrat2_11Actif: () => h.allume }));

import { dateEffetAvenant, modeDeValidation, regleDe } from "../../regle-attribution";
import {
  calculerCommissionSelonGrille,
  grilleDeLaCommande,
  partParrainage,
  PARRAINAGE_BPS,
  TAUX_BPS,
} from "../../regles";
import { TEXTE_AVENANT_2_11 } from "../texte-avenant-2-11";

const n1 = {
  statut: "enregistre",
  versionCible: "2.8",
  enregistreAt: new Date("2027-01-05T15:00:00Z"),
  texteContratSha256: "a".repeat(64),
};
const n2 = {
  statut: "enregistre",
  versionCible: "2.11",
  enregistreAt: new Date("2027-03-01T15:00:00Z"),
  texteContratSha256: "b".repeat(64),
};
/** Date d'effet du n° 2 : 00:00, heure de Paris, du jour de l'enregistrement. */
const EFFET_N2 = new Date("2027-02-28T23:00:00Z");

beforeEach(() => {
  h.allume = true;
});

describe("validation au rendez-vous RÉSERVÉ : seulement après la date d'effet du n° 2", () => {
  const juger = (prisAt: Date, signature = { version: "2.6" }, avenants: unknown = [n1, n2]) =>
    modeDeValidation({
      regleLigne: "rendez_vous",
      signature,
      avenant: avenants,
      prisAt,
      reservationSuffit: true,
    });

  it("signé 2.6, n° 1 puis n° 2 : réservé à compter de l'effet → réservation ; réservé avant → tenu", () => {
    expect(juger(EFFET_N2)).toBe("reservation");
    expect(juger(new Date("2027-03-15T10:00:00Z"))).toBe("reservation");
    expect(juger(new Date(EFFET_N2.getTime() - 1))).toBe("tenu");
    expect(juger(new Date("2027-02-01T10:00:00Z"))).toBe("tenu");
  });

  it("signé 2.8, n° 2 seul : même règle", () => {
    expect(juger(EFFET_N2, { version: "2.8" }, [n2])).toBe("reservation");
    expect(juger(new Date(EFFET_N2.getTime() - 1), { version: "2.8" }, [n2])).toBe("tenu");
  });

  it("n° 1 seul (2.8) : jamais la réservation", () => {
    expect(juger(new Date("2027-03-15T10:00:00Z"), { version: "2.6" }, [n1])).toBe("tenu");
  });

  it("contrat 2.11 éteint : le n° 2 ENREGISTRÉ produit quand même son effet (les trois lignes de la relecture)", () => {
    h.allume = false;
    const apres = new Date("2027-03-15T10:00:00Z");
    for (const regleLigne of ["rendez_vous", "reservation"]) {
      expect(
        modeDeValidation({
          regleLigne,
          signature: { version: "2.9" },
          avenant: [n2],
          prisAt: apres,
          reservationSuffit: true,
        }),
      ).toBe("reservation");
    }
    // Avant la date d'effet : rien de rétroactif.
    expect(juger(new Date(EFFET_N2.getTime() - 1), { version: "2.9" }, [n2])).toBe("tenu");
    // Contrat signé en 2.11 : même principe.
    expect(juger(apres, { version: "2.11" }, [])).toBe("reservation");
  });

  it("contrat 2.11 éteint, sans n° 2 enregistré ni contrat 2.11 signé : toujours tenu (comme avant)", () => {
    h.allume = false;
    const apres = new Date("2027-03-15T10:00:00Z");
    expect(juger(apres, { version: "2.9" }, [])).toBe("tenu");
    expect(juger(apres, { version: "2.6" }, [n1])).toBe("tenu");
    expect(
      modeDeValidation({
        regleLigne: "reservation",
        signature: { version: "2.9" },
        avenant: [n1],
        prisAt: apres,
        reservationSuffit: true,
      }),
    ).toBe("tenu");
    h.allume = true;
  });

  it("« la réservation suffit » éteint : toujours tenu, même avec le n° 2 enregistré", () => {
    h.allume = false;
    expect(
      modeDeValidation({
        regleLigne: "rendez_vous",
        signature: { version: "2.8" },
        avenant: [n2],
        prisAt: new Date("2027-03-15T10:00:00Z"),
        reservationSuffit: false,
      }),
    ).toBe("tenu");
  });

  it("règle d'une nouvelle déclaration : réservation après l'effet du n° 2, rendez-vous avant", () => {
    const opt = { reservationSuffit: true };
    expect(regleDe({ version: "2.6" }, true, [n1, n2], new Date("2027-03-02T10:00:00Z"), opt)).toBe(
      "reservation",
    );
    expect(regleDe({ version: "2.6" }, true, [n1, n2], new Date("2027-02-02T10:00:00Z"), opt)).toBe(
      "rendez_vous",
    );
    h.allume = false;
    // Le n° 2 enregistré garde son effet interrupteur éteint ; sans lui, rien ne change.
    expect(regleDe({ version: "2.6" }, true, [n1, n2], new Date("2027-03-02T10:00:00Z"), opt)).toBe(
      "reservation",
    );
    expect(regleDe({ version: "2.9" }, true, [], new Date("2027-03-02T10:00:00Z"), opt)).toBe(
      "rendez_vous",
    );
    expect(regleDe({ version: "2.11" }, true, [], new Date("2027-03-02T10:00:00Z"), opt)).toBe(
      "reservation",
    );
  });
});

describe("grille, taux et parrainage : ceux que le texte annonce, rien de rétroactif", () => {
  it("le texte de l'avenant n° 2 annonce que la grille ne change pas", () => {
    expect(TEXTE_AVENANT_2_11).toContain("ni la grille de commissions");
    expect(TEXTE_AVENANT_2_11).toContain("ne réduit aucune commission déjà acquise");
  });

  it("signé 2.6 : la grille suit l'effet du n° 1, le n° 2 ne la déplace pas", () => {
    expect(dateEffetAvenant([n1, n2])).toEqual(dateEffetAvenant([n1]));
    const g = (declareeAt: string, commandeSigneeAt: string, avenants: unknown[]) =>
      grilleDeLaCommande({
        signature: { version: "2.6" },
        declareeAt: new Date(declareeAt),
        commandeSigneeAt: new Date(commandeSigneeAt),
        avenant28EffetAt: dateEffetAvenant(avenants),
      });
    // Déclarée avant le n° 1 : grille 2.6, avant comme après le n° 2 (commissions déjà nées inchangées).
    expect(g("2026-12-01T10:00:00Z", "2027-03-15T10:00:00Z", [n1])).toBe("v2");
    expect(g("2026-12-01T10:00:00Z", "2027-03-15T10:00:00Z", [n1, n2])).toBe("v2");
    // Déclarée après le n° 1 : grille 2.8 (v3), la même avec ou sans le n° 2.
    expect(g("2027-02-01T10:00:00Z", "2027-03-15T10:00:00Z", [n1])).toBe("v3");
    expect(g("2027-02-01T10:00:00Z", "2027-03-15T10:00:00Z", [n1, n2])).toBe("v3");
    expect(g("2027-03-05T10:00:00Z", "2027-03-15T10:00:00Z", [n1, n2])).toBe("v3");
  });

  it("signé 2.8 : grille 2.8 (v3) avant et après le n° 2", () => {
    for (const declareeAt of ["2027-01-10T10:00:00Z", "2027-03-10T10:00:00Z"])
      expect(
        grilleDeLaCommande({
          signature: { version: "2.8" },
          declareeAt: new Date(declareeAt),
          commandeSigneeAt: new Date("2027-03-15T10:00:00Z"),
          avenant28EffetAt: dateEffetAvenant([n2]),
        }),
      ).toBe("v3");
  });

  it("même commande, même montant avant et après le n° 2 ; taux et parrainage inchangés", () => {
    const calcul = () =>
      calculerCommissionSelonGrille({
        grille: "v3",
        activite: "implementation",
        factureHtCents: 100_000,
      } as Parameters<typeof calculerCommissionSelonGrille>[0]);
    const avant = calcul();
    h.allume = true;
    const apres = calcul();
    expect(apres).toEqual(avant);
    expect(TAUX_BPS).toEqual({ audit: 3000, implementation: 1500, un_a_un: 3000, site_web: 1500 });
    expect(PARRAINAGE_BPS).toBe(1000);
    expect(
      partParrainage({
        commissionFilleulCents: 15_000,
        filleulSigneAt: new Date("2027-01-01T00:00:00Z"),
        commandeSigneeAt: new Date("2027-03-15T00:00:00Z"),
      }),
    ).toBe(1500);
  });
});
