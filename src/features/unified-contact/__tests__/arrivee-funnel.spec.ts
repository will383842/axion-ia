// @vitest-environment node

/**
 * C7a : `details.funnel.arrivee` n'est écrit que si l'interrupteur PROSPECTS_ARRIVEE_ENABLED est
 * allumé ET que le cookie (posé après « Accepter ») porte une arrivée valide. Sans accord : rien.
 */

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
  interrupteur: vi.fn(),
  resoudre: vi.fn(),
  membreFind: vi.fn(),
  fichePublique: vi.fn(),
  cookie: undefined as string | undefined,
}));

vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "user-agent": "vitest" }),
  cookies: async () => ({
    get: (nom: string) => (nom === "axion_utm" && h.cookie ? { value: h.cookie } : undefined),
  }),
}));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn(), captureMessage: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    submission: { create: h.submissionCreate },
    teamMember: { findFirst: h.membreFind },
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

vi.mock("@/server/equipe/interrupteurs", () => ({ interrupteurEquipeActif: h.interrupteur }));
vi.mock("@/lib/equipe/collaborateurs", () => ({ resoudreFicheEquipe: h.resoudre }));
vi.mock("@/lib/equipe/depuis-membre", () => ({
  ficheDepuisMembre: () => ({ fiche: { slug: "marie-lyon" } }),
}));
vi.mock("@/lib/equipe/regles", () => ({ fichePublique: h.fichePublique }));

import { serializeUtmCookie } from "@/lib/utm";
import { submitUnifiedContactAction } from "../actions";

function formulaire(): FormData {
  const fd = new FormData();
  fd.set("type", "audit");
  fd.set("prenom", "Camille");
  fd.set("nomFamille", "Exemple");
  fd.set("email", "camille@example.invalid");
  fd.set("telephone", "+33 6 39 98 12 34");
  fd.set("ville", "Lyon");
  fd.set("message", "Bonjour, une question.");
  fd.set("locale", "fr");
  fd.set("consent", "true");
  return fd;
}
const ETAT = { ok: false as const, error: "" };
const AUJOURDHUI = new Date().toISOString().slice(0, 10);
const funnel = () =>
  h.submissionCreate.mock.calls[0]![0].data.details.funnel as Record<string, unknown> | undefined;

beforeEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
  h.cookie = serializeUtmCookie(
    { utm_source: "linkedin" },
    { pa: "/fr/blog/x", ca: "google", le: AUJOURDHUI },
  );
  h.isR2Configured.mockReturnValue(true);
  h.checkRateLimit.mockResolvedValue({ allowed: true });
  h.verifyTurnstile.mockResolvedValue(true);
  h.submissionCreate.mockResolvedValue({ id: "sub-1", submittedAt: new Date() });
  h.notify.mockResolvedValue({ ok: true });
  h.enqueueEmail.mockResolvedValue({ enqueued: true });
  h.syncCrm.mockResolvedValue(undefined);
});

describe("C7a : funnel.arrivee dans la demande", () => {
  it("interrupteur éteint : les utm restent, aucune arrivée", async () => {
    await submitUnifiedContactAction(ETAT, formulaire());
    expect(funnel()).toEqual({ utm: { utm_source: "linkedin" } });
  });

  it("allumé : l'arrivée du cookie est écrite avec les utm", async () => {
    vi.stubEnv("PROSPECTS_ARRIVEE_ENABLED", "true");
    await submitUnifiedContactAction(ETAT, formulaire());
    expect(funnel()).toEqual({
      utm: { utm_source: "linkedin" },
      arrivee: { pa: "/fr/blog/x", ca: "google", le: AUJOURDHUI },
    });
  });

  it("allumé mais sans accord (pas de cookie) : aucun champ funnel", async () => {
    vi.stubEnv("PROSPECTS_ARRIVEE_ENABLED", "true");
    h.cookie = undefined;
    await submitUnifiedContactAction(ETAT, formulaire());
    expect(funnel()).toBeUndefined();
  });

  it("allumé, cookie bricolé (pa hors forme) : arrivée ignorée", async () => {
    vi.stubEnv("PROSPECTS_ARRIVEE_ENABLED", "true");
    h.cookie = serializeUtmCookie({}, { pa: "https://evil.com", ca: "google", le: AUJOURDHUI });
    await submitUnifiedContactAction(ETAT, formulaire());
    expect(funnel()).toBeUndefined();
  });
});
