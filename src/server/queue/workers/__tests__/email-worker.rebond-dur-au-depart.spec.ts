// Rebond dur relu AU DÉPART pour tout e-mail programmé (rappels J-1 / H-1 compris).
// Défaut prouvé en production : l'adresse était déjà en erreur définitive chez ZeptoMail,
// et les rappels posés des jours à l'avance partaient quand même.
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

type Processeur = (job: Record<string, unknown>) => Promise<void>;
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

describe("🔴 rebond dur relu au départ, tout gabarit", () => {
  it.each(["session-convocation", "rappel-j1", "rappel-h1", "facture-envoyee"])(
    "%s ne part pas vers une adresse en erreur définitive",
    async (template) => {
      d.logFind.mockResolvedValue({ bouncedAt: new Date("2026-12-03T09:00:00Z") });
      await processeur()(job(template));
      expect(d.sendEmail).not.toHaveBeenCalled();
      expect(d.annuler).toHaveBeenCalledWith("job-1", expect.stringMatching(/rebond définitif/));
    },
  );

  it("adresse sans rebond : le gabarit part", async () => {
    d.logFind.mockResolvedValue(null);
    await processeur()(job("session-convocation"));
    expect(d.sendEmail).toHaveBeenCalledTimes(1);
  });

  it("base muette au départ : repli ouvert, le gabarit part", async () => {
    d.logFind.mockRejectedValue(new Error("down"));
    await processeur()(job("session-convocation"));
    expect(d.sendEmail).toHaveBeenCalledTimes(1);
  });
});

describe("défaut 2 — alerte qui nomme le document retenu au départ", () => {
  it("annule ET alerte (sans lever) pour un gabarit obligatoire", async () => {
    d.logFind.mockResolvedValue({ bouncedAt: new Date("2026-12-03T09:00:00Z") });
    await processeur()(job("facture-envoyee"));
    expect(d.annuler).toHaveBeenCalled();
    expect(d.alerteCreate).toHaveBeenCalledTimes(1);
    expect(d.alerteCreate.mock.calls[0]![0].data).toMatchObject({
      code: "email_retenu_rebond_dur",
      cibleId: expect.stringMatching(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
      ),
    });
    expect(d.alerteCreate.mock.calls[0]![0].data.message).toContain("facture-envoyee");
  });
  it("une alerte déjà ouverte pour l'adresse : pas de doublon", async () => {
    d.logFind.mockResolvedValue({ bouncedAt: new Date() });
    d.alerteFind.mockResolvedValue({ id: "a1" });
    await processeur()(job("facture-envoyee"));
    expect(d.alerteCreate).not.toHaveBeenCalled();
  });
  it("adresse du domaine d'envoi : le gabarit part", async () => {
    d.logFind.mockResolvedValue({ bouncedAt: new Date() });
    const j = { ...job("doublon-client"), data: { ...job("x").data, to: "contact@axion-ia.com" } };
    await processeur()(j);
    expect(d.sendEmail).toHaveBeenCalledTimes(1);
    expect(d.alerteCreate).not.toHaveBeenCalled();
  });
});

describe("B3 — e-mail relu au départ (relance de devis) retenu pour rebond : même alerte", () => {
  it("annulé ET alerte unique, qui nomme le gabarit", async () => {
    d.logFind.mockResolvedValue({ bouncedAt: new Date("2026-12-03T09:00:00Z") });
    await processeur()(job("relance-devis-client"));
    expect(d.sendEmail).not.toHaveBeenCalled();
    expect(d.annuler).toHaveBeenCalledWith("job-1", expect.stringMatching(/rebond définitif/));
    expect(d.alerteCreate).toHaveBeenCalledTimes(1);
    expect(d.alerteCreate.mock.calls[0]![0].data.message).toContain("relance-devis-client");
  });
});
