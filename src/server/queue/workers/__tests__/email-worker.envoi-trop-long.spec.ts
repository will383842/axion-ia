// W1-S6 — chemin automatique : un envoi abandonné à la durée maximale n'est tenté qu'UNE fois, et sa
// ligne du journal reste « en attente » avec le motif (la clore en « échec » le ferait renvoyer).
import { describe, it, expect, vi, afterEach } from "vitest";

const d = vi.hoisted(() => ({
  ctor: vi.fn(),
  sendMail: vi.fn(() => new Promise<never>(() => {})),
  cloturer: vi.fn(),
  noter: vi.fn(),
  inconnue: vi.fn(),
}));

vi.mock("bullmq", async (importOriginal) => ({
  ...(await importOriginal<typeof import("bullmq")>()),
  Worker: class {
    constructor(...args: unknown[]) {
      d.ctor(...args);
    }
    on(): this {
      return this;
    }
  },
}));
vi.mock("nodemailer", () => ({
  default: { createTransport: () => ({ sendMail: d.sendMail, close: vi.fn() }) },
}));
vi.mock("../../connection", () => ({ getBullConnectionOrThrow: () => ({ host: "doublure" }) }));
vi.mock("../../lib/sentry-worker", () => ({ captureWorkerError: vi.fn() }));
vi.mock("@/lib/email/templates", () => ({
  renderEmailTemplate: async () => ({
    subject: "Objet",
    html: "<p>x</p>",
    text: "x",
    famille: "A",
  }),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    emailLog: { findFirst: async () => null },
    emailOpposition: { findFirst: async () => null, findUnique: async () => null },
    newsletterSubscriber: { findUnique: async () => null },
  },
}));
vi.mock("@/lib/redis", () => ({ redis: { set: vi.fn(), get: vi.fn(), del: vi.fn() } }));
vi.mock("@/lib/r2-storage", () => ({ isR2Configured: () => false, getObjectBufferR2: vi.fn() }));
vi.mock("@/server/email/email-log", () => ({
  cloturerJournal: (...a: unknown[]) => d.cloturer(...a),
  noterTentativeEchouee: (...a: unknown[]) => d.noter(...a),
  noterIssueInconnue: (...a: unknown[]) => d.inconnue(...a),
  marquerAnnule: vi.fn(),
}));

import { startEmailWorker } from "../email-worker";
import { MOTIF_ENVOI_TROP_LONG, motifIssueDouteuse } from "@/server/email/motif-issue-inconnue";

afterEach(() => {
  vi.useRealTimers();
});

describe("worker e-mail — envoi automatique abandonné à la durée maximale", () => {
  it("un seul essai, ligne laissée « en attente » avec le motif", async () => {
    startEmailWorker();
    const processeur = d.ctor.mock.calls.at(-1)?.[1] as (job: unknown) => Promise<unknown>;
    vi.useFakeTimers();
    let erreur: unknown;
    const fini = processeur({
      id: "job-1",
      name: "session-convocation",
      data: {
        template: "session-convocation",
        to: "jean@domaine-inexistant.fr",
        locale: "fr",
        payload: {},
      },
      attemptsMade: 0,
      opts: { attempts: 5 },
    }).catch((e: unknown) => {
      erreur = e;
    });
    await vi.advanceTimersByTimeAsync(600_000);
    await fini;
    // Le nom que BullMQ lit pour ne pas reprendre le job, alors qu'il lui restait 4 essais.
    expect(erreur).toMatchObject({ name: "UnrecoverableError" });
    expect(d.sendMail).toHaveBeenCalledTimes(1);
    expect(d.inconnue).toHaveBeenCalledWith(
      expect.objectContaining({
        jobId: "job-1",
        attempts: 1,
        error: motifIssueDouteuse(MOTIF_ENVOI_TROP_LONG),
      }),
    );
    expect(d.noter).not.toHaveBeenCalled();
    expect(d.cloturer).not.toHaveBeenCalled();
  });
});
