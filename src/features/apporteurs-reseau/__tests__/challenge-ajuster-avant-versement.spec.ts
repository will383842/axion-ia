// Lot 5-B4 (R51, R51 bis) : ajuster avant versement, rien après, fraude seulement ensuite. Montants INVENTÉS.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { A1, CH, challenge, commande, Etat, neuf } from "./challenge-constat-faux";

const h = vi.hoisted(() => ({ e: null as unknown as Etat }));
vi.mock("@/lib/prisma", async () => {
  const f = await import("./challenge-constat-faux");
  h.e = f.neuf();
  return { prisma: f.creerPrisma(h.e) };
});
vi.mock("../paiement-integral", () => ({
  lirePaiementsIntegrauxParFacture: async (ids: string[]) =>
    new Map(ids.map((i) => [i, h.e.paiements.get(i) ?? null])),
}));
vi.mock("../alerte-interne", () => ({
  alerteInterne: async (a: { jobId: string }) => {
    h.e.alertes.push(a.jobId);
    return true;
  },
}));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));
const h2 = vi.hoisted(() => ({ reprises: [] as string[], avis: [] as unknown[] }));
vi.mock("../resiliation", () => ({
  PREFIXE_PALIER_REPRISE: "reprise:",
  enregistrerReprise: async (a: { commissionId: string }) => {
    h2.reprises.push(a.commissionId);
    return { ok: true, repriseId: `r${h2.reprises.length}` };
  },
}));
vi.mock("../avoir-client", () => ({
  prevenirAjustement: async (a: unknown) => void h2.avis.push(a),
  prevenirRetenue: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/auth", () => ({
  auth: async () => ({ user: { id: "admin-1", role: "super_admin" } }),
}));
vi.mock("../annuaire", () => ({
  lireRegistre: async () => ({ ok: true, entreprise: { active: true } }),
  lireEntrepriseParSiren: async () => ({ ok: true, entreprise: { active: true } }),
}));
vi.mock("../siret-apporteur", () => ({ siretDe: async () => null }));
vi.mock("../primes-contrat-en-vigueur", () => ({
  apporteursCouvertsParLesPrimes: async (l: Array<{ id: string }>) => new Set(l.map((a) => a.id)),
}));
vi.mock("../commissions", () => ({
  demanderVigilance: vi.fn(),
  statutApresVigilance: async () => ({ statut: "due", demander: false }),
}));

import {
  confirmerReprisePrime,
  refuserPrime,
  reprendrePrimePourFraude,
  retablirPrime,
  validerPrime,
} from "../actions-primes-console";
import { constaterChallenges } from "../challenge-constat";

const APRES = new Date("2027-01-01T08:00:00Z");
const PRIME = "9c1d0f3a-2b4e-4c8a-8f55-3a7e6d5c4b21";
const TROIS = [
  [1, 2, 11_100],
  [2, 4, 33_300],
  [3, 7, 77_700],
] as const;

const commissions = () => h.e.commissions.filter((c) => c["activite"] === "prime_challenge");
const prime = () => h.e.primes[0]!;
/** La prime du faux porte un identifiant court : la console exige un UUID. */
const constater = async () => {
  await constaterChallenges(APRES);
  if (h.e.primes[0]) h.e.primes[0]["id"] = PRIME;
};
const valider = () => validerPrime(PRIME, true);

beforeEach(() => {
  process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED = "true";
  process.env.APPORTEUR_CHALLENGES_CONSOLE_ENABLED = "true";
  process.env.APPORTEUR_CHALLENGES_PRIMES_ENABLED = "true";
  Object.assign(h.e, neuf(), {
    traces: [],
    versements: [],
    paliers: TROIS.map(([rang, seuil, montant]) => ({
      challengeId: CH,
      versionReglement: 1,
      rang,
      seuilJournees: seuil,
      montantHtCents: montant,
    })),
    challenges: [challenge({ seuil: 2, primeHtCents: 11_100, version: null })],
    apporteurs: [
      {
        id: A1,
        siren: "123456789",
        nom: "Fictif",
        email: "fictif@exemple.test",
        noteInterne: null,
        signatureApporteur: null,
        signeParSocieteAt: new Date("2026-11-01T00:00:00Z"),
        resilieAt: null,
      },
    ],
  });
});
afterEach(() => {
  delete process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED;
});

/** Rembourse en entier la commande d'identifiant `f`. */
const rembourser = (f: string) => {
  const facture = h.e.factures.find((x) => x["id"] === f)!;
  h.e.factures.push({
    id: `${f}-avoir`,
    devisId: null,
    numero: "AV-1",
    statut: "payee",
    avoirDeId: f,
    montantHtCents: -(facture["montantHtCents"] as number),
    emiseAt: APRES,
    paidAt: APRES,
  });
};
const actives = () => commissions().filter((c) => c["statut"] !== "annulee");
const viree = () => commissions().forEach((c) => (c["statut"] = "versee"));
const engage = () => actives().reduce((n, c) => n + (c["montantCents"] as number), 0);
const commander = (journees: number) => commande(h.e, { apporteurId: A1, journees });

beforeEach(() => {
  h2.reprises.length = 0;
  h2.avis.length = 0;
});

/** Deux paliers validés l'un après l'autre : première commission et complément. */
async function deuxVersements() {
  commander(2);
  await constater();
  await valider();
  const seconde = commander(2);
  await constater();
  await valider();
  expect(engage()).toBe(33_300);
  return seconde;
}

