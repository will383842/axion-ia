// Budget des primes : trois chiffres, marge, enveloppes, alertes. Montants inventés.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  enveloppes: [] as unknown[],
  updateMany: vi.fn(async () => ({ count: 1 })),
  upsert: vi.fn(async () => ({ id: "env-1" })),
  avant: null as null | { montantHtCents: number },
  historique: vi.fn(async () => ({})),
  alerte: vi.fn(async () => true),
  deja: vi.fn(async () => false),
  primes: [] as unknown[],
}));

vi.mock("@/lib/prisma", () => {
  const tx = {
    challengeEnveloppe: { findUnique: async () => h.avant, upsert: h.upsert },
    challengeHistorique: { create: h.historique },
  };
  return {
    prisma: {
      challengeEnveloppe: { findMany: async () => h.enveloppes, updateMany: h.updateMany },
      challengePrime: { findMany: async () => h.primes },
      challengeApporteur: {
        findMany: async () => [{ id: "c1", niveau: null, primeHtCents: 8_000 }],
      },
      challengeRemiseLot: { findMany: async () => [] },
      challengeReglage: {
        findMany: async () => [
          { cle: "alerte_enveloppe_pourcent", valeur: 60, modifieLe: null, modifiePar: null },
        ],
      },
      $transaction: async (f: (t: typeof tx) => unknown) => f(tx),
    },
  };
});
vi.mock("../alerte-interne", () => ({ alerteInterne: h.alerte }));
vi.mock("../commissions", () => ({ dejaEnvoye: h.deja }));

import {
  auDessus,
  calculerChiffres,
  consommationParBloc,
  ecrireEnveloppe,
  etapeEnveloppes,
  palierAlerte,
  part,
  type LigneArgent,
} from "../challenge-budget";

const ligne = (p: Partial<LigneArgent>): LigneArgent => ({
  factureId: "f1",
  activite: "formation",
  palier: null,
  statut: "due",
  parrainage: false,
  factureHtCents: 100_000,
  montantCents: 20_000,
  verseeAt: null,
  creeAt: new Date("2027-03-10T10:00:00Z"),
  ...p,
});
const payee = new Date("2027-03-05T10:00:00Z");

const chiffres = (lignes: LigneArgent[], cout: number | null = 30_000) =>
  calculerChiffres({
    annee: 2027,
    lignes,
    payees: new Map([
      ["f1", payee],
      ["f2", payee],
      ["vieille", new Date("2026-02-01T10:00:00Z")],
    ]),
    natures: new Map([
      ["f1", { journees: 2 }],
      ["f2", { journees: 0 }],
    ]),
    coutJourneeCents: cout,
  });

describe("les trois chiffres", () => {
  const lignes = [
    ligne({}),
    // Deux commissions sur la même vente : l'encaissé ne compte qu'une fois.
    ligne({ parrainage: true, montantCents: 2_000 }),
    ligne({ factureId: "f2", activite: "audit", factureHtCents: 40_000, montantCents: 4_000 }),
    // Année précédente, annulée, reprise avant versement : hors compte.
    ligne({ factureId: "vieille", factureHtCents: 999_999, montantCents: 999 }),
    ligne({ factureId: "f2", statut: "annulee", montantCents: 7_777 }),
    ligne({ factureId: "p0", activite: "prime_challenge", factureHtCents: 0, statut: "reprise" }),
    // Une prime, puis sa reprise partielle après versement.
    ligne({ factureId: "p1", activite: "prime_challenge", factureHtCents: 0, montantCents: 6_000 }),
    ligne({
      factureId: "r1",
      activite: "prime_challenge",
      palier: "reprise-de:x",
      factureHtCents: 0,
      montantCents: -1_000,
    }),
  ];

  it("encaissé, primes, total dû ou versé, ventes complémentaires, marge", () => {
    expect(chiffres(lignes)).toEqual({
      encaisseHtCents: 140_000,
      primesCents: 5_000,
      apporteursCents: 31_000,
      complementairesHtCents: 40_000,
      nbJournees: 2,
      // (100 000 - 22 000 - 5 000) / 2 - 30 000
      margeParJourneeCents: 6_500,
    });
  });

  it("sans coût de production réglé ou sans Journée : pas de marge", () => {
    expect(chiffres(lignes, null).margeParJourneeCents).toBeNull();
    expect(chiffres([]).margeParJourneeCents).toBeNull();
  });

  it("part et seuil : jamais d'alerte sans seuil réglé ni sans encaissement", () => {
    expect(part(5_000, 140_000)).toBe(3.6);
    expect(part(5_000, 0)).toBeNull();
    expect(auDessus(3.6, 3)).toBe(true);
    expect(auDessus(3, 3)).toBe(false);
    expect(auDessus(3.6, null)).toBe(false);
    expect(auDessus(null, 3)).toBe(false);
  });
});

