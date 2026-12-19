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
import { encryptPii } from "../../../src/lib/pii-crypto";

const URL_BASE = process.env["APPEL_TEST_DATABASE_URL"];
const SCHEMA = `appel_test_${process.pid}`;
const D = "11111111-1111-4111-8111-111111111111";
const D2 = "55555555-5555-4555-8555-555555555555";
const D3 = "66666666-6666-4666-8666-666666666666";
const S2 = "77777777-7777-4777-8777-777777777777";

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
      campagne_exclue_at TIMESTAMPTZ(3), campagne_exclue_motif VARCHAR(20), campagne_exclue_par VARCHAR(64), appel_contact_id UUID, maj_at TIMESTAMPTZ(3) NOT NULL DEFAULT now())`);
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
    await db.$executeRawUnsafe(
      `CREATE TABLE submissions (id UUID PRIMARY KEY, contact_email TEXT)`,
    );
    await db.$executeRawUnsafe(
      `INSERT INTO submissions VALUES ('${S2}', '${encryptPii("client@example.test")}')`,
    );
    // D2 : déjà écartée de la campagne pour un autre motif ; D3 : en cours, avec un rappel « pas joint ».
    await db.$executeRawUnsafe(
      `INSERT INTO team_member_demandes (id, submission_id, member_id, campagne_exclue_at, campagne_exclue_motif)
       VALUES ('${D2}', '${S2}', gen_random_uuid(), now(), 'autre')`,
    );
    await db.$executeRawUnsafe(
      `INSERT INTO team_member_demandes (id, submission_id, member_id) VALUES ('${D3}', '${S2}', gen_random_uuid())`,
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

  async function une(fn: "enregistrerAppel" | "corrigerLigne", ...args: unknown[]) {
    const m = await import("@/server/equipe/demandes/appel-equipe");
    const opposer = vi.fn(async () => ({ ok: true }));
    const deps = {
      ...m.depsParDefaut({
        session: async () => ({ userId: "admin-1", role: "admin" }),
        interrupteur: async () => true,
        revalider: () => undefined,
      }),
      db: db as never,
      opposer,
    };
    const chemin = (x: string) => x;
    const r =
      fn === "enregistrerAppel"
        ? await m.enregistrerAppel(args[0], deps, chemin)
        : await m.corrigerLigne(args[0], args[1], deps, chemin);
    return { r, opposer };
  }
  const derniere = async (d: string) =>
    (
      await db.$queryRawUnsafe<{ id: string }[]>(
        `SELECT id::text AS id FROM team_member_demande_appels WHERE demande_id = '${d}'::uuid ORDER BY declare_at DESC, id DESC LIMIT 1`,
      )
    )[0]?.id ?? null;

  it("opposition sur une demande déjà écartée pour un autre motif : posée, motif d'origine intact ; « Réessayer » réussit", async () => {
    const m = await import("@/server/equipe/demandes/appel-equipe");
    const e = {
      ...entree("88888888-8888-4888-8888-888888888888"),
      demandeId: D2,
      souhait: "opposition",
      confirmeOpposition: true,
    };
    const { r, opposer } = await une("enregistrerAppel", e);
    expect(r).toMatchObject({ ok: true });
    expect(r).not.toHaveProperty("oppositionEchec");
    expect(opposer).toHaveBeenCalledWith("client@example.test");
    const [d] = await db.$queryRawUnsafe<{ motif: string }[]>(
      `SELECT campagne_exclue_motif AS motif FROM team_member_demandes WHERE id = '${D2}'::uuid`,
    );
    expect(d!.motif).toBe("autre");
    const deps = {
      ...m.depsParDefaut({
        session: async () => ({ userId: "admin-1", role: "admin" }),
        interrupteur: async () => true,
        revalider: () => undefined,
      }),
      db: db as never,
      opposer: async () => ({ ok: true }),
    };
    expect(await m.reessayerOpposition(D2, deps, (x) => x)).toMatchObject({ ok: true });
  });

  it("correction de la dernière ligne : l'état de rappel suit, dans la même transaction ; ligne ancienne : rien", async () => {
    const etat = async () =>
      (
        await db.$queryRawUnsafe<{ i: string | null; issue: string }[]>(
          `SELECT rappel_axion_issue AS i, issue FROM team_member_demandes WHERE id = '${D3}'::uuid`,
        )
      )[0]!;
    const base = { ...entree("99999999-9999-4999-8999-999999999991"), demandeId: D3 };
    const a = await une("enregistrerAppel", {
      ...base,
      resultat: "sans_reponse",
      souhait: null,
      moyen: "telephone",
    });
    expect(a.r).toMatchObject({ ok: true });
    expect((await etat()).i).toBe("pas_joint");
    const l1 = await derniere(D3);
    const b = await une("enregistrerAppel", {
      ...base,
      cleEnvoi: "99999999-9999-4999-8999-999999999992",
      derniereLigneId: l1,
      resultat: "sans_reponse",
      souhait: null,
    });
    expect(b.r).toMatchObject({ ok: true });
    // Ligne ANCIENNE (l1) : la correction ne change pas l'état.
    const c = await une("corrigerLigne", l1, {
      ...base,
      cleEnvoi: "99999999-9999-4999-8999-999999999993",
    });
    expect(c.r).toMatchObject({ ok: true });
    expect((await etat()).i).toBe("pas_joint");
    // Dernière ligne : « pas de réponse » devient « j'ai parlé ».
    const derniereLigne = await derniere(D3);
    const d = await une("corrigerLigne", derniereLigne, {
      ...base,
      cleEnvoi: "99999999-9999-4999-8999-999999999994",
    });
    expect(d.r).toMatchObject({ ok: true });
    expect((await etat()).i).toBe("joint");
  });

  it("conflit : le refus rend la vraie dernière ligne", async () => {
    const vraie = await derniere(D3);
    const { r } = await une("enregistrerAppel", {
      ...entree("99999999-9999-4999-8999-999999999995"),
      demandeId: D3,
      derniereLigneId: null,
    });
    expect(r).toMatchObject({ ok: false, code: "conflit", derniereLigneId: vraie });
  });

  it("correction pendant un examen : refus « examen_en_cours », rien n'est écrit (ligne examinée, ou autre ligne de la demande)", async () => {
    const DE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    await db.$executeRawUnsafe(
      `INSERT INTO team_member_demandes (id, submission_id, member_id) VALUES ('${DE}', '${S2}', gen_random_uuid())`,
    );
    const base = { ...entree("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb01"), demandeId: DE };
    expect((await une("enregistrerAppel", base)).r).toMatchObject({ ok: true });
    const l1 = (await derniere(DE))!;
    const l2Cle = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb02";
    expect(
      (await une("enregistrerAppel", { ...base, cleEnvoi: l2Cle, derniereLigneId: l1 })).r,
    ).toMatchObject({ ok: true });
    const l2 = (await derniere(DE))!;
    // Tout l'état des lignes de la demande, colonne par colonne, pour prouver qu'aucune n'a bougé.
    const etat = async () =>
      await db.$queryRawUnsafe<unknown[]>(
        `SELECT to_jsonb(t)::text AS ligne FROM team_member_demande_appels t WHERE demande_id = '${DE}'::uuid ORDER BY id`,
      );
    // La ligne de contact de la demande (l1) passe en examen ; l2 est une autre ligne de la même demande.
    await db.$executeRawUnsafe(
      `UPDATE team_member_demandes SET appel_contact_id = '${l1}'::uuid WHERE id = '${DE}'::uuid`,
    );
    await db.$executeRawUnsafe(
      `UPDATE team_member_demande_appels SET controle = 'doute', controle_at = now() WHERE id = '${l1}'::uuid`,
    );
    const avant = JSON.stringify(await etat());
    const nb = await lignes();
    const corr = {
      ...base,
      cleEnvoi: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb03",
      resultat: "sans_reponse",
      souhait: null,
    };
    // 1. la ligne examinée elle-même ; 2. une autre ligne de la même demande.
    for (const cible of [l1, l2]) {
      const { r } = await une("corrigerLigne", cible, { ...corr, derniereLigneId: l2 });
      expect(r).toMatchObject({ ok: false, code: "examen_en_cours" });
    }
    expect(JSON.stringify(await etat())).toBe(avant);
    expect(await lignes()).toBe(nb);
  });
});