describe("avant le versement : la prime suit le compte, sans avoir", () => {
  it("validée d'un coup au deuxième palier puis baisse : la ligne descend", async () => {
    commander(2);
    const seconde = commander(2);
    await constater();
    await valider();
    expect(engage()).toBe(33_300);
    rembourser(seconde);
    await constater();
    await constater();
    expect(engage()).toBe(11_100);
    expect(prime()).toMatchObject({ statut: "validee", palierRang: 1, montantHtCents: 11_100 });
    expect(commissions()).toHaveLength(1);
    expect(h2.avis).toEqual([]);
  });

  it("deux lignes puis baisse : le complément est annulé, et revient si le compte remonte", async () => {
    const seconde = await deuxVersements();
    rembourser(seconde);
    await constater();
    expect(engage()).toBe(11_100);
    expect(actives()).toHaveLength(1);
    commander(2);
    await constater();
    expect(await valider()).toEqual({ ok: true });
    expect(engage()).toBe(33_300);
  });

  it("ligne déjà sur autofacture : suspendue, jamais modifiée", async () => {
    const seconde = await deuxVersements();
    commissions()[1]!["autofactureNumero"] = "AF-1";
    rembourser(seconde);
    await constater();
    expect(commissions()[1]).toMatchObject({ montantCents: 22_200 });
    expect(commissions()[1]!["litigeDepuis"]).toBeInstanceOf(Date);
    expect(h.e.alertes.join()).toContain("bloque");
  });

  it("à valider : la prime descend au palier encore atteint", async () => {
    commander(2);
    const seconde = commander(2);
    await constater();
    rembourser(seconde);
    await constater();
    expect(prime()).toMatchObject({ statut: "a_valider", montantHtCents: 11_100 });
  });

  it("sous le premier palier : à reprendre, les deux lignes suspendues puis annulées", async () => {
    await deuxVersements();
    for (const f of h.e.factures.filter((x) => !x["avoirDeId"])) rembourser(f["id"] as string);
    await constater();
    expect(prime()["statut"]).toBe("a_reprendre");
    expect(commissions().every((c) => c["litigeDepuis"] instanceof Date)).toBe(true);
    expect(await confirmerReprisePrime(PRIME, "remboursé")).toEqual({ ok: true });
    expect(actives()).toEqual([]);
  });
});

describe("après le versement : acquise ; fraude seulement", () => {
  it("remboursement après le virement : rien ne bouge", async () => {
    const seconde = await deuxVersements();
    viree();
    rembourser(seconde);
    await constater();
    expect(engage()).toBe(33_300);
    expect(prime()).toMatchObject({ statut: "validee", montantHtCents: 33_300 });
  });

  it("première virée, complément pas encore : le complément est gelé, puis annulé à la confirmation", async () => {
    await deuxVersements();
    commissions()[0]!["statut"] = "versee";
    for (const f of h.e.factures.filter((x) => !x["avoirDeId"])) rembourser(f["id"] as string);
    await constater();
    expect(prime()["statut"]).toBe("a_reprendre");
    expect(commissions()[1]!["litigeDepuis"]).toBeInstanceOf(Date);
    expect(await confirmerReprisePrime(PRIME, "remboursé")).toEqual({ ok: true });
    expect(engage()).toBe(11_100);
  });

  it("fraude : motif obligatoire, les deux versements repris", async () => {
    await deuxVersements();
    viree();
    expect(await reprendrePrimePourFraude(PRIME, "")).toMatchObject({ ok: false, code: "motif" });
    expect(await reprendrePrimePourFraude(PRIME, "faux client")).toEqual({ ok: true });
    expect(h2.reprises).toHaveLength(2);
    expect(prime()["statut"]).toBe("reprise");
  });
});

describe("rétablir ce qu'un refus a écarté", () => {
  it("prime refusée : de nouveau à valider, puis payée par la validation ; motif exigé", async () => {
    commander(2);
    await constater();
    await refuserPrime(PRIME, "à revoir");
    expect(await retablirPrime(PRIME, "")).toMatchObject({ ok: false, code: "motif" });
    expect(await retablirPrime(PRIME, "vérifié avec le client")).toEqual({ ok: true });
    expect(prime()).toMatchObject({ statut: "a_valider" });
    expect(prime()["motif"]).toContain("(rétablie)");
    expect(commissions()).toEqual([]);
    await constater();
    expect(await valider()).toEqual({ ok: true });
    expect(engage()).toBe(11_100);
    expect(prime()["motif"]).toBe("(rétablie)");
    expect(await retablirPrime(PRIME, "encore")).toMatchObject({ ok: false });
  });

  it("complément refusé par une personne : de nouveau à valider", async () => {
    commander(2);
    await constater();
    await valider();
    commander(2);
    await constater();
    await refuserPrime(PRIME, "à revoir");
    const v = h.e.versements!.find((x) => x["statut"] === "refusee")!;
    v["id"] = "4d0f3a9c-2b4e-4c8a-8f55-3a7e6d5c4b21";
    expect(await retablirPrime(PRIME, "vérifié", v["id"] as string)).toEqual({ ok: true });
    expect(v).toMatchObject({ statut: "a_valider", decideePar: null });
    expect(await valider()).toEqual({ ok: true });
    expect(engage()).toBe(33_300);
  });

  it("après une demande d'effacement : rien ne se rouvre", async () => {
    commander(2);
    await constater();
    Object.assign(prime(), { statut: "refusee", motif: "effacement RGPD" });
    expect(await retablirPrime(PRIME, "vérifié")).toMatchObject({ ok: false });
    expect(prime()["statut"]).toBe("refusee");
  });
});
