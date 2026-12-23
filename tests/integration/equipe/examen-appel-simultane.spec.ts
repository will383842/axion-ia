/**
 * @vitest-environment node
 * Examen d'un appel sur une vraie base Postgres : deux ouvertures (ou deux clôtures) SIMULTANÉES = un seul effet ;
 * la clôture réécrit la date mais la date d'ouverture reste dans la trace ; le motif chiffré s'allonge ; une ligne
 * remplacée par une correction n'est pas examinable ; un rôle relu en base qui n'est plus super_admin est refusé.
 *
 * Opt-in : `APPEL_TEST_DATABASE_URL` doit pointer une base JETABLE (même modèle que `appel-equipe-simultane.spec.ts`).
 * Les tables sont créées dans un schéma neuf, supprimé à la fin ; rien d'autre n'est touché. Sans la variable, ignoré.
 */
import { readFileSync } from "node:fs";
import { PrismaClient } from "../../../prisma/generated/client";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { dechiffrerParole } from "../../../src/lib/chiffrer-parole";

const URL_BASE = process.env["APPEL_TEST_DATABASE_URL"];
const SCHEMA = `examen_test_${process.pid}`;
const D = "11111111-1111-4111-8111-111111111111";
const M = "22222222-2222-4222-8222-222222222222";
const ADMIN = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const SIMPLE = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const LIGNE = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const MOTIF_OUVERTURE = "Le client ne reconnaît pas l'appel";
const FAITS = "Le client dit ne pas avoir été appelé ce jour-là.";
const MOTIF_CLOTURE = "Vérifié auprès de l'équipe, appel réel";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/server/email/opposition", () => ({ enregistrerOppositionPourAdresse: vi.fn() }));

