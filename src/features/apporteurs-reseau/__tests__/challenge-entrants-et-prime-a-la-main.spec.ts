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
  voiesDesPrimes: async (l: Array<{ id: string }>) => new Map(l.map((x) => [x.id, "autofacture"])),
  apporteursCouvertsParLesPrimes: async (l: Array<{ id: string }>) => new Set(l.map((a) => a.id)),
}));
vi.mock("../commissions", () => ({
  demanderVigilance: vi.fn(),
  statutApresVigilance: async () => ({ statut: "due", demander: false }),
}));

import {
  appliquerAmelioration,
  confirmerReprisePrime,
  creerPrimeManuelle,
  refuserPrime,
  retablirPrime,
  validerPrime,
} from "../actions-primes-console";
import { verifierAmelioration } from "../challenge-avenant";
import { constaterChallenges, constaterChallengesAvecEtat } from "../challenge-constat";
import { empreinteChallenge, familleDAttribution, repartirJournees } from "../challenge-regles";

const DEC = "5b0c7e0e-6f0e-4d57-9a64-0d9d6b1f4a10";
const JAN = "6b0c7e0e-6f0e-4d57-9a64-0d9d6b1f4a11";
const FEVRIER = new Date("2027-02-05T08:00:00Z");
const DECEMBRE = [
  [2, 1_111],
  [6, 5_555],
  [10, 9_999],
] as const;
const JANVIER = [
  [2, 2_222],
  [6, 3_333],
  [10, 9_999],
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
/** L'empreinte posée à la publication, niveaux compris. À rappeler si un essai change la règle. */
const figer = () => {
  const jour = (v: unknown) => (v as Date).toISOString().slice(0, 10);
  for (const c of h.e.challenges)
    c["reglementSha256"] = empreinteChallenge(
      {
        ...c,
        debutLe: jour(c["debutLe"]),
        finLe: jour(c["finLe"]),
        paiementJusquAu: jour(c["paiementJusquAu"]),
      } as never,
      (h.e.paliers as ReturnType<typeof paliers>)
        .filter((p) => p.challengeId === c["id"])
        .map((p) => ({ marche: p.rang, seuil: p.seuilJournees, montantHtCents: p.montantHtCents })),
    );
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
        primeHtCents: 1_111,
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
        primeHtCents: 2_222,
      }),
    ],
    apporteurs: [fiche(A1, "2026-12-01"), fiche(A2, "2026-10-01")],
  });
  figer();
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
    // 5 + 1 = 6 en décembre et 2 en janvier.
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
    // 6 en décembre plutôt que 3 en décembre et 4 en janvier.
    expect(prime(DEC)?.["montantHtCents"]).toBe(5_555);
    jamaisDeuxFois();
    const dec = prime(DEC)?.["montantHtCents"] as number;
    const jan = (prime(JAN)?.["montantHtCents"] as number | undefined) ?? 0;
    expect(dec + jan).toBe(5_555);
    await constaterChallenges(FEVRIER);
    jamaisDeuxFois();
  });

  it("R08 : des Journées d'une même commande se partagent quand c'est plus favorable", async () => {
    vente(A1, "2026-12-10", 5);
    vente(A1, "2027-01-12", 3);
    await constaterChallenges(FEVRIER);
    expect(prime(DEC)?.["montantHtCents"]).toBe(5_555);
    expect(prime(JAN)?.["montantHtCents"]).toBe(2_222);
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
    expect(prime(JAN, A2)?.["montantHtCents"]).toBe(2_222);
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
  const SEUL = [[10, 9_999]] as const;
  beforeEach(() => {
    h.e.challenges = [challenge({ id: DEC, version: null, primeHtCents: 9_999 })];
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
    expect(prime(DEC, A1)?.["montantHtCents"]).toBe(1_111);
    expect(prime(DEC, A2)?.["montantHtCents"]).toBe(5_555);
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
    expect(non([{ seuil: 11, montantHtCents: 9_999 }])).toBe(false);
    expect(non([{ seuil: 10, montantHtCents: 9_998 }])).toBe(false);
    expect(non([{ seuil: 10, montantHtCents: 9_999 }])).toBe(false);
    expect(non([{ seuil: 10, montantHtCents: 11_111 }])).toBe(true);
    expect(non([{ seuil: 10, montantHtCents: 11_111 }], 1)).toBe(false);
    expect(
      non(
        [
          { seuil: 10, montantHtCents: 9_999 },
          { seuil: 12, montantHtCents: 11_111 },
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

describe("prime à la main validée, puis une marche ajoutée", () => {
  it("le constat ne crée aucun complément : elle se règle à la main", async () => {
    const f = vente(A1, "2027-02-10", 9);
    const numero = String(h.e.factures.find((x) => x["id"] === f)!["numero"]);
    expect(await creerPrimeManuelle(DEC, A1, [numero], "pièces")).toEqual({ ok: true });
    prime(DEC)!["id"] = uuid(1);
    expect(await validerPrime(uuid(1), true)).toEqual({ ok: true });
    const avant = h.e.versements!.length;
    const marches = [...DECEMBRE.slice(0, 2), [8, 7_777], DECEMBRE[2]] as const;
    expect(
      await appliquerAmelioration(
        DEC,
        {
          paliers: marches.map(([seuil, montantHtCents]) => ({ seuil, montantHtCents })),
          complement: "Une marche s'ajoute pour tous.",
        },
        "décision écrite",
      ),
    ).toEqual({ ok: true });
    await constaterChallenges(FEVRIER);
    expect(h.e.versements).toHaveLength(avant);
  });
});

describe("niveaux changés hors publication (contrôle d'empreinte)", () => {
  it("ni prime à la main, ni amélioration : rien n'est écrit", async () => {
    const f = vente(A1, "2027-02-10", 2);
    const numero = String(h.e.factures.find((x) => x["id"] === f)!["numero"]);
    (h.e.paliers as ReturnType<typeof paliers>)[2]!.montantHtCents = 12_000;
    expect(await creerPrimeManuelle(DEC, A1, [numero], "pièces")).toMatchObject({
      code: "niveaux_modifies",
    });
    expect(
      await appliquerAmelioration(
        DEC,
        { paliers: [{ seuil: 12, montantHtCents: 11_111 }], complement: "Ajout." },
        "décision écrite",
      ),
    ).toMatchObject({ code: "niveaux_modifies" });
    expect(h.e.primes).toHaveLength(0);
    expect(h.e.challenges[0]!["version"]).toBeUndefined();
  });
});

describe("la répartition ne perd aucune vente due (5245-4)", () => {
  it("niveaux de décembre changés hors publication : janvier garde ses ventes", async () => {
    for (let i = 0; i < 10; i += 1) vente(A1, "2027-01-12");
    await constaterChallenges(FEVRIER);
    h.e.primes = [];
    (h.e.paliers as ReturnType<typeof paliers>).find(
      (p) => p.challengeId === DEC && p.rang === 3,
    )!.montantHtCents = 99_999_900;
    await constaterChallenges(FEVRIER);
    expect(prime(DEC)).toBeUndefined();
    expect(prime(JAN)?.["nbJournees"]).toBe(10);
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
    expect(p["montantHtCents"]).toBe(1_111);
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

describe("ventes remboursées et prime à la main : l'argent suit", () => {
  const numero = (f: string) => String(h.e.factures.find((x) => x["id"] === f)!["numero"]);
  const annulerVente = (f: string) => {
    h.e.commissions.find((c) => c["factureId"] === f)!["statut"] = "annulee";
  };
  const validerLaPrime = async (challengeId: string, n: number) => {
    prime(challengeId)!["id"] = uuid(n);
    expect(await validerPrime(uuid(n), true)).toEqual({ ok: true });
  };

  it("une Journée remboursée ne compte plus comme acquise : la vente suivante la remplace", async () => {
    const l = [1, 2, 3, 4, 5, 6].map(() => vente(A1, "2026-12-10"));
    await constaterChallenges(FEVRIER);
    await validerLaPrime(DEC, 3);
    annulerVente(l[0]!);
    vente(A1, "2027-01-10");
    vente(A1, "2027-01-11");
    await constaterChallenges(FEVRIER);
    // 6 en décembre (5 555) plutôt que 5 en décembre et 2 en janvier (1 111 + 2 222).
    expect(prime(DEC)?.["montantHtCents"]).toBe(5_555);
    expect(prime(JAN)).toBeUndefined();
    // La vente de remplacement est écrite sur la prime validée : janvier ne peut plus la prendre au clic.
    expect([...comptees(prime(DEC)).values()].reduce((a, b) => a + b, 0)).toBeGreaterThanOrEqual(6);
    expect(comptees(prime(DEC)).has(l[0]!)).toBe(false);
    jamaisDeuxFois();
  });

  it("ventes changées entre la lecture et l'écriture : rien n'est écrit", async () => {
    const l = [1, 2, 3, 4, 5, 6].map(() => vente(A1, "2026-12-10"));
    await constaterChallenges(FEVRIER);
    await validerLaPrime(DEC, 6);
    annulerVente(l[0]!);
    vente(A1, "2027-01-10");
    vente(A1, "2027-01-11");
    const { prisma } = await import("@/lib/prisma");
    const transaction = prisma.$transaction;
    let change: unknown[] | null = null;
    // Un autre geste change la prime juste avant la relecture sous le verrou des ventes.
    const espion = vi.spyOn(prisma, "$transaction").mockImplementation(((cb: never) => {
      const i = h.e.primes.findIndex((p) => p["challengeId"] === DEC);
      const lire = prisma.challengePrime.findMany;
      const relecture = vi.spyOn(prisma.challengePrime, "findMany").mockImplementation((async (
        a: Parameters<typeof lire>[0],
      ) => {
        if (a?.where?.apporteurId === A1 && a.where.statut === "validee" && !change) {
          change = (h.e.primes[i]!["preuves"] as unknown[]).slice(1);
          h.e.primes[i] = { ...h.e.primes[i]!, preuves: change };
        }
        relecture.mockRestore();
        return lire(a);
      }) as never);
      return transaction(cb);
    }) as never);
    await constaterChallenges(FEVRIER);
    espion.mockRestore();
    expect(change).not.toBeNull();
    expect(prime(DEC)?.["preuves"]).toEqual(change);
  });

  it("une prime validée rend le surplus dont son niveau n'a plus besoin", async () => {
    vente(A1, "2026-12-10", 5);
    vente(A1, "2027-01-10");
    await constaterChallenges(FEVRIER);
    await validerLaPrime(DEC, 7);
    // Une Journée de décembre de plus : celle de janvier sert avec la suivante au challenge de janvier.
    vente(A1, "2026-12-12");
    vente(A1, "2027-01-11");
    await constaterChallenges(FEVRIER);
    expect(prime(DEC)?.["montantHtCents"]).toBe(5_555);
    expect(prime(JAN)?.["montantHtCents"]).toBe(2_222);
    jamaisDeuxFois();
  });

  it("un niveau déjà validé n'est jamais défait par une répartition plus favorable", async () => {
    vente(A1, "2027-01-10", 2);
    await constaterChallenges(FEVRIER);
    await validerLaPrime(JAN, 8);
    vente(A1, "2026-12-10", 5);
    await constaterChallenges(FEVRIER);
    expect(prime(JAN)?.["statut"]).toBe("validee");
    expect(prime(DEC)?.["montantHtCents"]).toBe(1_111);
    jamaisDeuxFois();
  });

  it("le constat ne réécrit jamais une prime à la main encore à valider", async () => {
    h.e.challenges = [challenge({ id: DEC, seuil: 2, primeHtCents: 1_111 })];
    figer();
    const f = vente(A1, "2027-02-10", 2);
    await creerPrimeManuelle(DEC, A1, [numero(f)], "sur pièces");
    vente(A1, "2026-12-10", 6);
    await constaterChallenges(FEVRIER);
    expect(prime(DEC)).toMatchObject({ nbJournees: 2, montantHtCents: 1_111 });
  });

  it("une vente prise par une autre prime entre le recompte et l'écriture : rien n'est versé", async () => {
    const f = vente(A1, "2027-01-12", 2);
    await constaterChallenges(FEVRIER);
    prime(JAN)!["id"] = uuid(9);
    const { prisma } = await import("@/lib/prisma");
    const transaction = prisma.$transaction;
    const espion = vi.spyOn(prisma, "$transaction").mockImplementationOnce(((cb: never) => {
      h.e.primes.push({
        id: "autre",
        challengeId: DEC,
        apporteurId: A1,
        statut: "validee",
        preuves: [{ factureId: f, journees: 2 }],
      });
      return transaction(cb);
    }) as never);
    expect(await validerPrime(uuid(9), true)).toMatchObject({ code: "technique" });
    espion.mockRestore();
    expect(h.e.commissions.some((c) => c["activite"] === "prime_challenge")).toBe(false);
  });

  it("relancer UN challenge ne prend pas les ventes d'un autre", async () => {
    vente(A1, "2027-01-12", 2);
    await constaterChallenges(FEVRIER);
    expect(prime(JAN)?.["statut"]).toBe("a_valider");
    await constaterChallengesAvecEtat(FEVRIER, { challengeId: DEC });
    expect(prime(DEC)).toBeUndefined();
    await validerLaPrime(JAN, 4);
  });

  it("créée à la main puis remboursée avant le virement : à reprendre, somme gelée", async () => {
    const f = vente(A1, "2027-02-10", 2);
    await creerPrimeManuelle(DEC, A1, [numero(f)], "sur pièces");
    await validerLaPrime(DEC, 5);
    annulerVente(f);
    await constaterChallenges(FEVRIER);
    expect(prime(DEC)?.["statut"]).toBe("a_reprendre");
    expect(h.e.commissions.find((c) => c["activite"] === "prime_challenge")!["litigeDepuis"]).toBe(
      FEVRIER,
    );
  });

  it("à la main : jamais pour moins que ce que la période donne déjà", async () => {
    const f = vente(A1, "2026-12-10", 2);
    vente(A1, "2026-12-11", 8);
    expect(await creerPrimeManuelle(DEC, A1, [numero(f)], "sur pièces")).toMatchObject({
      code: "pieces_manquantes",
    });
  });

  it("à la main : réglage éteint, motif vide ou dossier d'essai, rien n'est écrit", async () => {
    const f = vente(A1, "2027-02-10", 2);
    expect(await creerPrimeManuelle(DEC, A1, [numero(f)], " ")).toMatchObject({ code: "motif" });
    h.e.apporteurs![0]!["noteInterne"] = "ESSAI recette fictive";
    expect((await creerPrimeManuelle(DEC, A1, [numero(f)], "pièces")).ok).toBe(false);
    h.e.apporteurs![0]!["noteInterne"] = null;
    delete process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED;
    expect(await creerPrimeManuelle(DEC, A1, [numero(f)], "pièces")).toMatchObject({
      code: "eteint",
    });
    expect(h.e.primes).toHaveLength(0);
  });

  it("signé le dernier jour, heure de Paris : entrant ; une minute plus tard : non", async () => {
    h.e.challenges = [h.e.challenges[0]!];
    h.e.apporteurs![0]!["signeParSocieteAt"] = new Date("2026-12-31T22:59:00Z");
    h.e.apporteurs![1]!["signeParSocieteAt"] = new Date("2026-12-31T23:00:00Z");
    vente(A1, "2027-01-31", 2);
    vente(A2, "2027-01-31", 2);
    await constaterChallenges(FEVRIER);
    expect(prime(DEC)?.["nbJournees"]).toBe(2);
    expect(prime(DEC, A2)).toBeUndefined();
  });

  it("réglage éteint après coup : la fenêtre écrite sur la prime reste acquise", async () => {
    vente(A1, "2027-01-12", 2);
    h.e.challenges = [h.e.challenges[0]!];
    await constaterChallenges(FEVRIER);
    // La contresignature corrigée ne rétrécit rien au clic : la fenêtre enregistrée fait foi.
    h.e.apporteurs![0]!["signeParSocieteAt"] = new Date("2026-10-01T10:00:00Z");
    await validerLaPrime(DEC, 6);
    delete process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED;
    await constaterChallenges(FEVRIER);
    expect(prime(DEC)?.["statut"]).toBe("validee");
  });

  it("un complément ne cite que les montants des marches", () => {
    const avant = {
      paliers: [{ marche: 1, seuil: 10, montantHtCents: 9_900 }],
      reglement: "Règlement de test.",
      finLe: "2026-12-31",
      entrantsDepuis: null,
      entrantsJusquAu: null,
      dureeIndividuelleJours: null,
    };
    const paliers = [
      { seuil: 2, montantHtCents: 1_100 },
      { seuil: 10, montantHtCents: 9_900 },
    ];
    const ok = (complement: string) => verifierAmelioration(avant, { paliers, complement }, 0).ok;
    expect(ok("Dès 2 Journées : 11 € HT en tout.")).toBe(true);
    expect(ok("Dès 2 Journées : 12 € HT en tout.")).toBe(false);
  });
});

describe("règles gardées par un test (5245-B)", () => {
  const numero = (f: string) => String(h.e.factures.find((x) => x["id"] === f)!["numero"]);
  const AVANT = {
    paliers: [{ marche: 1, seuil: 10, montantHtCents: 9_999 }],
    reglement: "Règlement de test.",
    finLe: "2026-12-31",
    entrantsDepuis: "2026-12-01",
    entrantsJusquAu: "2027-01-31",
    dureeIndividuelleJours: null as number | null,
  };
  const DEUX = [
    { seuil: 2, montantHtCents: 1_111 },
    { seuil: 10, montantHtCents: 9_999 },
  ];
  const accepte = (o: Record<string, unknown>, avant = AVANT) =>
    verifierAmelioration(avant, { paliers: DEUX, complement: "Ajout.", ...o }, 0).ok;

  it("un entrant qui a déjà gagné en décembre n'attend pas la fin de janvier", async () => {
    vente(A1, "2026-12-05", 10);
    await constaterChallenges(new Date("2027-01-02T08:00:00Z"));
    expect(prime(DEC)?.["montantHtCents"]).toBe(9_999);
    expect(h.e.alertes).not.toContain("challenge_prime_rattrapage");
  });

  it("amélioration : fenêtre réduite, condition ajoutée, pression, durée individuelle : refus", () => {
    expect(accepte({})).toBe(true);
    expect(accepte({ entrantsJusquAu: "2027-01-15" })).toBe(false);
    expect(accepte({ entrantsDepuis: "2026-12-10" })).toBe(false);
    expect(
      accepte({ complement: "Une Journée trouvée par Axion-IA.com ne compte pas pour la prime." }),
    ).toBe(false);
    expect(accepte({ complement: "Votre objectif du mois est de dix ventes." })).toBe(false);
    expect(
      accepte({ entrantsJusquAu: "2027-02-28" }, { ...AVANT, dureeIndividuelleJours: 100 }),
    ).toBe(false);
  });

  it("à la main : une facture juste et une inconnue, tout est refusé ; présentation refusée", async () => {
    const f = vente(A1, "2027-02-10", 2);
    expect((await creerPrimeManuelle(DEC, A1, [numero(f), "FA-inconnue"], "pièces")).ok).toBe(
      false,
    );
    h.e.challenges[0]!["niveau"] = "cooptation";
    expect((await creerPrimeManuelle(DEC, A1, [numero(f)], "pièces")).ok).toBe(false);
    expect(h.e.primes).toHaveLength(0);
  });

  it("deux améliorations lues sur la même version : la seconde n'écrit rien", async () => {
    h.e.challenges = [challenge({ id: DEC, version: 1, niveau: "mensuel", primeHtCents: 9_999 })];
    h.e.paliers = paliers(DEC, [[10, 9_999]]);
    const demande = { paliers: DEUX, complement: "Une marche de plus." };
    const { prisma } = await import("@/lib/prisma");
    const transaction = prisma.$transaction;
    const espion = vi.spyOn(prisma, "$transaction").mockImplementationOnce(((cb: never) => {
      h.e.challenges[0]!["version"] = 2;
      return transaction(cb);
    }) as never);
    expect((await appliquerAmelioration(DEC, demande, "décision")).ok).toBe(false);
    espion.mockRestore();
    expect(h.e.challenges[0]!["seuil"]).toBe(10);
  });

  it("archivé pendant la fenêtre des entrants : une vente d'après l'archivage ne compte pas", async () => {
    Object.assign(h.e.challenges[0]!, {
      statut: "archive",
      archiveAt: new Date("2027-01-10T10:00:00Z"),
    });
    h.e.challenges = [h.e.challenges[0]!];
    vente(A1, "2027-01-09", 2);
    vente(A1, "2027-01-20", 4);
    await constaterChallenges(FEVRIER);
    expect(prime(DEC)?.["nbJournees"]).toBe(2);
  });

  it("Premiers pas et le mois paient tous deux la même Journée : seul un même niveau s'exclut", async () => {
    Object.assign(h.e.challenges[0]!, {
      niveau: "demarrage",
      debutLe: d("2026-12-01"),
      finLe: d("2027-12-31"),
      paiementJusquAu: d("2028-02-14"),
      dureeIndividuelleJours: 60,
      entrantsDepuis: null,
      entrantsJusquAu: null,
    });
    figer();
    vente(A1, "2027-01-12", 2);
    await constaterChallenges(FEVRIER);
    prime(DEC)!["id"] = uuid(1);
    prime(JAN)!["id"] = uuid(2);
    expect(await validerPrime(uuid(1), true)).toEqual({ ok: true });
    expect(await validerPrime(uuid(2), true)).toEqual({ ok: true });
    await constaterChallenges(FEVRIER);
    expect(prime(DEC)?.["montantHtCents"]).toBe(1_111);
    expect(prime(JAN)?.["montantHtCents"]).toBe(2_222);
  });
});

describe("à la main et reprise : relu sous verrou, sur les pièces et la fenêtre de la prime", () => {
  const numero = (f: string) => String(h.e.factures.find((x) => x["id"] === f)!["numero"]);
  const commissionDe = (f: string) => h.e.commissions.find((c) => c["factureId"] === f)!;
  /** Une autre écriture passe entre la lecture et la transaction. */
  const pendant = async (ecrit: () => void) => {
    const { prisma } = await import("@/lib/prisma");
    const transaction = prisma.$transaction;
    return vi.spyOn(prisma, "$transaction").mockImplementationOnce(((cb: never) => {
      ecrit();
      return transaction(cb);
    }) as never);
  };
  const autrePrime = (challengeId: string, factureId: string) => () => {
    h.e.primes.push({
      id: "autre",
      challengeId,
      apporteurId: A1,
      statut: "validee",
      preuves: [{ factureId, journees: 2 }],
    });
  };

  it("à la main : la vente prise ailleurs avant l'écriture n'est pas prise deux fois", async () => {
    const f = vente(A1, "2027-02-10", 2);
    const espion = await pendant(autrePrime(JAN, f));
    expect(await creerPrimeManuelle(DEC, A1, [numero(f)], "pièces")).toMatchObject({
      code: "technique",
    });
    espion.mockRestore();
    expect(h.e.primes).toHaveLength(1);
  });

  it("à la main : une prime née entre la lecture et l'écriture n'est pas doublée", async () => {
    const f = vente(A1, "2027-02-10", 2);
    // La vente part aussi ailleurs : c'est la prime déjà née qui doit être dite, pas un incident.
    const espion = await pendant(() => {
      autrePrime(DEC, "autre-facture")();
      autrePrime(JAN, f)();
      h.e.primes.at(-1)!["id"] = "autre-2";
    });
    expect(await creerPrimeManuelle(DEC, A1, [numero(f)], "pièces")).toMatchObject({
      code: "deja_decidee",
    });
    espion.mockRestore();
    expect(h.e.primes).toHaveLength(2);
  });

  const reprise = async (challengeId: string, f: string) => {
    prime(challengeId)!["id"] = uuid(4);
    expect(await validerPrime(uuid(4), true)).toEqual({ ok: true });
    commissionDe(f)["statut"] = "annulee";
    await constaterChallenges(FEVRIER);
    expect(prime(challengeId)?.["statut"]).toBe("a_reprendre");
    commissionDe(f)["statut"] = "due";
  };

  it("confirmer la reprise d'une prime à la main relit SES pièces, hors de toute période", async () => {
    const f = vente(A1, "2027-02-10", 2);
    await creerPrimeManuelle(DEC, A1, [numero(f)], "pièces");
    await reprise(DEC, f);
    expect(await confirmerReprisePrime(uuid(4), "remboursement")).toMatchObject({
      code: "compte_remonte",
    });
  });

  it("confirmer la reprise d'un entrant relit la fenêtre écrite sur sa prime", async () => {
    h.e.challenges = [h.e.challenges[0]!];
    const f = vente(A1, "2027-01-12", 2);
    await constaterChallenges(FEVRIER);
    await reprise(DEC, f);
    // Contresignature corrigée depuis : seule la fenêtre enregistrée donne encore droit à janvier.
    h.e.apporteurs![0]!["signeParSocieteAt"] = new Date("2026-10-01T10:00:00Z");
    expect(await confirmerReprisePrime(uuid(4), "remboursement")).toMatchObject({
      code: "compte_remonte",
    });
  });
});

describe("défauts trouvés en relecture 5245-2", () => {
  const numero = (f: string) => String(h.e.factures.find((x) => x["id"] === f)!["numero"]);
  const verse = () =>
    h.e.commissions
      .filter((c) => c["activite"] === "prime_challenge" && c["statut"] !== "annulee")
      .reduce((n, c) => n + (c["montantCents"] as number), 0);

  it("deux primes validées qui échangent une vente ne s'attendent pas : le complément se paie", async () => {
    h.e.paliers = [
      ...paliers(DEC, [
        [2, 1_111],
        [6, 5_200],
      ]),
      ...paliers(JAN, [
        [2, 2_222],
        [6, 6_000],
      ]),
    ];
    figer();
    /** Une vente de janvier dont le rang dans le tri des factures est choisi. */
    const rangee = (rang: string) => {
      const f = vente(A1, "2027-01-12");
      const id = `${rang}${f.slice(1)}`;
      h.e.factures.find((x) => x["id"] === f)!["id"] = id;
      h.e.commissions.find((x) => x["factureId"] === f)!["factureId"] = id;
      h.e.paiements.set(id, new Date("2027-01-12T12:00:00Z"));
    };
    vente(A1, "2026-12-10", 4);
    rangee("5");
    rangee("6");
    await constaterChallenges(FEVRIER);
    prime(DEC)!["id"] = uuid(1);
    expect(await validerPrime(uuid(1), true)).toEqual({ ok: true });
    rangee("7");
    rangee("8");
    await constaterChallenges(FEVRIER);
    prime(JAN)!["id"] = uuid(2);
    // Payée entre le passage et le clic : janvier la prend, décembre la voudra au passage suivant.
    rangee("1");
    expect(await validerPrime(uuid(2), true)).toEqual({ ok: true });
    expect(verse()).toBe(7_422);
    // 5 Journées en décembre et 7 en janvier : 6 et 6.
    vente(A1, "2026-12-11");
    rangee("9");
    rangee("a");
    // Décembre relancé SEUL : il ne prend pas la vente que janvier tient encore.
    await constaterChallengesAvecEtat(FEVRIER, { challengeId: DEC });
    jamaisDeuxFois();
    await constaterChallenges(FEVRIER);
    jamaisDeuxFois();
    expect(await validerPrime(uuid(2), true)).toEqual({ ok: true });
    expect(verse()).toBe(11_200);
    await constaterChallenges(FEVRIER);
    jamaisDeuxFois();
    expect(verse()).toBe(11_200);
  });

  it("une prime déjà virée ne prend pas de vente de plus : janvier est créé", async () => {
    const l = [1, 2, 3, 4, 5, 6].map(() => vente(A1, "2026-12-10"));
    await constaterChallenges(FEVRIER);
    prime(DEC)!["id"] = uuid(3);
    expect(await validerPrime(uuid(3), true)).toEqual({ ok: true });
    h.e.commissions.find((c) => c["activite"] === "prime_challenge")!["statut"] = "versee";
    h.e.commissions.find((c) => c["factureId"] === l[0])!["statut"] = "annulee";
    vente(A1, "2027-01-10");
    vente(A1, "2027-01-11");
    await constaterChallenges(FEVRIER);
    expect(prime(DEC)?.["montantHtCents"]).toBe(5_555);
    expect(prime(JAN)?.["montantHtCents"]).toBe(2_222);
    jamaisDeuxFois();
  });

  it("à la main et rétablie : l'avoir lu par une personne ne la remet pas à reprendre", async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_PRIX_MINIMUM_CENTS", "70000");
    h.e.challenges = [h.e.challenges[0]!];
    h.e.challenges[0]!["reglement"] =
      "Prix : une Journée compte seulement si son prix net facturé, remises déduites, est d’au moins 700 € HT.";
    figer();
    const f = commande(h.e, {
      apporteurId: A1,
      journees: 2,
      montantHtCents: 405_000,
      emiseAt: "2027-02-10T10:00:00Z",
      payeLe: "2027-02-10T12:00:00Z",
    });
    h.e.devis[0]!["lignes"] = [
      { offreCode: "journee-ia", designation: "J", quantite: 2, prixUnitaireHtCents: 70_000 },
      { offreCode: "formation", designation: "F", quantite: 1, prixUnitaireHtCents: 265_000 },
    ];
    expect(await creerPrimeManuelle(DEC, A1, [numero(f)], "pièces")).toEqual({ ok: true });
    prime(DEC)!["id"] = uuid(5);
    h.e.factures.push({
      ...h.e.factures[0]!,
      id: `${f}-avoir`,
      devisId: null,
      avoirDeId: f,
      gesteCommercial: false,
      montantHtCents: -265_000,
    });
    expect((await refuserPrime(uuid(5), "avoir à lire")).ok).toBe(true);
    expect(await retablirPrime(uuid(5), "avoir de la formation lu", null, true)).toEqual({
      ok: true,
    });
    expect(await validerPrime(uuid(5), true)).toEqual({ ok: true });
    await constaterChallenges(FEVRIER);
    vi.unstubAllEnvs();
    expect(prime(DEC)?.["statut"]).toBe("validee");
  });
});
