// Lot 5-G1 : récompenses en nature, prêtes et éteintes (R30, R30 bis, R31, R32), export DAS2,
// droit d'accès et effacement. Montants et personnes INVENTÉS.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Ligne = Record<string, unknown>;

const h = vi.hoisted(() => ({
  primes: [] as Array<Record<string, unknown>>,
  commissions: [] as Array<Record<string, unknown>>,
  versements: [] as Array<Record<string, unknown>>,
  lots: [] as Array<Record<string, unknown>>,
  paliers: [] as Array<Record<string, unknown>>,
  apporteurs: [] as Array<Record<string, unknown>>,
  ecritures: 0,
  verrous: 0,
}));

vi.mock("@/lib/pii-crypto", () => ({
  encryptPii: (t: string) => `enc:${t}`,
  decryptPii: (t: string | null) => (t ?? "").replace(/^enc:/, ""),
}));
// Le circuit de paiement n'est pas prêt : l'interrupteur est simulé ici (le vrai a son propre test).
vi.mock("../interrupteur-challenges-nature", () => ({
  challengesNatureActifs: () => process.env["APPORTEUR_CHALLENGES_NATURE_ENABLED"] === "true",
}));
vi.mock("../siret-apporteur", () => ({ siretsDe: async () => new Map<string, string>() }));

vi.mock("@/lib/prisma", () => {
  const convient = (l: Ligne, ou: Ligne = {}): boolean =>
    Object.entries(ou).every(([cle, v]) => {
      if (cle === "OR") return (v as Ligne[]).some((o) => convient(l, o));
      if (cle === "NOT") return !convient(l, v as Ligne);
      if (v && typeof v === "object" && !(v instanceof Date)) {
        const f = v as Ligne;
        if ("in" in f) return (f["in"] as unknown[]).includes(l[cle]);
        if ("notIn" in f) return !(f["notIn"] as unknown[]).includes(l[cle]);
        if ("not" in f) return l[cle] !== f["not"];
        const d = l[cle] as Date;
        if (!d) return false;
        return (
          (!f["gte"] || d >= (f["gte"] as Date)) &&
          (!f["lt"] || d < (f["lt"] as Date)) &&
          (!f["lte"] || d <= (f["lte"] as Date))
        );
      }
      return (l[cle] ?? null) === v;
    });
  const table = (lignes: () => Ligne[]) => ({
    findMany: async (a: { where?: Ligne } = {}) => lignes().filter((l) => convient(l, a.where)),
    findFirst: async (a: { where?: Ligne }) => lignes().find((l) => convient(l, a.where)) ?? null,
    findUnique: async (a: { where: Ligne }) => lignes().find((l) => convient(l, a.where)) ?? null,
    updateMany: async (a: { where: Ligne; data: Ligne }) => {
      const touchees = lignes().filter((l) => convient(l, a.where));
      touchees.forEach((l) => Object.assign(l, a.data));
      h.ecritures += touchees.length;
      return { count: touchees.length };
    },
  });
  const prisma: Record<string, unknown> = {
    // Seul appel brut de ce genre : le verrou de la prime (`sousVerrouPrime`).
    $executeRaw: async () => (h.verrous += 1),
    $queryRaw: async () => [],
    $transaction: async (f: (tx: unknown) => unknown) => f(prisma),
    challengePrime: table(() => h.primes),
    challengePrimeVersement: table(() => h.versements),
    challengePalier: table(() => h.paliers),
    apporteurReseau: table(() => h.apporteurs),
    challengeRemiseLot: {
      ...table(() => h.lots),
      create: async (a: { data: Ligne }) => {
        if (h.lots.some((l) => l["primeId"] === a.data["primeId"] && l["statut"] !== "refuse"))
          throw Object.assign(new Error("unique"), { code: "P2002" });
        const l = {
          id: `L${h.lots.length + 1}`,
          statut: "lot_a_commander",
          adresseVideeLe: null,
          choisiLe: new Date(),
          ...a.data,
        };
        h.lots.push(l);
        h.ecritures += 1;
        return l;
      },
    },
    commissionApporteur: {
      ...table(() => h.commissions),
      groupBy: async (a: { where: Ligne }) => {
        const par = new Map<string, Ligne[]>();
        for (const c of h.commissions.filter((l) => convient(l, a.where)))
          par.set(c["apporteurId"] as string, [...(par.get(c["apporteurId"] as string) ?? []), c]);
        return [...par].map(([apporteurId, l]) => ({
          apporteurId,
          _sum: { montantCents: l.reduce((s, c) => s + (c["montantCents"] as number), 0) },
          _count: { _all: l.length },
        }));
      },
    },
  };
  return { prisma };
});

