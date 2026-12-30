// CH-38 : rapport + 30 jours, auto-achat, lien client. Seulement si le règlement les porte. Données FICTIVES.
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  factures: [] as Array<Record<string, unknown>>,
  devis: [] as Array<Record<string, unknown>>,
  garanties: [] as Array<Record<string, unknown>>,
  filtreGaranties: null as unknown,
  client: {} as Record<string, unknown>,
  apporteur: {} as Record<string, unknown>,
  lectures: 0,
}));

vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: (v: unknown) => v,
  PII_DECRYPT_PLACEHOLDER: "[illisible]",
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    factureFormation: {
      findMany: async () => {
        h.lectures += 1;
        return h.factures;
      },
    },
    garantieJourneeIa: {
      findMany: async ({ where }: { where: { clientId: { in: string[] } } }) => {
        h.filtreGaranties = where;
        return h.garanties.filter((g) => where.clientId.in.includes(g["clientId"] as string));
      },
    },
    devis: { findMany: async () => h.devis },
    client: { findMany: async () => [h.client] },
    apporteurReseau: { findUnique: async () => h.apporteur },
  },
}));

import {
  controlerComptage,
  controlerRapports,
  etatDesJournees,
  memeAdresse,
  memeDomainePro,
} from "../challenge-controle-comptage";
import { compterParApporteur, type JourneeLue } from "../challenge-constat";
import {
  attenteApresRapport,
  clauseNonLue,
  reglementAttendLeRapport,
  reglementExclutLAutoAchat,
  validableAPartirDe,
} from "../challenge-regles";

const REGLEMENT =
  "Une Journée commandée par vous ou par votre propre entreprise non plus. La prime attend 30 jours après la remise du rapport de chaque Journée comptée.";

const preuve = (n: number, journees: number, payee = "2027-02-03") => ({
  factureId: `F${n}`,
  numero: `FA-${n}`,
  jourFacture: "2027-01-10",
  journees,
  payeeIntegralementLe: payee,
});
const controle = (
  aujourdhui: string,
  reglement = REGLEMENT,
  payee = "2027-02-03",
  preuves = [preuve(1, 2, payee)],
) => controlerComptage({ reglement, apporteurId: "A1", aujourdhui, preuves });

/** Un dossier de garantie comme la console le crée : sans devis ni facture. */
let jourDeJournee = 0;
const dossier = (rapport: string | null, plus: Record<string, unknown> = {}) => ({
  clientId: "C1",
  // Chaque dossier parle d'une autre Journée, sauf date dite.
  dateJournee: new Date(Date.UTC(2027, 0, ++jourDeJournee)),
  devisId: null,
  factureId: null,
  auditMissionId: null,
  rapportRemisLe: rapport ? new Date(rapport) : null,
  demandeRecueLe: null,
  decision: null,
  archiveLe: null,
  ...plus,
});
const TARD = "2027-06-01";

beforeEach(() => {
  h.factures = [
    { id: "F1", devisId: "D1", auditMissionId: "M1" },
    { id: "F2", devisId: "D2", auditMissionId: null },
  ];
  h.devis = [{ id: "D1", clientId: "C1" }];
  h.garanties = [
    dossier("2027-02-18", { devisId: "D1" }),
    dossier("2027-02-20", { devisId: "D1" }),
  ];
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
  it("payé le 03/02, dernier rapport le 20/02 : validable le 22/03, pas la veille", async () => {
    expect(validableAPartirDe("2027-02-03", "2027-02-20", 30)).toBe("2027-03-22");
    expect(await controle("2027-03-21")).toBe("attente_rapport");
    expect(await controle("2027-03-22")).toBeNull();
  });
  it("payé après le rapport + 30 jours : la date du paiement", () => {
    expect(validableAPartirDe("2027-04-15", "2027-02-20", 30)).toBe("2027-04-15");
  });
  it("le nombre de jours est celui du règlement", async () => {
    const t = REGLEMENT.replace("30 jours", "45 jours");
    expect(await controle("2027-04-05", t)).toBe("attente_rapport");
    expect(await controle("2027-04-06", t)).toBeNull();
  });
  it("rapport non daté : refus", async () => {
    h.garanties = [dossier("2027-02-18", { devisId: "D1" }), dossier(null, { devisId: "D1" })];
    expect(await controle(TARD)).toBe("rapport_non_date");
  });
  it("aucun dossier : refus", async () => {
    h.garanties = [];
    expect(await controle(TARD)).toBe("rapport_non_date");
  });
  it("deux Journées, un seul dossier daté : refus", async () => {
    h.garanties = [dossier("2027-02-20", { devisId: "D1" })];
    expect(await controle(TARD)).toBe("rapport_non_date");
  });
});

