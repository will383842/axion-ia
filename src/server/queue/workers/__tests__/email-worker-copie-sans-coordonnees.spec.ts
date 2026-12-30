// E4a (relecture) — le worker transmet le gabarit à la copie pour « apporteur-demande-via-page » :
// sans lui, `enregistrerCopieEnvoi` ne sait pas qu'il doit taire les coordonnées et les garde en base.
import { describe, it, expect, vi, beforeEach } from "vitest";

const d = vi.hoisted(() => ({
  ctor: vi.fn(),
  sendEmail: vi.fn(),
  render: vi.fn(),
  cloturer: vi.fn(),
  noter: vi.fn(),
  copie: vi.fn(),
  ordre: [] as string[],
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
  prisma: { emailOpposition: { findFirst: async () => null } },
}));
vi.mock("@/lib/r2-storage", () => ({
  isR2Configured: () => true,
  getObjectBufferR2: vi.fn().mockResolvedValue(Buffer.from("%PDF-1.7")),
}));
vi.mock("@/server/email/email-log", () => ({
  cloturerJournal: (...a: unknown[]) => d.cloturer(...a),
  noterTentativeEchouee: (...a: unknown[]) => d.noter(...a),
}));
vi.mock("@/server/email/copie-envoi", () => ({
  enregistrerCopieEnvoi: (...a: unknown[]) => d.copie(...a),
}));

import { startEmailWorker } from "../email-worker";

type Processeur = (job: Record<string, unknown>) => Promise<void>;

function processeur(): Processeur {
  startEmailWorker();
  return d.ctor.mock.calls[0]?.[1] as Processeur;
}

const RENDU = {
  subject: "Une entreprise a écrit depuis votre page",
  html: "<p>Tél 06 11 22 33 44</p>",
  text: "Tél 06 11 22 33 44",
  famille: "A" as const,
};

beforeEach(() => {
  vi.clearAllMocks();
  d.render.mockResolvedValue(RENDU);
  d.sendEmail.mockResolvedValue({ messageId: "<m1>" });
  d.cloturer.mockResolvedValue(undefined);
  d.copie.mockResolvedValue(true);
  process.env["AUTH_SECRET"] = "secret-de-test-suffisamment-long-0123456789";
});

describe("🔴 la copie d'un e-mail qui transmet des coordonnées", () => {
  it("reçoit le gabarit « apporteur-demande-via-page » pour pouvoir taire le contenu", async () => {
    await processeur()({
      id: "job-9",
      name: "apporteur-demande-via-page",
      data: { template: "apporteur-demande-via-page", to: "c@b.fr", locale: "fr", payload: {} },
      attemptsMade: 0,
      opts: { attempts: 5 },
    });
    expect(d.copie).toHaveBeenCalledWith(
      expect.objectContaining({ jobId: "job-9", template: "apporteur-demande-via-page" }),
    );
  });

  it("un gabarit ordinaire ne transmet toujours pas de gabarit à la copie", async () => {
    await processeur()({
      id: "job-8",
      name: "devis-envoi",
      data: { template: "devis-envoi", to: "c@b.fr", locale: "fr", payload: {} },
      attemptsMade: 0,
      opts: { attempts: 5 },
    });
    expect(d.copie.mock.calls[0]?.[0]).not.toHaveProperty("template");
  });
});
