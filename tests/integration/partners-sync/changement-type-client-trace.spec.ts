/**
 * Changement de type d'une fiche client contre un VRAI Postgres : le type, sa trace
 * `qualiopi.client.type_change` et le fait Axion Partners suivent le sort de la même transaction
 * (ADR 0086, point 7). Un faux client ne prouve pas une annulation.
 *
 * La trace échoue ici pour de vrai : l'auteur de l'acte n'existe pas, et la clé étrangère de
 * `activity_logs` refuse la ligne. Données FICTIVES, retirées à la fin.
 *
 * Rangé dans ce dossier parce que Gate D le joue en entier, sur une base fraîchement migrée.
 */
import { randomBytes } from "node:crypto";

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ session: vi.fn() }));

vi.mock("@/server/actions/qualiopi/_guards", () => ({
  requireAdminWrite: m.session,
  logQualiopiActivity: vi.fn(),
}));
vi.mock("@/server/qualiopi/journal/contexte-requete", () => ({
  contexteRequeteQualiopi: async () => ({ ipAddress: null, userAgent: "test d'intégration" }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));

import { prisma } from "@/lib/prisma";
import { changerTypeClientAction } from "@/server/actions/qualiopi/clients";

const URL_BASE = process.env.DATABASE_URL;
if (!URL_BASE || URL_BASE.includes("stub.invalid")) {
  throw new Error("DATABASE_URL absente ou stub : ce test exige un vrai Postgres migré (Gate D).");
}

const FICHE = "c1c1c1c1-0000-4000-8000-000000000086";
const ADMIN = "adadadad-0000-4000-8000-000000000086";
const ADMIN_INCONNU = "adadadad-0000-4000-8000-0000000000ff";
const PERSONNE = "Camille Fictif";

const VARIABLES = ["PARTNERS_SYNC_ENABLED", "PARTNERS_SYNC_SECRET", "PARTNERS_SYNC_URL"] as const;
const avant = VARIABLES.map((v) => [v, process.env[v]] as const);

async function nettoyer() {
  await prisma.activityLog.deleteMany({ where: { targetId: FICHE } });
  await prisma.client.deleteMany({ where: { id: FICHE } });
  await prisma.$executeRawUnsafe('TRUNCATE "partners_sync_outbox"');
}

const type = async () => (await prisma.client.findUniqueOrThrow({ where: { id: FICHE } })).type;
const traces = () => prisma.activityLog.findMany({ where: { targetId: FICHE } });
const demande = { id: FICHE, type: "entreprise" as const, raisonSociale: "Fictif Conseil SAS" };

beforeAll(async () => {
  process.env.PARTNERS_SYNC_ENABLED = "true";
  process.env.PARTNERS_SYNC_SECRET = randomBytes(32).toString("hex");
  process.env.PARTNERS_SYNC_URL = "https://partners.exemple.test/api/webhooks/axionia";
  await prisma.adminUser.deleteMany({ where: { id: ADMIN } });
  await prisma.adminUser.create({
    data: { id: ADMIN, email: "trace-type@exemple.test", passwordHash: "x", name: "Test" },
  });
});

beforeEach(async () => {
  await nettoyer();
  await prisma.client.create({
    data: {
      id: FICHE,
      numero: "TEST-TYPE-0086",
      type: "particulier",
      raisonSociale: PERSONNE,
      contactNom: PERSONNE,
    },
  });
});

afterAll(async () => {
  await nettoyer();
  await prisma.adminUser.deleteMany({ where: { id: ADMIN } });
  for (const [v, valeur] of avant) {
    if (valeur === undefined) delete process.env[v];
    else process.env[v] = valeur;
  }
  await prisma.$disconnect();
});

describe("changement de type d'une fiche client : tout ou rien", () => {
  it("réussi : le type, UNE trace sans le nom de la personne, un fait", async () => {
    m.session.mockResolvedValue({ userId: ADMIN, role: "super_admin" });
    expect(await changerTypeClientAction(demande)).toEqual({ data: { id: FICHE } });

    expect(await type()).toBe("entreprise");
    const lignes = await traces();
    expect(lignes).toHaveLength(1);
    expect(lignes[0]).toMatchObject({
      action: "qualiopi.client.type_change",
      adminUserId: ADMIN,
      changes: { typeAvant: "particulier", typeApres: "entreprise" },
    });
    expect(JSON.stringify(lignes)).not.toContain(PERSONNE);
    expect(await prisma.partnersSyncOutbox.count()).toBe(1);
  });

  it("trace refusée par la base : type et nom inchangés, aucune trace, aucun fait", async () => {
    const erreurs = vi.spyOn(console, "error").mockImplementation(() => undefined);
    m.session.mockResolvedValue({ userId: ADMIN_INCONNU, role: "super_admin" });
    expect(await changerTypeClientAction(demande)).toEqual({
      error: expect.stringMatching(/trace/),
    });
    erreurs.mockRestore();

    const fiche = await prisma.client.findUniqueOrThrow({ where: { id: FICHE } });
    expect(fiche).toMatchObject({ type: "particulier", raisonSociale: PERSONNE });
    expect(await traces()).toHaveLength(0);
    expect(await prisma.partnersSyncOutbox.count()).toBe(0);
  });
});
