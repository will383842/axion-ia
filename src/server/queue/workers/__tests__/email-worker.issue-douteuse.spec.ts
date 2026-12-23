// W1-S6 (retouches) — issue d'envoi DOUTEUSE : jamais de nouvel essai, jamais « échec », au premier
// comme au dernier essai. Une erreur certaine avant transmission garde ses essais.
import { beforeEach, describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({
  ctor: vi.fn(),
  sendEmail: vi.fn(),
  rendre: vi.fn(),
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
vi.mock("@/lib/email/client", () => ({
  sendEmail: (...a: unknown[]) => d.sendEmail(...a),
  verifyTransport: vi.fn(),
}));
vi.mock("../../connection", () => ({ getBullConnectionOrThrow: () => ({ host: "doublure" }) }));
vi.mock("../../lib/sentry-worker", () => ({ captureWorkerError: vi.fn() }));
vi.mock("@/lib/email/templates", () => ({
  renderEmailTemplate: (...a: unknown[]) => d.rendre(...a),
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
import { motifIssueDouteuse } from "@/server/email/motif-issue-inconnue";

async function essai(attemptsMade: number, attempts: number): Promise<Error & { code?: string }> {
  startEmailWorker();
  const processeur = d.ctor.mock.calls.at(-1)?.[1] as (job: unknown) => Promise<unknown>;
  try {
    await processeur({
      id: "job-1",
      name: "session-convocation",
      data: {
        template: "session-convocation",
        to: "jean@domaine-inexistant.fr",
        locale: "fr",
        payload: {},
      },
      attemptsMade,
      opts: { attempts },
    });
  } catch (e) {
    return e as Error;
  }
  throw new Error("le job aurait dû échouer");
}

const erreur = (message: string, champs: Record<string, unknown> = {}) =>
  Object.assign(new Error(message), champs);

beforeEach(() => {
  vi.clearAllMocks();
  d.rendre.mockResolvedValue({ subject: "Objet", html: "<p>x</p>", text: "x", famille: "A" });
});

describe.each([
  ["premier essai", 0, 5],
  ["dernier essai", 4, 5],
  ["job à un seul essai", 0, 1],
])("issue douteuse — %s", (_nom, fait, total) => {
  it.each([
    erreur("read ECONNRESET", { code: "ESOCKET", syscall: "read" }),
    erreur("Timeout", { code: "ETIMEDOUT" }),
  ])("« $message » : ligne en attente avec le marqueur, aucun nouvel essai", async (e) => {
    d.sendEmail.mockRejectedValue(e);
    const leve = await essai(fait, total);
    expect(leve.name).toBe("UnrecoverableError");
    expect(d.inconnue).toHaveBeenCalledWith(
      expect.objectContaining({ jobId: "job-1", error: motifIssueDouteuse(e.message) }),
    );
    expect(d.cloturer).not.toHaveBeenCalled();
    expect(d.noter).not.toHaveBeenCalled();
  });
});

describe("erreur certaine avant transmission : les essais sont gardés", () => {
  it.each([
    erreur("connect ECONNREFUSED", { syscall: "connect" }),
    erreur("getaddrinfo ENOTFOUND", { syscall: "getaddrinfo" }),
    erreur("451 plus tard", { responseCode: 451 }),
  ])("« $message »", async (e) => {
    d.sendEmail.mockRejectedValue(e);
    expect((await essai(0, 5)).name).toBe("Error");
    expect(d.noter).toHaveBeenCalledTimes(1);
    expect(d.inconnue).not.toHaveBeenCalled();
  });

  it("une panne de RENDU (rien n'a été transmis) est réessayée", async () => {
    d.rendre.mockRejectedValue(new Error("rendu impossible"));
    expect((await essai(0, 5)).name).toBe("Error");
    expect(d.noter).toHaveBeenCalledTimes(1);
    expect(d.inconnue).not.toHaveBeenCalled();
  });
});
