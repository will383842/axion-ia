/**
 * @vitest-environment node
 * Écran « À relancer » sur une vraie base Postgres : la liste, chaque exclusion, les filtres, la pagination.
 *
 * Opt-in : `RELANCE_TEST_DATABASE_URL` doit pointer une base JETABLE. Les tables sont créées dans un schéma neuf,
 * supprimé à la fin ; rien d'autre n'est touché. Sans la variable, le fichier est ignoré.
 */
import { readFileSync } from "node:fs";
import { PrismaClient } from "../../../prisma/generated/client";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const URL_BASE = process.env["RELANCE_TEST_DATABASE_URL"];
const SCHEMA = `relance_test_${process.pid}`;
const MAINTENANT = new Date("2026-12-19T09:00:00Z");
const NOTICE = new Date("2026-06-01T00:00:00Z");
const RECUE = "2026-09-01T10:00:00Z";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

describe.skipIf(!URL_BASE)("À relancer (Postgres)", () => {
  let db: PrismaClient;
  let n = 0;
  const uuid = () => {
    n += 1;
    return `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
  };
  let encryptPii: (s: string) => string;
  let lireARelancer: typeof import("@/server/equipe/demandes/a-relancer").lireARelancer;

  beforeAll(async () => {
    process.env["PII_ENCRYPTION_KEY"] = "ab".repeat(32);
    ({ encryptPii } = await import("@/lib/pii-crypto"));
    ({ lireARelancer } = await import("@/server/equipe/demandes/a-relancer"));
    const admin = new PrismaClient({ datasources: { db: { url: URL_BASE! } } });
    await admin.$executeRawUnsafe(`CREATE SCHEMA "${SCHEMA}"`);
    await admin.$disconnect();
    const u = new URL(URL_BASE!);
    u.searchParams.set("schema", SCHEMA);
    db = new PrismaClient({ datasources: { db: { url: u.toString() } } });
    await db.$executeRawUnsafe(`CREATE TABLE team_member_demandes (
      id UUID PRIMARY KEY, submission_id UUID NOT NULL, member_id UUID NOT NULL, apporteur_id UUID,
      siret CHAR(14), siren CHAR(9), affectation VARCHAR(16), declaree_at TIMESTAMPTZ(3),
      rappel_personne_at TIMESTAMPTZ(3), appel_pris_at TIMESTAMPTZ(3), appel_etat VARCHAR(16),
      issue VARCHAR(20) NOT NULL DEFAULT 'en_cours', campagne_exclue_at TIMESTAMPTZ(3))`);
    await db.$executeRawUnsafe(`CREATE TABLE submissions (
      id UUID PRIMARY KEY, company_name VARCHAR(255) NOT NULL, contact_name TEXT, contact_email TEXT,
      contact_email_hash VARCHAR(64), sector VARCHAR(100), details JSONB NOT NULL DEFAULT '{}',
      submitted_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
    await db.$executeRawUnsafe(
      `CREATE TABLE email_oppositions (email_hash VARCHAR(64) PRIMARY KEY, effacement_demande_le TIMESTAMPTZ)`,
    );
    await db.$executeRawUnsafe(
      `CREATE TABLE clients (id UUID PRIMARY KEY, siren VARCHAR(9), siret VARCHAR(14))`,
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
  });
  afterAll(async () => {
    if (!db) return;
    await db.$executeRawUnsafe(`DROP SCHEMA "${SCHEMA}" CASCADE`);
    await db.$disconnect();
  });
  beforeEach(async () => {
    for (const t of [
      "team_member_demande_appels",
      "team_member_demandes",
      "submissions",
      "email_oppositions",
      "clients",
    ]) {
      await db.$executeRawUnsafe(`DELETE FROM ${t}`);
    }
  });

  interface Option {
    entreprise?: string;
    nom?: string;
    email?: string | null;
    hash?: string | null;
    recue?: string;
    ville?: string;
    metier?: string;
    siren?: string | null;
    siret?: string | null;
    issue?: string;
    campagneExclue?: boolean;
    affectation?: string | null;
    declaree?: boolean;
    appelEtat?: string | null;
    nature?: "essai" | "contact";
    suite?: string | null;
    suiteAt?: string | null;
    faitAt?: string;
  }
  /** Une demande avec son dernier appel noté ; rend l'identifiant de la demande. */
  async function demande(o: Option = {}): Promise<string> {
    const sub = uuid();
    const dem = uuid();
    const email = o.email === undefined ? `contact${n}@client.example` : o.email;
    const hash = o.hash === undefined ? `hash-${n}` : o.hash;
    await db.$executeRawUnsafe(
      `INSERT INTO submissions (id, company_name, contact_name, contact_email, contact_email_hash, sector, details, submitted_at)
       VALUES ($1::uuid, $2, $3, $4, $5, $6, $7::jsonb, $8::timestamptz)`,
      sub,
      o.entreprise ?? `Société ${n}`,
      encryptPii(o.nom ?? "Claire Martin"),
      email === null ? null : encryptPii(email),
      hash,
      o.metier ?? null,
      JSON.stringify({ ville: o.ville ?? "Lyon" }),
      o.recue ?? RECUE,
    );
    await db.$executeRawUnsafe(
      `INSERT INTO team_member_demandes (id, submission_id, member_id, siren, siret, affectation, declaree_at, appel_etat, issue, campagne_exclue_at)
       VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5, $6, $7::timestamptz, $8, $9, $10::timestamptz)`,
      dem,
      sub,
      uuid(),
      o.siren ?? null,
      o.siret ?? null,
      o.affectation ?? null,
      o.declaree ? RECUE : null,
      o.appelEtat ?? null,
      o.issue ?? "en_cours",
      o.campagneExclue ? RECUE : null,
    );
    await ligne(dem, {
      nature: o.nature ?? "contact",
      suite:
        o.suite === undefined ? ((o.nature ?? "contact") === "contact" ? "rappel" : null) : o.suite,
      suiteAt: o.suiteAt ?? null,
      faitAt: o.faitAt ?? "2026-12-01T10:00:00Z",
    });
    return dem;
  }
  async function ligne(
    dem: string,
    o: {
      nature: string;
      suite: string | null;
      suiteAt?: string | null;
      faitAt: string;
      auteur?: string;
      remplaceId?: string | null;
      declareAt?: string;
    },
  ): Promise<string> {
    const id = uuid();
    await db.$executeRawUnsafe(
      `INSERT INTO team_member_demande_appels (id, demande_id, auteur, nature, fait_at, moyen, suite, suite_at, controle, remplace_id, declare_at)
       VALUES ($1::uuid, $2::uuid, $3, $4, $5::timestamptz, 'telephone', $6, $7::timestamptz, 'coherent', $8::uuid, COALESCE($9::timestamptz, now()))`,
      id,
      dem,
      o.auteur ?? "societe",
      o.nature,
      o.faitAt,
      o.suite,
      o.suiteAt ?? null,
      o.remplaceId ?? null,
      o.declareAt ?? null,
    );
    return id;
  }
  const lire = (f = {}, page = 1) =>
    lireARelancer(f, page, MAINTENANT, { db: db as never, noticeDepuis: NOTICE });
  const ids = async (f = {}) => (await lire(f)).cartes.map((c) => c.demandeId);

  it("liste un rappel demandé et un essai sans réponse, avec leur raison et leur date", async () => {
    const a = await demande({ suiteAt: "2027-01-12T12:00:00Z", entreprise: "Boulangerie A" });
    const b = await demande({ nature: "essai", entreprise: "Atelier B" });
    const r = await lire();
    expect(r.total).toBe(2);
    const carteA = r.cartes.find((c) => c.demandeId === a)!;
    expect(carteA).toMatchObject({ entreprise: "Boulangerie A", raison: "rappel" });
    expect(carteA.rappelPrevuLe?.toISOString()).toBe("2027-01-12T12:00:00.000Z");
    expect(r.cartes.find((c) => c.demandeId === b)).toMatchObject({ raison: "sans_reponse" });
  });

  it("« dernier appel » = dernière ligne DÉCLARÉE : un appel noté en retard ne passe pas devant", async () => {
    // Appel de 12 h noté à 15 h, puis appel de 10 h noté à 16 h : le dernier noté est celui de 10 h (« rien »).
    const d = await demande({
      suite: "rappel",
      faitAt: "2026-12-10T12:00:00Z",
    });
    await db.$executeRawUnsafe(
      `UPDATE team_member_demande_appels SET declare_at = '2026-12-10T15:00:00Z' WHERE demande_id = $1::uuid`,
      d,
    );
    await ligne(d, {
      nature: "contact",
      suite: "rien",
      faitAt: "2026-12-10T10:00:00Z",
      declareAt: "2026-12-10T16:00:00Z",
    });
    expect(await ids()).toEqual([]);
  });

  it("ne liste pas un dernier appel qui ne demande aucune relance", async () => {
    await demande({ suite: "rendez_vous" });
    await demande({ suite: "documentation" });
    await demande({ suite: "rien" });
    expect(await ids()).toEqual([]);
  });

  it("n'utilise que la dernière ligne non remplacée, et ignore les lignes d'un apporteur", async () => {
    const d = await demande({ suite: "rien", faitAt: "2026-11-01T10:00:00Z" });
    await ligne(d, { nature: "contact", suite: "rappel", faitAt: "2026-12-02T10:00:00Z" });
    expect(await ids()).toEqual([d]);
    const e = await demande({ suite: "rappel", faitAt: "2026-11-01T10:00:00Z" });
    await ligne(e, { nature: "contact", suite: "rendez_vous", faitAt: "2026-12-02T10:00:00Z" });
    expect(await ids()).toEqual([d]);
    const f = await demande({ suite: "rappel", faitAt: "2026-11-01T10:00:00Z" });
    await ligne(f, {
      nature: "contact",
      suite: "rendez_vous",
      faitAt: "2026-12-02T10:00:00Z",
      auteur: "apporteur",
    });
    expect((await ids()).sort()).toEqual([d, f].sort());
  });

  describe("exclusions", () => {
    it("adresse opposée", async () => {
      await demande({ hash: "h-opp" });
      await db.$executeRawUnsafe(`INSERT INTO email_oppositions (email_hash) VALUES ('h-opp')`);
      expect(await ids()).toEqual([]);
    });
    it("effacement demandé", async () => {
      await demande({ hash: "h-eff" });
      await db.$executeRawUnsafe(
        `INSERT INTO email_oppositions (email_hash, effacement_demande_le) VALUES ('h-eff', now())`,
      );
      expect(await ids()).toEqual([]);
    });
    it("adresse sans empreinte (doute), ou empreinte vide", async () => {
      await demande({ hash: null });
      await demande({ hash: "" });
      expect(await ids()).toEqual([]);
    });
    it("suite « opposition » sur une ligne du journal, même ancienne", async () => {
      const d = await demande({ faitAt: "2026-12-05T10:00:00Z" });
      await ligne(d, { nature: "contact", suite: "opposition", faitAt: "2026-11-01T10:00:00Z" });
      expect(await ids()).toEqual([]);
    });
    it("demande de test : absente de la liste, mais comptée ; ?tests=1 la remet, étiquetée", async () => {
      const t = await demande({ nom: "Camille Test" });
      const r = await lire();
      expect(r.cartes).toEqual([]);
      expect(r.ecarteesCommeTest).toBe(1);
      const avec = await lire({ tests: true });
      expect(avec.ecarteesCommeTest).toBe(0);
      expect(avec.cartes).toHaveLength(1);
      expect(avec.cartes[0]).toMatchObject({ demandeId: t, testProbable: true });
    });
    it("une demande normale n'est jamais étiquetée « Test ? » ni comptée", async () => {
      await demande();
      const r = await lire();
      expect(r.ecarteesCommeTest).toBe(0);
      expect(r.cartes[0]!.testProbable).toBe(false);
    });
    it("toute issue autre que « en_cours » : doublon, déjà cliente, devis, commande, sans suite, inconnue", async () => {
      for (const issue of [
        "doublon",
        "deja_cliente",
        "devis",
        "commande",
        "sans_suite",
        "inconnue_future",
      ]) {
        await demande({ issue });
      }
      expect(await ids()).toEqual([]);
      const ouverte = await demande({ issue: "en_cours" });
      expect(await ids()).toEqual([ouverte]);
    });
    it("campagne_exclue_at posé", async () => {
      await demande({ campagneExclue: true });
      expect(await ids()).toEqual([]);
    });
    it("demande reçue avant la notice, ou aucune date de notice", async () => {
      await demande({ recue: "2026-05-31T23:00:00Z" });
      expect(await ids()).toEqual([]);
      await demande();
      expect(
        (await lireARelancer({}, 1, MAINTENANT, { db: db as never, noticeDepuis: null })).total,
      ).toBe(0);
    });
    it("entreprise cliente : même SIREN, ou SIRET d'un client sans SIREN", async () => {
      await demande({ siren: "123456789" });
      await demande({ siret: "98765432100011" });
      await db.$executeRawUnsafe(
        `INSERT INTO clients (id, siren, siret) VALUES ($1::uuid, '123456789', NULL), ($2::uuid, NULL, '98765432100011')`,
        uuid(),
        uuid(),
      );
      expect(await ids()).toEqual([]);
    });
    it("deux valeurs vides ne sont jamais égales (SIREN absent ou vide, client sans SIREN)", async () => {
      const a = await demande({ siren: null, siret: null });
      const b = await demande({ siren: "", siret: "" });
      await db.$executeRawUnsafe(
        `INSERT INTO clients (id, siren, siret) VALUES ($1::uuid, NULL, NULL), ($2::uuid, '', '')`,
        uuid(),
        uuid(),
      );
      expect((await ids()).sort()).toEqual([a, b].sort());
    });
    it("déjà suivie par un apporteur (affectation, déclaration, option d'appel en cours)", async () => {
      await demande({ affectation: "gardee" });
      await demande({ affectation: "a_trancher" });
      await demande({ declaree: true });
      await demande({ appelEtat: "option" });
      await demande({ appelEtat: "essai" });
      expect(await ids()).toEqual([]);
      const libre = await demande({ affectation: "aucune" });
      expect(await ids()).toEqual([libre]);
    });
  });

  it("filtres : raison, ville, métier, ancienneté", async () => {
    const a = await demande({
      ville: "Lyon",
      metier: "Boulangerie",
      faitAt: "2026-12-10T10:00:00Z",
    });
    const b = await demande({
      nature: "essai",
      ville: "Nantes",
      metier: "Plomberie",
      faitAt: "2026-11-01T10:00:00Z",
    });
    const c = await demande({ ville: "Lyon", metier: "Plomberie", faitAt: "2026-08-01T10:00:00Z" });
    const tri = async (f: object) => (await ids(f)).sort();
    expect(await tri({ raison: "sans_reponse" })).toEqual([b]);
    expect(await tri({ raison: "rappel" })).toEqual([a, c].sort());
    expect(await tri({ ville: "lyon" })).toEqual([a, c].sort());
    expect(await tri({ metier: "plomb" })).toEqual([b, c].sort());
    expect(await tri({ anciennete: "moins_1_mois" })).toEqual([a]);
    expect(await tri({ anciennete: "1_a_3_mois" })).toEqual([b]);
    expect(await tri({ anciennete: "plus_3_mois" })).toEqual([c]);
    expect(await tri({ ville: "Lyon", metier: "Plomberie" })).toEqual([c]);
    expect(await tri({ ville: "Paris" })).toEqual([]);
  });

  it("écran vide : aucune carte, une seule page", async () => {
    const r = await lire();
    expect(r).toMatchObject({ cartes: [], total: 0, page: 1, totalPages: 1, tronquee: false });
  });

  it("pagination côté serveur : 20 par page, tri par échéance", async () => {
    for (let i = 0; i < 23; i += 1) {
      await demande({ suiteAt: `2027-02-${String((i % 27) + 1).padStart(2, "0")}T12:00:00Z` });
    }
    const p1 = await lire({}, 1);
    const p2 = await lire({}, 2);
    expect(p1.cartes).toHaveLength(20);
    expect(p2.cartes).toHaveLength(3);
    expect(p1).toMatchObject({ total: 23, totalPages: 2 });
    const dates = [...p1.cartes, ...p2.cartes].map((c) => c.rappelPrevuLe!.getTime());
    expect(dates).toEqual([...dates].sort((x, y) => x - y));
    expect((await lire({}, 9)).page).toBe(2);
  });

  it("une panne de lecture lève : jamais une liste partielle", async () => {
    await db.$executeRawUnsafe(`ALTER TABLE email_oppositions RENAME TO email_oppositions_x`);
    try {
      await expect(lire()).rejects.toThrow();
    } finally {
      await db.$executeRawUnsafe(`ALTER TABLE email_oppositions_x RENAME TO email_oppositions`);
    }
  });
});
