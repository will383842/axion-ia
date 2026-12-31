// @vitest-environment node

/**
 * [E1a] Caractérisation de `submitUnifiedContactAction` : écrit AVANT l'extraction du cœur dans
 * `traiter.ts`, il doit passer avant ET après.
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
}));

vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "user-agent": "vitest" }),
  cookies: async () => ({ get: () => undefined }),
}));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn(), captureMessage: vi.fn() }));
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

vi.mock("@/server/securite/envois-pieges", () => ({
  MESSAGE_NON_GARDE: "non gardé",
  retenirEnvoiPiege: vi.fn(async () => true),
}));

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

describe("submitUnifiedContactAction : comportement inchangé", () => {
  it("leurre rempli : succès muet, aucune écriture", async () => {
    const fd = formulaire();
    fd.set("website", "http://spam.invalid");
    expect(await submitUnifiedContactAction(ETAT, fd)).toEqual({ ok: true, submissionId: "" });
    expect(h.submissionCreate).not.toHaveBeenCalled();
  });

  it("limite de fréquence atteinte", async () => {
    h.checkRateLimit.mockResolvedValue({ allowed: false });
    expect(await submitUnifiedContactAction(ETAT, formulaire())).toEqual({
      ok: false,
      error: "Trop de tentatives. Réessayez plus tard.",
    });
  });

  it("schéma invalide", async () => {
    const fd = formulaire();
    fd.set("email", "pas-un-mail");
    expect(await submitUnifiedContactAction(ETAT, fd)).toEqual({
      ok: false,
      error: "Champs invalides.",
    });
  });

  it("réussite : une demande créée, `details.source` = la valeur envoyée", async () => {
    const fd = formulaire();
    fd.set("source", "page-quelconque");
    const r = await submitUnifiedContactAction(ETAT, fd);
    expect(r).toEqual({ ok: true, submissionId: "sub-1" });
    expect(h.submissionCreate).toHaveBeenCalledTimes(1);
    expect(h.submissionCreate.mock.calls[0]![0].data.details.source).toBe("page-quelconque");
    expect(h.enqueueEmail).toHaveBeenCalledTimes(1);
  });
});

describe("échec d'écriture : journal sans donnée de la demande", () => {
  it("n'écrit qu'un code court, jamais l'erreur brute", async () => {
    const err = Object.assign(new Error("camille@example.invalid +33 6 39 98 12 34"), {
      code: "P2002",
    });
    h.submissionCreate.mockRejectedValue(err);
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const r = await submitUnifiedContactAction(ETAT, formulaire());
    expect(r.ok).toBe(false);
    const texte = JSON.stringify(log.mock.calls);
    expect(texte).toContain("P2002");
    expect(texte).not.toContain("camille@example.invalid");
    expect(log.mock.calls.every((c) => c.length === 1)).toBe(true);
    log.mockRestore();
  });
});

describe("limites par connexion : une même entreprise ne se gêne pas", () => {
  const appels = () =>
    h.checkRateLimit.mock.calls as unknown as [string, { limit: number; windowSec: number }][];

  it("vérifié : la limite d'envois est plus large que pour un envoi non vérifié", async () => {
    await submitUnifiedContactAction(ETAT, formulaire());
    const [cle, verifie] = appels().at(-1)!;
    expect(cle).toBe("unified-contact:203.0.113.7");

    h.checkRateLimit.mockClear();
    h.verifyTurnstile.mockResolvedValue(false);
    await submitUnifiedContactAction(ETAT, formulaire());
    const [cleSans, sans] = appels().at(-1)!;
    expect(cleSans).toBe("unified-contact:non-verifie:203.0.113.7");
    expect(verifie.limit).toBeGreaterThan(sans.limit);
  });

  it("essais : 30 par connexion et par 10 minutes, au-delà rien n'est traité", async () => {
    h.checkRateLimit.mockResolvedValue({ allowed: false });
    const r = await submitUnifiedContactAction(ETAT, formulaire());
    expect(r.ok).toBe(false);
    expect(appels()).toEqual([
      ["unified-contact:essai:203.0.113.7", { limit: 30, windowSec: 600 }],
    ]);
    expect(h.submissionCreate).not.toHaveBeenCalled();
  });

  it("une saisie refusée ne consomme aucun envoi", async () => {
    const fd = formulaire();
    fd.set("email", "pas-un-mail");
    await submitUnifiedContactAction(ETAT, fd);
    expect(appels().map(([cle]) => cle)).toEqual(["unified-contact:essai:203.0.113.7"]);
  });

  it("limite d'envois atteinte : rien n'est écrit, et la personne a une autre voie", async () => {
    h.checkRateLimit.mockImplementation(async (cle: string) => ({
      allowed: cle.startsWith("unified-contact:essai:"),
    }));
    const r = await submitUnifiedContactAction(ETAT, formulaire());
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("contact@axion-ia.com") });
    expect(h.submissionCreate).not.toHaveBeenCalled();
  });
});
