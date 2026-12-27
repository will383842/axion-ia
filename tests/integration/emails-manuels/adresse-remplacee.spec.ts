/**
 * Adresse REMPLACÉE ou RETIRÉE d'une fiche qui reste (stagiaire, contact de facturation,
 * formateur) : la personne déjà opposée garde sa trace, sur un VRAI Postgres avec les
 * migrations appliquées (`pnpm test:integration tests/integration/emails-manuels`).
 * Aucun envoi : BullMQ est simulé.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  process.env["PII_ENCRYPTION_KEY"] = "ab".repeat(32);
  process.env["OPPOSITION_JETON_SECRET"] = "secret-de-test-assez-long-pour-le-hmac-0123456789";
  process.env["AUTH_SECRET"] = "secret-de-test-assez-long-pour-le-hmac-0123456789";
  process.env["EMAIL_MANUEL_ACTIF"] = "true";
  return {
    env: {
      EMAIL_MANUEL_ACTIF: "true",
      EMAIL_MANUEL_NOM_EXPEDITEUR: "Axion-IA.com",
      EMAIL_MANUEL_SIGNATURE: "L'équipe Axion-IA.com",
    },
    jobs: new Map<string, { data: Record<string, unknown> }>(),
    admin: "",
  };
});

vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: h.admin, role: "super_admin" } }) }));
vi.mock("@/lib/client-ip", () => ({ getClientIp: async () => "127.0.0.1" }));
vi.mock("@/server/notifications", () => ({ notify: async () => {} }));
vi.mock("next/cache", () => ({ revalidatePath: () => {}, revalidateTag: () => {} }));
vi.mock("@/server/actions/qualiopi/_guards", () => ({
  requireAdminWrite: async () => ({ userId: h.admin, role: "super_admin" }),
  requireHabilitation: async () => ({ userId: h.admin, role: "super_admin" }),
  logQualiopiActivity: async () => {},
}));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn(), captureMessage: vi.fn() }));
vi.mock("@/env", () => ({ env: h.env }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: async () => ({ allowed: true }) }));
vi.mock("@/lib/redis", () => ({ redis: { get: async () => null, set: async () => "OK" } }));
vi.mock("@/server/queue/connection", () => ({
  getBullConnection: () => ({ host: "doublure" }),
  getBullConnectionOrThrow: () => ({ host: "doublure" }),
  isBullmqDisabled: () => false,
}));
vi.mock("bullmq", () => ({
  Queue: class {
    on() {
      return this;
    }
    async waitUntilReady() {}
    async add(_n: string, data: Record<string, unknown>, o: { jobId?: string }) {
      h.jobs.set(o.jobId ?? randomUUID(), { data });
      return { id: o.jobId };
    }
    async getJob(id: string) {
      return h.jobs.get(id) ?? null;
    }
  },
  Worker: class {},
  QueueEvents: class {
    on() {
      return this;
    }
  },
  FlowProducer: class {},
  DelayedError: class extends Error {},
  UnrecoverableError: class extends Error {},
}));

import { PrismaClient } from "../../../prisma/generated/client";
import { hashEmailForLookup } from "../../../src/lib/security/email-hash";
import { updateClientAction } from "../../../src/server/actions/qualiopi/clients";
import { updateTraineeAction } from "../../../src/server/actions/qualiopi/trainees";
import { updateTrainerAction } from "../../../src/server/actions/qualiopi/trainers";
import { ouvrirBrouillon } from "../../../src/server/email-manuel/brouillon";
import { BLOCAGES } from "../../../src/server/email-manuel/eligibilite";

const db = new PrismaClient();
let acteur = { id: "", role: "super_admin", nom: "Test adresse" };
const hash = (a: string) => hashEmailForLookup(a)!;
const neuve = () => `r-${randomUUID()}@exemple-fictif.fr`;
const crees = {
  clients: [] as string[],
  contacts: [] as string[],
  stagiaires: [] as string[],
  formateurs: [] as string[],
};

beforeAll(async () => {
  if (!/@(localhost|127\.0\.0\.1|postgres)[:/]/.test(process.env["DATABASE_URL"] ?? "")) {
    throw new Error("base non locale : ce test écrit des lignes");
  }
  const u = await db.adminUser.create({
    data: {
      name: "Test adresse",
      email: `adresse-${randomUUID()}@example.invalid`,
      passwordHash: "inutilisable",
      role: "super_admin",
      status: "suspended",
    },
  });
  acteur = { ...acteur, id: u.id };
  h.admin = u.id;
});
afterAll(async () => {
  await db.emailManuel.deleteMany({ where: { ecritParId: acteur.id } });
  await db.trainer.deleteMany({ where: { id: { in: crees.formateurs } } });
  await db.trainee.deleteMany({ where: { id: { in: crees.stagiaires } } });
  await db.clientContact.deleteMany({ where: { id: { in: crees.contacts } } });
  await db.client.deleteMany({ where: { id: { in: crees.clients } } });
  await db.$disconnect();
});

async function client(a: string) {
  const c = await db.client.create({
    data: {
      numero: `R-${randomUUID().slice(0, 30)}`,
      raisonSociale: "Entreprise fictive",
      contactNom: "Camille Fictive",
      contactEmail: a,
    },
  });
  crees.clients.push(c.id);
  const k = await db.clientContact.create({
    data: {
      clientId: c.id,
      nom: "Camille Fictive",
      origine: "saisie",
      estContactFacturation: true,
      adresses: { create: { email: a, emailHash: hash(a), nature: "pro" } },
    },
  });
  crees.contacts.push(k.id);
  return { clientId: c.id, contactId: k.id };
}
async function stagiaire(a: string) {
  const { id } = await db.trainee.create({
    data: { prenom: "Camille", nom: "Fictive", email: a },
  });
  crees.stagiaires.push(id);
  return id;
}
async function formateur(email: string, statut: "sous_traitant" | "salarie", remplace?: string) {
  const { id } = await db.trainer.create({
    data: {
      prenom: "Camille",
      nom: "Fictive",
      email,
      statut,
      ...(remplace ? { emailRemplace: remplace, emailRemplaceAt: new Date() } : {}),
    },
  });
  crees.formateurs.push(id);
  return id;
}
const opposer = (a: string) => db.emailOpposition.create({ data: { emailHash: hash(a) } });
const ouvrir = (entiteType: string, entiteId: string) =>
  ouvrirBrouillon({ acteur, entiteType, entiteId, cleIdempotence: randomUUID() });
const OPPOSEE = { ok: false, message: BLOCAGES.oppose };
const traces = (cibleId: string) => db.empreinteInterdite.findMany({ where: { cibleId } });

/** Les trois gestes : la fiche porte A (la personne), puis l'adresse change. */
const gestes = [
  {
    nom: "adresse d'un stagiaire corrigée",
    async creer(a: string) {
      const id = await stagiaire(a);
      return {
        cibleId: id,
        changer: (b: string) => updateTraineeAction({ id, email: b }),
        adresse: async () => (await db.trainee.findUniqueOrThrow({ where: { id } })).email,
        // Une AUTRE fiche à l'adresse B : la personne reste reconnue, même par B.
        parB: async (b: string) => ouvrir("Client", (await client(b)).clientId),
      };
    },
  },
  {
    nom: "adresse du contact de facturation vidée",
    async creer(a: string) {
      const { clientId, contactId } = await client(a);
      return {
        cibleId: contactId,
        // L'écran envoie `null` pour vider le champ.
        changer: (b: string) =>
          updateClientAction({ id: clientId, contactEmail: b === "" ? null : b }),
        adresse: async () =>
          (await db.clientContactAdresse.findFirst({ where: { contactId } }))?.email ?? null,
        parB: async (b: string) => {
          expect(await updateClientAction({ id: clientId, contactEmail: b })).toHaveProperty(
            "data",
          );
          return ouvrir("Client", clientId);
        },
      };
    },
    vider: true,
  },
  {
    nom: "avant-dernière adresse d'un formateur indépendant",
    async creer(a: string) {
      const courante = neuve();
      const id = await formateur(courante, "sous_traitant", a);
      return {
        cibleId: id,
        changer: (b: string) => updateTrainerAction({ id, email: b }),
        adresse: async () => (await db.trainer.findUniqueOrThrow({ where: { id } })).emailRemplace,
        parB: async (b: string) => ouvrir("Client", (await client(b)).clientId),
      };
    },
  },
  {
    nom: "adresse d'un formateur salarié (aucune gardée)",
    async creer(a: string) {
      const id = await formateur(a, "salarie");
      return {
        cibleId: id,
        changer: (b: string) => updateTrainerAction({ id, email: b }),
        adresse: async () => (await db.trainer.findUniqueOrThrow({ where: { id } })).email,
        parB: async (b: string) => ouvrir("Client", (await client(b)).clientId),
      };
    },
  },
];

