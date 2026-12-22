import { describe, expect, it, vi } from "vitest";
import {
  CLE_PLAFONDS_FICHES,
  PLAFONDS_NULS,
  ROLE_COUT_FICHE,
  coutReelUsd,
  debutDuJourParis,
  debutDuMoisFiches,
  jobIdFiche,
  libererCoutFiche,
  lirePlafondsFiches,
  plafondsDepuisValeur,
  reserverCoutFiche,
  solderCoutFiche,
  solderCoupureFiche,
  type DbReservation,
} from "../plafonds";
import { CLES_EQUIPE } from "../../interrupteurs";

interface Ligne {
  id: string;
  costUsd: number;
  role: string;
  jobId: string;
  timestamp: Date;
}

const INTERRUPTEUR_ALLUME = { actif: true, depuis: "2026-12-01T00:00:00.000Z" };

/** Faux accès base : `$transaction` sérialise les transactions, comme le verrou consultatif. */
function fauxDb(valeur: unknown, interrupteur: unknown = INTERRUPTEUR_ALLUME) {
  const lignes: Ligne[] = [];
  let verrou: Promise<unknown> = Promise.resolve();
  let n = 0;
  const tx = {
    $executeRaw: vi.fn(async () => 0),
    siteSetting: {
      findUnique: vi.fn(async ({ where }: { where: { key: string } }) => {
        if (where.key === CLES_EQUIPE.fichesDepartement) {
          return interrupteur === null ? null : { value: interrupteur };
        }
        return where.key === CLE_PLAFONDS_FICHES && valeur !== undefined ? { value: valeur } : null;
      }),
    },
    costLedger: {
      aggregate: vi.fn(
        async ({ where }: { where: { role: string; timestamp: { gte: Date } } }) => ({
          _sum: {
            costUsd: lignes
              .filter((l) => l.role === where.role && l.timestamp >= where.timestamp.gte)
              .reduce((a, l) => a + l.costUsd, 0),
          },
        }),
      ),
      create: vi.fn(async ({ data }: { data: Omit<Ligne, "id"> }) => {
        // Laisse passer d'autres tâches : sans verrou, deux réservations se croiseraient ici.
        await new Promise((r) => setTimeout(r, 1));
        const l = { ...data, id: `l${++n}`, costUsd: Number(data.costUsd) };
        lignes.push(l);
        return { id: l.id };
      }),
      update: vi.fn(async ({ where, data }: { where: { id: string }; data: Partial<Ligne> }) => {
        const l = lignes.find((x) => x.id === where.id)!;
        Object.assign(l, data);
        return l;
      }),
    },
  };
  const db = {
    $transaction: async <T>(fn: (t: typeof tx) => Promise<T>) => {
      const suite = verrou.then(() => fn(tx));
      verrou = suite.catch(() => undefined);
      return suite;
    },
  } as unknown as DbReservation;
  return { db, tx, lignes };
}

const MAINTENANT = new Date("2026-12-21T10:00:00.000Z");
const VALEUR = { jourUsd: 3, moisUsd: 10, parAppelUsd: 2 };

describe("lecture des plafonds", () => {
  it("absent, mal formé, nul ou partiel = plafond 0", () => {
    for (const v of [
      null,
      undefined,
      "x",
      [],
      {},
      { jourUsd: 3 },
      { ...VALEUR, parAppelUsd: 0 },
      { ...VALEUR, moisUsd: -1 },
      { ...VALEUR, jourUsd: "3" },
      { ...VALEUR, jourUsd: Infinity },
    ]) {
      expect(plafondsDepuisValeur(v)).toEqual(PLAFONDS_NULS);
    }
    expect(plafondsDepuisValeur(VALEUR)).toEqual(VALEUR);
  });
  it("panne de base = plafond 0", async () => {
    const db = { siteSetting: { findUnique: vi.fn().mockRejectedValue(new Error("HS")) } };
    expect(await lirePlafondsFiches(db as never)).toEqual(PLAFONDS_NULS);
  });
});

