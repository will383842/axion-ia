// Lot 5-D5 (R08, R09, R11) : entrants, une vente pour UN seul challenge, amélioration pour tous et
// prime créée à la main. Montants, dates et personnes INVENTÉS.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { A1, A2, challenge, commande, Etat, neuf } from "./challenge-constat-faux";

const h = vi.hoisted(() => ({ e: null as unknown as Etat, role: "super_admin" }));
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
  alerteInterne: async (a: { code: string }) => {
    h.e.alertes.push(a.code);
    return true;
  },
}));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "admin-1", role: h.role } }) }));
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

import { appliquerAmelioration, creerPrimeManuelle, validerPrime } from "../actions-primes-console";
import { verifierAmelioration } from "../challenge-avenant";
import { constaterChallenges } from "../challenge-constat";
import { familleDAttribution, repartirJournees } from "../challenge-regles";

const DEC = "5b0c7e0e-6f0e-4d57-9a64-0d9d6b1f4a10";
const JAN = "6b0c7e0e-6f0e-4d57-9a64-0d9d6b1f4a11";
const FEVRIER = new Date("2027-02-05T08:00:00Z");
const DECEMBRE = [
  [2, 1_000],
  [6, 7_000],
  [10, 20_000],
] as const;
const JANVIER = [
  [2, 1_500],
  [6, 6_000],
  [10, 20_000],
] as const;

const d = (j: string) => new Date(`${j}T00:00:00Z`);
const paliers = (challengeId: string, l: ReadonlyArray<readonly [number, number]>) =>
  l.map(([seuil, montant], i) => ({
    challengeId,
    versionReglement: 1,
    rang: i + 1,
    seuilJournees: seuil,
    montantHtCents: montant,
  }));
const fiche = (id: string, signeLe: string) => ({
  id,
  siren: "123456789",
  nom: "Fictif",
  email: "fictif@exemple.test",
  noteInterne: null,
  signatureApporteur: null,
  signeParSocieteAt: new Date(`${signeLe}T10:00:00Z`),
  resilieAt: null,
});
const vente = (apporteurId: string, jour: string, journees = 1) =>
  commande(h.e, {
    apporteurId,
    journees,
    emiseAt: `${jour}T10:00:00Z`,
    payeLe: `${jour}T12:00:00Z`,
  });
const prime = (challengeId: string, apporteurId = A1) =>
  h.e.primes.find((p) => p["challengeId"] === challengeId && p["apporteurId"] === apporteurId);
const comptees = (p: Record<string, unknown> | undefined) =>
  ((p?.["preuves"] ?? []) as Array<{ factureId: string; journees: number }>).reduce(
    (m, x) => m.set(x.factureId, x.journees),
    new Map<string, number>(),
  );
/** Aucune Journée ne dépasse, toutes primes vivantes confondues, ce que porte sa commande. */
const jamaisDeuxFois = () => {
  const total = new Map<string, number>();
  for (const p of h.e.primes.filter((x) => x["statut"] !== "refusee"))
    for (const [f, n] of comptees(p)) total.set(f, (total.get(f) ?? 0) + n);
  for (const [f, n] of total) {
    const devis = h.e.devis.find(
      (x) => x["id"] === h.e.factures.find((y) => y["id"] === f)!["devisId"],
    );
    expect(n).toBeLessThanOrEqual((devis!["lignes"] as Array<{ quantite: number }>)[0]!.quantite);
  }
};
/** La console exige des UUID : le faux donne des identifiants courts. */
const uuid = (n: number) => `9c1d0f3a-2b4e-4c8a-8f55-3a7e6d5c4b2${n}`;

beforeEach(() => {
  process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED = "true";
  process.env.APPORTEUR_CHALLENGES_CONSOLE_ENABLED = "true";
  process.env.APPORTEUR_CHALLENGES_PRIMES_ENABLED = "true";
  h.role = "super_admin";
  Object.assign(h.e, neuf(), {
    traces: [],
    versements: [],
    origines: [],
    historique: [],
    paliers: [...paliers(DEC, DECEMBRE), ...paliers(JAN, JANVIER)],
    challenges: [
      challenge({
        id: DEC,
        seuil: 2,
        primeHtCents: 1_000,
        entrantsDepuis: d("2026-12-01"),
        entrantsJusquAu: d("2027-01-31"),
      }),
      challenge({
        id: JAN,
        titre: "Challenge de janvier",
        debutLe: d("2027-01-01"),
        finLe: d("2027-01-31"),
        paiementJusquAu: d("2027-03-17"),
        seuil: 2,
        primeHtCents: 1_500,
      }),
    ],
    apporteurs: [fiche(A1, "2026-12-01"), fiche(A2, "2026-10-01")],
  });
});
afterEach(() => {
  delete process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED;
});