describe("dossier retrouvé même sans devis ni facture", () => {
  it("créé à la main (client seul)", async () => {
    h.garanties = [dossier("2027-02-20"), dossier("2027-02-20")];
    expect(await controle("2027-03-21")).toBe("attente_rapport");
    expect(await controle("2027-03-22")).toBeNull();
    expect(h.filtreGaranties).toEqual({ clientId: { in: ["C1"] } });
  });
  it("créé depuis une mission : rattaché par la mission de la facture", async () => {
    h.garanties = [dossier("2027-02-20", { auditMissionId: "M1" })];
    expect(await controle(TARD, REGLEMENT, "2027-02-03", [preuve(1, 1)])).toBeNull();
  });
  it("rattaché par la facture", async () => {
    h.garanties = [dossier("2027-02-20", { factureId: "F1", devisId: "AUTRE" })];
    expect(await controle(TARD, REGLEMENT, "2027-02-03", [preuve(1, 1)])).toBeNull();
  });
  it("deux commandes du même client : les dossiers libres doivent les couvrir toutes", async () => {
    h.devis = [
      { id: "D1", clientId: "C1" },
      { id: "D2", clientId: "C1" },
    ];
    const deux = [preuve(1, 1), preuve(2, 1)];
    h.garanties = [dossier("2027-02-20")];
    expect(await controle(TARD, REGLEMENT, "2027-02-03", deux)).toBe("rapport_non_date");
    h.garanties = [dossier("2027-02-20"), dossier("2027-02-21")];
    expect(await controle(TARD, REGLEMENT, "2027-02-03", deux)).toBeNull();
  });
  it("le dossier d'un autre devis ou d'un autre client ne sert pas", async () => {
    h.garanties = [
      dossier("2027-02-20", { devisId: "D9" }),
      dossier("2027-02-20", { clientId: "C9" }),
    ];
    expect(await controle(TARD, REGLEMENT, "2027-02-03", [preuve(1, 1)])).toBe("rapport_non_date");
  });
  it("rangé et daté : compte ; rangé sans date : ignoré", async () => {
    const range = { devisId: "D1", archiveLe: new Date("2027-03-25") };
    h.garanties = [
      dossier("2027-02-20", range),
      dossier("2027-02-20", range),
      dossier(null, range),
    ];
    expect(await controle(TARD)).toBeNull();
    h.garanties = [dossier("2027-02-20", range), dossier(null, range)];
    expect(await controle(TARD)).toBe("rapport_non_date");
  });
});

