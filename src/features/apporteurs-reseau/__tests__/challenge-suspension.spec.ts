// Suspendre et reprendre un challenge annoncé (CH-03), et confirmation avant chaque geste.
// Base bouchonnée avec retour arrière de transaction. Données et montants inventés.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Ligne = Record<string, unknown>;

const h = vi.hoisted(() => ({
  base: {
    challenges: [] as Array<Record<string, unknown>>,
    paliers: [] as Array<Record<string, unknown>>,
    historique: [] as Array<Record<string, unknown>>,
    annonces: 0,
    primes: 0,
  },
  role: "super_admin",
  horloge: 0,
  historiqueEnPanne: false,
  isolations: [] as string[],
  reglages: [] as Array<Record<string, unknown>>,
  rafraichir: vi.fn(async () => true),
}));

vi.mock("@/lib/prisma", () => {
  const convient = (l: Ligne, where: Ligne): boolean =>
    Object.entries(where).every(([k, v]) => {
      if (k === "publieAt") return l.publieAt !== null;
      if (v !== null && typeof v === "object" && "in" in v)
        return (v as { in: unknown[] }).in.includes(l[k]);
      return l[k] === v;
    });
  const ecrit = (l: Ligne, data: Ligne) => {
    for (const [k, v] of Object.entries(data)) if (v !== undefined) l[k] = v;
    l.majAt = new Date(++h.horloge);
  };
  const client = {
    challengeApporteur: {
      findUnique: async ({ where }: { where: Ligne }) => {
        const l = h.base.challenges.find((c) => convient(c, where));
        return l ? { ...l } : null;
      },
      findMany: async ({ where }: { where: Ligne }) =>
        h.base.challenges.filter((c) => convient(c, where)),
      updateMany: async ({ where, data }: { where: Ligne; data: Ligne }) => {
        const vises = h.base.challenges.filter((c) => convient(c, where));
        vises.forEach((l) => ecrit(l, data));
        return { count: vises.length };
      },
      create: async ({ data }: { data: Ligne }) => {
        const l = { id: "00000000-0000-4000-8000-0000000000ff", publieAt: null, ...data };
        ecrit(l, {});
        h.base.challenges.push(l);
        return { id: l.id };
      },
    },
    challengePalier: {
      count: async ({ where }: { where: Ligne }) =>
        h.base.paliers.filter((p) => convient(p, where)).length,
      findMany: async ({ where }: { where: Ligne }) =>
        h.base.paliers
          .filter((p) => convient(p, where))
          .sort((a, b) => Number(a.seuilJournees) - Number(b.seuilJournees)),
      updateMany: async ({ where, data }: { where: Ligne; data: Ligne }) => {
        const vises = h.base.paliers.filter((p) => convient(p, where));
        vises.forEach((p) => Object.assign(p, data));
        return { count: vises.length };
      },
      createMany: async ({ data }: { data: Ligne[] }) => {
        h.base.paliers.push(...data);
        return { count: data.length };
      },
    },
    challengeAnnonce: { count: async () => h.base.annonces },
    challengePrime: { count: async () => h.base.primes },
    challengeHistorique: {
      create: async ({ data }: { data: Ligne }) => {
        if (h.historiqueEnPanne) throw new Error("panne");
        h.base.historique.push(data);
      },
    },
    challengeReglage: { findMany: async () => h.reglages },
    activityLog: { create: async () => undefined },
  };
  return {
    prisma: {
      ...client,
      $transaction: async (
        f: (t: typeof client) => unknown,
        options?: { isolationLevel: string },
      ) => {
        if (options) h.isolations.push(options.isolationLevel);
        const avant = structuredClone(h.base);
        try {
          return await f(client);
        } catch (err) {
          h.base = avant;
          throw err;
        }
      },
    },
  };
});
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "a1", role: h.role } }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (u: string) => {
    throw new Error(`REDIRECT ${u}`);
  },
}));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("../challenge-public-rafraichir", () => ({
  rafraichirPagePubliqueChallenges: h.rafraichir,
}));

import {
  depublierChallengeAction,
  reprendreChallengeAction,
  suspendreChallengeAction,
} from "../actions-challenges-console";
import { deciderAnnonce } from "../challenge-donnees";
import { phrasesDeLEncart } from "../challenge-encart";
import { reprendreChallenge, suspendreChallenge } from "../challenge-suspension";

const ID = "00000000-0000-4000-8000-000000000001";
const j = (s: string) => new Date(`${s}T00:00:00.000Z`);
const LE_20 = new Date("2031-04-20T10:00:00.000Z");

