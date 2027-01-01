/**
 * Apporteurs à ne pas démarcher, envoyés au CRM : lecture sur un vrai PostgreSQL. Tous les statuts
 * (opposé compris), dossier d'essai et fiche effacée écartés, SIREN absent compté. Base jetable ;
 * données inventées ; le CRM est simulé.
 */
// @vitest-environment node

import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  const brut = process.env["DATABASE_URL"];
  if (!brut) throw new Error("DATABASE_URL absent : ce test exige Postgres");
  const u = new URL(brut);
  if (
    !["localhost", "127.0.0.1", "postgres"].includes(u.hostname) ||
    !/test|axion_ia_ci/i.test(u.pathname)
  )
    throw new Error("REFUS : ce test ne tourne que sur une base jetable.");
  process.env["PII_ENCRYPTION_KEY"] ||= "ab".repeat(32);
  process.env["EMAIL_HASH_SECRET"] ||= "cd".repeat(32);
});
vi.mock("server-only", () => ({}));
vi.mock("@/lib/redis", () => {
  const m = new Map<string, string>();
  return {
    redis: {
      get: async (k: string) => m.get(k) ?? null,
      set: async (k: string, v: string) => (m.set(k, v), "OK"),
    },
  };
});
vi.mock("@/server/crm-sync/alerts", () => ({ alertCrmSync: vi.fn(async () => undefined) }));

import { PREFIXE_NOTE_ESSAI } from "@/features/apporteurs-reseau/dossier-essai";
import { prisma } from "@/lib/prisma";
import { encryptPii } from "@/lib/pii-crypto";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { balayerAbstentionsReseau } from "@/server/crm-sync/reseau-abstention";

const essai = randomUUID().slice(0, 8);
const mail = (n: number) => `exclus-${n}-${essai}@exemple.test`;
// SIREN fictifs, choisis hors de toute donnée réelle.
const S = (n: number) => String(900000000 + n + (parseInt(essai, 16) % 1000) * 1000).slice(0, 9);
const crees: string[] = [];

async function semer(n: number, data: Record<string, unknown>) {
  const a = await prisma.apporteurReseau.create({
    data: {
      prenom: encryptPii(`Prenom${n}`)!,
      nom: encryptPii(`Nom${n}`)!,
      email: encryptPii(mail(n))!,
      emailHash: hashEmailForLookup(mail(n))!,
      ...data,
    },
    select: { id: true },
  });
  crees.push(a.id);
  return a.id;
}

let corps: { entreprises: Record<string, string>[] }[] = [];

beforeAll(async () => {
  await semer(1, { statut: "dossier_en_cours", siren: S(1) });
  await semer(2, { statut: "a_verifier", siren: S(2) });
  await semer(3, { statut: "a_completer", siren: S(3) });
  await semer(4, { statut: "signe", siren: S(4) });
  await semer(5, { statut: "refuse", siren: S(5) });
  await semer(6, { statut: "resilie", siren: S(6) });
  // Opposé : son adresse figure dans la liste d'opposition. Il reste à ne pas démarcher.
  await semer(7, { statut: "signe", siren: S(7) });
  await prisma.emailOpposition.create({ data: { emailHash: hashEmailForLookup(mail(7))! } });
  // Écartés : essai (note de l'équipe), fiche effacée.
  await semer(8, { statut: "signe", siren: S(8), noteInterne: `${PREFIXE_NOTE_ESSAI}x` });
  await semer(9, { statut: "signe", siren: S(9), effaceLe: new Date() });
  // Sans SIREN : compté, pas envoyé.
  await semer(10, { statut: "dossier_en_cours" });

  vi.stubEnv("CRM_SYNC_ENABLED", "true");
  vi.stubEnv("CRM_SYNC_RESEAU_ABSTENTION_ENABLED", "false");
  vi.stubEnv("CRM_SYNC_RESEAU_APPORTEURS_EXCLUS_ENABLED", "true");
  vi.stubEnv("CRM_SYNC_URL", "https://crm.example.test/api/internal/site-sync");
  vi.stubEnv("SITE_SYNC_HMAC_SECRET", "s".repeat(64));
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_u: string, init: RequestInit) => {
      const c = JSON.parse(String(init.body)) as { entreprises: Record<string, string>[] };
      corps.push(c);
      return new Response(JSON.stringify({ recues: c.entreprises.length, ajoutees: 0 }), {
        status: 200,
      });
    }),
  );
});
afterAll(async () => {
  await prisma.emailOpposition.deleteMany({ where: { emailHash: hashEmailForLookup(mail(7))! } });
  await prisma.apporteurReseau.deleteMany({ where: { id: { in: crees } } });
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  await prisma.$disconnect();
});

describe("apporteurs exclus du CRM, sur PostgreSQL", () => {
  it("tous les statuts partent sans fin ; essai, effacé et sans SIREN non", async () => {
    corps = [];
    const bilan = await balayerAbstentionsReseau(new Date());
    expect(bilan.arret).toBeNull();
    const lignes = corps.flatMap((c) => c.entreprises);
    const sirens = new Set(lignes.map((l) => l["siren"]));
    for (const n of [1, 2, 3, 4, 5, 6, 7]) expect(sirens.has(S(n)), `apporteur ${n}`).toBe(true);
    for (const n of [8, 9]) expect(sirens.has(S(n)), `apporteur ${n}`).toBe(false);
    expect(lignes.every((l) => l["fin_le"] === undefined)).toBe(true);
    const c = bilan.apporteurs!;
    expect(c.essais).toBeGreaterThanOrEqual(1);
    expect(c.effaces).toBeGreaterThanOrEqual(1);
    expect(c.sansSiren).toBeGreaterThanOrEqual(1);
    expect(c.lus).toBe(c.envoyees + c.sansSiren + c.sirenMalForme + c.essais + c.effaces);
    expect(c.recues).toBe(lignes.length);
  });
});
