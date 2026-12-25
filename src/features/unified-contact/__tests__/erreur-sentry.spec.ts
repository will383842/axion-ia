// @vitest-environment node

// Échec d'enregistrement : Sentry ne reçoit jamais l'erreur brute (elle peut reprendre les valeurs saisies).

import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  submissionCreate: vi.fn(),
  attachmentCreateMany: vi.fn(),
  signerEnvoiDirectR2: vi.fn(),
  isR2Configured: vi.fn(() => true),
  notify: vi.fn(),
  enqueueEmail: vi.fn(),
  checkRateLimit: vi.fn(),
  verifyTurnstile: vi.fn(),
  syncCrm: vi.fn(),
}));

vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "user-agent": "vitest" }),
  cookies: async () => ({ get: () => undefined }),
}));
const sentry = vi.hoisted(() => ({ captureException: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({
  captureException: sentry.captureException,
  captureMessage: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    submission: { create: h.submissionCreate },
    submissionAttachment: {
      createMany: h.attachmentCreateMany,
      aggregate: async () => ({ _sum: { tailleOctets: 0 } }),
    },
  },
}));
vi.mock("@/lib/redis", () => ({ redis: { set: async () => "OK" } }));
vi.mock("@/lib/r2-storage", () => ({
  signerEnvoiDirectR2: h.signerEnvoiDirectR2,
  isR2Configured: h.isR2Configured,
}));
vi.mock("@/server/careers/clamav", () => ({ analyserFlux: vi.fn() }));
vi.mock("@/server/notifications", () => ({ notify: h.notify }));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: h.enqueueEmail }));
vi.mock("@/server/crm-sync", () => ({ syncFormSubmissionToCrm: h.syncCrm }));
vi.mock("@/lib/consents", () => ({
  CONSENT_FORM_REFS: { unifiedContact: "unified-contact" },
  recordConsentEvent: vi.fn(),
}));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: h.checkRateLimit }));
vi.mock("@/lib/turnstile", () => ({ verifyTurnstile: h.verifyTurnstile }));
vi.mock("@/lib/pii-crypto", () => ({
  encryptPii: (v: string) => `enc:${v}`,
  decryptPii: (v: string) => v,
  PII_DECRYPT_PLACEHOLDER: "[encrypted — key missing]",
  isDecryptedEmailUsable: () => true,
}));
vi.mock("@/lib/security/ip-hash", () => ({ hashIp: () => "iphash" }));
vi.mock("@/lib/security/email-hash", () => ({ hashEmailForLookup: () => "emailhash" }));
vi.mock("@/lib/client-ip", () => ({ getClientIp: async () => "203.0.113.7" }));
vi.mock("@/lib/security/honeypot-observable", () => ({ signalerHoneypot: vi.fn() }));

import { submitUnifiedContactAction } from "../actions";

function formulaire(): FormData {
  const fd = new FormData();
  fd.set("type", "formation");
  fd.set("civilite", "madame");
  fd.set("prenom", "Camille");
  fd.set("nomFamille", "Exemple");
  fd.set("email", "camille@example.invalid");
  fd.set("telephone", "+33 6 39 98 12 34");
  fd.set("ville", "Lyon");
  fd.set("message", "Demande de formation.");
  fd.set("locale", "fr");
  fd.set("consent", "true");
  fd.set("cf-turnstile-response", "jeton-turnstile");
  return fd;
}

const ETAT = { ok: false as const, error: "" };

beforeEach(() => {
  vi.clearAllMocks();
  h.isR2Configured.mockReturnValue(true);
  h.checkRateLimit.mockResolvedValue({ allowed: true });
  h.verifyTurnstile.mockResolvedValue(true);
  h.submissionCreate.mockResolvedValue({ id: "sub-1", submittedAt: new Date() });
  h.notify.mockResolvedValue({ ok: true });
  h.enqueueEmail.mockResolvedValue({ enqueued: true });
  h.syncCrm.mockResolvedValue(undefined);
});

describe("submitUnifiedContactAction : échec d'enregistrement", () => {
  it("n'envoie à Sentry que le nom et le code de l'erreur", async () => {
    const journal = vi.spyOn(console, "error").mockImplementation(() => {});
    const brute = Object.assign(new Error("Valeur trop longue : Demande de formation. Lyon"), {
      code: "P2000",
    });
    brute.name = "PrismaClientKnownRequestError";
    h.submissionCreate.mockRejectedValue(brute);
    const r = await submitUnifiedContactAction(ETAT, formulaire());
    expect(r.ok).toBe(false);
    expect(sentry.captureException).toHaveBeenCalledTimes(1);
    const envoye = sentry.captureException.mock.calls[0]![0] as Error;
    expect(envoye).not.toBe(brute);
    expect(envoye.message).toContain("PrismaClientKnownRequestError");
    expect(envoye.message).toContain("P2000");
    expect(envoye.message).not.toContain("Lyon");
    expect(envoye.message).not.toContain("Demande de formation");
    journal.mockRestore();
  });
});