describe("de quelle Journée parle un dossier sans devis", () => {
  const une = [preuve(1, 1)];
  const autreCommande = (plus: Record<string, unknown> = {}) => {
    h.devis = [
      { id: "D1", clientId: "C1" },
      { id: "D8", clientId: "C1", journeeIa: true, lignes: [], ...plus },
    ];
    h.factures.push({ id: "F8", devisId: "D8", clientId: "C1", auditMissionId: null });
  };
  it("le client a une autre Journée facturée : le dossier ne prouve rien, le devis indiqué suffit", async () => {
    autreCommande();
    h.garanties = [dossier("2026-12-20")];
    expect(await controle(TARD, REGLEMENT, "2027-02-03", une)).toBe("rapport_non_date");
    h.garanties = [dossier("2027-02-20", { devisId: "D1" }), dossier(null)];
    expect(await controle(TARD, REGLEMENT, "2027-02-03", une)).toBeNull();
  });
  it("autre commande sans Journée : sans effet", async () => {
    autreCommande({ journeeIa: false });
    h.garanties = [dossier("2027-02-20")];
    expect(await controle(TARD, REGLEMENT, "2027-02-03", une)).toBeNull();
  });
  it("autre Journée facturée sans devis : le dossier ne prouve rien non plus", async () => {
    h.factures.push({
      id: "F9",
      devisId: null,
      clientId: "C1",
      lignes: [{ offreCode: "journee-ia", designation: "Journée IA", quantite: 1 }],
    });
    h.garanties = [dossier("2026-12-20")];
    expect(await controle(TARD, REGLEMENT, "2027-02-03", une)).toBe("rapport_non_date");
  });
  it("deux commandes, un dossier avec devis et un sans : comptés ensemble", async () => {
    h.devis = [
      { id: "D1", clientId: "C1" },
      { id: "D2", clientId: "C1" },
    ];
    h.garanties = [dossier("2027-02-20", { devisId: "D1" }), dossier("2027-02-21")];
    const deux = [preuve(1, 1), preuve(2, 1)];
    expect(await controle(TARD, REGLEMENT, "2027-02-03", deux)).toBeNull();
  });
  it("une commande de deux Journées : un dossier né de la mission, un saisi à la main", async () => {
    h.garanties = [dossier("2027-02-20", { auditMissionId: "M1" }), dossier("2027-02-21")];
    expect(await controle(TARD)).toBeNull();
  });
  it("la même Journée saisie deux fois n'en prouve qu'une", async () => {
    const jour = { dateJournee: new Date("2027-01-12") };
    h.garanties = [
      dossier("2027-02-18", { ...jour, devisId: "D1", archiveLe: new Date("2027-02-19") }),
      dossier("2027-02-20", { ...jour, devisId: "D1" }),
    ];
    expect(await controle(TARD)).toBe("rapport_non_date");
    h.garanties = [dossier("2027-02-18", { ...jour, devisId: "D1" }), dossier("2027-02-20", jour)];
    expect(await controle(TARD)).toBe("rapport_non_date");
  });
  it("commande par commande : la prête et celle qui attend", async () => {
    h.devis = [
      { id: "D1", clientId: "C1" },
      { id: "D2", clientId: "C2" },
    ];
    h.garanties = [
      dossier("2027-02-20", { devisId: "D1" }),
      dossier(null, { devisId: "D2", clientId: "C2" }),
    ];
    expect(
      await controlerRapports({
        reglement: REGLEMENT,
        aujourdhui: TARD,
        preuves: [preuve(1, 1), preuve(2, 1)],
      }),
    ).toEqual([null, "rapport_non_date"]);
  });
});

