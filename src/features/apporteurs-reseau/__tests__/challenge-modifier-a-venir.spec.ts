// Modifier, dépublier, remplacer un challenge à venir : seulement tant que personne ne l'a vu.
// Base bouchonnée AVEC retour arrière de transaction. Données et montants inventés.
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
      createMany: async ({ data }: { data: Ligne[] }) => {
        h.base.paliers.push(...data);
        return { count: data.length };
      },
    },
    challengeAnnonce: { count: async () => h.base.annonces },
    challengePrime: { count: async () => h.base.primes },
    challengeHistorique: {
      create: async ({ data }: { data: Ligne }) => void h.base.historique.push(data),
    },
    challengeReglage: { findMany: async () => [] },
    activityLog: { create: async () => undefined },
  };
  return {
    prisma: {
      ...client,
      $transaction: async (f: (t: typeof client) => unknown) => {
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
  archiverChallengeAction,
  depublierChallengeAction,
  modifierChallengePublieAction,
  remplacerChallengeAction,
} from "../actions-challenges-console";
import {
  archiverChallenge,
  depublierChallenge,
  modifierChallengeAVenir,
  remplacerChallenge,
  type ChangementChallenge,
} from "../challenge-donnees";
import { etatVisibiliteChallenge } from "../challenge-etat";
import { empreinteChallenge } from "../challenge-regles";

const ID = "00000000-0000-4000-8000-000000000001";
const j = (s: string) => new Date(`${s}T00:00:00.000Z`);
const VEILLE = new Date("2031-04-19T10:00:00.000Z");
const LE_20 = new Date("2031-04-20T10:00:00.000Z");
const PUBLIE_AT = new Date("2031-04-01T10:00:00.000Z");
const OPTIONS = { confirmeVisibleAussitot: false, confirmeAffiche: false };

const publie = (): Ligne => ({
  id: ID,
  titre: "Mai 2031",
  debutLe: j("2031-05-01"),
  finLe: j("2031-05-31"),
  paiementJusquAu: j("2031-07-15"),
  produit: "journee-ia",
  critere: "facturees_dans_la_periode",
  seuil: 3,
  primeHtCents: 11_100,
  reglement: "Rien n'est attendu de vous.",
  reglementSha256: "a".repeat(64),
  statut: "publie",
  publieAt: PUBLIE_AT,
  publiePar: "a0",
  archiveAt: null,
  affiche: null,
  niveau: null,
  version: null,
  annonceDecision: "a_envoyer",
  annonceTermineeAt: null,
  majAt: new Date(0),
});

const marche = (seuil: number, montantHtCents: number) => ({
  seuil,
  montantHtCents,
  typeRecompense: "argent",
  libelleRecompense: null,
});

const changement = (plus: Partial<ChangementChallenge> = {}): ChangementChallenge => ({
  titre: "Mai 2031 revu",
  debutLe: "2031-05-01",
  finLe: "2031-05-31",
  paiementJusquAu: "2031-07-15",
  reglement: "Rien n'est attendu de vous.",
  marches: [marche(2, 22_200)],
  ...plus,
});

const ligne = () => h.base.challenges[0]!;
const version = () => (ligne().majAt as Date).toISOString();

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(VEILLE);
  h.base = { challenges: [publie()], paliers: [], historique: [], annonces: 0, primes: 0 };
  h.role = "super_admin";
  h.horloge = 0;
  h.rafraichir.mockClear();
  vi.stubEnv("APPORTEUR_CHALLENGES_CONSOLE_ENABLED", "true");
  vi.stubEnv("APPORTEUR_CHALLENGES_ESPACE_ENABLED", "true");
  vi.stubEnv("APPORTEUR_CHALLENGES_PRIMES_ENABLED", "true");
  vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "true");
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("état de visibilité", () => {
  const faits = {
    statut: "publie" as const,
    debutLe: "2031-05-01",
    annonceDecision: "a_envoyer",
    annonceTermineeAt: null,
    annonces: 0,
    primes: 0,
  };
  it("la veille du 20 : non vu ; le 20 : annoncé", () => {
    expect(etatVisibiliteChallenge(faits, VEILLE)).toBe("publie_non_vu");
    expect(etatVisibiliteChallenge(faits, LE_20)).toBe("annonce");
  });
  it.each([
    { annonceDecision: "envoyee" },
    { annonces: 1 },
    { primes: 1 },
    { statut: "archive" as const },
  ])("un seul fait suffit : %o", (fait) => {
    expect(etatVisibiliteChallenge({ ...faits, ...fait }, VEILLE)).toBe("annonce");
  });
});

describe("modifier avant annonce (R35)", () => {
  it("nouvelle version, nouveaux paliers, nouvelle empreinte, historique, annonce retirée", async () => {
    const r = await modifierChallengeAVenir(ID, "a1", version(), changement(), OPTIONS);
    expect(r).toEqual({ ok: true });
    expect(ligne()).toMatchObject({
      statut: "publie",
      version: 2,
      seuil: 2,
      primeHtCents: 22_200,
      publieAt: PUBLIE_AT,
      publiePar: "a0",
      annonceDecision: null,
    });
    expect(ligne().reglementSha256).toBe(
      empreinteChallenge({
        titre: "Mai 2031 revu",
        debutLe: "2031-05-01",
        finLe: "2031-05-31",
        paiementJusquAu: "2031-07-15",
        produit: "journee-ia",
        critere: "facturees_dans_la_periode",
        seuil: 2,
        primeHtCents: 22_200,
        reglement: "Rien n'est attendu de vous.",
        affiche: null,
      }),
    );
    expect(h.base.paliers).toEqual([
      expect.objectContaining({ versionReglement: 2, seuilJournees: 2, montantHtCents: 22_200 }),
    ]);
    expect(h.base.historique[0]).toMatchObject({
      auteur: "a1",
      motif: "modification",
      avant: { seuil: 3, annonceDecision: "a_envoyer" },
      apres: { seuil: 2 },
    });
  });

  it("publication refusée : rien n'est écrit", async () => {
    const avant = structuredClone(h.base);
    const r = await modifierChallengeAVenir(
      ID,
      "a1",
      version(),
      changement({ paiementJusquAu: null }),
      OPTIONS,
    );
    expect(r).toMatchObject({ ok: false, code: "sans_date_limite" });
    expect(h.base).toEqual(avant);
  });

  it("un début qui rendrait le challenge visible tout de suite demande une confirmation", async () => {
    const s = changement({ debutLe: "2031-04-25" });
    expect(await modifierChallengeAVenir(ID, "a1", version(), s, OPTIONS)).toMatchObject({
      code: "visible_aussitot",
    });
    expect(
      await modifierChallengeAVenir(ID, "a1", version(), s, {
        ...OPTIONS,
        confirmeVisibleAussitot: true,
      }),
    ).toEqual({ ok: true });
  });

  it("une version périmée est refusée", async () => {
    const r = await modifierChallengeAVenir(ID, "a1", "2000-01-01", changement(), OPTIONS);
    expect(r).toMatchObject({ code: "modifie" });
  });
});

describe("après annonce (R36) : refusé", () => {
  it.each([
    ["le 20 est atteint", () => vi.setSystemTime(LE_20)],
    ["un e-mail est parti", () => void (h.base.annonces = 1)],
    ["une prime existe", () => void (h.base.primes = 1)],
  ])("%s", async (_nom, poser) => {
    poser();
    const avant = structuredClone(h.base);
    for (const r of [
      await modifierChallengeAVenir(ID, "a1", version(), changement(), OPTIONS),
      await depublierChallenge(ID, "a1", version()),
      await remplacerChallenge(ID, "a1", version()),
    ])
      expect(r).toMatchObject({ ok: false, code: "annonce" });
    expect(h.base).toEqual(avant);
  });
});

describe("dépublier et remplacer (R35 quater)", () => {
  it("dépublier : retour en brouillon, annonce retirée, rien de supprimé", async () => {
    expect(await depublierChallenge(ID, "a1", version())).toEqual({ ok: true });
    expect(h.base.challenges).toHaveLength(1);
    expect(ligne()).toMatchObject({
      statut: "brouillon",
      publieAt: null,
      reglementSha256: null,
      annonceDecision: null,
    });
    expect(h.base.historique[0]).toMatchObject({ motif: "dépublication" });
  });

  it("remplacer : l'ancien en brouillon, le nouveau prérempli avec ses niveaux et sa version", async () => {
    Object.assign(ligne(), { niveau: "mensuel", version: 3 });
    h.base.paliers = [1, 2].map((rang) => ({
      challengeId: ID,
      versionReglement: 3,
      rang,
      seuilJournees: rang * 3,
      montantHtCents: rang * 11_100,
      libelle: `Niveau ${rang}`,
      typeRecompense: "argent",
    }));
    const r = await remplacerChallenge(ID, "a1", version());
    expect(r).toMatchObject({ ok: true });
    const [ancien, nouveau] = h.base.challenges;
    expect(ancien).toMatchObject({ statut: "brouillon", annonceDecision: null });
    expect(nouveau).toMatchObject({
      statut: "brouillon",
      titre: "Mai 2031",
      niveau: "mensuel",
      version: 1,
    });
    expect(h.base.paliers.filter((p) => p.challengeId === nouveau!.id)).toHaveLength(2);
    expect(h.base.historique.map((l) => l.motif)).toEqual(["remplacement", "remplacement"]);
  });
});

describe("retrait (archivage)", () => {
  it("non vu : archivé et daté", async () => {
    expect(await archiverChallenge(ID)).toEqual({ ok: true });
    expect(ligne()).toMatchObject({ statut: "archive", archiveAt: VEILLE });
  });
  it("déjà vu et pas fini : refusé ; après la fin : permis", async () => {
    vi.setSystemTime(LE_20);
    expect(await archiverChallenge(ID)).toMatchObject({ ok: false });
    expect(ligne().statut).toBe("publie");
    vi.setSystemTime(new Date("2031-06-01T10:00:00.000Z"));
    expect(await archiverChallenge(ID)).toEqual({ ok: true });
  });
  it("réglage neuf éteint : l'archivage reste celui d'avant, sans historique", async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "false");
    vi.setSystemTime(LE_20);
    const fd = new FormData();
    fd.set("id", ID);
    fd.set("confirmer", "oui");
    await expect(archiverChallengeAction(fd)).rejects.toThrow("retour=archive");
    expect(h.base.historique).toEqual([]);
  });
});

