// Défaut prouvé en production (10/12/2026) : un e-mail retenu au départ était bien clos « annulé »
// au journal, mais le worker écrivait quand même « sent: » dans ses journaux.
import { describe, it, expect, vi, beforeEach } from "vitest";

const d = vi.hoisted(() => ({
  ctor: vi.fn(),
  sendEmail: vi.fn(),
  render: vi.fn(),
  annuler: vi.fn(),
  logFind: vi.fn(),
  ecarte: vi.fn(),
  alerteFind: vi.fn(),
  alerteCreate: vi.fn(),
  handlers: {} as Record<string, (...a: unknown[]) => void>,
}));

vi.mock("bullmq", () => ({
  Worker: class {
    constructor(...args: unknown[]) {
      d.ctor(...args);
    }
    on(evt: string, fn: (...a: unknown[]) => void): this {
      d.handlers[evt] = fn;
      return this;
    }
  },
}));
vi.mock("../../connection", () => ({ getBullConnectionOrThrow: () => ({ host: "doublure" }) }));
vi.mock("../../lib/sentry-worker", () => ({ captureWorkerError: vi.fn() }));
vi.mock("../../lib/sanitize-job-data", () => ({ redactEmailValue: (v: string) => v }));
vi.mock("@/lib/email/client", () => ({
  sendEmail: (...a: unknown[]) => d.sendEmail(...a),
  verifyTransport: vi.fn().mockResolvedValue({ ok: true }),
}));
vi.mock("@/lib/email/templates", () => ({
  renderEmailTemplate: (...a: unknown[]) => d.render(...a),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    emailLog: { findFirst: (...a: unknown[]) => d.logFind(...a) },
    alerteSysteme: {
      findFirst: (...a: unknown[]) => d.alerteFind(...a),
      create: (...a: unknown[]) => d.alerteCreate(...a),
    },
    emailOpposition: {
      findFirst: (...a: unknown[]) => d.ecarte(...a),
      findUnique: vi.fn().mockResolvedValue(null),
    },
    newsletterSubscriber: { findUnique: vi.fn().mockResolvedValue(null) },
    $transaction: vi.fn().mockResolvedValue([]),
  },
}));
vi.mock("@/lib/redis", () => ({ redis: { set: vi.fn(), get: vi.fn(), del: vi.fn() } }));
vi.mock("@/lib/r2-storage", () => ({ isR2Configured: () => false, getObjectBufferR2: vi.fn() }));
vi.mock("@/server/email/email-log", () => ({
  cloturerJournal: vi.fn().mockResolvedValue(undefined),
  noterTentativeEchouee: vi.fn(),
  marquerAnnule: (...a: unknown[]) => d.annuler(...a),
}));

import { startEmailWorker } from "../email-worker";

type Processeur = (job: Record<string, unknown>) => Promise<unknown>;
function processeur(): Processeur {
  startEmailWorker();
  return d.ctor.mock.calls.at(-1)?.[1] as Processeur;
}
const job = (template: string) => ({
  id: "job-1",
  name: template,
  data: { template, to: "jean@domaine-inexistant.fr", locale: "fr", payload: {} },
  attemptsMade: 0,
  opts: { attempts: 5 },
});

beforeEach(() => {
  vi.clearAllMocks();
  process.env["AUTH_SECRET"] = "secret-de-test-suffisamment-long-0123456789";
  d.render.mockResolvedValue({ subject: "Objet", html: "<p>x</p>", text: "x", famille: "A" });
  d.sendEmail.mockResolvedValue({ messageId: "<m1>" });
  d.annuler.mockResolvedValue(1);
  d.ecarte.mockResolvedValue(null);
  d.alerteFind.mockResolvedValue(null);
  d.alerteCreate.mockResolvedValue({});
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

describe("🔴 un job retenu au départ n'est jamais journalisé « sent »", () => {
  async function terminer(j: ReturnType<typeof job>) {
    const logs: string[] = [];
    vi.spyOn(console, "log").mockImplementation((m: unknown) => void logs.push(String(m)));
    const p = processeur();
    const resultat = await p(j);
    d.handlers["completed"]!(j, resultat);
    return logs.filter((l) => l.startsWith("[email-worker] "));
  }

  it("retenu (rebond définitif) : « retenu: » avec le motif, jamais « sent: »", async () => {
    d.logFind.mockResolvedValue({ bouncedAt: new Date("2026-12-03T09:00:00Z") });
    const logs = await terminer(job("session-convocation"));
    expect(d.sendEmail).not.toHaveBeenCalled();
    expect(logs.some((l) => l.includes("sent:"))).toBe(false);
    expect(logs).toContain(
      "[email-worker] retenu: session-convocation → jean@domaine-inexistant.fr (adresse en rebond définitif)",
    );
  });

  it("accepté par le relais : « sent: »", async () => {
    d.logFind.mockResolvedValue(null);
    const logs = await terminer(job("session-convocation"));
    expect(d.sendEmail).toHaveBeenCalledTimes(1);
    expect(logs).toContain("[email-worker] sent: session-convocation → jean@domaine-inexistant.fr");
    expect(logs.some((l) => l.includes("retenu:"))).toBe(false);
  });
});
