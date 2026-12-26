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
  versements: [] as unknown[],
  essais: new Set<string>(),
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
      challengePrimeVersement: { findMany: async () => h.versements },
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
vi.mock("../commissions", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../commissions")>()),
  dejaEnvoye: h.deja,
}));
vi.mock("../dossiers-essai-lecture", () => ({ idsDossiersEssai: async () => h.essais }));

import {
  auDessus,
  calculerChiffres,
  consommationParBloc,
  ecrireEnveloppe,
  etapeEnveloppes,
  lireConsommation,
  palierAlerte,
  part,
  type LigneArgent,
  type Vente,
} from "../challenge-budget";

let n = 0;
const ligne = (p: Partial<LigneArgent>): LigneArgent => ({
  id: `l${(n += 1)}`,
  factureId: "f1",
  activite: "formation",
  palier: null,
  statut: "due",
  parrainage: false,
  montantCents: 20_000,
  creeAt: new Date("2027-03-10T10:00:00Z"),
  ...p,
});
const vente = (p: Partial<Vente>): Vente => ({
  commande: "d1",
  payeLe: new Date("2027-03-05T10:00:00Z"),
  netHtCents: 100_000,
  netJourneesHtCents: 100_000,
  partJournees: 1,
  journees: 2,
  ...p,
});
const VENTES = {
  f1: vente({}),
  f2: vente({
    commande: "d2",
    netHtCents: 40_000,
    netJourneesHtCents: 0,
    partJournees: 0,
    journees: 0,
  }),
  vieille: vente({ commande: "d3", payeLe: new Date("2026-02-01T10:00:00Z") }),
};
const chiffres = (
  lignes: LigneArgent[],
  cout: number | null = 30_000,
  ventes: Record<string, Vente> = VENTES,
) =>
  calculerChiffres({
    annee: 2027,
    lignes,
    ventes: new Map(Object.entries(ventes)),
    coutJourneeCents: cout,
  });
// Les formes EXACTES écrites par `enregistrerReprise`, `completer` et `retenir`.
const reprise = (de: LigneArgent, montantCents: number, p: Partial<LigneArgent> = {}) =>
  ligne({
    factureId: `r-${de.id}`,
    activite: "reprise",
    palier: `reprise-de:${de.id}`,
    statut: "reprise",
    montantCents,
    ...p,
  });
const prime = (montantCents: number, p: Partial<LigneArgent> = {}) =>
  ligne({
    factureId: `p${n}`,
    activite: "prime_challenge",
    palier: "challenge:x",
    montantCents,
    ...p,
  });

