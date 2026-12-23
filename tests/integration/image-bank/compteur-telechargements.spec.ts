/**
 * @vitest-environment node
 * Le compteur de téléchargements de la galerie avance sur une vraie base Postgres.
 *
 * La requête brute comparait `id` (UUID) à un paramètre texte : Postgres refusait
 * (`uuid = text`) et l'erreur était avalée. Un faux client Prisma ne voit pas ce défaut.
 *
 * Opt-in : `COMPTEUR_TEST_DATABASE_URL` doit pointer une base JETABLE. La table est créée
 * dans un schéma neuf, supprimé à la fin. Sans la variable, le fichier est ignoré.
 */
import { NextRequest } from "next/server";
import { PrismaClient } from "../../../prisma/generated/client";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const URL_BASE = process.env["COMPTEUR_TEST_DATABASE_URL"];
const SCHEMA = `compteur_test_${process.pid}`;
const ID = "11111111-1111-4111-8111-111111111111";

const base = vi.hoisted(() => ({ client: null as unknown }));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    imageAsset: {
      findFirst: async () => ({
        id: "11111111-1111-4111-8111-111111111111",
        filePath: "/image-bank/x",
        watermarkEnabled: false,
        createdAt: new Date("2026-01-01T00:00:00Z"),
        translations: [{ slug: "photo" }],
      }),
    },
    imageDownloadLog: { create: async () => ({}) },
    $executeRaw: (...args: [TemplateStringsArray, ...unknown[]]) =>
      (base.client as PrismaClient).$executeRaw(...args),
  },
}));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: async () => ({ allowed: true, remaining: 9, resetAt: 0 }),
}));
vi.mock("@/server/image-bank/utils/ip-hash", () => ({ hashImageBankIp: () => "h" }));
vi.mock("node:fs/promises", () => ({ default: { readFile: async () => Buffer.from("image") } }));

describe.skipIf(!URL_BASE)("compteur de téléchargements (Postgres)", () => {
  let db: PrismaClient;
  beforeAll(async () => {
    const u = new URL(URL_BASE!);
    u.searchParams.set("schema", SCHEMA);
    db = new PrismaClient({ datasources: { db: { url: u.toString() } } });
    base.client = db;
    await db.$executeRawUnsafe(`CREATE SCHEMA "${SCHEMA}"`);
    // Mêmes types que la migration `20260516142017_add_image_bank_tables`.
    await db.$executeRawUnsafe(
      `CREATE TABLE "${SCHEMA}".image_assets (id UUID PRIMARY KEY, download_count INTEGER NOT NULL DEFAULT 0)`,
    );
    await db.$executeRawUnsafe(`INSERT INTO "${SCHEMA}".image_assets (id) VALUES ('${ID}')`);
  });
  afterAll(async () => {
    if (!db) return;
    await db.$executeRawUnsafe(`DROP SCHEMA "${SCHEMA}" CASCADE`);
    await db.$disconnect();
  });

  it("un téléchargement ajoute 1 au compteur", async () => {
    const { GET } = await import("../../../src/app/[locale]/galerie/[slug]/telecharger/route");
    const reponse = await GET(new NextRequest("http://localhost/fr/galerie/photo/telecharger"), {
      params: Promise.resolve({ locale: "fr", slug: "photo" }),
    });
    expect(reponse.status).toBe(200);
    await vi.waitFor(
      async () => {
        const [ligne] = await db.$queryRawUnsafe<{ download_count: number }[]>(
          `SELECT download_count FROM "${SCHEMA}".image_assets`,
        );
        expect(ligne?.download_count).toBe(1);
      },
      { timeout: 5_000 },
    );
  });
});