import {
  choisirLot,
  annulerRemiseLot,
  lireLotsDe,
  lotsDuPalier,
  marquerLotCommande,
  marquerLotRemis,
  neutraliserLotsDe,
  partsDuLot,
  refuserLot,
} from "../challenge-recompenses";
import { lignesDas2Apporteurs } from "../commissions";

const A = "apporteur-a";
const B = "apporteur-b";
const NATURE = "APPORTEUR_CHALLENGES_NATURE_ENABLED";
const PALIERS = "APPORTEUR_CHALLENGES_PALIERS_ENABLED";
const REMIS = {
  remisLe: "2027-03-20",
  preuve: "bon signé",
  factureNumero: "F-77",
  factureAuNomDeLApporteur: true,
  coutReelTtcCents: 30_000,
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-03-05T10:00:00Z") });
  process.env[NATURE] = "true";
  process.env[PALIERS] = "true";
  h.ecritures = 0;
  h.lots = [];
  // Le premier versement, tel que `validerPrime` l'écrit : il porte la commission de la prime.
  h.versements = [{ id: "V0", primeId: "P1", commissionId: "K1", statut: "validee" }];
  h.primes = [
    {
      id: "P1",
      apporteurId: A,
      challengeId: "C1",
      statut: "validee",
      commissionId: "K1",
      palierRang: 1,
      versionReglement: 1,
    },
  ];
  h.commissions = [
    { id: "K1", apporteurId: A, statut: "due", montantCents: 30_000, verseeAt: null },
  ];
  h.paliers = [
    {
      challengeId: "C1",
      rang: 1,
      versionReglement: 1,
      typeRecompense: "coffret",
      libelleRecompense: "Coffret d'essai",
      valeurHtCents: 30_000,
      lotsAuChoix: null,
    },
  ];
  h.apporteurs = [
    { id: A, prenom: "A", nom: "Essai", regimeTva: "assujetti" },
    { id: B, prenom: "B", nom: "Essai", regimeTva: null },
  ];
});

afterEach(() => void vi.useRealTimers());

const choisir = (apporteurId = A) =>
  choisirLot({ primeId: "P1", apporteurId, index: 0, adresseLivraison: "1 rue d'Essai" });

const COMMANDE = { fournisseur: "Maison", commandeLe: "2027-03-10", montantTtcCents: 30_000 };

/** Choisi le 05/03, commandé le 10, remise notée le 01/04. */
const commander = async () => {
  await choisir();
  vi.setSystemTime(new Date("2027-04-01T10:00:00Z"));
  return marquerLotCommande("L1", "adm", COMMANDE);
};
/** Ce que fera le circuit de paiement : fournisseur payé et TVA virée, la commission est `versee`. */
const regler = (le = "2027-03-15") =>
  Object.assign(h.commissions[0]!, { statut: "versee", verseeAt: new Date(`${le}T00:00:00Z`) });

const jusquARemis = async () => {
  await commander();
  regler();
  return marquerLotRemis("L1", "adm", REMIS);
};

describe("éteint", () => {
  it.each([NATURE, PALIERS])("sans %s, aucun lot ne peut être choisi", async (cle) => {
    delete process.env[cle];
    expect(await choisir()).toEqual({ ok: false, code: "eteint" });
    expect(h.ecritures).toBe(0);
  });

  it("aucun geste de console n'écrit", async () => {
    delete process.env[NATURE];
    h.lots = [{ id: "L1", primeId: "P1", statut: "lot_a_commander" }];
    await marquerLotCommande("L1", "adm", COMMANDE);
    await marquerLotRemis("L1", "adm", REMIS);
    await refuserLot("L1", "adm", "motif");
    expect(h.ecritures).toBe(0);
  });
});