describe("les trois chiffres", () => {
  const p1 = prime(6_000, { statut: "versee" });
  const lignes = [
    ligne({}),
    // Deux commissions sur la même vente : l'encaissé ne compte qu'une fois.
    ligne({ parrainage: true, montantCents: 2_000 }),
    ligne({ factureId: "f2", activite: "audit", montantCents: 4_000 }),
    // Année précédente, annulée : hors compte.
    ligne({ factureId: "vieille", montantCents: 999 }),
    ligne({ factureId: "f2", statut: "annulee", montantCents: 7_777 }),
    p1,
    reprise(p1, -1_000),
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
      nbAQualifier: 0,
    });
  });

  it("une reprise compte dès sa création, l'année et la nature de sa ligne d'origine", () => {
    const c = ligne({ statut: "versee" });
    const r = reprise(c, -8_000, { creeAt: new Date("2028-02-01T10:00:00Z") });
    expect(chiffres([c, r])).toMatchObject({
      apporteursCents: 12_000,
      margeParJourneeCents: 14_000,
    });
    // Un complément, puis la reprise de ce complément : deux pas jusqu'à l'origine.
    const plus = ligne({ factureId: "x", palier: `complement-de:${c.id}`, montantCents: 8_000 });
    expect(chiffres([c, r, plus, reprise(plus, -3_000)]).apporteursCents).toBe(17_000);
  });

  it("une prime entièrement reprise ne pèse plus sur rien", () => {
    const p = prime(6_000, { statut: "versee" });
    expect(chiffres([ligne({}), p, reprise(p, -6_000)])).toMatchObject({
      primesCents: 0,
      apporteursCents: 20_000,
      margeParJourneeCents: 10_000,
    });
  });

  it("une commission retenue et l'avoir qui la neutralise s'effacent ensemble", () => {
    const r = ligne({ factureId: "f2", statut: "retenue" });
    expect(
      chiffres([ligne({}), r, reprise(r, -20_000, { activite: "neutralisation" })]).apporteursCents,
    ).toBe(20_000);
  });

  it("une PRIME retenue et son avoir s'effacent ensemble, jamais déduits deux fois", () => {
    const r = prime(6_000, { statut: "retenue" });
    expect(
      chiffres([ligne({}), r, reprise(r, -6_000, { activite: "neutralisation" })]),
    ).toMatchObject({ primesCents: 0, apporteursCents: 20_000, margeParJourneeCents: 10_000 });
  });

  it("vente remboursée, commission gardée (geste commercial) : elle pèse sur la marge", () => {
    expect(
      chiffres([ligne({}), ligne({ factureId: "f3" })], 30_000, {
        f1: vente({}),
        f3: vente({ commande: "d9", netHtCents: 0, netJourneesHtCents: 0, journees: 0 }),
      }),
    ).toMatchObject({ apporteursCents: 40_000, margeParJourneeCents: 0 });
  });

  it("sans date de paiement, deux commissions sur deux années : une seule année", () => {
    const deux = [ligne({}), ligne({ factureId: "f1b", creeAt: new Date("2028-02-01T10:00:00Z") })];
    const v = vente({ payeLe: null });
    expect(chiffres(deux, null, { f1: v, f1b: v }).encaisseHtCents).toBe(0);
  });

  it("facture refaite sous le même devis : une seule vente, une seule fois ses Journées", () => {
    const a = ligne({ statut: "versee" });
    expect(
      chiffres([a, reprise(a, -20_000), ligne({ factureId: "f1b" })], 30_000, {
        f1: vente({}),
        f1b: vente({}),
      }),
    ).toMatchObject({ encaisseHtCents: 100_000, nbJournees: 2, apporteursCents: 20_000 });
  });

  it("commande mixte : le prix et la commission se partagent", () => {
    expect(
      chiffres([ligne({ montantCents: 30_000 })], 30_000, {
        f1: vente({ netHtCents: 150_000, partJournees: 2 / 3, journees: 1 }),
      }),
    ).toMatchObject({ complementairesHtCents: 50_000, margeParJourneeCents: 50_000 });
  });

  it("à cheval sur deux années : l'année de Paris du paiement, sinon celle de la commission", () => {
    const le = (payeLe: Date | null) =>
      chiffres([ligne({})], null, { f1: vente({ payeLe }) }).encaisseHtCents;
    expect(le(new Date("2026-12-31T23:30:00Z"))).toBe(100_000);
    expect(le(new Date("2026-12-31T22:30:00Z"))).toBe(0);
    expect(le(null)).toBe(100_000);
  });

  it("commission de test ignorée ; commission sans montant signalée", () => {
    expect(
      chiffres([prime(100, { palier: "TEST 1 €" }), ligne({ montantCents: null })]),
    ).toMatchObject({ primesCents: 0, apporteursCents: 0, nbAQualifier: 1 });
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

  it("un complément à valider est déjà promis ; un dossier d'essai ne pèse rien", async () => {
    const p = (id: string) => ({ id, apporteurId: id, challengeId: "c1", montantHtCents: 8_000 });
    h.primes = [p("a"), p("essai")];
    h.versements = [{ primeId: "a", montantHtCents: 16_000 }];
    h.essais = new Set(["essai"]);
    expect((await lireConsommation(2027)).mensuel).toBe(24_000);
    h.versements = [];
    h.essais = new Set();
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
      where: { id: "env-1", alertePct: null, montantHtCents: 10_000 },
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
