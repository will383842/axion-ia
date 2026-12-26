// Lot 5-G1 : récompenses en nature, prêtes et éteintes (R30, R30 bis, R31, R32), export DAS2,
// droit d'accès et effacement. Montants et personnes INVENTÉS.
import { beforeEach, describe, expect, it, vi } from "vitest";

type Ligne = Record<string, unknown>;

const h = vi.hoisted(() => ({
  primes: [] as Array<Record<string, unknown>>,
  commissions: [] as Array<Record<string, unknown>>,
  versements: [] as Array<Record<string, unknown>>,
  lots: [] as Array<Record<string, unknown>>,
  paliers: [] as Array<Record<string, unknown>>,
  apporteurs: [] as Array<Record<string, unknown>>,
  ecritures: 0,
}));

vi.mock("@/lib/pii-crypto", () => ({
  encryptPii: (t: string) => `enc:${t}`,
  decryptPii: (t: string | null) => (t ?? "").replace(/^enc:/, ""),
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
  return {
    prisma: {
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
            par.set(c["apporteurId"] as string, [
              ...(par.get(c["apporteurId"] as string) ?? []),
              c,
            ]);
          return [...par].map(([apporteurId, l]) => ({
            apporteurId,
            _sum: { montantCents: l.reduce((s, c) => s + (c["montantCents"] as number), 0) },
            _count: { _all: l.length },
          }));
        },
      },
    },
  };
});

import {
  choisirLot,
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
  coutReelTtcCents: 36_000,
};

beforeEach(() => {
  process.env[NATURE] = "true";
  process.env[PALIERS] = "true";
  h.ecritures = 0;
  h.lots = [];
  h.versements = [];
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

const choisir = (apporteurId = A) =>
  choisirLot({ primeId: "P1", apporteurId, index: 0, adresseLivraison: "1 rue d'Essai" });

const jusquARemis = async () => {
  await choisir();
  await marquerLotCommande("L1", "adm", { fournisseur: "Maison", commandeLe: "2027-03-10" });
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
    await marquerLotCommande("L1", "adm", { fournisseur: "M", commandeLe: "2027-03-10" });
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
    ["complément", () => (h.versements = [{ id: "V", primeId: "P1" }]), "complement"],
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
  ])("remise refusée sans %o", async (manque) => {
    await choisir();
    await marquerLotCommande("L1", "adm", { fournisseur: "Maison", commandeLe: "2027-03-10" });
    expect((await marquerLotRemis("L1", "adm", { ...REMIS, ...manque })).ok).toBe(false);
    expect(h.lots[0]!["statut"]).toBe("commande");
  });

  it("pas de remise sans commande, pas de commande après un virement", async () => {
    await choisir();
    expect(await marquerLotRemis("L1", "adm", REMIS)).toEqual({ ok: false, code: "statut" });
    h.commissions[0]!["statut"] = "versee";
    expect(
      await marquerLotCommande("L1", "adm", { fournisseur: "M", commandeLe: "2027-03-10" }),
    ).toEqual({ ok: false, code: "commission" });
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

describe("DAS2", () => {
  it("sans lot, l'export est inchangé", async () => {
    h.commissions[0] = {
      id: "K1",
      apporteurId: A,
      statut: "versee",
      montantCents: 30_000,
      verseeAt: new Date("2027-04-01T00:00:00Z"),
    };
    const [l] = await lignesDas2Apporteurs(2027);
    expect(l).toMatchObject({ totalCents: 36_000, lignes: 1 });
  });

  it("un lot remis apparaît, une seule fois, même interrupteur éteint", async () => {
    await jusquARemis();
    delete process.env[NATURE];
    const [avant] = await lignesDas2Apporteurs(2027);
    expect(avant).toMatchObject({ nom: "A Essai", totalCents: 36_000, lignes: 1 });
    // La commission marquée versée ensuite (TVA virée) n'est pas déclarée deux fois.
    Object.assign(h.commissions[0]!, { statut: "versee", verseeAt: new Date("2028-01-10") });
    expect((await lignesDas2Apporteurs(2027))[0]).toMatchObject({ totalCents: 36_000, lignes: 1 });
    expect(await lignesDas2Apporteurs(2028)).toEqual([]);
  });

  it("un lot seulement commandé n'est pas déclaré", async () => {
    await choisir();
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

  it("refuse le lot pas encore commandé, et ne touche pas celui d'un autre", async () => {
    await choisir();
    await neutraliserLotsDe(B);
    expect(h.lots[0]!["statut"]).toBe("lot_a_commander");
    await neutraliserLotsDe(A);
    expect(h.lots[0]).toMatchObject({ statut: "refuse", motif: "effacement RGPD" });
  });
});
