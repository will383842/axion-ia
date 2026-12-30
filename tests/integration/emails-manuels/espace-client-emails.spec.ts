/**
 * Espace client (ADR 0086, lot L4) : les deux e-mails de bout en bout, `enqueueEmail` → worker → rendu →
 * journal, contre un vrai Postgres migré. Seuls sont doublés BullMQ (la tâche ajoutée est remise à la main
 * au vrai processeur du worker) et l'envoi : RIEN ne part. Sans `DATABASE_URL`, il ÉCHOUE.
 */
import { randomBytes, randomUUID } from "node:crypto";

import { afterAll, afterEach, describe, expect, it, vi } from "vitest";

interface Tache {
  readonly id: string;
  readonly name: string;
  readonly data: Record<string, unknown>;
  readonly opts: Record<string, unknown>;
}

const d = vi.hoisted(() => ({
  taches: [] as unknown[],
  processeur: null as null | ((job: unknown, jeton?: string) => Promise<unknown>),
  gestes: new Map<string, (...a: unknown[]) => void>(),
  envoyer: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next-auth", () => ({
  default: () => ({ auth: async () => null, handlers: {}, signIn: vi.fn(), signOut: vi.fn() }),
  AuthError: class extends Error {},
  CredentialsSignin: class extends Error {},
}));
vi.mock("next-auth/providers/credentials", () => ({ default: () => ({}) }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn(), captureMessage: vi.fn() }));
vi.mock("bullmq", async (vrai) => ({
  ...(await vrai<typeof import("bullmq")>()),
  Queue: class {
    async add(name: string, data: unknown, opts: { jobId?: string }) {
      const tache = { id: opts.jobId, name, data, opts };
      d.taches.push(tache);
      return tache;
    }
    on() {
      return this;
    }
  },
  Worker: class {
    constructor(_file: string, processeur: typeof d.processeur) {
      d.processeur = processeur;
    }
    on(evenement: string, geste: (...a: unknown[]) => void) {
      d.gestes.set(evenement, geste);
      return this;
    }
  },
}));
vi.mock("@/server/queue/connection", () => ({
  isBullmqDisabled: () => false,
  getBullConnection: () => ({}),
  getBullConnectionOrThrow: () => ({}),
}));
// Redis factice : la trace d'envoi du worker (`trace-envoi.ts`) n'est pas le sujet ici.
vi.mock("@/lib/redis", () => ({
  redis: { get: async () => null, set: async () => "OK", del: async () => 0 },
}));
vi.mock("@/lib/email/client", async (vrai) => ({
  ...(await vrai<typeof import("@/lib/email/client")>()),
  sendEmail: d.envoyer,
  verifyTransport: async () => ({ ok: true }),
}));

