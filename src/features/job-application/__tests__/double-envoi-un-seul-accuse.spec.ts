/**
 * Double envoi du formulaire : la candidature est enregistrée, mais le candidat ne reçoit pas un
 * second accusé pour la même adresse et le même poste dans l'heure.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import type { RateLimitConfig, RateLimitResult } from "@/lib/rate-limit";

const m = vi.hoisted(() => ({
  creer: vi.fn(),
  chercher: vi.fn(),
  journal: vi.fn(),
  enqueue: vi.fn(async (..._a: unknown[]) => undefined),
}));

vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: async (_c: string, config: RateLimitConfig): Promise<RateLimitResult> => ({
    allowed: true,
    count: 1,
    remaining: config.limit - 1,
    resetAt: 0,
    panne: false,
  }),
}));
vi.mock("@/lib/turnstile", () => ({ verifyTurnstile: async () => true }));
vi.mock("@/lib/client-ip", () => ({ getClientIp: async () => "203.0.113.9" }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    jobOffer: { findUnique: vi.fn(async () => null) },
    jobApplication: { create: m.creer, findMany: m.chercher },
    emailLog: { findFirst: m.journal },
  },
}));
vi.mock("@/server/careers/cv-storage", () => ({
  storeCv: async () => "/var/data/cv/x/CV.pdf",
  CV_MAX_BYTES: 8 * 1024 * 1024,
  CV_ALLOWED_EXTENSIONS: [".pdf", ".doc", ".docx"] as const,
  CV_ALLOWED_MIME: ["application/pdf"] as const,
}));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "user-agent": "vitest" }),
  cookies: async () => ({ get: () => undefined }),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("@sentry/nextjs", () => ({ captureException: () => undefined }));
vi.mock("@/lib/pii-crypto", () => ({ encryptPii: (v: string) => `enc:${v}` }));
vi.mock("@/lib/security/ip-hash", () => ({ hashIp: () => "hash" }));
vi.mock("@/server/notifications", () => ({ notify: async () => ({ ok: true }) }));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: m.enqueue }));
vi.mock("@/server/crm-sync", () => ({ syncCandidateToCrm: async () => undefined }));
vi.mock("@/lib/consents", () => ({
  recordConsentEvent: async () => true,
  CONSENT_FORM_REFS: {
    jobApplication: "job-application-form",
    jobApplicationVivier: "job-application-vivier",
  },
}));
vi.mock("@/lib/admin-path", () => ({ adminPath: () => "/admin" }));

import { submitJobApplicationAction } from "../actions";

function formulaire(): FormData {
  const fd = new FormData();
  fd.set("firstName", "Camille");
  fd.set("lastName", "Roux");
  fd.set("email", "camille@example.com");
  fd.set("phone", "0600000001");
  fd.set("city", "Grenoble");
  fd.set("consent", "true");
  fd.set("locale", "fr");
  fd.set("cf-turnstile-response", "jeton");
  fd.set("posteVise", "Monteur vidéo");
  return fd;
}

const accuses = () => m.enqueue.mock.calls.filter((c) => c[0] === "candidature-recue");

beforeEach(() => {
  vi.clearAllMocks();
  m.creer.mockResolvedValue({ id: "app-2", submittedAt: new Date("2026-12-04T10:00:00Z") });
  m.chercher.mockResolvedValue([]);
  m.journal.mockResolvedValue(null);
});

describe("double envoi du formulaire", () => {
  it("premier dépôt : l'accusé part", async () => {
    const r = await submitJobApplicationAction({ ok: false, error: "" }, formulaire());
    expect(r.ok).toBe(true);
    expect(accuses()).toHaveLength(1);
  });

  it("même adresse, même poste, dépôt plus ancien dans l'heure : candidature enregistrée, pas de second accusé", async () => {
    m.chercher.mockResolvedValue([{ id: "app-1" }]);
    m.journal.mockResolvedValue({ id: "log-1" });
    const r = await submitJobApplicationAction({ ok: false, error: "" }, formulaire());
    expect(r).toEqual({ ok: true, applicationId: "app-2" });
    expect(m.creer).toHaveBeenCalledTimes(1);
    expect(accuses()).toHaveLength(0);
    const w = m.chercher.mock.calls[0]![0].where;
    expect(w.id).toEqual({ not: "app-2" });
    expect(w.offerId).toBeNull();
    expect(w.offerTitleSnap).toBe("Monteur vidéo");
    expect(w.submittedAt.lt).toEqual(new Date("2026-12-04T10:00:00Z"));
    expect(w.submittedAt.gte).toEqual(new Date("2026-12-04T09:00:00Z"));
  });

  it("dépôt plus ancien SANS accusé envoyé (premier essai en erreur, ou accusé en échec) : l'accusé part", async () => {
    m.chercher.mockResolvedValue([{ id: "app-1" }]);
    m.journal.mockResolvedValue(null);
    const r = await submitJobApplicationAction({ ok: false, error: "" }, formulaire());
    expect(r.ok).toBe(true);
    expect(accuses()).toHaveLength(1);
    const w = m.journal.mock.calls[0]![0].where;
    expect(w).toMatchObject({
      template: "candidature-recue",
      entityType: "JobApplication",
      entityId: { in: ["app-1"] },
      status: { not: "failed" },
    });
  });

  it("la vérification en panne : l'accusé part quand même", async () => {
    m.chercher.mockRejectedValue(new Error("base indisponible"));
    const r = await submitJobApplicationAction({ ok: false, error: "" }, formulaire());
    expect(r.ok).toBe(true);
    expect(accuses()).toHaveLength(1);
  });
});