describe("une commande de plusieurs Journées : une date par Journée", () => {
  const D1 = { devisId: "D1" };
  const etats = async (preuves: Array<ReturnType<typeof preuve> & { journeesDevis?: number }>) =>
    (await etatDesJournees({ reglement: REGLEMENT, preuves })).map((l) =>
      l.map((x) => x.code ?? x.pretLe),
    );
  it("les vérifiées d'abord, puis l'attendue ; jamais plus que les Journées comptées", async () => {
    h.garanties = [
      dossier("2027-05-20", D1),
      dossier("2027-02-18", D1),
      dossier(null, D1),
      dossier("2027-02-20", D1),
    ];
    expect(await etats([preuve(1, 5)])).toEqual([
      ["2027-03-20", "2027-03-22", "2027-06-19", "rapport_non_date", "rapport_non_date"],
    ]);
    // La même Journée saisie deux fois : une seule, au jour du dernier rapport.
    const jour = { ...D1, dateJournee: new Date("2027-01-12") };
    h.garanties = [dossier("2027-02-18", jour), dossier("2027-02-20", jour)];
    expect(await etats([preuve(1, 2)])).toEqual([["2027-03-22", "rapport_non_date"]]);
  });
  it("demande de remboursement sans réponse : elle seule attend", async () => {
    h.garanties = [
      dossier("2027-02-18", { ...D1, demandeRecueLe: new Date("2027-02-25") }),
      dossier("2027-02-20", D1),
    ];
    expect(await etats([preuve(1, 2)])).toEqual([["2027-03-22", "demande_en_cours"]]);
  });
  it("moins de Journées comptées que de dossiers : la remboursée sort, sinon les plus tardives restent", async () => {
    h.garanties = [dossier("2027-02-18", D1), dossier("2027-02-20", D1), dossier("2027-05-20", D1)];
    expect(await etats([preuve(1, 2)])).toEqual([["2027-03-22", "2027-06-19"]]);
    h.garanties[2]!["decision"] = "remboursement";
    expect(await etats([preuve(1, 2)])).toEqual([["2027-03-20", "2027-03-22"]]);
  });
  it("Journée remboursée, d'autres dossiers pas encore ouverts : elle ne prouve rien", async () => {
    const rendue = { decision: "remboursement", demandeRecueLe: new Date("2027-02-25") };
    // Quatre commandées, une rendue par avoir : trois comptent, une seule est vérifiée.
    const p = { ...preuve(1, 3), journeesDevis: 4 };
    const attendu = [["2027-03-20", "rapport_non_date", "rapport_non_date"]];
    h.garanties = [dossier("2027-02-18", D1), dossier("2027-02-10", { ...D1, ...rendue })];
    expect(await etats([p])).toEqual(attendu);
    h.garanties = [dossier("2027-02-18"), dossier("2027-02-10", rendue)];
    expect(await etats([p])).toEqual(attendu);
    // Autant de dossiers que de Journées comptées : la rendue n'en remplace toujours aucune.
    h.garanties = [
      dossier("2027-02-18", D1),
      dossier("2027-02-19", D1),
      dossier("2027-02-10", { ...D1, ...rendue }),
    ];
    expect(await etats([p])).toEqual([["2027-03-20", "2027-03-21", "rapport_non_date"]]);
    // Deux commandes : le dossier rendu, sans devis, ne complète pas l'autre.
    h.devis = [
      { id: "D1", clientId: "C1" },
      { id: "D2", clientId: "C1" },
    ];
    h.garanties = [dossier("2027-02-18"), dossier("2027-02-10", rendue)];
    expect(await etats([{ ...preuve(1, 1), journeesDevis: 2 }, preuve(2, 1)])).toEqual([
      ["rapport_non_date"],
      ["rapport_non_date"],
    ]);
  });
  it("prix minimum : le compte garde la Journée remboursée ; en entier elle ne prouve rien, en partie si", async () => {
    const rendue = (cents: number) =>
      dossier("2027-02-10", {
        ...D1,
        decision: "remboursement",
        prixHtCents: 149_000,
        montantRembourseCents: cents,
      });
    const p = { ...preuve(1, 2), journeesDevis: 2 };
    h.garanties = [dossier("2027-02-18", D1), rendue(178_800)];
    expect(await etats([p])).toEqual([["2027-03-20", "rapport_non_date"]]);
    h.garanties = [dossier("2027-02-18", D1), rendue(10_000)];
    expect(await etats([p])).toEqual([["2027-03-12", "2027-03-20"]]);
  });
  it("dossiers sans devis : une seule commande les reçoit, deux commandes les attendent tous", async () => {
    h.garanties = [dossier("2027-02-18"), dossier("2027-02-20")];
    expect(await etats([preuve(1, 3)])).toEqual([["2027-03-20", "2027-03-22", "rapport_non_date"]]);
    h.devis = [
      { id: "D1", clientId: "C1" },
      { id: "D2", clientId: "C1" },
    ];
    expect(await etats([preuve(1, 1), preuve(2, 1)])).toEqual([["2027-03-22"], ["2027-03-22"]]);
    expect(await etats([preuve(1, 2), preuve(2, 1)])).toEqual([
      ["rapport_non_date", "rapport_non_date"],
      ["rapport_non_date"],
    ]);
  });
  it("règlement sans attente : le jour du paiement, aucune lecture", async () => {
    expect(
      await etatDesJournees({ reglement: "Dix Journées payées.", preuves: [preuve(1, 2)] }),
    ).toEqual([[0, 1].map(() => ({ code: null, pretLe: "2027-02-03", rapportLe: null }))]);
    expect(h.lectures).toBe(0);
  });
});