describe("la répartition (pur)", () => {
  const candidat = (l: ReadonlyArray<readonly [number, number]>, acquis = 0) => ({
    acquis,
    gain: (n: number) => l.filter(([s]) => n >= s).at(-1)?.[1] ?? 0,
  });

  it("essaie tout et retient le plus favorable ; à égalité, le premier", () => {
    const r = repartirJournees(
      [candidat(DECEMBRE), candidat(JANVIER)],
      [
        { cle: "dec", journees: 5, pour: [0] },
        { cle: "jan", journees: 3, pour: [0, 1] },
      ],
    );
    // 5 + 1 = 6 en décembre (7 000) et 2 en janvier (1 500).
    expect(r.get("jan")).toEqual([1, 2]);
  });

  it("entrants_decembre se dispute les ventes d'un mensuel, pas celles d'un temps fort", () => {
    expect(familleDAttribution("entrants_decembre")).toBe(familleDAttribution(null));
    expect(familleDAttribution("temps_fort")).not.toBe(familleDAttribution(null));
  });
});

describe("R08 et R09 : entrants", () => {
  it("R08 : une vente de janvier sert à décembre OU à janvier, jamais aux deux", async () => {
    for (let i = 0; i < 3; i += 1) vente(A1, "2026-12-10");
    for (let i = 0; i < 4; i += 1) vente(A1, "2027-01-12");
    await constaterChallenges(FEVRIER);
    // 6 en décembre (7 000) plutôt que 3 et 4 (1 000 + 1 500).
    expect(prime(DEC)?.["montantHtCents"]).toBe(7_000);
    jamaisDeuxFois();
    const dec = prime(DEC)?.["montantHtCents"] as number;
    const jan = (prime(JAN)?.["montantHtCents"] as number | undefined) ?? 0;
    expect(dec + jan).toBe(7_000);
    await constaterChallenges(FEVRIER);
    jamaisDeuxFois();
  });

  it("R08 : des Journées d'une même commande se partagent quand c'est plus favorable", async () => {
    vente(A1, "2026-12-10", 5);
    vente(A1, "2027-01-12", 3);
    await constaterChallenges(FEVRIER);
    expect(prime(DEC)?.["montantHtCents"]).toBe(7_000);
    expect(prime(JAN)?.["montantHtCents"]).toBe(1_500);
    jamaisDeuxFois();
  });

  it("R09 : vente du 20 janvier pour l'entrant de décembre, pas celle du 1er février", async () => {
    h.e.challenges = [h.e.challenges[0]!];
    vente(A1, "2027-01-20", 2);
    vente(A1, "2027-02-01", 4);
    await constaterChallenges(FEVRIER);
    expect(prime(DEC)?.["nbJournees"]).toBe(2);
  });

  it("R09 : un apporteur déjà là ne gagne pas de fenêtre ; la vente de janvier est pour janvier", async () => {
    vente(A2, "2027-01-20", 2);
    await constaterChallenges(FEVRIER);
    expect(prime(DEC, A2)).toBeUndefined();
    expect(prime(JAN, A2)?.["montantHtCents"]).toBe(1_500);
  });

  it("une prime validée garde ses Journées : janvier ne les reprend pas, ni au constat ni au clic", async () => {
    h.e.challenges[0]!["id"] = DEC;
    vente(A1, "2027-01-12", 2);
    await constaterChallenges(FEVRIER);
    const gagnante = h.e.primes.find((p) => p["statut"] === "a_valider")!;
    gagnante["id"] = uuid(1);
    expect(await validerPrime(uuid(1), true)).toEqual({ ok: true });
    await constaterChallenges(FEVRIER);
    expect(h.e.primes.filter((p) => p["statut"] !== "refusee")).toHaveLength(1);
    jamaisDeuxFois();
  });

  it("réglage éteint : les bornes d'entrants ne sont pas lues, rien ne change", async () => {
    delete process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED;
    h.e.challenges = [
      challenge({
        id: DEC,
        seuil: 1,
        entrantsDepuis: d("2026-12-01"),
        entrantsJusquAu: d("2027-01-31"),
      }),
    ];
    vente(A1, "2027-01-20", 2);
    expect(await constaterChallenges(FEVRIER)).toBe(0);
  });
});

