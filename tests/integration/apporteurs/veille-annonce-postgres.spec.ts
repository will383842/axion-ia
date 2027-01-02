/**
 * Lot A9 : la veille de l'annonce contre un vrai Postgres, base jetable NEUVE. Le nombre annoncé au préavis est
 * celui des personnes que l'envoi sert ensuite. Dates et personnes INVENTÉES.
 *
 *   DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/veille-annonce-postgres.spec.ts
 */
import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  alertes: [] as Array<{ code: string; jobId: string; message: string }>,
  envois: [] as Array<{ entityId?: string; jobId?: string }>,
}));
vi.mock("@/features/apporteurs-reseau/envois", async (original) => ({
  ...(await original<typeof import("@/features/apporteurs-reseau/envois")>()),
  envoyer: async (e: (typeof h.envois)[number]) => {
    h.envois.push(e);
    return "envoye";
  },
}));
vi.mock("@/features/apporteurs-reseau/alerte-interne", () => ({
  alerteInterne: async (a: (typeof h.alertes)[number]) => {
    if (h.alertes.some((x) => x.jobId === a.jobId)) return false;
    h.alertes.push(a);
    return true;
  },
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

const D = (j: string, heure = "07:00") => new Date(`${j}T${heure}:00.000Z`);

describe.skipIf(!jetable)("veille de l'annonce", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let etape: typeof import("@/features/apporteurs-reseau/etape-annonce-challenge");
  let veille: typeof import("@/features/apporteurs-reseau/challenge-alerte-annonce");
  const id = randomUUID();
  const personnes: string[] = [];

  const personne = async (plus: Record<string, unknown> = {}) => {
    const pid = randomUUID();
    await prisma.apporteurReseau.create({
      data: {
        id: pid,
        prenom: "Alex",
        nom: "Essai",
        email: `${pid}@exemple.invalid`,
        emailHash: pid,
        statut: "signe",
        siren: "123456789",
        signeParSocieteAt: D("2031-01-10"),
        ...plus,
      },
    });
    personnes.push(pid);
    return pid;
  };
  const message = (code: string) => h.alertes.find((a) => a.code === code)?.message ?? "";

  beforeAll(async () => {
    for (const n of ["ANNONCE", "PRIMES", "PALIERS"])
      vi.stubEnv(`APPORTEUR_CHALLENGES_${n}_ENABLED`, "true");
    ({ prisma } = await import("@/lib/prisma"));
    etape = await import("@/features/apporteurs-reseau/etape-annonce-challenge");
    veille = await import("@/features/apporteurs-reseau/challenge-alerte-annonce");
    await prisma.challengeApporteur.create({
      data: {
        id,
        titre: "Challenge d'essai de juin",
        debutLe: D("2031-06-01", "00:00"),
        finLe: D("2031-06-30", "00:00"),
        produit: "journee-ia",
        critere: "facturees_dans_la_periode",
        seuil: 1,
        primeHtCents: 11_000,
        reglement: "Règlement d'essai.",
        statut: "publie",
        publieAt: D("2031-04-01"),
        annonceDecision: "a_envoyer",
        annonceDecideeAt: D("2031-04-01"),
      },
    });
    for (let n = 0; n < 12; n += 1) await personne();
    // Écartés par l'envoi : contrat fini, signé trop tard, opposé.
    await personne({ resilieAt: D("2031-03-01") });
    await personne({ signeParSocieteAt: D("2031-05-25") });
    const oppose = await personne();
    await prisma.apporteurReseauOpposition.create({
      data: { apporteurId: oppose, opposeeLe: D("2031-02-01"), source: "crm_optout" },
    });
  });
  afterAll(async () => {
    vi.unstubAllEnvs();
    await prisma.$disconnect();
  });

  it("le préavis compte exactement ceux que l'envoi sert", async () => {
    await veille.etapeVeilleAnnonce(D("2031-05-10"));
    await veille.etapeVeilleAnnonce(D("2031-05-10"));
    expect(h.alertes.map((a) => a.code)).toEqual(["challenge_veille_preavis"]);
    expect(message("challenge_veille_preavis")).toContain("Destinataires : 12 personnes.");
    expect(h.envois).toEqual([]);
    expect(await prisma.challengeAnnonce.count()).toBe(0);

    await etape.etapeAnnonceChallenge(D("2031-05-20"));
    expect(h.envois).toHaveLength(12);
    expect(new Set(h.envois.map((e) => e.entityId)).size).toBe(12);
  });

  it("le lendemain : le bilan lit le journal ; la fin de série se lit en base", async () => {
    await prisma.emailLog.createMany({
      data: h.envois.map((e, i) => ({
        template: "apporteur-challenge-annonce",
        recipient: "essai@exemple.invalid",
        jobId: e.jobId!,
        status: i === 0 ? ("failed" as const) : ("sent" as const),
      })),
    });
    h.alertes.length = 0;
    await veille.etapeVeilleAnnonce(D("2031-05-21"));
    expect(message("challenge_veille_bilan")).toContain(
      "Parti à 11 personnes. Refusé pour 1. Reste 0.",
    );
    await veille.etapeVeilleAnnonce(D("2031-05-22"));
    expect(h.alertes.map((a) => a.code)).toEqual([
      "challenge_veille_bilan",
      "challenge_veille_fin_de_serie",
    ]);
  });
});
