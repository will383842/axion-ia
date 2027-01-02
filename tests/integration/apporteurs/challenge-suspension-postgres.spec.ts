/**
 * Suspendre et reprendre un challenge contre un vrai Postgres : courses entre gestes, annonce en vol,
 * lectures. Données FICTIVES. Sans base jetable, il est sauté.
 *
 *   DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/challenge-suspension-postgres.spec.ts
 */
import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const url = process.env["DATABASE_URL"];
const jetable = (() => {
  if (!url) return false;
  try {
    const u = new URL(url);
    const base = decodeURIComponent(u.pathname.replace(/^\//, ""));
    return (
      ["localhost", "127.0.0.1", "postgres"].includes(u.hostname) &&
      (/test/i.test(base) || base === "axion_ia_ci") &&
      process.env["NODE_ENV"] !== "production"
    );
  } catch {
    return false;
  }
})();

vi.mock("@/lib/pii-crypto", async (o) => ({
  ...(await o<object>()),
  decryptPii: (x: string) => x,
}));
vi.mock("@/features/apporteurs-reseau/alerte-interne", () => ({
  alerteInterne: vi.fn(async () => true),
}));
vi.mock("@/features/apporteurs-reseau/commissions", () => ({ dejaEnvoye: async () => false }));
vi.mock("@/features/apporteurs-reseau/jeton", () => ({
  urlDossier: () => "https://exemple.test",
}));
vi.mock("@/features/apporteurs-reseau/retrait", () => ({ idsRetires: async () => new Set() }));
const h = vi.hoisted(() => ({
  envois: [] as string[],
  surEnvoi: null as null | (() => Promise<void>),
}));
vi.mock("@/features/apporteurs-reseau/envois", () => ({
  envoyer: async (a: { entityId: string }) => {
    h.envois.push(a.entityId);
    if (h.envois.length === 1) await h.surEnvoi?.();
    return "envoye";
  },
}));

let prisma: typeof import("@/lib/prisma").prisma;
let d_: typeof import("@/features/apporteurs-reseau/challenge-donnees");
let s_: typeof import("@/features/apporteurs-reseau/challenge-suspension");
let etapeAnnonceChallenge: typeof import("@/features/apporteurs-reseau/etape-annonce-challenge").etapeAnnonceChallenge;
const challenges: string[] = [];
const fiches: string[] = [];
const j = (n: number) =>
  new Date(new Date(Date.now() + n * 864e5).toISOString().slice(0, 10) + "T00:00:00Z");
const creer = async (o: object = {}) => {
  const c = await prisma.challengeApporteur.create({
    data: {
      titre: "Essai",
      debutLe: j(-5),
      finLe: j(20),
      paiementJusquAu: j(60),
      produit: "journee-ia",
      critere: "facturees_dans_la_periode",
      seuil: 2,
      primeHtCents: 22200,
      reglement: "Rien n'est attendu de vous.",
      statut: "publie",
      publieAt: new Date(),
      ...o,
    },
  });
  challenges.push(c.id);
  return c;
};
const creerFiche = async (o: object = {}) => {
  const id = randomUUID();
  fiches.push(id);
  return prisma.apporteurReseau.create({
    data: {
      id,
      prenom: "Fictif",
      nom: "Fictif",
      email: `${id}@exemple.invalid`,
      emailHash: id,
      statut: "signe",
      ...o,
    },
  });
};
// La base migrée interdit de supprimer (journal en ajout seul, challenge publié) : les challenges de
// l'essai sont archivés et datés d'avant toute période lue, les fiches retirées du réseau.
const nettoyer = async () => {
  await prisma.challengeApporteur.updateMany({
    where: { id: { in: challenges.splice(0) } },
    data: { statut: "archive", annonceDecision: "annulee" },
  });
  await prisma.apporteurReseau.updateMany({
    where: { id: { in: fiches.splice(0) } },
    data: { statut: "resilie" },
  });
};
const v = async (id: string) =>
  (await prisma.challengeApporteur.findUniqueOrThrow({ where: { id } })).majAt.toISOString();
const lire = (id: string) => prisma.challengeApporteur.findUniqueOrThrow({ where: { id } });
beforeAll(async () => {
  if (!jetable) return;
  ({ prisma } = await import("@/lib/prisma"));
  d_ = await import("@/features/apporteurs-reseau/challenge-donnees");
  s_ = await import("@/features/apporteurs-reseau/challenge-suspension");
  ({ etapeAnnonceChallenge } =
    await import("@/features/apporteurs-reseau/etape-annonce-challenge"));
});
beforeEach(async () => {
  if (!jetable) return;
  h.envois = [];
  h.surEnvoi = null;
  await nettoyer();
  for (const k of ["PALIERS", "ESPACE", "CONSOLE", "ANNONCE", "PRIMES"])
    vi.stubEnv(`APPORTEUR_CHALLENGES_${k}_ENABLED`, "true");
});
afterAll(async () => {
  if (jetable) await nettoyer();
});
const pose = async (p: Promise<{ ok: boolean }>) =>
  p.then(
    (r) => r.ok,
    () => false,
  );
describe.skipIf(!jetable)("suspension sur Postgres réel", () => {
  it("courses : 20 doubles clics de suspension, puis de reprise : un seul effet et une trace chacun", async () => {
    for (let i = 0; i < 20; i++) {
      const c = await creer();
      const x = await v(c.id);
      const r = await Promise.all([
        pose(s_.suspendreChallenge(c.id, "a", x, "un")),
        pose(s_.suspendreChallenge(c.id, "b", x, "deux")),
      ]);
      expect(r.filter(Boolean)).toHaveLength(1);
      const y = await v(c.id);
      const s = await Promise.all([
        pose(s_.reprendreChallenge(c.id, "a", y)),
        pose(s_.reprendreChallenge(c.id, "b", y)),
      ]);
      expect(s.filter(Boolean)).toHaveLength(1);
      expect(await prisma.challengeHistorique.count({ where: { objetId: c.id } })).toBe(2);
    }
  });
  it("courses : suspendre contre décider l'annonce : jamais suspendu ET à envoyer", async () => {
    let mal = 0;
    for (let i = 0; i < 40; i++) {
      const c = await creer();
      const x = await v(c.id);
      await Promise.all([
        pose(s_.suspendreChallenge(c.id, "a", x, "un")),
        pose(d_.deciderAnnonce(c.id, "b", j(0).toISOString().slice(0, 10))),
      ]);
      const l = await lire(c.id);
      if (l.suspenduLe && l.annonceDecision === "a_envoyer") mal++;
    }
    expect(mal).toBe(0);
  });
  it("course forcée : la décision d'annoncer a lu la ligne AVANT la suspension", async () => {
    const c = await creer();
    let fait = false;
    const vrai = prisma.$transaction.bind(prisma);
    const esp = vi.spyOn(prisma, "$transaction").mockImplementation((async (...a: unknown[]) => {
      if (!fait) {
        fait = true;
        await s_.suspendreChallenge(c.id, "a", await v(c.id), "x");
      }
      return (vrai as (...x: unknown[]) => unknown)(...a);
    }) as never);
    await d_.deciderAnnonce(c.id, "b", j(0).toISOString().slice(0, 10));
    esp.mockRestore();
    const l = await lire(c.id);
    expect(l.suspenduLe && l.annonceDecision === "a_envoyer").toBeFalsy();
  });
  it("suspension pendant la vague : aucun envoi après la suspension", async () => {
    const c = await creer({ annonceDecision: "a_envoyer", annonceDecideeAt: j(-1) });
    for (let i = 0; i < 5; i++) await creerFiche({ signeParSocieteAt: j(-90) });
    h.surEnvoi = async () => {
      await s_.suspendreChallenge(c.id, "a", await v(c.id), "montant faux");
    };
    await etapeAnnonceChallenge(new Date());
    expect(h.envois.length).toBe(1);
  });
  it("vague entamée, suspendue puis reprise : l'annonce peut être décidée de nouveau", async () => {
    const c = await creer({ annonceDecision: "a_envoyer", annonceDecideeAt: j(-1) });
    const a = await creerFiche();
    await prisma.challengeAnnonce.create({
      data: { challengeId: c.id, apporteurId: a.id, issue: "envoye" },
    });
    await s_.suspendreChallenge(c.id, "a", await v(c.id), "x");
    await s_.reprendreChallenge(c.id, "a", await v(c.id));
    const r = await d_.deciderAnnonce(c.id, "a", j(0).toISOString().slice(0, 10));
    expect(r.ok).toBe(true);
  });
  for (const suspenduLe of [null, new Date()])
    it(`deux challenges, l'un ${suspenduLe ? "SUSPENDU" : "en vigueur (témoin)"}`, async () => {
      const d = (x: string) => new Date(x + "T00:00:00Z");
      const auj = j(0).toISOString().slice(0, 10);
      await creer({ titre: "Bon", debutLe: j(-20) });
      await creer({ titre: "Autre", suspenduLe });
      await creer({
        titre: "Autre à venir",
        debutLe: d("2031-05-01"),
        finLe: d("2031-05-31"),
        paiementJusquAu: d("2031-07-31"),
        suspenduLe,
      });
      await creer({
        titre: "Bon à venir",
        debutLe: d("2031-05-02"),
        finLe: d("2031-06-30"),
        paiementJusquAu: d("2031-07-31"),
      });
      expect((await d_.lireEncartChallenge(auj, null))?.suspendu).toBeUndefined();
      expect((await d_.lireChallengeDuMois(auj))?.titre).toBeTruthy();
      expect((await d_.lireAnnonceChallenge("2031-04-25", null))?.titre).toBeTruthy();
    });
  it("suspendu puis terminé et archivé : état lisible", async () => {
    const c = await creer({ debutLe: j(-40), finLe: j(-3), suspenduLe: new Date() });
    expect((await d_.archiverChallenge(c.id, "a")).ok).toBe(true);
    expect((await s_.reprendreChallenge(c.id, "a", await v(c.id))).ok).toBe(true);
  });
});
