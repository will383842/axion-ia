/**
 * Le verrou d'une prime contre un vrai Postgres : « garder » et « confirmer la reprise » lancés ensemble.
 * Un seul gagne : jamais une prime validée dont la commission est annulée. Données FICTIVES.
 *
 *   DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/prime-challenge-verrou-postgres.spec.ts
 *
 * Sème ses propres lignes et les supprime. Sans `DATABASE_URL` jetable, il est sauté.
 */
import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "adm-1", role: "super_admin" } }) }));
vi.mock("@/features/apporteurs-reseau/avoir-client", async (original) => ({
  ...(await original<typeof import("@/features/apporteurs-reseau/avoir-client")>()),
  prevenirAjustement: vi.fn(),
  prevenirRetenue: vi.fn(),
}));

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

describe.skipIf(!jetable)("verrou d'une prime sur Postgres réel", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let actions: typeof import("@/features/apporteurs-reseau/actions-primes-console");
  const apporteurId = randomUUID();
  const challengeId = randomUUID();
  const primeId = randomUUID();

  beforeAll(async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_CONSOLE_ENABLED", "true");
    vi.stubEnv("APPORTEUR_CHALLENGES_PRIMES_ENABLED", "true");
    ({ prisma } = await import("@/lib/prisma"));
    actions = await import("@/features/apporteurs-reseau/actions-primes-console");
    await prisma.apporteurReseau.create({
      data: {
        id: apporteurId,
        prenom: "Alex",
        nom: "Essai",
        email: `${apporteurId}@exemple.invalid`,
        emailHash: apporteurId,
        statut: "signe",
        signeParSocieteAt: new Date("2026-01-02T10:00:00Z"),
      },
    });
    await prisma.challengeApporteur.create({
      data: {
        id: challengeId,
        titre: "Challenge d'essai",
        debutLe: new Date("2020-01-01"),
        finLe: new Date("2020-01-31"),
        paiementJusquAu: new Date("2020-03-31"),
        produit: "journee-ia",
        critere: "facturees_dans_la_periode",
        seuil: 2,
        primeHtCents: 1_000,
        reglement: "Règlement d'essai.",
        statut: "publie",
        publieAt: new Date("2020-01-01"),
      },
    });
    await prisma.challengePrime.create({
      data: {
        id: primeId,
        challengeId,
        apporteurId,
        statut: "a_reprendre",
        atteintLe: new Date("2020-01-15"),
        nbJournees: 2,
        preuves: [],
      },
    });
  });

  afterAll(async () => {
    vi.unstubAllEnvs();
    if (!prisma) return;
    // Une prime ne se supprime pas (déclencheur de la base) : levé pour ce seul ménage d'essai.
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SET LOCAL session_replication_role = replica`;
      await tx.challengePrime.deleteMany({ where: { challengeId } });
      await tx.challengeApporteur.deleteMany({ where: { id: challengeId } });
    });
    await prisma.commissionApporteur.deleteMany({ where: { apporteurId } });
    await prisma.apporteurReseau.deleteMany({ where: { id: apporteurId } });
    await prisma.$disconnect();
  });

  it("garder et confirmer ensemble, 20 fois : une seule décision, cohérente avec l'argent", async () => {
    for (let i = 0; i < 20; i++) {
      const commission = await prisma.commissionApporteur.create({
        data: {
          apporteurId,
          factureId: randomUUID(),
          activite: "prime_challenge",
          palier: `challenge:${challengeId}`,
          factureHtCents: 0,
          montantCents: 1_000,
          statut: "due",
          litigeDepuis: new Date(),
          litigeMotif: "[prime à reprendre] essai",
        },
      });
      const etat = { statut: "a_reprendre", commissionId: commission.id, motif: null };
      await prisma.challengePrime.update({ where: { id: primeId }, data: etat });
      const gestes = [
        () => actions.garderPrime(primeId, "essai garder"),
        () => actions.confirmerReprisePrime(primeId, "essai confirmer"),
      ];
      if (i % 2) gestes.reverse();
      const r = await Promise.all(gestes.map((g) => g()));
      expect(r.filter((x) => x.ok)).toHaveLength(1);
      const prime = await prisma.challengePrime.findUniqueOrThrow({ where: { id: primeId } });
      const apres = await prisma.commissionApporteur.findUniqueOrThrow({
        where: { id: commission.id },
      });
      expect([prime.statut, apres.statut]).toEqual(
        prime.statut === "validee" ? ["validee", "due"] : ["reprise", "annulee"],
      );
    }
  });

  it.each(["garder", "confirmer"] as const)(
    "%s attend le verrou de la prime tenu par un autre geste",
    async (geste) => {
      const commission = await prisma.commissionApporteur.create({
        data: {
          apporteurId,
          factureId: randomUUID(),
          activite: "prime_challenge",
          palier: `challenge:${challengeId}`,
          factureHtCents: 0,
          montantCents: 1_000,
          statut: "due",
        },
      });
      await prisma.challengePrime.update({
        where: { id: primeId },
        data: { statut: "a_reprendre", commissionId: commission.id, motif: null },
      });
      let fini = false;
      let enCours: Promise<{ ok: boolean }> | undefined;
      await prisma.$transaction(
        async (tx) => {
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`prime-challenge:${primeId}`}))`;
          enCours = (
            geste === "garder"
              ? actions.garderPrime(primeId, "essai")
              : actions.confirmerReprisePrime(primeId, "essai")
          ).finally(() => {
            fini = true;
          });
          await new Promise((r) => setTimeout(r, 1_500));
          expect(fini).toBe(false);
        },
        { timeout: 10_000 },
      );
      expect((await enCours!).ok).toBe(true);
    },
  );
});