describe("choix", () => {
  it("enregistre le lot, adresse chiffrée, sans toucher à la commission", async () => {
    expect(await choisir()).toEqual({ ok: true, id: "L1" });
    expect(h.lots[0]).toMatchObject({
      valeurHtCents: 30_000,
      adresseLivraison: "enc:1 rue d'Essai",
    });
    expect(h.commissions[0]).toMatchObject({ statut: "due", montantCents: 30_000 });
  });

  it("la prime d'un autre apporteur répond « inconnu »", async () => {
    expect(await choisir(B)).toEqual({ ok: false, code: "inconnu" });
    expect(h.lots).toEqual([]);
  });

  it.each([
    ["commission déjà virée", () => (h.commissions[0]!["statut"] = "versee"), "commission"],
    ["prime à valider", () => (h.primes[0]!["statut"] = "a_valider"), "prime_non_validee"],
    [
      "complément",
      () => h.versements.push({ id: "V", primeId: "P1", commissionId: null, statut: "a_valider" }),
      "complement",
    ],
    ["valeur différente", () => (h.commissions[0]!["montantCents"] = 31_000), "valeur"],
    ["marche en argent", () => (h.paliers[0]!["typeRecompense"] = "argent"), "lot_inconnu"],
  ])("refuse : %s", async (_nom, casser, code) => {
    casser();
    expect(await choisir()).toEqual({ ok: false, code });
    expect(h.lots).toEqual([]);
  });

  it("un seul lot en cours", async () => {
    await choisir();
    expect(await choisir()).toEqual({ ok: false, code: "deja_choisi" });
  });

  it("R30 bis : liste les lots d'une marche, quel que soit leur type", () => {
    expect(
      lotsDuPalier({
        typeRecompense: "voyage",
        libelleRecompense: "Voyage",
        valeurHtCents: 10,
        lotsAuChoix: [{ libelle: "Objet", valeurHtCents: 10 }],
      }).map((l) => l.libelle),
    ).toEqual(["Voyage", "Objet"]);
    expect(lotsDuPalier({ typeRecompense: "argent" })).toEqual([]);
  });

  it("R31 : aucun virement de la part HT, la TVA seule à un assujetti", () => {
    expect(partsDuLot(30_000, "assujetti")).toEqual({
      fournisseurHtCents: 30_000,
      virementHtCents: 0,
      virementTvaCents: 6_000,
    });
    expect(partsDuLot(30_000, "franchise_293b").virementTvaCents).toBe(0);
  });
});

describe("R32 : statuts", () => {
  it("à commander, commandé, remis avec date, preuve et facture au nom de l'apporteur", async () => {
    expect(await jusquARemis()).toEqual({ ok: true, id: "L1" });
    expect(h.lots[0]).toMatchObject({ statut: "remis", preuveRemise: "enc:bon signé" });
  });

  it.each([
    { preuve: "" },
    { factureNumero: "" },
    { factureAuNomDeLApporteur: false },
    { coutReelTtcCents: 0 },
    { remisLe: "2027-02-31" },
    { remisLe: "2027-04-02" },
    { coutReelTtcCents: 30_001 },
    { coutReelTtcCents: 29_999 },
  ])("remise refusée sans %o", async (manque) => {
    await commander();
    regler();
    expect((await marquerLotRemis("L1", "adm", { ...REMIS, ...manque })).ok).toBe(false);
    expect(h.lots[0]!["statut"]).toBe("commande");
  });

  it.each([
    [{ montantTtcCents: 30_001 }, "valeur"],
    [{ montantTtcCents: 29_999 }, "valeur"],
    [{ commandeLe: "2027-04-02" }, "saisie"],
    [{ commandeLe: "2027-03-04" }, "saisie"],
  ])("commande refusée : %o", async (faux, code) => {
    await choisir();
    vi.setSystemTime(new Date("2027-04-01T10:00:00Z"));
    expect(await marquerLotCommande("L1", "adm", { ...COMMANDE, ...faux })).toEqual({
      ok: false,
      code,
    });
    expect(h.lots[0]!["statut"]).toBe("lot_a_commander");
  });

  it("pas de remise sans commande, pas de commande après un virement", async () => {
    await choisir();
    vi.setSystemTime(new Date("2027-04-01T10:00:00Z"));
    expect(await marquerLotRemis("L1", "adm", REMIS)).toEqual({ ok: false, code: "commission" });
    h.commissions[0]!["statut"] = "versee";
    expect(await marquerLotRemis("L1", "adm", REMIS)).toEqual({ ok: false, code: "statut" });
    expect(await marquerLotCommande("L1", "adm", COMMANDE)).toEqual({
      ok: false,
      code: "commission",
    });
  });

  it("pas de remise tant que la prime n'est pas réglée, ni si elle n'est plus validée", async () => {
    await commander();
    expect(await marquerLotRemis("L1", "adm", REMIS)).toEqual({ ok: false, code: "commission" });
    regler();
    h.primes[0]!["statut"] = "a_reprendre";
    expect(await marquerLotRemis("L1", "adm", REMIS)).toEqual({
      ok: false,
      code: "prime_non_validee",
    });
  });

  it("un lot commandé ne se refuse que commande annulée et remboursée", async () => {
    await commander();
    expect(await refuserLot("L1", "adm", "rupture")).toEqual({
      ok: false,
      code: "commande_a_annuler",
    });
    expect((await refuserLot("L1", "adm", "rupture", true)).ok).toBe(true);
  });

  it("prime déjà réglée : un lot commandé ne se refuse plus, l'apporteur perdrait sa prime", async () => {
    await commander();
    regler();
    expect(await refuserLot("L1", "adm", "rupture", true)).toEqual({
      ok: false,
      code: "commission",
    });
    expect(h.lots[0]!["statut"]).toBe("commande");
  });

  it("une remise notée par erreur redevient « commandé », motif obligatoire, puis se renote", async () => {
    await jusquARemis();
    expect((await annulerRemiseLot("L1", "adm", " ")).ok).toBe(false);
    expect(await annulerRemiseLot("L1", "adm", "mauvaise date")).toMatchObject({
      ok: true,
      avant: { remisLe: "2027-03-20", factureFournisseurNumero: "F-77" },
    });
    expect(h.lots[0]).toMatchObject({ statut: "commande", remisLe: null, preuveRemise: null });
    expect((await marquerLotRemis("L1", "adm", { ...REMIS, remisLe: "2027-03-21" })).ok).toBe(true);
  });

  it("refus : motif obligatoire ; un lot remis ne se refuse plus", async () => {
    await choisir();
    expect((await refuserLot("L1", "adm", " ")).ok).toBe(false);
    expect((await refuserLot("L1", "adm", "rupture")).ok).toBe(true);
    expect((await choisir()).ok).toBe(true);
    h.lots[1]!["statut"] = "remis";
    expect(await refuserLot("L2", "adm", "rupture")).toEqual({ ok: false, code: "statut" });
  });
});

