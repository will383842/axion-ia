// Lot 5-E8 : l'étiquette d'origine n'est lue que réglages allumés, pour les lignes de CET apporteur,
// et jamais devinée.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const signaler = vi.hoisted(() => vi.fn());
vi.mock("@/features/apporteurs-reseau/signaler", () => ({ signalerErreurReseau: signaler }));

const base = vi.hoisted(() => ({
  commissions: [] as Array<Record<string, unknown>>,
  factures: [] as Array<{ id: string; devisId: string | null; emiseAt: Date }>,
  devis: [] as Array<{ id: string; journeeIa: boolean }>,
  origines: [] as Array<{ factureId: string; origine: string }>,
  lectures: [] as unknown[],
}));

const primes = vi.hoisted(() => ({
  reponse: null as unknown,
  appels: [] as unknown[],
  challenge: { niveau: "mensuel" as string | null, version: 2 as number | null },
  lignes: [] as Array<{ id: string; commissionId: string }>,
  versements: [] as Array<{ primeId: string; commissionId: string }>,
  ou: [] as unknown[],
  lectures: new Set<unknown>(),
}));

vi.mock("@/features/apporteurs-reseau/challenge-pourquoi", () => ({
  lectureDesVentesPartagee: () => () => undefined,
  expliquerPrimePourApporteur: vi.fn(async (id, apporteurId, lireVentes) => {
    primes.appels.push([id, apporteurId]);
    primes.lectures.add(lireVentes);
    return primes.reponse;
  }),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    challengePrime: {
      findFirst: vi.fn(async ({ where }) => {
        primes.ou.push(where);
        return { challengeId: "c1", montantHtCents: 8_800 };
      }),
      findMany: vi.fn(async ({ where }) => {
        primes.ou.push(where);
        return primes.lignes;
      }),
    },
    challengePrimeVersement: { findMany: vi.fn(async () => primes.versements) },
    challengeApporteur: { findUnique: vi.fn(async () => primes.challenge) },
    commissionApporteur: {
      findMany: vi.fn(async ({ where }) => {
        base.lectures.push(where);
        return base.commissions.filter(
          (c) =>
            c.apporteurId === where.apporteurId &&
            where.id.in.includes(c.id) &&
            (!where.activite || c.activite === where.activite),
        );
      }),
    },
    factureFormation: {
      findMany: vi.fn(async ({ where }) =>
        base.factures.filter((f) =>
          where.id ? where.id.in.includes(f.id) : where.devisId.in.includes(f.devisId),
        ),
      ),
    },
    devis: {
      findMany: vi.fn(async ({ where }) =>
        base.devis.filter((d) => where.id.in.includes(d.id) && d.journeeIa),
      ),
    },
    venteOrigine: {
      findMany: vi.fn(async ({ where }) =>
        base.origines.filter((o) => where.factureId.in.includes(o.factureId)),
      ),
    },
  },
}));

import type { CommissionVue } from "@/features/apporteurs-reseau/espace-commissions-assemblage";

import { lireChallengesDesCommissions } from "../lecture-challenges";

/** Les lignes affichées, et l'identifiant de commission gardé à côté. Une ligne par identifiant. */
const objets = new Map<string, CommissionVue>();
const objet = (id: string, etat = "facturee"): CommissionVue => {
  if (!objets.has(id)) objets.set(id, { cle: id, etat } as unknown as CommissionVue);
  return objets.get(id)!;
};
const vue = (...ids: string[]) => new Map(ids.map((id) => [objet(id), id]));
const parId = <T>(m: ReadonlyMap<CommissionVue, T>) =>
  Object.fromEntries([...m].map(([c, v]) => [c.cle, v]));

/** Une commission, sa facture et son devis. */
function vente(n: string, o: { apporteur?: string; jour?: string; journee?: boolean } = {}) {
  base.commissions.push({
    id: n,
    apporteurId: o.apporteur ?? "a1",
    factureId: `f-${n}`,
    parrainage: false,
  });
  base.factures.push({
    id: `f-${n}`,
    devisId: `d-${n}`,
    emiseAt: new Date(`${o.jour ?? "2027-02-10"}T10:00:00Z`),
  });
  base.devis.push({ id: `d-${n}`, journeeIa: o.journee ?? true });
}

const lues = async (...n: string[]) =>
  parId((await lireChallengesDesCommissions("a1", vue(...n)))!.origines);

beforeEach(() => {
  process.env.APPORTEUR_CHALLENGES_ESPACE_ENABLED = "true";
  process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED = "true";
  objets.clear();
  for (const k of ["commissions", "factures", "devis", "origines", "lectures"] as const)
    base[k].length = 0;
});
afterEach(() => {
  delete process.env.APPORTEUR_CHALLENGES_ESPACE_ENABLED;
  delete process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED;
});