describe.skipIf(!URL_BASE)("examen d'un appel : envois simultanés (Postgres)", () => {
  let db: PrismaClient;
  beforeAll(async () => {
    process.env["PII_ENCRYPTION_KEY"] = "ab".repeat(32);
    const admin = new PrismaClient({ datasources: { db: { url: URL_BASE! } } });
    await admin.$executeRawUnsafe(`CREATE SCHEMA "${SCHEMA}"`);
    await admin.$disconnect();
    const u = new URL(URL_BASE!);
    u.searchParams.set("schema", SCHEMA);
    db = new PrismaClient({ datasources: { db: { url: u.toString() } } });
    await db.$executeRawUnsafe(
      `CREATE TYPE "AdminRole" AS ENUM ('super_admin','admin','editor','reader')`,
    );
    await db.$executeRawUnsafe(`CREATE TYPE "AdminStatus" AS ENUM ('active','suspended')`);
    await db.$executeRawUnsafe(
      `CREATE TABLE admin_users (id UUID PRIMARY KEY, role "AdminRole" NOT NULL, status "AdminStatus" NOT NULL DEFAULT 'active')`,
    );
    await db.$executeRawUnsafe(
      `INSERT INTO admin_users (id, role) VALUES ('${ADMIN}', 'super_admin'), ('${SIMPLE}', 'admin')`,
    );
    await db.$executeRawUnsafe(`CREATE TABLE team_member_events (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(), member_id UUID, action VARCHAR(40) NOT NULL,
      actor VARCHAR(64) NOT NULL, details JSONB, created_at TIMESTAMPTZ(3) NOT NULL DEFAULT now())`);
    // Les colonnes que l'examen assemblé relit sous verrou (régime, présentation née de l'appel, périmètre, reprise).
    await db.$executeRawUnsafe(
      `CREATE TABLE team_member_demandes (id UUID PRIMARY KEY, member_id UUID NOT NULL, regime VARCHAR(16),
        presentation_id UUID, appel_contact_id UUID, siren CHAR(9), siret CHAR(14), apporteur_id UUID,
        submission_id UUID, reprise_at TIMESTAMPTZ(3))`,
    );
    // La fiche du membre : la trace du courrier (« ne pas retenir ») s'y rattache si elle existe encore.
    await db.$executeRawUnsafe(`CREATE TABLE team_members (id UUID PRIMARY KEY)`);
    await db.$executeRawUnsafe(`INSERT INTO team_members (id) VALUES ('${M}')`);
    await db.$executeRawUnsafe(
      `CREATE TABLE presentation_entreprises (id UUID PRIMARY KEY, recue_at TIMESTAMPTZ(3) NOT NULL DEFAULT now(), statut VARCHAR(20))`,
    );
    await db.$executeRawUnsafe(
      `CREATE TABLE apporteur_affectations_forcees (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), presentation_id UUID NOT NULL)`,
    );
    await db.$executeRawUnsafe(
      `INSERT INTO team_member_demandes (id, member_id, submission_id) VALUES ('${D}', '${M}', '33333333-3333-4333-8333-333333333333')`,
    );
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
    // Trois lignes, déclarées dans cet ordre ; la 3 remplace la 2.
    const ligne = (n: number, remplace: string | null, secondes: number) =>
      db.$executeRawUnsafe(
        `INSERT INTO team_member_demande_appels (id, demande_id, auteur, nature, fait_at, declare_at, moyen, controle, remplace_id)
         VALUES ('${LIGNE(n)}', '${D}', 'societe', 'contact', now(), now() + interval '${secondes} seconds', 'telephone', 'coherent', ${remplace ? `'${remplace}'` : "NULL"})`,
      );
    await ligne(1, null, 1);
    await ligne(2, null, 2);
    await ligne(3, LIGNE(2), 3);
  });
  afterAll(async () => {
    if (!db) return;
    await db.$executeRawUnsafe(`DROP SCHEMA "${SCHEMA}" CASCADE`);
    await db.$disconnect();
  });

  async function modules(userId = ADMIN, role = "super_admin") {
    const m = await import("@/server/equipe/demandes/examen-appel");
    const deps = {
      ...m.depsExamenParDefaut({
        session: async () => ({ userId, role }),
        interrupteur: async () => true,
        revalider: () => undefined,
      }),
      db: db as never,
    };
    return { m, deps };
  }
  const entree = (n: number, derniere = LIGNE(3), extra: Record<string, unknown> = {}) => ({
    demandeId: D,
    ligneId: LIGNE(n),
    derniereLigneId: derniere,
    motif: MOTIF_OUVERTURE,
    ...extra,
  });
  const ligneBase = async (n: number) =>
    (
      await db.$queryRawUnsafe<
        {
          controle: string;
          controle_at: Date | null;
          controle_par: string | null;
          controle_motif: string | null;
        }[]
      >(
        `SELECT controle, controle_at, controle_par, controle_motif FROM team_member_demande_appels WHERE id = '${LIGNE(n)}'::uuid`,
      )
    )[0]!;
  const evenements = async (action: string) =>
    await db.$queryRawUnsafe<{ details: Record<string, unknown> }[]>(
      `SELECT details FROM team_member_events WHERE action = '${action}'`,
    );

  it("deux ouvertures simultanées : une seule passe, l'autre est « deja_ouvert » ; une seule trace", async () => {
    const { m, deps } = await modules();
    const r = await Promise.all([
      m.ouvrirExamen(entree(1), deps, (s) => s),
      m.ouvrirExamen(entree(1), deps, (s) => s),
    ]);
    expect(r.filter((x) => x.ok)).toHaveLength(1);
    expect(r.find((x) => !x.ok)).toMatchObject({ code: "deja_ouvert" });
    const l = await ligneBase(1);
    expect(l).toMatchObject({ controle: "doute", controle_par: ADMIN });
    expect(l.controle_at).toBeInstanceOf(Date);
    expect(dechiffrerParole(l.controle_motif!)).toBe("Ouverture : " + MOTIF_OUVERTURE);
    expect(await evenements("demande.appel_examen_ouvert")).toHaveLength(1);
  });

  it("deux clôtures simultanées : une seule passe, l'autre est « deja_clos » ; le motif s'allonge, la date d'ouverture reste dans la trace", async () => {
    const avant = (await ligneBase(1)).controle_at!;
    const { m, deps } = await modules();
    const c = (extra: Record<string, unknown>) =>
      m.cloreExamen(entree(1, LIGNE(3), { motif: MOTIF_CLOTURE, ...extra }), deps, (s) => s);
    const r = await Promise.all([
      c({ decision: "maintenir" }),
      c({ decision: "ne_pas_retenir", faits: FAITS }),
    ]);
    expect(r.filter((x) => x.ok)).toHaveLength(1);
    expect(r.find((x) => !x.ok)).toMatchObject({ code: "deja_clos" });
    const l = await ligneBase(1);
    expect(["coherent", "non_retenue"]).toContain(l.controle);
    expect(l.controle_at!.getTime()).toBeGreaterThanOrEqual(avant.getTime());
    const texte = dechiffrerParole(l.controle_motif!);
    expect(texte.startsWith("Ouverture : " + MOTIF_OUVERTURE + "\nClôture (")).toBe(true);
    expect(texte.endsWith(MOTIF_CLOTURE)).toBe(true);
    const [clos] = await evenements("demande.appel_examen_clos");
    expect(clos!.details["ouvertLe"]).toBe(avant.toISOString());
    // Une ligne close ne se rouvre pas.
    expect(await m.ouvrirExamen(entree(1), deps, (s) => s)).toMatchObject({ code: "deja_clos" });
  });

  it("une ligne remplacée par une correction n'est pas examinable ; la ligne qui la remplace l'est", async () => {
    const { m, deps } = await modules();
    expect(await m.ouvrirExamen(entree(2), deps, (s) => s)).toMatchObject({
      ok: false,
      code: "conflit",
    });
    expect((await ligneBase(2)).controle).toBe("coherent");
    expect(await m.ouvrirExamen(entree(3), deps, (s) => s)).toMatchObject({ ok: true });
  });

  it("un rôle relu en base : une session « super_admin » dont le compte est devenu « admin » est refusée", async () => {
    const { m, deps } = await modules(SIMPLE, "super_admin");
    const avant = await ligneBase(2);
    expect(await m.ouvrirExamen(entree(2), deps, (s) => s)).toMatchObject({
      ok: false,
      code: "acces_refuse",
    });
    expect(await ligneBase(2)).toEqual(avant);
  });

  it("un appel noté par l'apporteur (« a_controler », date vide) s'ouvre ; une fois ouvert, il ne se rouvre pas", async () => {
    const D2 = "11111111-1111-4111-8111-1111111111d2";
    const L = "00000000-0000-4000-8000-0000000000a1";
    await db.$executeRawUnsafe(
      `INSERT INTO team_member_demandes (id, member_id, submission_id) VALUES ('${D2}', '${M}', '44444444-4444-4444-8444-444444444444')`,
    );
    await db.$executeRawUnsafe(
      `INSERT INTO team_member_demande_appels (id, demande_id, auteur, nature, fait_at, moyen, controle)
       VALUES ('${L}', '${D2}', 'apporteur', 'contact', now(), 'telephone', 'a_controler')`,
    );
    const { m, deps } = await modules();
    const e = { demandeId: D2, ligneId: L, derniereLigneId: L, motif: MOTIF_OUVERTURE };
    expect(await m.ouvrirExamen(e, deps, (x) => x)).toMatchObject({ ok: true });
    const [ligne] = await db.$queryRawUnsafe<{ controle: string; controle_at: Date | null }[]>(
      `SELECT controle, controle_at FROM team_member_demande_appels WHERE id = '${L}'`,
    );
    expect(ligne!.controle).toBe("doute");
    expect(ligne!.controle_at).not.toBeNull();
    expect(await m.ouvrirExamen(e, deps, (x) => x)).toMatchObject({ code: "deja_ouvert" });
  });
});