describe("verrou de la prime", () => {
  it("choix, commande, remise, annulation, refus et effacement le prennent chacun une fois", async () => {
    const pris = async (geste: () => Promise<unknown>) => {
      h.verrous = 0;
      await geste();
      return h.verrous;
    };
    expect(await pris(choisir)).toBe(1);
    vi.setSystemTime(new Date("2027-04-01T10:00:00Z"));
    expect(await pris(() => marquerLotCommande("L1", "adm", COMMANDE))).toBe(1);
    regler();
    expect(await pris(() => marquerLotRemis("L1", "adm", REMIS))).toBe(1);
    expect(await pris(() => annulerRemiseLot("L1", "adm", "mauvaise date"))).toBe(1);
    expect(await pris(() => refuserLot("L1", "adm", "rupture", true))).toBe(1);
    expect(await pris(() => neutraliserLotsDe(A))).toBe(1);
  });
});

describe("DAS2 : la commission réglée suffit, aucun calcul propre aux lots", () => {
  it("lot remis l'année suivante : déclaré une fois, à l'année du paiement, TVA comprise", async () => {
    await commander();
    regler("2027-12-28");
    vi.setSystemTime(new Date("2028-01-20T10:00:00Z"));
    expect(await marquerLotRemis("L1", "adm", { ...REMIS, remisLe: "2028-01-15" })).toEqual({
      ok: true,
      id: "L1",
    });
    expect(await lignesDas2Apporteurs(2027)).toEqual([
      expect.objectContaining({ nom: "A Essai", totalCents: 36_000, lignes: 1 }),
    ]);
    expect(await lignesDas2Apporteurs(2028)).toEqual([]);
  });

  it("un lot seulement commandé n'est pas déclaré", async () => {
    await commander();
    expect(await lignesDas2Apporteurs(2027)).toEqual([]);
  });
});

describe("droit d'accès et effacement", () => {
  it("rend ses lots en clair, rien à un autre apporteur", async () => {
    await jusquARemis();
    expect(await lireLotsDe(A)).toEqual([
      expect.objectContaining({ adresseLivraison: "1 rue d'Essai", preuveRemise: "bon signé" }),
    ]);
    expect(await lireLotsDe(B)).toEqual([]);
  });

  it("vide et date l'adresse, garde la pièce remise", async () => {
    await jusquARemis();
    await neutraliserLotsDe(A);
    expect(h.lots[0]).toMatchObject({ statut: "remis", adresseLivraison: null });
    expect(h.lots[0]!["adresseVideeLe"]).toBeInstanceOf(Date);
    expect(h.lots[0]!["factureFournisseurNumero"]).toBe("F-77");
  });

  it("après une demande d'effacement, plus aucun lot ni adresse ne s'enregistre", async () => {
    h.primes[0]!["motif"] = "effacement RGPD";
    expect(await choisir()).toEqual({ ok: false, code: "prime_non_validee" });
    expect(h.lots).toEqual([]);
  });

  it("refuse le lot pas encore commandé, et ne touche pas celui d'un autre", async () => {
    await choisir();
    await neutraliserLotsDe(B);
    expect(h.lots[0]!["statut"]).toBe("lot_a_commander");
    await neutraliserLotsDe(A);
    expect(h.lots[0]).toMatchObject({ statut: "refuse", motif: "effacement RGPD" });
    expect(await lireLotsDe(A)).toEqual([expect.objectContaining({ motif: "effacement RGPD" })]);
  });
});