describe("R09 : amélioration pour tous", () => {
  const SEUL = [[10, 20_000]] as const;
  beforeEach(() => {
    h.e.challenges = [challenge({ id: DEC, version: null, primeHtCents: 20_000 })];
    h.e.paliers = [];
  });
  const demande = {
    paliers: DECEMBRE.map(([seuil, montantHtCents]) => ({ seuil, montantHtCents })),
    complement: "Deux marches s'ajoutent pour tous.",
    entrantsDepuis: "2026-12-01",
    entrantsJusquAu: "2027-01-31",
  };

  it("les apporteurs à 3 et 6 ventes gagnent, sans avenant ; nouvelle version et empreinte", async () => {
    vente(A1, "2026-12-10", 3);
    vente(A2, "2026-12-10", 6);
    expect(await appliquerAmelioration(DEC, demande, "décision écrite")).toEqual({ ok: true });
    const c = h.e.challenges[0]!;
    expect(c["version"]).toBe(2);
    expect(c["seuil"]).toBe(2);
    expect(c["reglementSha256"]).toMatch(/^[0-9a-f]{64}$/);
    await constaterChallenges(FEVRIER);
    expect(prime(DEC, A1)?.["montantHtCents"]).toBe(1_000);
    expect(prime(DEC, A2)?.["montantHtCents"]).toBe(7_000);
  });

  it("refuse toute baisse, tout retrait et une marche déjà versée qui change", () => {
    const avant = {
      paliers: SEUL.map(([seuil, montantHtCents]) => ({ marche: 1, seuil, montantHtCents })),
      reglement: "Règlement de test.",
      finLe: "2026-12-31",
      entrantsDepuis: null,
      entrantsJusquAu: null,
      dureeIndividuelleJours: null,
    };
    const base = { complement: "Ajout." };
    const non = (paliers: Array<{ seuil: number; montantHtCents: number }>, engagee = 0) =>
      verifierAmelioration(avant, { ...base, paliers }, engagee).ok;
    expect(non([{ seuil: 11, montantHtCents: 20_000 }])).toBe(false);
    expect(non([{ seuil: 10, montantHtCents: 19_999 }])).toBe(false);
    expect(non([{ seuil: 10, montantHtCents: 20_000 }])).toBe(false);
    expect(non([{ seuil: 10, montantHtCents: 30_000 }])).toBe(true);
    expect(non([{ seuil: 10, montantHtCents: 30_000 }], 1)).toBe(false);
    expect(
      non(
        [
          { seuil: 10, montantHtCents: 20_000 },
          { seuil: 12, montantHtCents: 30_000 },
        ],
        1,
      ),
    ).toBe(true);
  });

  it("réglage éteint ou rôle insuffisant : refus, rien n'est écrit", async () => {
    h.role = "admin";
    expect((await appliquerAmelioration(DEC, demande, "essai")).ok).toBe(false);
    h.role = "super_admin";
    delete process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED;
    expect((await appliquerAmelioration(DEC, demande, "essai")).ok).toBe(false);
    expect(h.e.challenges[0]!["version"]).toBeNull();
  });
});

describe("R11 : prime créée à la main", () => {
  const numero = (f: string) => String(h.e.factures.find((x) => x["id"] === f)!["numero"]);

  it("sans factures, ou avec une facture inconnue : refusée", async () => {
    vente(A1, "2027-02-10", 2);
    expect((await creerPrimeManuelle(DEC, A1, [], "sur pièces")).ok).toBe(false);
    expect((await creerPrimeManuelle(DEC, A1, ["FA-inconnue"], "sur pièces")).ok).toBe(false);
    expect(h.e.primes).toHaveLength(0);
  });

  it("avec factures : à valider, puis validée ; le constat ne la recalcule pas", async () => {
    // Hors de toute période : seules les pièces font foi.
    const f = vente(A1, "2027-02-10", 2);
    expect(await creerPrimeManuelle(DEC, A1, [numero(f)], "sur pièces")).toEqual({ ok: true });
    const p = prime(DEC)!;
    expect(p["statut"]).toBe("a_valider");
    expect(p["creeePar"]).toBe("admin-1");
    expect(p["montantHtCents"]).toBe(1_000);
    await constaterChallenges(FEVRIER);
    expect(prime(DEC)!["statut"]).toBe("a_valider");
    p["id"] = uuid(2);
    expect(await validerPrime(uuid(2), true)).toEqual({ ok: true });
    await constaterChallenges(FEVRIER);
    expect(prime(DEC)!["statut"]).toBe("validee");
  });

  it("une vente déjà tenue par une prime du même niveau : refusée", async () => {
    const f = vente(A1, "2027-01-12", 2);
    await constaterChallenges(FEVRIER);
    const autre = h.e.primes[0]!["challengeId"] === DEC ? JAN : DEC;
    expect((await creerPrimeManuelle(autre, A1, [numero(f)], "sur pièces")).ok).toBe(false);
    expect(h.e.primes).toHaveLength(1);
  });

  it("réservée au super administrateur", async () => {
    const f = vente(A1, "2027-02-10", 2);
    h.role = "admin";
    expect((await creerPrimeManuelle(DEC, A1, [numero(f)], "sur pièces")).ok).toBe(false);
    expect(h.e.primes).toHaveLength(0);
  });
});