describe("les enveloppes", () => {
  it("par niveau ; un lot passe dans « nature » sans être compté deux fois", () => {
    const c = consommationParBloc(
      [
        { id: "a", niveau: null, montantCents: 8_000 },
        { id: "b", niveau: "cooptation", montantCents: 3_000 },
      ],
      [{ primeId: "a", valeurHtCents: 5_000 }],
    );
    expect(c).toMatchObject({ mensuel: 3_000, nature: 5_000, cooptation: 3_000, reserve: 0 });
  });

  it("paliers d'alerte : seuil réglé puis 100 %", () => {
    const p = (consommeCents: number, seuilPct: number | null) =>
      palierAlerte({ consommeCents, montantCents: 10_000, seuilPct });
    expect(p(5_999, 60)).toBeNull();
    expect(p(6_000, 60)).toBe(60);
    expect(p(10_000, 60)).toBe(100);
    expect(p(9_999, null)).toBeNull();
    expect(palierAlerte({ consommeCents: 0, montantCents: 0, seuilPct: 60 })).toBeNull();
  });
});

describe("écrire une enveloppe", () => {
  const e = { annee: 2027, bloc: "mensuel" as const, auteur: "a1", motif: "essai" };
  beforeEach(() => {
    h.upsert.mockClear();
    h.historique.mockClear();
  });

  it("une enveloppe qui monte remet l'alerte à zéro, et l'historique garde l'avant", async () => {
    h.avant = { montantHtCents: 10_000 };
    await ecrireEnveloppe({ ...e, montantHtCents: 20_000 });
    expect(h.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ update: expect.objectContaining({ alertePct: null }) }),
    );
    expect(h.historique).toHaveBeenCalledTimes(1);
  });

  it("qui baisse ne l'efface pas ; la même valeur n'écrit rien", async () => {
    h.avant = { montantHtCents: 10_000 };
    await ecrireEnveloppe({ ...e, montantHtCents: 5_000 });
    expect(h.upsert.mock.calls[0]).not.toEqual([
      expect.objectContaining({ update: expect.objectContaining({ alertePct: null }) }),
    ]);
    h.upsert.mockClear();
    expect(await ecrireEnveloppe({ ...e, montantHtCents: 10_000 })).toEqual({ change: false });
    expect(h.upsert).not.toHaveBeenCalled();
  });

  it("sans motif : refus", async () => {
    await expect(ecrireEnveloppe({ ...e, motif: "  ", montantHtCents: 1 })).rejects.toThrow();
  });
});

describe("l'étape « enveloppes » du passage", () => {
  const maintenant = new Date("2027-04-02T06:00:00Z");
  const env = (p: object) => ({
    id: "env-1",
    annee: 2027,
    bloc: "mensuel",
    montantHtCents: 10_000,
    alertePct: null,
    ...p,
  });
  beforeEach(() => {
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "true");
    h.alerte.mockClear().mockResolvedValue(true);
    h.updateMany.mockClear();
    h.enveloppes = [env({})];
    h.primes = [{ id: "a", challengeId: "c1", montantHtCents: null, montantCorrigeHtCents: null }];
  });
  afterEach(() => vi.unstubAllEnvs());

  it("au seuil réglé : une alerte, puis la trace", async () => {
    await etapeEnveloppes(maintenant);
    expect(h.alerte).toHaveBeenCalledTimes(1);
    expect(h.updateMany).toHaveBeenCalledWith({
      where: { id: "env-1", alertePct: null },
      data: { alertePct: 60, alerteLe: maintenant },
    });
  });

  it("palier déjà signalé : rien", async () => {
    h.enveloppes = [env({ alertePct: 60 })];
    await etapeEnveloppes(maintenant);
    expect(h.alerte).not.toHaveBeenCalled();
  });

  it("envoi en échec : rien n'est noté", async () => {
    h.alerte.mockResolvedValue(false);
    await etapeEnveloppes(maintenant);
    expect(h.updateMany).not.toHaveBeenCalled();
  });

  it("réglage neuf éteint : rien, même avec les trois anciens allumés", async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "");
    for (const n of ["CONSOLE", "ESPACE", "PRIMES"])
      vi.stubEnv(`APPORTEUR_CHALLENGES_${n}_ENABLED`, "true");
    await etapeEnveloppes(maintenant);
    expect(h.alerte).not.toHaveBeenCalled();
    expect(h.updateMany).not.toHaveBeenCalled();
  });
});

describe("le passage quotidien", () => {
  it("« enveloppes » est la dernière étape, après les constats et l'autofacturation", () => {
    const source = readFileSync(
      join(process.cwd(), "src/features/apporteurs-reseau/passage-quotidien.ts"),
      "utf8",
    );
    const liste = source.split("const etapes: Array")[1]!.split("for (const [nom, etape]")[0]!;
    expect(liste.indexOf('["enveloppes"')).toBeGreaterThan(liste.indexOf('["autofacturation"'));
    expect(liste.indexOf('["enveloppes"')).toBeGreaterThan(liste.indexOf('"demandes-compte'));
    expect(liste.slice(liste.indexOf('["enveloppes"') + 1)).not.toContain('["');
  });
});
