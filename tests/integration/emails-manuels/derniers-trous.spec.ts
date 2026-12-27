/**
 * Effacement et demandes de suppression que le bouton « Écrire un e-mail » doit respecter, à la
 * composition ET au départ, sur un VRAI Postgres
 * (`pnpm test:integration tests/integration/emails-manuels`). Aucun envoi : BullMQ est simulé.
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

vi.mock("next/cache", () => ({ revalidatePath: () => {}, revalidateTag: () => {} }));
vi.mock("@/server/actions/qualiopi/_guards", () => ({
  requireAdminWrite: async () => ({ userId: h.admin, role: "admin" }),
  requireHabilitation: async () => ({ userId: h.admin, role: "admin" }),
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
import { encryptPii } from "../../../src/lib/pii-crypto";
import { eraseSubmissionsForEmail } from "../../../src/lib/rgpd-erase";
import { hashEmailForLookup } from "../../../src/lib/security/email-hash";
import { modifierBrouillon, ouvrirBrouillon } from "../../../src/server/email-manuel/brouillon";
import { BLOCAGES } from "../../../src/server/email-manuel/eligibilite";
import { envoyerEmailManuel } from "../../../src/server/email-manuel/envoyer";
import { gelerBrouillon } from "../../../src/server/email-manuel/geler";
import { adaptateurEmailManuel } from "../../../src/server/queue/workers/email-manuel-worker";

const db = new PrismaClient();
let acteur = { id: "", role: "admin", nom: "Test trous" };
const hash = (a: string) => hashEmailForLookup(a)!;
const neuve = () => `t-${randomUUID()}@exemple-fictif.fr`;

const crees = {
  clients: [] as string[],
  contacts: [] as string[],
  rdvs: [] as string[],
  demandes: [] as string[],
  stagiaires: [] as string[],
  rencontres: [] as string[],
  oppositions: [] as string[],
};
const garder = async (ou: keyof typeof crees, ligne: Promise<{ id: string }>): Promise<string> => {
  const { id } = await ligne;
  crees[ou].push(id);
  return id;
};

beforeAll(async () => {
  if (!/@(localhost|127\.0\.0\.1|postgres)[:/]/.test(process.env["DATABASE_URL"] ?? "")) {
    throw new Error("base non locale : ce test écrit des lignes");
  }
  const u = await db.adminUser.create({
    data: {
      name: "Test trous",
      email: `trous-${randomUUID()}@example.invalid`,
      passwordHash: "inutilisable",
      role: "admin",
      status: "suspended",
    },
  });
  acteur = { id: u.id, role: "admin", nom: "Test trous" };
  h.admin = u.id;
});
afterAll(async () => {
  const id = (ou: keyof typeof crees) => ({ id: { in: crees[ou] } });
  await db.emailManuel.deleteMany({ where: { ecritParId: acteur.id } });
  await db.activityLog.deleteMany({ where: { adminUserId: acteur.id } });
  await db.rencontre.deleteMany({ where: id("rencontres") });
  await db.calendlyEvent.deleteMany({ where: id("rdvs") });
  await db.submission.deleteMany({ where: id("demandes") });
  await db.trainee.deleteMany({ where: id("stagiaires") });
  await db.clientContact.deleteMany({ where: id("contacts") });
  await db.client.deleteMany({ where: id("clients") });
  await db.emailOpposition.deleteMany({ where: { emailHash: { in: crees.oppositions } } });
  await db.adminUser.deleteMany({ where: { id: acteur.id } });
  await db.$disconnect();
});

async function client(a: string) {
  const clientId = await garder(
    "clients",
    db.client.create({
      data: { numero: `T-${randomUUID().slice(0, 30)}`, raisonSociale: "Entreprise fictive" },
    }),
  );
  const contactId = await garder(
    "contacts",
    db.clientContact.create({
      data: {
        clientId,
        nom: "Camille Fictive",
        origine: "saisie",
        adresses: { create: { email: a, emailHash: hash(a), nature: "pro" } },
      },
    }),
  );
  return { clientId, contactId };
}
const demande = (a: string) =>
  garder(
    "demandes",
    db.submission.create({
      data: {
        type: "contact",
        companyName: "Entreprise fictive",
        contactName: "Camille Fictive",
        contactEmail: encryptPii(a),
        contactEmailHash: hash(a),
        details: {},
      },
    }),
  );
const rdv = (a: string, plus: Record<string, unknown> = {}) =>
  garder(
    "rdvs",
    db.calendlyEvent.create({
      data: {
        eventTypeName: "Échange fictif",
        eventTypeSlug: "echange-fictif",
        rawPayload: {},
        inviteeEmail: a,
        inviteeName: "Camille Fictive",
        ...plus,
      },
    }),
  );

const marquer = async (a: string) => {
  crees.oppositions.push(hash(a));
  await db.emailOpposition.create({
    data: { emailHash: hash(a), effacementDemandeLe: new Date() },
  });
};
const ouvrir = (entiteType: string, entiteId: string) =>
  ouvrirBrouillon({ acteur, entiteType, entiteId, cleIdempotence: randomUUID() });

/** Brouillon figé et mis en file (accepté) ; rend le contrôle que le worker fera au départ. */
async function enFile(entiteType: string, entiteId: string) {
  const o = await ouvrir(entiteType, entiteId);
  if (!o.ok) throw new Error(o.message);
  const emailManuelId = o.brouillon.id;
  const m = await modifierBrouillon({
    acteur,
    emailManuelId,
    adresseId: o.destinataires[0]!.adresseId,
    objet: "Une proposition d'échange",
    corpsSource: "Bonjour,\n\nPouvons-nous échanger ?",
  });
  if (!m.ok) throw new Error(m.message);
  const g = await gelerBrouillon({ acteur, emailManuelId });
  if (!g.ok) throw new Error(g.message);
  const envoi = await envoyerEmailManuel({ acteur, emailManuelId, empreinte: g.empreinte });
  expect(envoi).toMatchObject({ ok: true });
  const job = h.jobs.get(`email-manuel-${emailManuelId}-1`)!.data as {
    payload: Record<string, unknown>;
  };
  return async (adresse: string) => {
    const ad = adaptateurEmailManuel(job.payload);
    const resultat = await ad.avantEnvoi((await ad.lire(emailManuelId))!, adresse);
    const ligne = await db.emailManuel.findUniqueOrThrow({ where: { id: emailManuelId } });
    return { ...resultat, statut: ligne.statut, motif: ligne.motif };
  };
}
const PARTI = { arret: false, statut: "en_file" };
const RETENU = { arret: true, statut: "retenu" };

describe("point 27 : la demande liée a été vidée par l'effacement", () => {
  const EFFACEE = { ok: false, message: BLOCAGES.personneEffacee };

  it("refus à la composition et au départ ; un témoin à la demande intacte passe", async () => {
    const [a, b, c, d] = [neuve(), neuve(), neuve(), neuve()];
    await rdv(b, { linkedSubmissionId: await demande(a) });
    await rdv(d, { linkedSubmissionId: await demande(c) });
    const fiche = await client(b);
    const depart = await enFile("Client", fiche.clientId);
    const temoin = await enFile("Client", (await client(d)).clientId);

    await marquer(a);
    await eraseSubmissionsForEmail(a);

    expect(await depart(b)).toMatchObject(RETENU);
    expect(await temoin(d)).toMatchObject(PARTI);
    expect(await ouvrir("Client", (await client(b)).clientId)).toMatchObject(EFFACEE);
    expect(await ouvrir("Client", (await client(d)).clientId)).toMatchObject({ ok: true });
  });
});
