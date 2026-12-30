// A5a : le worker appelle `apresEnvoiEquipe` APRÈS l'accord du relais, jamais après un échec.

import { describe, it, expect, vi, beforeEach } from "vitest";

const d = vi.hoisted(() => ({
  ctor: vi.fn(),
  sendEmail: vi.fn(),
  render: vi.fn(),
  cloturer: vi.fn(),
  marquer: vi.fn(),
  apres: vi.fn(),
}));

vi.mock("bullmq", () => ({
  Worker: class {
    constructor(...args: unknown[]) {
      d.ctor(...args);
    }
    on(): this {
      return this;
    }
  },
}));
vi.mock("../../connection", () => ({ getBullConnectionOrThrow: () => ({ host: "doublure" }) }));
vi.mock("../../lib/sentry-worker", () => ({ captureWorkerError: vi.fn() }));
vi.mock("../../lib/sanitize-job-data", () => ({ redactEmailValue: (v: string) => v }));
// Redis factice : la trace d'envoi du worker (`trace-envoi.ts`) n'est pas le sujet ici.
vi.mock("@/lib/redis", () => ({
  redis: { get: async () => null, set: async () => "OK", del: async () => 0 },
}));
vi.mock("@/lib/email/client", () => ({
  sendEmail: (...a: unknown[]) => d.sendEmail(...a),
  verifyTransport: vi.fn().mockResolvedValue({ ok: true }),
}));
vi.mock("@/lib/email/templates", () => ({
  renderEmailTemplate: (...a: unknown[]) => d.render(...a),
}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: vi.fn(), isDecryptedEmailUsable: vi.fn() }));
// La mise à l'écart (effacement) est relue au départ : la lecture doit exister (aucune écartée).
vi.mock("@/lib/prisma", () => ({
  // `findUnique` : l'opposition est relue au départ (D-STOP-1) ; sans elle, la lecture lèverait.
  // `guideRequest` / `emailLog` : la garde du guide relit la demande et le journal (STOP-T1b) ; aucun envoi antérieur.
  prisma: {
    emailOpposition: { findFirst: async () => null, findUnique: async () => null },
    guideRequest: { findUnique: async () => null },
    emailLog: { findFirst: async () => null },
  },
}));
vi.mock("@/lib/r2-storage", () => ({ isR2Configured: () => false, getObjectBufferR2: vi.fn() }));
vi.mock("@/server/email/email-log", () => ({
  cloturerJournal: (...a: unknown[]) => d.cloturer(...a),
  noterTentativeEchouee: vi.fn(),
}));
vi.mock("@/server/guide-ia/journal", () => ({
  marquerGuideEnvoye: (...a: unknown[]) => d.marquer(...a),
}));
vi.mock("@/server/equipe/apres-envoi", () => ({
  apresEnvoiEquipe: (...a: unknown[]) => d.apres(...a),
}));

import { startEmailWorker } from "../email-worker";

type Processeur = (job: Record<string, unknown>) => Promise<void>;

function processeur(): Processeur {
  startEmailWorker();
  return d.ctor.mock.calls[0]?.[1] as Processeur;
}

function job(template: string, payload: Record<string, unknown>): Record<string, unknown> {
  const data = { template, to: "jeanne@example.invalid", locale: "fr", payload };
  return {
    id: "job-1",
    name: template,
    timestamp: Date.parse("2026-11-10T08:00:00Z"),
    data,
    attemptsMade: 0,
    opts: { attempts: 5 },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  d.render.mockResolvedValue({ subject: "Objet", html: "<p>x</p>", text: "x", famille: "B" });
  d.sendEmail.mockResolvedValue({ messageId: "<m1>" });
  d.cloturer.mockResolvedValue(undefined);
  d.apres.mockResolvedValue(undefined);
  process.env["AUTH_SECRET"] = "secret-de-test-suffisamment-long-0123456789";
});

describe("A5a : écritures de l'équipe APRÈS l'accord du relais", () => {
  it.each(["equipe-questionnaire-invitation", "equipe-page-en-ligne"])(
    "%s : apresEnvoiEquipe est appelé après sendEmail",
    async (nom) => {
      const payload = { inviteId: "i", memberId: "m" };
      await processeur()(job(nom, payload));
      expect(d.apres).toHaveBeenCalledTimes(1);
      expect(d.apres).toHaveBeenCalledWith(nom, payload);
      expect(d.sendEmail.mock.invocationCallOrder[0]).toBeLessThan(
        d.apres.mock.invocationCallOrder[0] ?? 0,
      );
    },
  );

  it("un envoi ÉCHOUÉ n'appelle rien", async () => {
    d.sendEmail.mockRejectedValue(Object.assign(new Error("SMTP 421"), { responseCode: 421 }));
    await expect(processeur()(job("equipe-page-en-ligne", { memberId: "m" }))).rejects.toThrow(
      "SMTP 421",
    );
    expect(d.apres).not.toHaveBeenCalled();
  });

  it("une erreur du crochet ne fait pas échouer l'envoi", async () => {
    d.apres.mockRejectedValue(new Error("boom"));
    await expect(
      processeur()(job("equipe-page-en-ligne", { memberId: "m" })),
    ).resolves.toBeUndefined();
  });
});