describe("réservation", () => {
  it("interrupteur éteint, absent ou illisible : refus, aucune ligne écrite", async () => {
    for (const etat of [null, { actif: false, depuis: "2026-12-01T00:00:00.000Z" }, "x"]) {
      const { db, lignes } = fauxDb(VALEUR, etat);
      expect(await reserverCoutFiche("01", MAINTENANT, db)).toEqual({
        ok: false,
        motif: "interrupteur_eteint",
      });
      expect(lignes).toHaveLength(0);
    }
  });
  it("lecture de l'interrupteur en échec : refus", async () => {
    const { db, tx, lignes } = fauxDb(VALEUR);
    tx.siteSetting.findUnique.mockRejectedValueOnce(new Error("HS"));
    expect(await reserverCoutFiche("01", MAINTENANT, db)).toMatchObject({
      ok: false,
      motif: "interrupteur_eteint",
    });
    expect(lignes).toHaveLength(0);
  });
  it("plafond absent = refus, aucune ligne écrite", async () => {
    const { db, lignes } = fauxDb(undefined);
    expect(await reserverCoutFiche("01", MAINTENANT, db)).toEqual({
      ok: false,
      motif: "plafond_absent",
    });
    expect(lignes).toHaveLength(0);
  });
  it("écrit une ligne au coût par appel, avec le rôle et le jobId", async () => {
    const { db, lignes } = fauxDb(VALEUR);
    const r = await reserverCoutFiche("2A", MAINTENANT, db);
    expect(r).toMatchObject({ ok: true, reserveUsd: 2 });
    expect(lignes[0]).toMatchObject({
      costUsd: 2,
      role: ROLE_COUT_FICHE,
      jobId: "fiche-departement:2A",
    });
    expect(jobIdFiche("2A")).toBe("fiche-departement:2A");
  });
  it("deux réservations simultanées ne dépassent jamais le plafond du jour", async () => {
    const { db, lignes } = fauxDb(VALEUR); // jour 3, appel 2 : une seule place
    const [a, b] = await Promise.all([
      reserverCoutFiche("01", MAINTENANT, db),
      reserverCoutFiche("02", MAINTENANT, db),
    ]);
    expect([a.ok, b.ok].filter(Boolean)).toHaveLength(1);
    expect([a, b].find((x) => !x.ok)).toEqual({ ok: false, motif: "plafond_jour" });
    expect(lignes.reduce((s, l) => s + l.costUsd, 0)).toBeLessThanOrEqual(3);
  });
  it("plafond du mois", async () => {
    const { db } = fauxDb({ jourUsd: 100, moisUsd: 3, parAppelUsd: 2 });
    expect((await reserverCoutFiche("01", MAINTENANT, db)).ok).toBe(true);
    expect(await reserverCoutFiche("02", MAINTENANT, db)).toEqual({
      ok: false,
      motif: "plafond_mois",
    });
  });
  it("le lendemain, le plafond du jour est remis à zéro mais pas celui du mois", async () => {
    const { db } = fauxDb({ jourUsd: 2, moisUsd: 100, parAppelUsd: 2 });
    expect((await reserverCoutFiche("01", MAINTENANT, db)).ok).toBe(true);
    expect((await reserverCoutFiche("02", MAINTENANT, db)).ok).toBe(false);
    const demain = new Date(MAINTENANT.getTime() + 24 * 3600 * 1000);
    expect((await reserverCoutFiche("02", demain, db)).ok).toBe(true);
  });
});

describe("solde et libération", () => {
  it("solde au coût réel (jetons + recherches payantes)", async () => {
    const { db, tx, lignes } = fauxDb(VALEUR);
    const r = await reserverCoutFiche("01", MAINTENANT, db);
    if (!r.ok) throw new Error("réservation attendue");
    const usage = {
      modele: "claude-sonnet-5-5",
      jetonsEntree: 100_000,
      jetonsSortie: 2_000,
      recherches: 3,
    };
    await solderCoutFiche(r.id, usage, tx as never);
    expect(coutReelUsd(usage)).toBeCloseTo(0.2 + 0.02 + 0.03, 6);
    expect(lignes[0]!.costUsd).toBeCloseTo(0.25, 6);
  });
  it("coupure pendant une reprise : jamais moins que le réservé", async () => {
    const { db, tx, lignes } = fauxDb(VALEUR);
    const r = await reserverCoutFiche("01", MAINTENANT, db);
    if (!r.ok) throw new Error("réservation attendue");
    await solderCoupureFiche(r.id, r.reserveUsd, r.reserveUsd / 4, tx as never);
    expect(lignes[0]!.costUsd).toBe(r.reserveUsd);
    await solderCoupureFiche(r.id, r.reserveUsd, undefined, tx as never);
    expect(lignes[0]!.costUsd).toBe(r.reserveUsd);
  });
  it("coupure pendant une reprise : compte la dépense réelle au moins quand elle dépasse le réservé", async () => {
    const { db, tx, lignes } = fauxDb(VALEUR);
    const r = await reserverCoutFiche("01", MAINTENANT, db);
    if (!r.ok) throw new Error("réservation attendue");
    await solderCoupureFiche(r.id, r.reserveUsd, r.reserveUsd * 1.5, tx as never);
    expect(lignes[0]!.costUsd).toBeCloseTo(r.reserveUsd * 1.5, 9);
  });
  it("libération avant tout appel facturable : coût 0", async () => {
    const { db, tx, lignes } = fauxDb(VALEUR);
    const r = await reserverCoutFiche("01", MAINTENANT, db);
    if (!r.ok) throw new Error("réservation attendue");
    await libererCoutFiche(r.id, tx as never);
    expect(lignes[0]!.costUsd).toBe(0);
  });
  it("une mise à jour en échec ne lève pas : la réservation reste au maximum", async () => {
    const tx = { costLedger: { update: vi.fn().mockRejectedValue(new Error("HS")) } };
    await expect(libererCoutFiche("x", tx as never)).resolves.toBeUndefined();
    await expect(
      solderCoutFiche(
        "x",
        { modele: "claude-sonnet-5-5", jetonsEntree: 1, jetonsSortie: 1, recherches: 0 },
        tx as never,
      ),
    ).resolves.toBeUndefined();
  });
});

describe("jour et mois de Paris", () => {
  it("minuit de Paris, été comme hiver", () => {
    expect(debutDuJourParis(new Date("2026-12-21T10:00:00Z")).toISOString()).toBe(
      "2026-12-20T23:00:00.000Z",
    );
    expect(debutDuJourParis(new Date("2026-07-10T10:00:00Z")).toISOString()).toBe(
      "2026-07-09T22:00:00.000Z",
    );
    expect(debutDuMoisFiches(new Date("2026-12-21T10:00:00Z")).toISOString()).toBe(
      "2026-11-30T23:00:00.000Z",
    );
  });
});