/** GARDE : ce test écrit et supprime. Base locale jetable seulement. */
function verifierBaseJetable(): void {
  const brut = process.env["DATABASE_URL"];
  if (!brut) throw new Error("DATABASE_URL absent : ce test exige Postgres");
  const u = new URL(brut);
  const base = decodeURIComponent(u.pathname.replace(/^\//, ""));
  const locale = ["localhost", "127.0.0.1"].includes(u.hostname);
  if (!locale || !(/test/i.test(base) || base === "axion_ia_ci")) {
    throw new Error(`REFUS : base jetable seulement. Reçu : « ${u.hostname}/${base} ».`);
  }
}
verifierBaseJetable();

const { prisma } = await import("../../../src/lib/prisma");
const { SITE_URL } = await import("../../../src/lib/site-url");
const { enqueueEmail } = await import("../../../src/server/queue/queues");
const { OPTIONS_TACHE_LIEN_ESPACE_CLIENT } =
  await import("../../../src/server/queue/options-lien-espace-client");
const { startEmailWorker } = await import("../../../src/server/queue/workers/email-worker");
startEmailWorker();

const jobs: string[] = [];
const lien = () => `${SITE_URL}/fr/espace-client/acces/${randomBytes(32).toString("base64url")}`;

async function enfiler(gabarit: "espace-client-invitation" | "espace-client-lien", url: string) {
  const a = `bout-${randomUUID()}@exemple.invalid`;
  const r = await enqueueEmail(
    gabarit,
    a,
    "fr",
    { prenom: "Camille", entreprise: "Société Exemple", lienEspaceClient: url },
    {
      entityType: "EspaceClientMembre",
      entityId: randomUUID(),
      ...OPTIONS_TACHE_LIEN_ESPACE_CLIENT,
    },
  );
  const tache = d.taches.at(-1) as Tache;
  jobs.push(tache.id);
  return { a, r, tache };
}
const journalDe = (jobId: string) => prisma.emailLog.findMany({ where: { jobId } });
/** La tâche telle que BullMQ la remet au worker. */
const remise = (t: Tache, plus: object = {}) => ({
  ...t,
  opts: { attempts: 5, ...t.opts },
  attemptsMade: 0,
  stalledCounter: 0,
  ...plus,
});

afterEach(() => {
  d.taches.length = 0;
  d.envoyer.mockReset();
});
afterAll(async () => {
  const lignes = await prisma.emailLog.findMany({
    where: { jobId: { in: jobs } },
    select: { id: true },
  });
  await prisma.emailLog.deleteMany({ where: { id: { in: lignes.map((l) => l.id) } } });
  await prisma.$disconnect();
});

describe.each([
  ["espace-client-invitation", /7 jours/],
  ["espace-client-lien", /24 heures/],
] as const)("%s", (gabarit, duree) => {
  it("mis en file, rendu par le vrai gabarit, envoyé une fois, clos « envoyé »", async () => {
    d.envoyer.mockResolvedValue({ messageId: "<essai>" });
    const url = lien();
    const { a, r, tache } = await enfiler(gabarit, url);
    expect(r).toMatchObject({ enqueued: true });
    expect(tache).toMatchObject({
      name: gabarit,
      opts: { removeOnComplete: true, removeOnFail: true, jobId: expect.stringMatching(/^email-/) },
    });
    expect((await journalDe(tache.id)).map((l) => l.status)).toEqual(["pending"]);

    await d.processeur?.(remise(tache), "jeton");
    expect(d.envoyer).toHaveBeenCalledTimes(1);
    const envoi = d.envoyer.mock.calls[0]?.[0] as Record<string, string>;
    expect(envoi).toMatchObject({ to: a, marketing: false });
    expect(envoi["subject"]).toMatch(/espace client/i);
    expect(envoi["html"]).toContain(`href="${url}"`);
    expect(envoi["text"]).toContain(url);
    expect(envoi["text"]).toContain("Société Exemple");
    expect(envoi["text"]).toMatch(duree);
    // Un e-mail d'accès ne propose pas de se désabonner.
    expect(envoi["unsubscribeToken"]).toBeUndefined();

    const lignes = await journalDe(tache.id);
    expect(lignes.map((l) => l.status)).toEqual(["sent"]);
    // Le jeton n'est nulle part en base : ni au journal, ni dans la copie de l'e-mail.
    const copie = await prisma.emailLogContent.findMany({
      where: { emailLogId: { in: lignes.map((l) => l.id) } },
    });
    expect(copie).toHaveLength(1);
    expect(JSON.stringify([lignes, copie])).toContain("Société Exemple");
    expect(JSON.stringify([lignes, copie])).not.toContain(url.split("/").at(-1));
  });

  it("🔴 worker tué deux fois : BullMQ ne rappelle pas le processeur, la ligne se clôt en échec", async () => {
    const { a, tache } = await enfiler(gabarit, lien());
    const { UnrecoverableError } = await import("bullmq");
    // Ce que BullMQ 5.81 émet (`worker.js`, `processJob` → `handleFailed`) : le seul signal reçu.
    const mort = new UnrecoverableError("job stalled more than allowable limit");
    const muet = vi.spyOn(console, "error").mockImplementation(() => undefined);
    d.gestes.get("failed")?.(
      remise(tache, { stalledCounter: 2, finishedOn: Date.now(), attemptsMade: 1 }),
      mort,
    );
    await vi.waitFor(async () =>
      expect((await journalDe(tache.id)).map((l) => l.status)).toEqual(["failed"]),
    );
    muet.mockRestore();
    const [ligne] = await journalDe(tache.id);
    expect(ligne?.failedAt).toEqual(expect.any(Date));
    expect(ligne?.error).toMatch(/interrompu deux fois/);
    expect(ligne?.error).not.toContain(a);
    expect(ligne?.error).not.toMatch(/https?:|\/acces\//);
    expect(d.envoyer).not.toHaveBeenCalled();
  });
});

describe("tâche bloquée : ce qui ne change pas", () => {
  const bloquer = async (t: Tache, message = "job stalled more than allowable limit") => {
    const muet = vi.spyOn(console, "error").mockImplementation(() => undefined);
    d.gestes.get("failed")?.(
      remise(t, { stalledCounter: 2, finishedOn: Date.now() }),
      Object.assign(new Error(message), { name: "UnrecoverableError" }),
    );
    await new Promise((r) => setTimeout(r, 150));
    muet.mockRestore();
    return journalDe(t.id);
  };

  it("une ligne déjà « envoyé » le reste", async () => {
    const { tache } = await enfiler("espace-client-lien", lien());
    await prisma.emailLog.updateMany({ where: { jobId: tache.id }, data: { status: "sent" } });
    expect((await bloquer(tache))[0]).toMatchObject({ status: "sent", error: null });
  });

  it("un autre motif d'échec : ce chemin n'écrit rien", async () => {
    const { tache } = await enfiler("espace-client-lien", lien());
    expect((await bloquer(tache, "autre panne"))[0]?.status).toBe("pending");
  });

  it("un autre gabarit, aucun envoi commencé : la ligne se clôt en échec, sans le motif des accès", async () => {
    const { tache } = await enfiler("espace-client-lien", lien());
    const autre = { ...tache, data: { ...tache.data, template: "contact-confirmed" } };
    await bloquer(autre);
    // REFONTE-455 : elle ne reste plus « en attente » à vie.
    await vi.waitFor(async () => expect((await journalDe(tache.id))[0]?.status).toBe("failed"));
    const [ligne] = await journalDe(tache.id);
    expect(ligne?.failedAt).toEqual(expect.any(Date));
    expect(ligne?.error).not.toMatch(/interrompu deux fois/);
    expect(d.envoyer).not.toHaveBeenCalled();
  });
});