const ligne = () => h.base.challenges[0]!;
const version = () => (ligne().majAt as Date).toISOString();
const fd = (plus: Record<string, string> = {}) => {
  const f = new FormData();
  for (const [k, v] of Object.entries({ id: ID, version: version(), ...plus })) f.set(k, v);
  return f;
};
const initial = { etat: "initial" } as const;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(LE_20);
  h.base = {
    challenges: [
      {
        id: ID,
        titre: "Mai 2031",
        debutLe: j("2031-05-01"),
        finLe: j("2031-05-31"),
        statut: "publie",
        publieAt: j("2031-04-01"),
        annonceDecision: "a_envoyer",
        annonceTermineeAt: null,
        suspenduLe: null,
        majAt: new Date(0),
      },
    ],
    paliers: [],
    historique: [],
    annonces: 0,
    primes: 0,
  };
  h.role = "super_admin";
  h.horloge = 0;
  h.historiqueEnPanne = false;
  vi.stubEnv("APPORTEUR_CHALLENGES_CONSOLE_ENABLED", "true");
  vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "true");
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("suspendre un challenge annoncé", () => {
  it("la raison, l'auteur et la date sont écrits, l'annonce en attente est annulée, le statut reste", async () => {
    await expect(
      suspendreChallengeAction(initial, fd({ raison: " Montant faux ", confirmer: "oui" })),
    ).rejects.toThrow("?retour=suspendu");
    expect(ligne()).toMatchObject({
      statut: "publie",
      suspenduLe: LE_20,
      suspenduPar: "a1",
      suspensionMotif: "Montant faux",
      annonceDecision: "annulee",
    });
    expect(h.base.historique).toMatchObject([{ motif: "suspension", auteur: "a1" }]);
  });

  it("refusée sans raison, sans confirmation, hors rôle, réglage éteint, ou deux fois", async () => {
    const avant = structuredClone(h.base);
    for (const f of [fd({ raison: "  ", confirmer: "oui" }), fd({ raison: "x" })])
      expect(await suspendreChallengeAction(initial, f)).toMatchObject({ etat: "erreur" });
    h.role = "admin";
    expect(
      await suspendreChallengeAction(initial, fd({ raison: "x", confirmer: "oui" })),
    ).toMatchObject({ etat: "erreur" });
    h.role = "super_admin";
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "false");
    expect(
      await suspendreChallengeAction(initial, fd({ raison: "x", confirmer: "oui" })),
    ).toMatchObject({ etat: "erreur" });
    expect(h.base).toEqual(avant);
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "true");
    expect(await suspendreChallenge(ID, "a1", version(), "erreur")).toEqual({ ok: true });
    expect(await suspendreChallenge(ID, "a1", version(), "encore")).toMatchObject({ ok: false });
  });

  it("refusée tant que personne ne l'a vu (il se dépublie), et sur une version dépassée", async () => {
    expect(await suspendreChallenge(ID, "a1", "2000-01-01T00:00:00.000Z", "x")).toMatchObject({
      ok: false,
    });
    vi.setSystemTime(new Date("2031-04-19T10:00:00.000Z"));
    expect(await suspendreChallenge(ID, "a1", version(), "x")).toMatchObject({ ok: false });
    expect(h.base.historique).toEqual([]);
  });

  it("historique en panne : rien n'est suspendu", async () => {
    h.historiqueEnPanne = true;
    await expect(suspendreChallenge(ID, "a1", version(), "x")).rejects.toThrow("panne");
    expect(ligne().suspenduLe).toBeNull();
  });

  it("un challenge suspendu ne s'annonce pas", async () => {
    Object.assign(ligne(), { suspenduLe: LE_20, annonceDecision: null });
    expect(await deciderAnnonce(ID, "a1", "2031-04-20")).toMatchObject({ ok: false });
  });

  it("reprendre : la suspension est levée, l'annonce redevient à décider et ne part pas seule", async () => {
    await suspendreChallenge(ID, "a1", version(), "erreur");
    await expect(reprendreChallengeAction(initial, fd({ confirmer: "oui" }))).rejects.toThrow(
      "?retour=repris",
    );
    expect(ligne()).toMatchObject({
      suspenduLe: null,
      suspensionMotif: null,
      annonceDecision: null,
    });
    expect(h.base.historique.map((l) => l.motif)).toEqual(["suspension", "reprise"]);
    expect(await reprendreChallenge(ID, "a1", version())).toMatchObject({ ok: false });
  });

  it("vague entamée : la reprise permet de décider de nouveau l'annonce", async () => {
    h.base.annonces = 1;
    await suspendreChallenge(ID, "a1", version(), "erreur");
    await reprendreChallenge(ID, "a1", version());
    expect(ligne().annonceDecision).toBeNull();
    expect(await deciderAnnonce(ID, "a1", "2031-04-20")).toEqual({ ok: true });
  });

  it("dépublier sans confirmation : refusé côté serveur", async () => {
    vi.setSystemTime(new Date("2031-04-19T10:00:00.000Z"));
    expect(await depublierChallengeAction(initial, fd())).toMatchObject({ etat: "erreur" });
    expect(ligne().statut).toBe("publie");
  });
});

describe("ce que lit l'apporteur", () => {
  it("la mention remplace la règle, sans montant ni raison", () => {
    const p = phrasesDeLEncart({
      produit: "journee-ia",
      seuil: 2,
      primeHtCents: 22_200,
      debutLe: "2031-05-01",
      finLe: "2031-05-31",
      paiementJusquAu: null,
      suspendu: true,
    });
    expect(p.principale).toBe(
      "Ce challenge est suspendu. Les Journées facturées et payées en entier au plus tard le jour de la suspension comptent toujours pour la prime. Celles facturées ou payées après ne comptent pas pour cette prime. Vos commissions habituelles ne changent pas.",
    );
    expect(p.principale).not.toContain("222");
  });
});