describe("actions", () => {
  const fd = () => {
    const f = new FormData();
    for (const [k, v] of Object.entries({
      id: ID,
      version: version(),
      titre: "Mai 2031 revu",
      debutLe: "2031-05-01",
      finLe: "2031-05-31",
      paiementJusquAu: "2031-07-15",
      produit: "journee-ia",
      critere: "facturees_dans_la_periode",
      seuil: "2",
      primeHt: "222",
      reglement: "Rien n'est attendu de vous.",
    }))
      f.set(k, v);
    return f;
  };
  const initial = { etat: "initial" } as const;
  const actions = [
    modifierChallengePublieAction,
    depublierChallengeAction,
    remplacerChallengeAction,
  ];

  it("trois anciens réglages allumés, le neuf éteint : rien ne change", async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "false");
    const avant = structuredClone(h.base);
    for (const action of actions)
      expect(await action(initial, fd())).toMatchObject({ etat: "erreur" });
    expect(h.base).toEqual(avant);
  });

  it("réservées au rôle qui publie", async () => {
    h.role = "admin";
    for (const action of actions)
      expect(await action(initial, fd())).toMatchObject({ etat: "erreur" });
    expect(ligne().statut).toBe("publie");
  });

  it.each(actions)("réussite : la page publique est rafraîchie (%#)", async (action) => {
    await expect(action(initial, fd())).rejects.toThrow("REDIRECT");
    expect(h.rafraichir).toHaveBeenCalledTimes(1);
  });
});
