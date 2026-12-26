// CH-23 : une prime dont le virement est fait ne change plus d'état (constat) ; et les mineurs du lot E.
// Données FICTIVES.
import { beforeEach, describe, expect, it, vi } from "vitest";

import { A1, commande, Etat, neuf } from "./challenge-constat-faux";

const h = vi.hoisted(() => ({ e: null as unknown as Etat, messages: [] as string[] }));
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
  alerteInterne: async (a: { jobId: string; message: string }) => {
    h.e.alertes.push(a.jobId);
    h.messages.push(a.message);
    return true;
  },
}));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));

import { constaterChallenges, constaterChallengesAvecEtat } from "../challenge-constat";
import { PREFIXE_MOTIF_PRIME_A_REPRENDRE } from "../challenge-regles";

const APRES = new Date("2027-01-01T08:00:00Z");
const CP = "cp000000-0000-4000-8000-000000000001";

beforeEach(() => {
  Object.assign(h.e, neuf(), { traces: [] });
  h.messages = [];
});

/** Une prime validée, sa commission dans l'état voulu, puis (au besoin) tout est remboursé. */
async function primeValidee(statutCommission: string, rembourser = true) {
  const f = commande(h.e, { apporteurId: A1, journees: 10 });
  await constaterChallenges(APRES);
  Object.assign(h.e.primes[0]!, { statut: "validee", commissionId: CP });
  h.e.commissions.push({
    id: CP,
    apporteurId: A1,
    factureId: null,
    parrainage: false,
    activite: "prime_challenge",
    statut: statutCommission,
    litigeDepuis: null,
    litigeMotif: null,
  });
  if (rembourser)
    h.e.factures.push({
      id: `avoir-${f}`,
      devisId: null,
      numero: "AV-9",
      statut: "payee",
      avoirDeId: f,
      montantHtCents: -1_500_000,
      emiseAt: APRES,
      paidAt: APRES,
    });
  h.e.alertes = [];
  h.messages = [];
}
const commission = () => h.e.commissions.find((c) => c["id"] === CP)!;

describe("prime versée acquise", () => {
  it("remboursement après le virement : la prime reste validée, rien n'alerte", async () => {
    await primeValidee("versee");
    await constaterChallenges(APRES);
    expect(h.e.primes[0]!["statut"]).toBe("validee");
    expect(h.e.alertes).toEqual([]);
  });
  it("avant le virement : à reprendre, commission gelée, et l'alerte le dit", async () => {
    await primeValidee("due");
    await constaterChallenges(APRES);
    expect(h.e.primes[0]!["statut"]).toBe("a_reprendre");
    expect(commission()["litigeDepuis"]).toBeInstanceOf(Date);
    expect(h.messages[0]).toContain("est gelée");
  });
});

describe("mineurs du lot E", () => {
  it("B : commission impossible à geler : l'alerte ne la dit pas gelée", async () => {
    await primeValidee("annulee");
    await constaterChallenges(APRES);
    expect(h.messages[0]).toContain("PAS gelée");
  });
  it("C : prime validée et due, gel automatique resté : il est levé", async () => {
    await primeValidee("due", false);
    Object.assign(commission(), {
      litigeDepuis: APRES,
      litigeMotif: `${PREFIXE_MOTIF_PRIME_A_REPRENDRE} ancien`,
    });
    await constaterChallenges(APRES);
    expect(commission()["litigeDepuis"]).toBeNull();
  });
  it("C : une suspension saisie à la main n'est pas levée", async () => {
    await primeValidee("due", false);
    Object.assign(commission(), { litigeDepuis: APRES, litigeMotif: "contestation du client" });
    await constaterChallenges(APRES);
    expect(commission()["litigeDepuis"]).toBe(APRES);
  });
  it("A : gardée entre la lecture et l'écriture : ni gel, ni changement d'état", async () => {
    await primeValidee("due");
    const { prisma } = await import("@/lib/prisma");
    const faux = prisma.challengePrime as unknown as {
      findMany: (a: unknown) => Promise<Array<Record<string, unknown>>>;
    };
    const lire = faux.findMany;
    faux.findMany = async (a) => {
      const lues = (await lire(a)).map((p) => ({ ...p }));
      h.e.primes[0]!["motif"] = "[reprise abandonnée] décidé";
      return lues;
    };
    await constaterChallenges(APRES);
    faux.findMany = lire;
    expect(h.e.primes[0]!["statut"]).toBe("validee");
    expect(commission()["litigeDepuis"]).toBeNull();
  });
});

describe("gestes croisés", () => {
  it("virement confirmé entre la lecture et le gel : la prime acquise ne change pas", async () => {
    await primeValidee("due");
    const { prisma } = await import("@/lib/prisma");
    const faux = prisma.commissionApporteur as unknown as {
      findUnique: (a: { where: { id: string } }) => Promise<Record<string, unknown> | null>;
    };
    const lire = faux.findUnique;
    let premiere = true;
    faux.findUnique = async (a) => {
      const lue = await lire(a);
      if (premiere) commission()["statut"] = "versee";
      premiere = false;
      return lue;
    };
    await constaterChallenges(APRES);
    faux.findUnique = lire;
    expect(h.e.primes[0]!["statut"]).toBe("validee");
    expect(h.e.alertes).toEqual([]);
  });

  it("compte remonté : le gel est levé et le statut écrit SOUS le verrou", async () => {
    await primeValidee("due", false);
    h.e.primes[0]!["statut"] = "a_reprendre";
    Object.assign(commission(), {
      litigeDepuis: APRES,
      litigeMotif: `${PREFIXE_MOTIF_PRIME_A_REPRENDRE} attente`,
    });
    const { prisma } = await import("@/lib/prisma");
    const faux = prisma as unknown as {
      $transaction: (cb: (tx: unknown) => Promise<unknown>) => Promise<unknown>;
    };
    const vraie = faux.$transaction;
    const aLaSortie: unknown[] = [];
    faux.$transaction = (cb) =>
      vraie(async (tx) => {
        const r = await cb(tx);
        aLaSortie.push(h.e.primes[0]!["statut"], commission()["litigeDepuis"]);
        return r;
      });
    await constaterChallenges(APRES);
    faux.$transaction = vraie;
    expect(aLaSortie).toEqual(["validee", null]);
  });

  it("la prime vient d'être créée par un autre passage : ni alerte, ni constat interrompu", async () => {
    commande(h.e, { apporteurId: A1, journees: 10 });
    const { prisma } = await import("@/lib/prisma");
    const faux = prisma.challengePrime as unknown as {
      create: (a: { data: Record<string, unknown> }) => Promise<unknown>;
    };
    const creer = faux.create;
    faux.create = async (a) => {
      await creer(a);
      throw Object.assign(new Error("une prime par période"), { code: "P2010" });
    };
    const r = await constaterChallengesAvecEtat(APRES);
    faux.create = creer;
    expect(r).toEqual({ creees: 0, interrompu: null });
    expect(h.e.primes).toHaveLength(1);
    expect(h.e.alertes).toEqual([]);
  });
});
