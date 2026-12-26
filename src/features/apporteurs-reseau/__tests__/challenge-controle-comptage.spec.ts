// CH-38 : rapport + 30 jours, auto-achat, lien client. Seulement si le règlement les porte. Données FICTIVES.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  garanties: [] as Array<Record<string, unknown>>,
  client: {} as Record<string, unknown>,
  apporteur: {} as Record<string, unknown>,
  lectures: 0,
}));

vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: unknown) => v }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    factureFormation: {
      findMany: async () => {
        h.lectures += 1;
        return [{ id: "F1", devisId: "D1" }];
      },
    },
    garantieJourneeIa: { findMany: async () => h.garanties },
    devis: { findMany: async () => [{ clientId: "C1" }] },
    client: { findMany: async () => [h.client] },
    apporteurReseau: { findUnique: async () => h.apporteur },
  },
}));

import { controlerComptage, memeAdresse, memeDomainePro } from "../challenge-controle-comptage";
import { compterParApporteur, type JourneeLue } from "../challenge-constat";
import {
  reglementAttendLeRapport,
  reglementExclutLAutoAchat,
  validableAPartirDe,
} from "../challenge-regles";

const REGLEMENT =
  "Une Journée commandée par vous ou par votre propre entreprise non plus. La prime attend 30 jours après la remise du rapport de chaque Journée comptée.";

const controle = (aujourdhui: string, reglement = REGLEMENT, payee = "2027-02-03") =>
  controlerComptage({
    reglement,
    apporteurId: "A1",
    aujourdhui,
    preuves: [
      {
        factureId: "F1",
        numero: "FA-1",
        jourFacture: "2027-01-10",
        journees: 2,
        payeeIntegralementLe: payee,
      },
    ],
  });

beforeEach(() => {
  h.garanties = [{ devisId: "D1", factureId: null, rapportRemisLe: new Date("2027-02-20") }];
  h.client = {
    contactEmail: "achat@client.test",
    adresse: null,
    adresseRue: "3 rue du Port",
    adresseCodePostal: "69001",
  };
  h.apporteur = { email: "moi@apporteur.test", adresse: "8 place Neuve 38000 Grenoble" };
  h.lectures = 0;
});

describe("attente du rapport", () => {
  it("payé le 03/02, rapport le 20/02 : validable le 22/03, pas la veille", async () => {
    expect(validableAPartirDe("2027-02-03", "2027-02-20")).toBe("2027-03-22");
    expect(await controle("2027-03-21")).toBe("attente_rapport");
    expect(await controle("2027-03-22")).toBeNull();
  });
  it("payé après le rapport + 30 jours : la date du paiement", () => {
    expect(validableAPartirDe("2027-04-15", "2027-02-20")).toBe("2027-04-15");
  });
  it("rapport non daté : refus", async () => {
    h.garanties = [{ devisId: "D1", factureId: null, rapportRemisLe: null }];
    expect(await controle("2027-06-01")).toBe("rapport_non_date");
  });
  it("aucune ligne de garantie : refus", async () => {
    h.garanties = [];
    expect(await controle("2027-06-01")).toBe("rapport_non_date");
  });
});

describe("lien entre le client et l'apporteur", () => {
  it("même domaine d'e-mail professionnel : à vérifier", async () => {
    h.client["contactEmail"] = "autre@apporteur.test";
    expect(await controle("2027-06-01")).toBe("lien_client");
  });
  it("même rue et même code postal : à vérifier", async () => {
    h.apporteur["adresse"] = "3, rue du Port, 69001 Lyon";
    expect(await controle("2027-06-01")).toBe("lien_client");
  });
  it("une messagerie grand public ne prouve rien", () => {
    expect(memeDomainePro("a@gmail.com", "b@gmail.com")).toBe(false);
  });
  it("adresses différentes", () => {
    expect(memeAdresse("13 rue du Port 69001", h.client as never)).toBe(false);
  });
});

describe("auto-achat : écarté du compte seulement si le règlement le dit", () => {
  const lue = {
    apporteurId: "A1",
    factureId: "F1",
    numero: "FA-1",
    jourFacture: "2027-01-10",
    journees: 2,
    payeeIntegralementLe: "2027-02-03",
    netHtCents: 100,
    autoAchat: true,
  } satisfies JourneeLue;
  const periode = { debutLe: "2027-01-01", finLe: "2027-01-31", paiementJusquAu: null, seuil: 2 };
  it("écarté", () => {
    expect(compterParApporteur([lue], { ...periode, excluAutoAchat: true }).size).toBe(0);
  });
  it("sans la clause : compté", () => {
    expect(compterParApporteur([lue], periode).get("A1")?.nbJournees).toBe(2);
  });
});

describe("règlement sans ces conditions (décembre) : rien ne s'ajoute", () => {
  it("aucune lecture, aucun refus", async () => {
    h.garanties = [];
    expect(
      await controle("2027-01-05", "Dix Journées facturées en décembre et payées."),
    ).toBeNull();
    expect(h.lectures).toBe(0);
  });
  it("lecture des clauses", () => {
    expect(reglementAttendLeRapport(REGLEMENT)).toBe(true);
    expect(reglementExclutLAutoAchat(REGLEMENT)).toBe(true);
    expect(reglementAttendLeRapport(undefined)).toBe(false);
    expect(reglementExclutLAutoAchat("Une Journée commandée par un client compte.")).toBe(false);
  });
});
