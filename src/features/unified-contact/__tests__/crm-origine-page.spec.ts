// @vitest-environment node

/**
 * [E6] L'origine « page d'un collaborateur » part au CRM sans aucune donnée du collaborateur.
 * SIRET invalide ignoré, interrupteur lu.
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
}));

vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "user-agent": "vitest" }),
  cookies: async () => ({ get: () => undefined }),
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

import { CRM_FORM_TYPES } from "@/server/crm-sync/types";
// Apporteur actif : la page rattache la demande (le repli Axion-IA.com est testé dans contact-equipe.spec.ts).
vi.mock("@/server/reviews/collaborateur-actif", () => ({
  collaborateurSollicitable: async () => true,
}));

import { submitContactEquipeAction } from "../actions-equipe";
import { submitUnifiedContactAction } from "../actions";

function formulaire(extra: Record<string, string> = {}): FormData {
  const fd = new FormData();
  fd.set("type", "audit");
  fd.set("prenom", "Camille");
  fd.set("nomFamille", "Exemple");
  fd.set("email", "camille@example.invalid");
  fd.set("telephone", "+33 6 39 98 12 34");
  fd.set("ville", "Lyon");
  fd.set("companyName", "Société Exemple");
  fd.set("message", "Bonjour, une question.");
  fd.set("locale", "fr");
  fd.set("consent", "true");
  for (const [k, v] of Object.entries(extra)) fd.set(k, v);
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
  h.interrupteur.mockResolvedValue(true);
  h.fichePublique.mockReturnValue({ slug: "marie-lyon" });
  h.resoudre.mockResolvedValue({ type: "membre", membre: { slug: "marie-lyon" } });
  h.membreFind.mockResolvedValue({
    id: "m-1",
    apporteurReseauId: "a-1",
    firstName: "Marie",
    publicationConsentVersion: "team-publication-apporteur-v2",
  });
});

describe("E6 : origine CRM d'une demande venue d'une page", () => {
  it("formType connu du CRM, origine « page-collaborateur », ni slug ni prénom du collaborateur", async () => {
    await submitContactEquipeAction("marie-lyon", ETAT, formulaire({ source: "equipe:pirate" }));
    const appel = h.syncCrm.mock.calls[0]![0];
    expect(CRM_FORM_TYPES as readonly string[]).toContain(appel.formType);
    expect(appel.payload.origine).toBe("page-collaborateur");
    expect(appel.payload).not.toHaveProperty("source");
    const json = JSON.stringify(appel.payload).toLowerCase();
    expect(json).not.toContain("marie");
    expect(json).not.toContain("equipe:");
  });

  it("demandes hors page : payload inchangé (source gardée, pas d'origine)", async () => {
    await submitUnifiedContactAction(ETAT, formulaire({ source: "footer" }));
    const appel = h.syncCrm.mock.calls[0]![0];
    expect(appel.payload.source).toBe("footer");
    expect(appel.payload).not.toHaveProperty("origine");
  });

  it("formType identique à celui d'une demande hors page de même type", async () => {
    await submitContactEquipeAction("marie-lyon", ETAT, formulaire());
    const typePage = h.syncCrm.mock.calls[0]![0].formType;
    h.syncCrm.mockClear();
    await submitUnifiedContactAction(ETAT, formulaire());
    expect(h.syncCrm.mock.calls[0]![0].formType).toBe(typePage);
  });
});
