// Le worker d'e-mails CLÔT la demande du guide après l'envoi réel (lot L2).
//
// 🔴 Relecture du 24/09 : en supprimant l'appel à `marquerGuideEnvoye`, toute
// la suite du worker restait verte. C'est pourtant le SEUL endroit qui pose
// `sent_at` et `send_count` — et le rattrapage comme la sentinelle en
// dépendent : sans lui, chaque guide parti serait « en attente » pour toujours,
// et le rattrapage le RENVERRAIT au bout d'une heure.

import { describe, it, expect, vi, beforeEach } from "vitest";

const d = vi.hoisted(() => ({
  ctor: vi.fn(),
  sendEmail: vi.fn(),
  render: vi.fn(),
  cloturer: vi.fn(),
  marquer: vi.fn(),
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

import { startEmailWorker } from "../email-worker";

type Processeur = (job: Record<string, unknown>) => Promise<void>;

/** Corps portant le lien d'opposition : l'en-tête ne se pose que dans ce cas (S2-S1). */
const HTML_AVEC_LIEN = '<a href="https://axion-ia.com/api/unsubscribe?token=op1.a.b">Stop</a>';

function processeur(): Processeur {
  startEmailWorker();
  return d.ctor.mock.calls[0]?.[1] as Processeur;
}

function job(data: Record<string, unknown>): Record<string, unknown> {
  // `timestamp` : sans date de création lisible, la garde du guide retient l'envoi (STOP-T1b, B1).
  return {
    id: "job-1",
    name: data["template"],
    timestamp: Date.parse("2026-11-10T08:00:00Z"),
    data,
    attemptsMade: 0,
    opts: { attempts: 5 },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  d.render.mockResolvedValue({ subject: "Objet", html: HTML_AVEC_LIEN, text: "x", famille: "B" });
  d.sendEmail.mockResolvedValue({ messageId: "<m1>" });
  d.cloturer.mockResolvedValue(undefined);
  d.marquer.mockResolvedValue(undefined);
  process.env["AUTH_SECRET"] = "secret-de-test-suffisamment-long-0123456789";
});

describe("« Votre guide » : la demande est close APRÈS l'envoi réel", () => {
  it("🔴 un envoi réussi du guide appelle marquerGuideEnvoye(demande)", async () => {
    await processeur()(
      job({
        template: "guide-ia-envoi",
        to: "jeanne@example.invalid",
        locale: "fr",
        payload: { downloadToken: "a".repeat(64) },
        entityType: "GuideRequest",
        entityId: "demande-1",
      }),
    );
    expect(d.marquer).toHaveBeenCalledTimes(1);
    expect(d.marquer).toHaveBeenCalledWith("demande-1");
    // Et APRÈS la clôture du journal : la trace suit l'envoi.
    expect(d.cloturer.mock.invocationCallOrder[0]).toBeLessThan(
      d.marquer.mock.invocationCallOrder[0] ?? 0,
    );
  });

  it("un autre gabarit, ou une autre entité, ne touche pas aux demandes du guide", async () => {
    await processeur()(
      job({
        template: "devis-envoi",
        to: "jeanne@example.invalid",
        locale: "fr",
        payload: {},
        entityType: "Quote",
        entityId: "devis-1",
      }),
    );
    expect(d.marquer).not.toHaveBeenCalled();
  });

  it("un envoi ÉCHOUÉ ne clôt rien : le rattrapage doit pouvoir reprendre", async () => {
    d.sendEmail.mockRejectedValue(Object.assign(new Error("SMTP 421"), { responseCode: 421 }));
    await expect(
      processeur()(
        job({
          template: "guide-ia-envoi",
          to: "jeanne@example.invalid",
          locale: "fr",
          payload: { downloadToken: "a".repeat(64) },
          entityType: "GuideRequest",
          entityId: "demande-1",
        }),
      ),
    ).rejects.toThrow("SMTP 421");
    expect(d.marquer).not.toHaveBeenCalled();
  });

  it("le jeton de la lettre du payload devient l'en-tête One-Click (RFC 8058)", async () => {
    await processeur()(
      job({
        template: "guide-ia-envoi",
        to: "jeanne@example.invalid",
        locale: "fr",
        payload: { downloadToken: "a".repeat(64), unsubscribeToken: "u".repeat(64) },
        entityType: "GuideRequest",
        entityId: "demande-1",
      }),
    );
    expect(d.sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({ unsubscribeToken: "u".repeat(64), marketing: false }),
    );
  });
});

describe("🔴 guide de la page « Recevoir le guide » : List-Unsubscribe par le jeton d'opposition", () => {
  const ADRESSE = "jeanne@example.test";

  async function envoyer(payload: Record<string, unknown>, famille: string | null = "B") {
    d.render.mockResolvedValue({ subject: "Objet", html: HTML_AVEC_LIEN, text: "x", famille });
    await processeur()(
      job({
        template: "guide-ia-envoi",
        to: ADRESSE,
        locale: "fr",
        payload,
        entityType: "GuideRequest",
        entityId: "demande-1",
      }),
    );
    return d.sendEmail.mock.calls[0]?.[0] as { unsubscribeToken?: string };
  }

  it("oppositionToken du payload => unsubscribeToken transmis à l'envoi (donc List-Unsubscribe)", async () => {
    const { jetonOpposition } = await import("@/server/email/opposition-jeton");
    const jeton = jetonOpposition(ADRESSE);
    const envoi = await envoyer({
      downloadToken: "a".repeat(64),
      reseau: true,
      oppositionToken: jeton,
    });
    expect(envoi.unsubscribeToken).toBe(jeton);
  });

  it("même si la famille du gabarit n'est pas déterminée (null)", async () => {
    const { jetonOpposition } = await import("@/server/email/opposition-jeton");
    const jeton = jetonOpposition(ADRESSE);
    const envoi = await envoyer({ downloadToken: "a".repeat(64), oppositionToken: jeton }, null);
    expect(envoi.unsubscribeToken).toBe(jeton);
  });

  it("le jeton d'un AUTRE destinataire est refusé : jamais d'en-tête qui désinscrirait un tiers", async () => {
    const { jetonOpposition } = await import("@/server/email/opposition-jeton");
    const autre = jetonOpposition("autre@example.test");
    const envoi = await envoyer({ downloadToken: "a".repeat(64), oppositionToken: autre }, null);
    // Le corps porte un lien : l'en-tête existe, au jeton de CE destinataire, jamais à l'autre.
    expect(envoi.unsubscribeToken).toBe(jetonOpposition(ADRESSE));
  });

  it("une valeur qui n'est pas un jeton d'opposition est ignorée", async () => {
    const { jetonOpposition } = await import("@/server/email/opposition-jeton");
    const envoi = await envoyer({ downloadToken: "a".repeat(64), oppositionToken: ADRESSE }, null);
    expect(envoi.unsubscribeToken).toBe(jetonOpposition(ADRESSE));
  });

  it("le jeton de la lettre garde la priorité", async () => {
    const { jetonOpposition } = await import("@/server/email/opposition-jeton");
    const envoi = await envoyer({
      downloadToken: "a".repeat(64),
      unsubscribeToken: "u".repeat(64),
      oppositionToken: jetonOpposition(ADRESSE),
    });
    expect(envoi.unsubscribeToken).toBe("u".repeat(64));
  });

  it("l'adresse ne figure jamais EN CLAIR dans le jeton transmis ni dans les journaux", async () => {
    const { jetonOpposition } = await import("@/server/email/opposition-jeton");
    const logs = vi.spyOn(console, "log").mockImplementation(() => {});
    const warns = vi.spyOn(console, "warn").mockImplementation(() => {});
    const envoi = await envoyer({
      downloadToken: "a".repeat(64),
      oppositionToken: jetonOpposition(ADRESSE),
    });
    expect(envoi.unsubscribeToken).not.toContain(ADRESSE);
    expect(JSON.stringify([...logs.mock.calls, ...warns.mock.calls])).not.toContain(
      envoi.unsubscribeToken ?? "jamais",
    );
  });
});
