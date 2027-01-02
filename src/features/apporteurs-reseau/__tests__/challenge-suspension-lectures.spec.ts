// Un challenge suspendu, lecture par lecture : seul (rien n'est montré) et à côté d'un challenge en
// vigueur (celui-ci reste montré). Base bouchonnée qui applique les filtres ; données inventées.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Ligne = Record<string, unknown>;
const h = vi.hoisted(() => ({ challenges: [] as Array<Record<string, unknown>> }));

vi.mock("@/lib/prisma", () => {
  const convient = (l: Ligne, where: Ligne): boolean =>
    Object.entries(where).every(([k, v]) => {
      if (k === "OR") return (v as Ligne[]).some((w) => convient(l, w));
      const x = l[k];
      if (v === null || typeof v !== "object" || v instanceof Date) return x === v;
      const f = v as { in?: unknown[]; not?: unknown; lte?: Date; gte?: Date; gt?: Date };
      if (f.in) return f.in.includes(x);
      if ("not" in f) return x !== f.not;
      const t = (x as Date).getTime();
      return (
        (!f.lte || t <= f.lte.getTime()) &&
        (!f.gte || t >= f.gte.getTime()) &&
        (!f.gt || t > f.gt.getTime())
      );
    });
  const lire = (where: Ligne = {}) => h.challenges.filter((c) => convient(c, where));
  return {
    prisma: {
      challengeApporteur: {
        findMany: async (a: { where?: Ligne }) => lire(a.where),
        findFirst: async (a: { where?: Ligne }) => lire(a.where)[0] ?? null,
      },
      challengePalier: { findMany: async () => [], count: async () => 0 },
    },
  };
});

import {
  lireAfficheChallenge,
  lireAnnonceChallenge,
  lireChallengeDuMois,
  lireEncartChallenge,
  lireReglementChallenge,
} from "../challenge-donnees";
import { lireChallengesPublics } from "../challenge-public";

const j = (s: string) => new Date(`${s}T00:00:00.000Z`);
const AUJOURDHUI = "2031-04-25";
const ligne = (id: string, plus: Ligne = {}): Ligne => ({
  id,
  titre: id,
  produit: "journee-ia",
  critere: "facturees_dans_la_periode",
  seuil: 2,
  primeHtCents: 11_100,
  paiementJusquAu: null,
  affiche: null,
  reglement: "Rien n'est attendu de vous.",
  debutLe: j("2031-04-01"),
  finLe: j("2031-04-30"),
  statut: "publie",
  publieAt: j("2031-03-01"),
  archiveAt: null,
  niveau: null,
  version: null,
  suspenduLe: null,
  reserveApresId: null,
  ...plus,
});
const aVenir = { debutLe: j("2031-05-01"), finLe: j("2031-05-31") };
const SUSPENDU = { suspenduLe: j("2031-04-20") };

beforeEach(() => {
  h.challenges = [];
  vi.stubEnv("APPORTEUR_CHALLENGES_ESPACE_ENABLED", "true");
  vi.stubEnv("APPORTEUR_CHALLENGES_PAGE_PUBLIQUE_ENABLED", "true");
});
afterEach(() => {
  vi.unstubAllEnvs();
});

describe.each(["false", "true"])("réglage des niveaux : %s", (paliers) => {
  beforeEach(() => {
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", paliers);
  });

  it("« À venir » : jamais un suspendu, l'autre reste annoncé", async () => {
    h.challenges = [ligne("suspendu", { ...aVenir, ...SUSPENDU })];
    expect(await lireAnnonceChallenge(AUJOURDHUI, null)).toBeNull();
    h.challenges.push(ligne("valable", aVenir));
    const vue = await lireAnnonceChallenge(AUJOURDHUI, null);
    expect(vue?.titre).toBe("valable");
    expect(vue?.suivants).toBeUndefined();
  });

  it("e-mail du contrat : jamais un suspendu, l'autre reste dit", async () => {
    h.challenges = [ligne("suspendu", SUSPENDU)];
    expect(await lireChallengeDuMois(AUJOURDHUI)).toBeNull();
    h.challenges.push(ligne("valable"));
    expect((await lireChallengeDuMois(AUJOURDHUI))?.titre).toBe("valable");
  });

  it.each(["annuel", "demarrage", "cooptation"])(
    "e-mail du contrat : %s n'est pas « le challenge du mois »",
    async (niveau) => {
      vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "true");
      h.challenges = [ligne("autre", { niveau })];
      expect(await lireChallengeDuMois(AUJOURDHUI)).toBeNull();
      h.challenges.push(ligne("sans type", { niveau: null }));
      expect((await lireChallengeDuMois(AUJOURDHUI))?.titre).toBe("sans type");
    },
  );

  it("page publique : jamais un suspendu", async () => {
    h.challenges = [ligne("suspendu", SUSPENDU)];
    const midi = new Date(`${AUJOURDHUI}T10:00:00Z`);
    expect(await lireChallengesPublics(midi)).toEqual([]);
    h.challenges.push(ligne("valable"));
    expect((await lireChallengesPublics(midi)).map((c) => c.titre)).toEqual(["valable"]);
  });

  it("affiche : aucune pour un suspendu", async () => {
    h.challenges = [ligne("suspendu", SUSPENDU)];
    expect(await lireAfficheChallenge("suspendu", AUJOURDHUI)).toBeNull();
  });

  it("encart (et donc la pièce jointe après échange) : marqué suspendu", async () => {
    h.challenges = [ligne("suspendu", SUSPENDU)];
    expect((await lireEncartChallenge(AUJOURDHUI, null))?.suspendu).toBe(true);
  });

  it("page du règlement : la suspension est dite", async () => {
    h.challenges = [ligne("suspendu", SUSPENDU)];
    expect((await lireReglementChallenge("suspendu", AUJOURDHUI))?.suspendu).toBe(true);
    h.challenges = [ligne("valable")];
    expect((await lireReglementChallenge("valable", AUJOURDHUI))?.suspendu).toBeUndefined();
  });
});

it("niveaux allumés : un suspendu ne passe jamais devant un challenge en vigueur", async () => {
  vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "true");
  h.challenges = [ligne("suspendu", SUSPENDU), ligne("valable")];
  expect((await lireEncartChallenge(AUJOURDHUI, null))?.titre).toBe("valable");
});
