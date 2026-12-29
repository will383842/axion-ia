/** Règles des factures reçues et date promise (lot 4-F1). Montants INVENTÉS. */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { genererReglement } from "../challenge-reglement-genere";
import { datePromisePrime, jourSeuilPaye } from "../date-promise-prime";
import { datePromise } from "../echeance-prime";
import {
  controlerSaisie,
  echeanceFactureRecue,
  estFactureRecue,
  normaliserNumero,
  texteDetail,
  type AttenduFacture,
  type SaisieFacture,
} from "../facture-recue-regles";

const saisie = (s: Partial<SaisieFacture> = {}): SaisieFacture => ({
  numero: "2027-01",
  dateFacture: "2027-01-10",
  recueLe: "2027-01-11",
  totalHtCents: 7_000,
  totalTvaCents: 0,
  totalTtcCents: 7_000,
  ...s,
});
const attendu = (a: Partial<AttenduFacture> = {}): AttenduFacture => ({
  duHtCents: 7_000,
  regimeTva: "franchise_293b",
  atteintLe: "2027-01-05",
  aujourdhui: "2027-01-12",
  ...a,
});

describe("contrôles de la saisie", () => {
  it("franchise et assujetti au montant exact", () => {
    expect(controlerSaisie(saisie(), attendu())).toBeNull();
    expect(
      controlerSaisie(
        saisie({ totalTvaCents: 1_400, totalTtcCents: 8_400 }),
        attendu({ regimeTva: "assujetti" }),
      ),
    ).toBeNull();
  });

  it("refuse un centime d'écart, une TVA en franchise, absente chez un assujetti, un régime inconnu", () => {
    expect(controlerSaisie(saisie({ totalHtCents: 7_001 }), attendu())).toMatch(/doit être de/);
    expect(
      controlerSaisie(saisie({ totalTvaCents: 1_400, totalTtcCents: 8_400 }), attendu()),
    ).toMatch(/franchise/);
    expect(controlerSaisie(saisie(), attendu({ regimeTva: "assujetti" }))).toMatch(/TVA attendue/);
    expect(controlerSaisie(saisie(), attendu({ regimeTva: null }))).toMatch(/régime de TVA/);
  });

  it("refuse une date de facture future ou avant le niveau, une réception incohérente", () => {
    expect(controlerSaisie(saisie({ dateFacture: "2027-01-13" }), attendu())).toMatch(/facture/);
    expect(controlerSaisie(saisie({ dateFacture: "2027-01-04" }), attendu())).toMatch(/facture/);
    expect(controlerSaisie(saisie({ recueLe: "2027-01-09" }), attendu())).toMatch(/réception/);
  });

  it("compare le numéro sans espaces ni casse, en gardant tirets et barres", () => {
    expect(normaliserNumero(" f 12 a")).toBe("F12A");
    expect(normaliserNumero("1-11")).not.toBe(normaliserNumero("11-1"));
    expect(estFactureRecue("AXI-FRA-2027-0001")).toBe(true);
    expect(estFactureRecue("AXI-APP-2027-0001")).toBe(false);
  });
});

describe("échéance", () => {
  it.each([
    ["2027-04-14", "2027-04-21", "2027-04-21"],
    ["2027-04-15", "2027-04-21", "2027-05-15"],
    ["2027-03-01", "2027-04-21", "2027-03-31"],
    ["2027-03-01", null, "2027-03-31"],
  ])("reçue le %s, promise le %s : %s", (recue, promise, echeance) => {
    expect(echeanceFactureRecue(recue, promise)).toBe(echeance);
  });
});

describe("date promise", () => {
  const apresPaiement =
    "La prime est versée au plus tard 30 jours après le paiement intégral de la dixième Journée.";

  it("dixième Journée payée le 05/01, dans le désordre et en commandes de plusieurs Journées", () => {
    const preuves = [
      { journees: 4, payeeIntegralementLe: "2027-01-05" },
      { journees: 6, payeeIntegralementLe: "2026-12-20" },
      { journees: 2, payeeIntegralementLe: "2027-02-01" },
    ];
    expect(jourSeuilPaye(preuves, 10)).toBe("2027-01-05");
    expect(datePromisePrime({ reglement: apresPaiement, seuil: 10, preuves })).toBe("2027-02-04");
  });

  it("date écrite, ou dernier rapport + 65 jours si plus tardif", () => {
    const reglement =
      "Chaque niveau atteint est versé au plus tard le 21 avril 2027, ou 65 jours après la remise du dernier rapport nécessaire.";
    const e = { reglement, seuil: 2, preuves: [] };
    expect(datePromisePrime(e)).toBe("2027-04-21");
    expect(datePromisePrime({ ...e, dernierRapportLe: "2027-03-01" })).toBe("2027-05-05");
  });

  it("texte inconnu : aucune date inventée", () => {
    expect(datePromisePrime({ reglement: "Payé bientôt.", seuil: 2, preuves: [] })).toBeNull();
  });
});

describe("texte du détail", () => {
  it("dit le montant, les deux dates, la franchise, et que la prime reste due", () => {
    const t = texteDetail({
      prenom: "Alex",
      titre: "Essai",
      montantHtCents: 7_000,
      nbJournees: 2,
      joursFacture: ["2027-01-04", "2027-01-02"],
      atteintLe: "2027-01-04",
      datePromise: "2027-04-21",
      regimeTva: "franchise_293b",
      societe: {
        raisonSociale: "Société",
        adresse: "Adresse",
        siren: "000",
        email: "factures@exemple.invalid",
        tvaIntracom: null,
      },
    });
    expect(t).toContain("du 02/01/2027 au 04/01/2027");
    expect(t).toContain("au plus tard le 14/04/2027, nous la payons au plus tard le 21/04/2027");
    expect(t).toContain("article 293 B");
    expect(t).toContain("reste due");
  });

  it("complément : dit que c'est la différence, sans passer pour la prime d'origine", () => {
    const t = texteDetail({
      prenom: "Alex",
      titre: "Essai",
      complement: true,
      montantHtCents: 7_000,
      nbJournees: 6,
      joursFacture: [],
      atteintLe: null,
      datePromise: null,
      regimeTva: "franchise_293b",
      societe: {
        raisonSociale: "Société",
        adresse: "Adresse",
        siren: "000",
        email: "factures@exemple.invalid",
        tvaIntracom: null,
      },
    });
    expect(t).toMatch(/Complément de prime : 70\s€ hors taxes/);
    expect(t).toContain("« Complément de prime du challenge Essai »");
    expect(t).not.toContain("Vous avez obtenu la prime");
  });

  it.each([
    ["2027-01-31", null, "2027-04-10"],
    ["2027-01-31", 15, "2027-04-10"],
    ["2027-12-31", null, "2027-02-10"],
    ["2027-12-31", 15, "2027-02-10"],
  ])(
    "règlement généré, fin %s, délai après rapport %s : date promise lue",
    (finLe, carence, jour) => {
      const reglement = genererReglement({
        debutLe: "2027-01-01",
        finLe,
        paiementJusquAu: "2027-03-17",
        marches: [
          { seuil: 2, montantHtCents: 11_100, typeRecompense: "argent", libelleRecompense: null },
        ],
        prixNetMinimumCents: null,
        carenceJours: carence,
      });
      const preuves = [{ journees: 2, payeeIntegralementLe: "2027-01-20" }];
      // Le lecteur de l'espace, de la console et des pièces.
      expect(datePromise(reglement, preuves, 2)?.toISOString().slice(0, 10)).toBe(jour);
    },
  );
});
