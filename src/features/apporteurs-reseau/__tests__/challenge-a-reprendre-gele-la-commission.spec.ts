// F3 (plan primes-corrections) : une prime « à reprendre » gèle la commission de la prime. Valeurs fictives.
import { beforeEach, describe, expect, it, vi } from "vitest";

import { A1, commande, neuf, Etat } from "./challenge-constat-faux";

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
    if (h.e.alertes.includes(a.jobId)) return false;
    h.e.alertes.push(a.jobId);
    return true;
  },
}));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));

import { constaterChallenges } from "../challenge-constat";
import { PREFIXE_MOTIF_COMMANDE_NON_SOLDEE } from "../commandes";
import {
  PREFIXE_MOTIF_PRIME_A_REPRENDRE,
  PREFIXE_MOTIF_REPRISE_ABANDONNEE,
} from "../challenge-regles";

const APRES = new Date("2027-01-01T08:00:00Z");
const CP = "cp000000-0000-4000-8000-000000000001";

function avoir(f: string) {
  h.e.factures.push({
    id: "avoir-1",
    devisId: null,
    numero: "AV-1",
    statut: "payee",
    avoirDeId: f,
    montantHtCents: -(h.e.factures[0]!["montantHtCents"] as number),
    emiseAt: new Date("2026-12-28T10:00:00Z"),
    paidAt: new Date("2026-12-28T10:00:00Z"),
  });
}
const sansAvoir = () => {
  h.e.factures = h.e.factures.filter((f) => f["id"] !== "avoir-1");
};

/** Une prime validée dont la commission de prime est `statutCommission`. */
async function primeValidee(statutCommission = "due", extra: Record<string, unknown> = {}) {
  const f = commande(h.e, { apporteurId: A1, journees: 10 });
  await constaterChallenges(APRES);
  h.e.primes[0]!["statut"] = "validee";
  h.e.primes[0]!["commissionId"] = CP;
  h.e.commissions.push({
    id: CP,
    apporteurId: A1,
    factureId: null,
    parrainage: false,
    activite: "prime_challenge",
    statut: statutCommission,
    litigeDepuis: null,
    litigeMotif: null,
    ...extra,
  });
  return f;
}
const laCommission = () => h.e.commissions.find((c) => c["id"] === CP)!;

beforeEach(() => {
  const v = neuf();
  h.e.challenges = v.challenges;
  h.e.commissions = [];
  h.e.factures = [];
  h.e.devis = [];
  h.e.paiements = new Map();
  h.e.primes = [];
  h.e.alertes = [];
  h.e.traces = [];
  h.e.refuserCreation = false;
});

describe("F3 — geler l'argent d'une prime à reprendre", () => {
  it("1. suspend la commission due, avec le préfixe", async () => {
    const f = await primeValidee("due");
    avoir(f);
    await constaterChallenges(APRES);
    expect(h.e.primes[0]!["statut"]).toBe("a_reprendre");
    const c = laCommission();
    expect(c["litigeDepuis"]).toBeInstanceOf(Date);
    expect(String(c["litigeMotif"]).startsWith(PREFIXE_MOTIF_PRIME_A_REPRENDRE)).toBe(true);
    expect(h.e.commissions).toHaveLength(2);
  });

  it("2. n'écrase pas une contestation saisie à la main", async () => {
    const depuis = new Date("2026-12-30T00:00:00Z");
    const f = await primeValidee("due", { litigeDepuis: depuis, litigeMotif: "client conteste" });
    avoir(f);
    await constaterChallenges(APRES);
    expect(h.e.primes[0]!["statut"]).toBe("a_reprendre");
    expect(laCommission()["litigeMotif"]).toBe("client conteste");
    expect(laCommission()["litigeDepuis"]).toBe(depuis);
  });

  it("3. commission versée : rien n'est suspendu, la prime passe à reprendre", async () => {
    const f = await primeValidee("versee");
    avoir(f);
    await constaterChallenges(APRES);
    expect(h.e.primes[0]!["statut"]).toBe("a_reprendre");
    expect(laCommission()["litigeDepuis"]).toBeNull();
  });

  it("4. le compte remonte : prime validée, suspension automatique levée et tracée", async () => {
    const f = await primeValidee("due");
    avoir(f);
    await constaterChallenges(APRES);
    sansAvoir();
    await constaterChallenges(APRES);
    expect(h.e.primes[0]!["statut"]).toBe("validee");
    expect(laCommission()["litigeDepuis"]).toBeNull();
    expect(laCommission()["litigeMotif"]).toBeNull();
    expect(h.e.traces!.some((t) => t["targetId"] === CP)).toBe(true);
  });

  it("4 bis. une suspension saisie à la main n'est jamais levée", async () => {
    const f = await primeValidee("due");
    avoir(f);
    await constaterChallenges(APRES);
    laCommission()["litigeMotif"] = "client conteste";
    sansAvoir();
    await constaterChallenges(APRES);
    expect(h.e.primes[0]!["statut"]).toBe("validee");
    expect(laCommission()["litigeMotif"]).toBe("client conteste");
    expect(laCommission()["litigeDepuis"]).toBeInstanceOf(Date);
  });

  it("4 ter. ne lève pas la suspension d'une autre règle (commande non soldée)", async () => {
    const f = await primeValidee("due");
    avoir(f);
    await constaterChallenges(APRES);
    laCommission()["litigeMotif"] = `${PREFIXE_MOTIF_COMMANDE_NON_SOLDEE} attente`;
    sansAvoir();
    await constaterChallenges(APRES);
    expect(laCommission()["litigeMotif"]).toBe(`${PREFIXE_MOTIF_COMMANDE_NON_SOLDEE} attente`);
  });

  it("5. une prime « reprise abandonnée » n'est plus repassée à reprendre", async () => {
    const f = await primeValidee("due");
    h.e.primes[0]!["motif"] = `${PREFIXE_MOTIF_REPRISE_ABANDONNEE} décision du dirigeant`;
    avoir(f);
    await constaterChallenges(APRES);
    expect(h.e.primes[0]!["statut"]).toBe("validee");
    expect(laCommission()["litigeDepuis"]).toBeNull();
  });

  it("7. aucune ligne supprimée", async () => {
    const f = await primeValidee("due");
    avoir(f);
    await constaterChallenges(APRES);
    sansAvoir();
    await constaterChallenges(APRES);
    expect(h.e.primes).toHaveLength(1);
    expect(h.e.commissions).toHaveLength(2);
  });
});

describe("l'alerte « à reprendre » repart à chaque nouvelle chute, jamais sans changement", () => {
  const alertes = () => h.e.alertes.filter((a) => a.startsWith("challenge-prime-a-reprendre-"));
  const passage = (jour: string) => constaterChallenges(new Date(`${jour}T08:00:00Z`));

  it("sous le seuil, remontée, de nouveau sous le seuil : deux alertes", async () => {
    const f = await primeValidee("due");
    avoir(f);
    await passage("2027-01-01");
    await passage("2027-01-02");
    expect(alertes()).toHaveLength(1);
    sansAvoir();
    await passage("2027-01-03");
    expect(h.e.primes[0]!["statut"]).toBe("validee");
    expect(alertes()).toHaveLength(1);
    avoir(f);
    await passage("2027-01-04");
    await passage("2027-01-05");
    expect(h.e.primes[0]!["statut"]).toBe("a_reprendre");
    expect(alertes()).toHaveLength(2);
  });
});