describe("origine d'une vente", () => {
  it.each(["APPORTEUR_CHALLENGES_ESPACE_ENABLED", "APPORTEUR_CHALLENGES_PALIERS_ENABLED"])(
    "%s éteint : null, sans aucune lecture",
    async (k) => {
      delete process.env[k];
      vente("A1");
      expect(await lireChallengesDesCommissions("a1", vue("A1"))).toBeNull();
      expect(base.lectures).toHaveLength(0);
    },
  );

  it("sans identifiant d'apporteur : rien n'est lu", async () => {
    expect(await lireChallengesDesCommissions("", vue("A1"))).toBeNull();
    expect(base.lectures).toHaveLength(0);
  });

  it("sans ligne : apportée par vous ; ligne « Axion » sur la commande : Axion ; inconnue : à vérifier", async () => {
    vente("A1");
    vente("A2");
    vente("A3");
    base.origines.push(
      { factureId: "f-A2", origine: "trouvee_par_axion" },
      { factureId: "f-A3", origine: "autre_chose" },
    );
    expect(await lues("A1", "A2", "A3")).toEqual({
      A1: "trouvee_par_apporteur",
      A2: "trouvee_par_axion",
      A3: "a_verifier",
    });
  });

  it("aucune étiquette hors Journée IA ni avant 2027", async () => {
    vente("A1", { journee: false });
    vente("A2", { jour: "2026-12-15" });
    expect(await lues("A1", "A2")).toEqual({});
  });

  it("facture groupée : chaque vente a SA propre étiquette", async () => {
    vente("A1");
    vente("A2");
    for (const c of base.commissions) c.autofactureNumero = "MEME";
    base.origines.push({ factureId: "f-A2", origine: "trouvee_par_axion" });
    expect(await lues("A1", "A2")).toEqual({
      A1: "trouvee_par_apporteur",
      A2: "trouvee_par_axion",
    });
  });

  it.each(["annulee", "retenue", "sans_commission", "reprise_a_deduire", "reprise_deduite"])(
    "ligne %s : aucune étiquette",
    async (etat) => {
      vente("A1");
      objet("A1", etat);
      expect(await lues("A1")).toEqual({});
    },
  );

  it("une part de parrainage ne reçoit aucune étiquette", async () => {
    vente("A1");
    base.commissions[0]!.parrainage = true;
    expect(await lues("A1")).toEqual({});
  });

  it("la vente d'un autre apporteur n'est jamais lue", async () => {
    vente("B1", { apporteur: "a2" });
    expect(await lues("B1")).toEqual({});
    expect(base.lectures.length).toBeGreaterThan(0);
    for (const l of base.lectures) expect(l).toMatchObject({ apporteurId: "a1" });
  });
});

/** Ce que rend la porte « espace » du lot 5-C5. */
const explication = (o: Record<string, unknown> = {}) => ({
  ok: true,
  explication: {
    primeId: "p1",
    statut: "validee",
    manuelle: false,
    challenge: { id: "c1", titre: "Challenge d'essai" },
    palier: { marche: 1, seuil: 2, montantHtCents: 11_100 },
    montantHtCents: 11_100,
    nbJournees: 2,
    comptees: [{ jourFacture: "2027-02-03", journees: 2, numero: "NUMERO-CLIENT" }],
    comparaison: {
      nouvelles: [{ jourFacture: "2027-02-20", journees: 1 }],
      ecartees: [
        { jourFacture: "2027-01-20", motif: "hors_periode", etaitComptee: false },
        { jourFacture: "2027-02-03", motif: "commission_annulee", etaitComptee: true },
        { jourFacture: "2027-02-05", motif: "remboursee", etaitComptee: false },
      ],
    },
    ...o,
  },
});