describe.each(gestes)("$nom", (g) => {
  it("personne opposée : reste bloquée, même par la nouvelle adresse", async () => {
    const [a, b] = [neuve(), neuve()];
    const f = await g.creer(a);
    await opposer(a);
    const oppositions = await db.emailOpposition.count();
    expect(await f.changer("vider" in g ? "" : b)).toHaveProperty("data");
    expect(await f.parB(b)).toMatchObject(OPPOSEE);
    const lignes = await traces(f.cibleId);
    expect(lignes.length).toBeGreaterThan(0);
    expect(lignes.every((l) => l.nature === "opposition" && l.complete)).toBe(true);
    expect(JSON.stringify(lignes)).not.toContain("@");
    expect(await db.emailOpposition.count()).toBe(oppositions);
  });

  it("personne non opposée : aucune trace, rien n'est bloqué", async () => {
    const [a, b] = [neuve(), neuve()];
    const f = await g.creer(a);
    expect(await f.changer("vider" in g ? "" : b)).toHaveProperty("data");
    expect(await traces(f.cibleId)).toEqual([]);
    expect(await f.parB(b)).toMatchObject({ ok: true });
  });

  it("trace impossible à écrire : l'adresse n'est pas changée, erreur lisible", async () => {
    const [a, b] = [neuve(), neuve()];
    const f = await g.creer(a);
    await opposer(a);
    const avant = await f.adresse();
    const journal = vi.spyOn(console, "error");
    await db.$executeRawUnsafe(
      "CREATE OR REPLACE FUNCTION f15_refus() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'refus de test'; END $$",
    );
    await db.$executeRawUnsafe(
      "CREATE TRIGGER f15_refus BEFORE INSERT ON empreintes_interdites FOR EACH ROW EXECUTE FUNCTION f15_refus()",
    );
    try {
      expect(await f.changer("vider" in g ? "" : b)).toEqual({
        error: expect.stringContaining("L'adresse e-mail n'a pas été modifiée"),
      });
    } finally {
      await db.$executeRawUnsafe("DROP TRIGGER f15_refus ON empreintes_interdites");
      await db.$executeRawUnsafe("DROP FUNCTION f15_refus");
    }
    expect(await f.adresse()).toBe(avant);
    expect(JSON.stringify(journal.mock.calls)).not.toContain("@exemple-fictif");
    journal.mockRestore();
    expect(await traces(f.cibleId)).toEqual([]);
  });
});

describe("même adresse à la casse près", () => {
  it.each(gestes.filter((g) => !("vider" in g)))("$nom : aucune trace", async (g) => {
    const a = neuve();
    const f = await g.creer(a);
    await opposer(a);
    // L'avant-dernière adresse d'un indépendant ne se perd que si l'adresse courante change.
    const courante = g.nom.includes("indépendant")
      ? (await db.trainer.findUniqueOrThrow({ where: { id: f.cibleId } })).email
      : a;
    expect(await f.changer(courante.toUpperCase())).toHaveProperty("data");
    expect(await traces(f.cibleId)).toEqual([]);
  });

  it("contact de facturation : aucune trace", async () => {
    const a = neuve();
    const { clientId, contactId } = await client(a);
    await opposer(a);
    expect(
      await updateClientAction({ id: clientId, contactEmail: a.toUpperCase() }),
    ).toHaveProperty("data");
    expect(await traces(contactId)).toEqual([]);
  });
});
