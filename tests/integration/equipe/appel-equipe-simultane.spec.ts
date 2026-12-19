/**
 * @vitest-environment node
 * Deux envois SIMULTANÉS de « noter un appel » sur une vraie base Postgres : un seul passe, l'autre est refusé
 * (même clé d'envoi : « déjà enregistré » ; clés différentes sur la même dernière ligne vue : « conflit »).
 *
 * Opt-in : `APPEL_TEST_DATABASE_URL` doit pointer une base JETABLE. Les deux tables sont créées dans un schéma neuf,
 * supprimé à la fin ; rien d'autre n'est touché. Sans la variable, le fichier est ignoré.
 */
import { readFileSync } from "node:fs";
import { PrismaClient } from "../../../prisma/generated/client";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const URL_BASE = process.env["APPEL_TEST_DATABASE_URL"];
const SCHEMA = `appel_test_${process.pid}`;
const D = "11111111-1111-4111-8111-111111111111";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/server/email/opposition", () => ({ enregistrerOppositionPourAdresse: vi.fn() }));

describe.skipIf(!URL_BASE)("noter un appel : envois simultanés (Postgres)", () => {
  let db: PrismaClient;
  beforeAll(async () => {
    process.env["PII_ENCRYPTION_KEY"] = "ab".repeat(32);
    const admin = new PrismaClient({ datasources: { db: { url: URL_BASE! } } });
    await admin.$executeRawUnsafe(`CREATE SCHEMA "${SCHEMA}"`);
    await admin.$disconnect();
    const u = new URL(URL_BASE!);
    u.searchParams.set("schema", SCHEMA);
    db = new PrismaClient({ datasources: { db: { url: u.toString() } } });
    await db.$executeRawUnsafe(`CREATE TABLE team_member_demandes (
      id UUID PRIMARY KEY, submission_id UUID NOT NULL, member_id UUID NOT NULL, apporteur_id UUID,
      rappel_axion_at TIMESTAMPTZ(3), rappel_axion_par VARCHAR(64), rappel_axion_issue VARCHAR(20),
      issue VARCHAR(20) NOT NULL DEFAULT 'en_cours', issue_at TIMESTAMPTZ(3),
      campagne_exclue_at TIMESTAMPTZ(3), campagne_exclue_motif VARCHAR(20), campagne_exclue_par VARCHAR(64), maj_at TIMESTAMPTZ(3) NOT NULL DEFAULT now())`);
    // Le DDL de la table du journal est celui de la migration, sans le reste.
    const sql = readFileSync(
      new URL(
        "../../../prisma/migrations/20261218100000_demandes_appel_reel/migration.sql",
        import.meta.url,
      ),
      "utf8",
    );
    const bloc = sql.slice(
      sql.indexOf("CREATE TABLE IF NOT EXISTS"),
      sql.indexOf('ALTER TABLE "team_member_demandes"'),
    );
    for (const s of bloc.split(/;\s*\n/).filter((x) => x.includes("CREATE"))) {
      await db.$executeRawUnsafe(s.replace(/^(--[^\n]*\n)+/, ""));
    }
    await db.$executeRawUnsafe(
      `INSERT INTO team_member_demandes (id, submission_id, member_id) VALUES ('${D}', gen_random_uuid(), gen_random_uuid())`,
    );
  });
  afterAll(async () => {
    if (!db) return;
    await db.$executeRawUnsafe(`DROP SCHEMA "${SCHEMA}" CASCADE`);
    await db.$disconnect();
  });

  const entree = (cle: string) => ({
    demandeId: D,
    cleEnvoi: cle,
    derniereLigneId: null,
    resultat: "parle",
    moyen: "telephone",
    souhait: "rappel",
    motifRien: null,
    rappelLe: null,
    resume: null,
  });
  const lignes = async () =>
    Number(
      (
        await db.$queryRawUnsafe<{ n: bigint }[]>(
          `SELECT count(*) AS n FROM team_member_demande_appels`,
        )
      )[0]!.n,
    );

  async function deux(a: unknown, b: unknown) {
    const { enregistrerAppel, depsParDefaut } =
      await import("@/server/equipe/demandes/appel-equipe");
    const deps = {
      ...depsParDefaut({
        session: async () => ({ userId: "admin-1", role: "admin" }),
        interrupteur: async () => true,
        revalider: () => undefined,
      }),
      db: db as never,
    };
    const chemin = (s: string) => s;
    return Promise.all([enregistrerAppel(a, deps, chemin), enregistrerAppel(b, deps, chemin)]);
  }

  it("même clé d'envoi : une ligne, un refus « deja_enregistre »", async () => {
    const cle = "22222222-2222-4222-8222-222222222222";
    const r = await deux(entree(cle), entree(cle));
    expect(r.filter((x) => x.ok)).toHaveLength(1);
    expect(r.find((x) => !x.ok)).toMatchObject({ code: "deja_enregistre" });
    expect(await lignes()).toBe(1);
  });

  it("deux clés, même dernière ligne vue : une ligne de plus, un refus « conflit »", async () => {
    const avant = await lignes();
    const vue = (
      await db.$queryRawUnsafe<{ id: string }[]>(
        `SELECT id::text AS id FROM team_member_demande_appels ORDER BY declare_at DESC, id DESC LIMIT 1`,
      )
    )[0]!.id;
    const e = (c: string) => ({ ...entree(c), derniereLigneId: vue });
    const r = await deux(
      e("33333333-3333-4333-8333-333333333333"),
      e("44444444-4444-4444-8444-444444444444"),
    );
    expect(r.filter((x) => x.ok)).toHaveLength(1);
    expect(r.find((x) => !x.ok)).toMatchObject({ code: "conflit" });
    expect(await lignes()).toBe(avant + 1);
  });
});