describe("explication d'une prime", () => {
  const primeDe = async (id = "com-1") =>
    (await lireChallengesDesCommissions("a1", vue(id)))!.primes.get(objet(id));

  beforeEach(() => {
    primes.appels.length = 0;
    primes.ou.length = 0;
    primes.versements = [];
    primes.lectures.clear();
    primes.reponse = explication();
    primes.challenge = { niveau: "mensuel", version: 2 };
    primes.lignes = [{ id: "p1", commissionId: "com-1" }];
    base.commissions.push({ id: "com-1", apporteurId: "a1", activite: "prime_challenge" });
  });

  it("passe par la porte de l'espace avec l'identifiant de l'apporteur, et ne recopie que l'affiché", async () => {
    const p = await primeDe();
    expect(primes.appels).toEqual([["p1", "a1"]]);
    expect(p).toEqual({
      titre: "Challenge d'essai",
      montantHtCents: 11_100,
      niveau: { seuil: 2, montantHtCents: 11_100 },
      journees: {
        total: 2,
        comptees: [{ jour: "2027-02-03", nombre: 2 }],
        retirees: [{ jour: "2027-02-03", motif: "commission_annulee" }],
        ajoutees: [{ jour: "2027-02-20", nombre: 1 }],
        ecartees: [{ jour: "2027-02-05", motif: "remboursee" }],
      },
    });
    expect(primes.ou).toEqual([{ apporteurId: "a1", commissionId: { in: ["com-1"] } }]);
    expect(JSON.stringify(p)).not.toContain("NUMERO-CLIENT");
  });

  it("prime et complément : deux lignes, une seule explication", async () => {
    primes.versements = [{ primeId: "p1", commissionId: "com-2" }];
    base.commissions.push({ id: "com-2", apporteurId: "a1", activite: "prime_challenge" });
    const c = (await lireChallengesDesCommissions("a1", vue("com-1", "com-2")))!;
    expect(c.primes.get(objet("com-2"))).toEqual(c.primes.get(objet("com-1")));
    expect(c.primes.size).toBe(2);
    expect(primes.appels).toHaveLength(1);
    expect(primes.lectures.size).toBe(1);
  });

  it("facture groupée (deux primes et une vente sur un numéro) : chaque ligne garde la sienne", async () => {
    primes.lignes.push({ id: "p9", commissionId: "com-9" });
    base.commissions.push({ id: "com-9", apporteurId: "a1", activite: "prime_challenge" });
    vente("A1");
    for (const x of base.commissions) x.autofactureNumero = "MEME";
    const c = (await lireChallengesDesCommissions("a1", vue("com-1", "com-9", "A1")))!;
    expect(primes.appels.map((a) => (a as string[])[0])).toEqual(["p1", "p9"]);
    expect(primes.lectures.size).toBe(1);
    expect(c.primes.size).toBe(2);
    expect(parId(c.origines)).toEqual({ A1: "trouvee_par_apporteur" });
  });

  it("saisie à la main : aucun décompte", async () => {
    primes.reponse = explication({ manuelle: true });
    expect((await primeDe())!.journees).toBeNull();
  });

  it("panne de l'explication : signalée, et les étiquettes restent", async () => {
    signaler.mockClear();
    primes.reponse = explication();
    const { prisma } = await import("@/lib/prisma");
    vi.mocked(prisma.challengePrime.findMany).mockRejectedValueOnce(new Error("base"));
    vente("A1");
    const c = (await lireChallengesDesCommissions("a1", vue("com-1", "A1")))!;
    expect(c.primes.size).toBe(0);
    expect(parId(c.origines)).toEqual({ A1: "trouvee_par_apporteur" });
    expect(signaler).toHaveBeenCalledTimes(1);
  });

  it("panne des étiquettes : signalée, la page reste lisible", async () => {
    signaler.mockClear();
    const { prisma } = await import("@/lib/prisma");
    vente("A1");
    vi.mocked(prisma.factureFormation.findMany).mockRejectedValueOnce(new Error("base"));
    expect(await lireChallengesDesCommissions("a1", vue("A1"))).toBeNull();
    expect(signaler).toHaveBeenCalledTimes(1);
  });

  it("refus de la porte (prime pas montrée, autre apporteur) : rien", async () => {
    primes.reponse = { ok: false, code: "inconnue" };
    expect(await primeDe()).toBeUndefined();
  });

  it("personne présentée : le challenge et la règle, pour CET apporteur seulement", async () => {
    primes.reponse = { ok: false, code: "presentation" };
    primes.challenge = { titre: "Présenter un contact" } as never;
    expect(await primeDe()).toEqual({
      titre: "Présenter un contact",
      montantHtCents: 8_800,
      presentation: true,
      niveau: null,
      journees: null,
    });
    expect(primes.ou).toContainEqual({
      id: "p1",
      apporteurId: "a1",
      statut: { in: ["validee", "a_reprendre"] },
    });
  });

  it("règlement qui exclut tout décompte : ni Journées ni seuil", async () => {
    primes.reponse = explication({
      palier: { marche: 1, montantHtCents: 11_100 },
      nbJournees: undefined,
      comptees: undefined,
      comparaison: undefined,
    });
    expect(await primeDe()).toMatchObject({ niveau: null, journees: null });
  });

  it("challenge d'avant les niveaux : ni Journées ni seuil", async () => {
    primes.challenge = { niveau: null, version: null };
    expect(await primeDe()).toMatchObject({ niveau: null, journees: null });
  });

  it("photographie sous le seuil du niveau : aucune liste à moitié", async () => {
    primes.reponse = explication({ palier: { marche: 2, seuil: 6, montantHtCents: 33_300 } });
    expect((await primeDe())!.journees).toBeNull();
  });
});
