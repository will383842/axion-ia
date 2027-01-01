// Lot A2 : un rattrapage suivi du passage normal ne donne ni second e-mail d'annonce ni seconde prime.
// Les deux vraies étapes du passage sont jouées deux fois sur une base en mémoire. Valeurs fictives.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { A1, commande, type Etat } from "./challenge-constat-faux";

type Ligne = Record<string, unknown>;
const h = vi.hoisted(() => ({
  e: null as unknown as Etat,
  annonces: [] as Ligne[],
  lignes: [] as Ligne[],
  envois: [] as Ligne[],
}));

vi.mock("@/lib/prisma", async () => {
  const f = await import("./challenge-constat-faux");
  h.e = f.neuf();
  const base = f.creerPrisma(h.e) as unknown as Record<string, Record<string, unknown>>;
  const annonceur = {
    id: "a9000000-0000-4000-8000-000000000009",
    prenom: "Prenom",
    nom: "Nom",
    noteInterne: null,
    email: "a9@exemple.test",
    versionLien: 1,
    statut: "signe",
    signeParSocieteAt: new Date("2026-11-01T10:00:00Z"),
    resilieAt: null,
    effaceLe: null,
    siren: "123456789",
  };
  // L'annonce lit ses propres challenges (en mémoire), le constat ceux du faux partagé.
  let lectureAnnonce = false;
  const challenges = base["challengeApporteur"]!;
  const lireConstat = challenges["findMany"] as (a: unknown) => Promise<unknown>;
  const lireUn = challenges["findUnique"] as (a: unknown) => Promise<unknown>;
  const ecrire = challenges["updateMany"] as (a: unknown) => Promise<unknown>;
  return {
    prisma: {
      ...base,
      challengeApporteur: {
        ...challenges,
        findMany: async (a: { where?: Ligne }) => {
          lectureAnnonce = a?.where?.["annonceDecision"] !== undefined;
          if (!lectureAnnonce) return lireConstat(a);
          return h.annonces.filter((c) => c["annonceDecision"] === "a_envoyer");
        },
        findUnique: async (a: { where: { id: string } }) =>
          h.annonces.find((c) => c["id"] === a.where.id) ?? (lireUn ? lireUn(a) : null),
        updateMany: async (a: { where: Ligne; data: Ligne }) => {
          const c = h.annonces.find((x) => x["id"] === a.where["id"]);
          if (!c) return ecrire(a);
          Object.assign(c, a.data);
          return { count: 1 };
        },
      },
      apporteurReseau: {
        ...base["apporteurReseau"],
        findMany: async () => [annonceur],
      },
      apporteurReseauOpposition: { findMany: async () => [] },
      apporteurControleRegistre: { findMany: async () => [] },
      challengeAnnonce: {
        findMany: async () => h.lignes,
        create: async (a: { data: Ligne }) => void h.lignes.push(a.data),
      },
    },
  };
});
vi.mock("../paiement-integral", () => ({
  lirePaiementsIntegrauxParFacture: async (ids: string[]) =>
    new Map(ids.map((i) => [i, h.e.paiements.get(i) ?? null])),
}));
vi.mock("../retrait", () => ({ idsRetires: async () => new Set() }));
vi.mock("../commissions", () => ({ dejaEnvoye: async () => false }));
vi.mock("../envois", () => ({
  envoyer: async (e: Ligne) => {
    h.envois.push(e);
    return "envoye";
  },
}));
vi.mock("../alerte-interne", () => ({ alerteInterne: async () => true }));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));
vi.mock("../jeton", () => ({ urlDossier: (id: string) => `https://exemple.test/dossier/${id}` }));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string) => v }));

import { constaterChallenges } from "../challenge-constat";
import { etapeAnnonceChallenge } from "../etape-annonce-challenge";

beforeEach(() => {
  h.annonces = [
    {
      id: "c0000000-0000-4000-8000-000000000001",
      statut: "publie",
      titre: "Prime de janvier",
      debutLe: new Date("2027-01-01T00:00:00Z"),
      finLe: new Date("2027-01-31T00:00:00Z"),
      paiementJusquAu: null,
      produit: "journee-ia",
      critere: "facturees_dans_la_periode",
      seuil: 3,
      primeHtCents: 200_000,
      reglement: "Texte du règlement.",
      annonceDecision: "a_envoyer",
      annonceDecideeAt: new Date("2026-12-15T10:00:00Z"),
      annonceTermineeAt: null,
    },
  ];
  h.lignes = [];
  h.envois = [];
  h.e.primes = [];
  vi.stubEnv("APPORTEUR_CHALLENGES_ANNONCE_ENABLED", "true");
});
afterEach(() => vi.unstubAllEnvs());

describe("rattrapage puis passage normal", () => {
  it("un seul e-mail d'annonce", async () => {
    await etapeAnnonceChallenge(new Date("2026-12-20T07:20:00Z"));
    await etapeAnnonceChallenge(new Date("2026-12-21T07:00:00Z"));
    expect(h.envois).toHaveLength(1);
  });

  it("une seule prime", async () => {
    commande(h.e, { apporteurId: A1, journees: 10 });
    await constaterChallenges(new Date("2027-01-01T07:20:00Z"));
    await constaterChallenges(new Date("2027-01-02T07:00:00Z"));
    expect(h.e.primes).toHaveLength(1);
  });
});