describe("demande de remboursement", () => {
  const avec = (decision: string | null) => [
    dossier("2027-01-20", { devisId: "D1" }),
    dossier("2027-01-20", { devisId: "D1", demandeRecueLe: new Date("2027-02-15"), decision }),
  ];
  it("sans réponse : la prime attend", async () => {
    h.garanties = avec(null);
    expect(await controle("2027-02-20")).toBe("demande_en_cours");
  });
  it("refusée : rien ne s'oppose", async () => {
    h.garanties = avec("refus");
    expect(await controle("2027-02-20")).toBeNull();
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
    expect(memeDomainePro(["a", "gmail.com"].join("@"), ["b", "gmail.com"].join("@"))).toBe(false);
  });
  it("adresses différentes", () => {
    expect(memeAdresse("13 rue du Port 69001", h.client as never)).toBe(false);
  });
});

describe("coordonnées illisibles : le clic refuse", () => {
  it.each(["email", "adresse"])("%s", async (champ) => {
    h.apporteur[champ] = "[illisible]";
    await expect(controle(TARD)).rejects.toThrow("coordonnées illisibles");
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
  it.each([
    ["La vérification attend 30 jours après la remise du rapport.", 30],
    ["Elle attend 45 jours après la remise du dernier rapport.", 45],
    ["Il faut attendre 30\u00a0jours après la remise du rapport.", 30],
    ["La prime est versée au plus tard 65 jours après la remise du dernier rapport.", null],
    ["Dix Journées facturées en décembre et payées.", null],
  ])("attente lue : %s", (t, n) => {
    expect(attenteApresRapport(t)).toBe(n);
  });
});

describe("à la publication : clause que le contrôle ne sait pas lire", () => {
  it.each([
    "La prime attend 30 jours après la remise de son rapport.",
    "La prime attend trente jours après la remise du rapport.",
    "La prime attend 30 jours suivant la remise du rapport.",
    "La prime attend 30 jours après la remise des rapports.",
    "La prime est versée au plus tard 65 jours après la remise du dernier rapport.",
  ])("rapport : %s", (t) => expect(clauseNonLue(t)).toBe("rapport"));
  it.each([
    "Une Journée commandée par vous-même ne compte pas.",
    "Une Journée commandée par votre entreprise ne compte pas.",
    "Une Journée achetée pour votre propre entreprise ne compte pas.",
    "Les Journées commandées par vous ou par votre entreprise ne comptent pas.",
  ])("auto-achat : %s", (t) => expect(clauseNonLue(t)).toBe("auto_achat"));
  it.each([
    "Une Journée que nous avons trouvée ne compte pas.",
    "Les Journées trouvées par nos soins, chez Axion-IA.com, sont exclues.",
    "Une Journée trouvée par Axion-IA.com n'est pas comptée.",
  ])("origine : %s", (t) => expect(clauseNonLue(t)).toBe("origine"));
  it.each([
    REGLEMENT,
    "Une Journée trouvée par Axion-IA.com ne compte pas pour la prime.",
    "Les Journées IA que vous avez trouvées vous-même comptent.",
    "Le compte est comparé par rapport au seuil.",
    readFileSync(`${__dirname}/challenge-reglement-type.txt`, "utf8"),
  ])("lue, ou absente : %#", (t) => expect(clauseNonLue(t)).toBeNull());
});
