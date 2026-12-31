// L4 — dépôt spontané : nouveaux champs (prestation, mois, entreprise affichée, contexte),
// consentement v2, leurre, bouton « Publier aussi sur Google » (C5).
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  create: vi.fn(),
  enqueueEmail: vi.fn(),
  signalerHoneypot: vi.fn(),
  lienGoogle: null as string | null,
  syncCrm: vi.fn(),
  rate: vi.fn(),
}));

vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: { customerReview: { create: m.create }, city: { findFirst: vi.fn() } },
}));
vi.mock("@/server/crm-sync", () => ({ syncReviewToCrm: m.syncCrm }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: m.rate }));
vi.mock("@/lib/turnstile", () => ({ verifyTurnstile: async () => true }));
vi.mock("@/lib/pii-crypto", () => ({ encryptPii: (s: string) => `enc:${s}` }));
vi.mock("@/lib/security/ip-hash", () => ({ hashIp: () => "h" }));
vi.mock("@/lib/client-ip", () => ({ getClientIp: async () => "203.0.113.9" }));
vi.mock("@/server/notifications", () => ({ notify: vi.fn() }));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: m.enqueueEmail }));
vi.mock("@/lib/admin-path", () => ({ adminPath: () => "/admin/avis" }));
vi.mock("@/server/careers/cv-storage", () => ({ storeCv: vi.fn() }));
vi.mock("@/lib/security/honeypot-observable", () => ({ signalerHoneypot: m.signalerHoneypot }));
vi.mock("@/server/reviews/lien-google", () => ({ lireLienGoogle: async () => m.lienGoogle }));

import { submitReviewAction } from "../actions";

import { retenirEnvoiPiege } from "@/server/securite/envois-pieges";
vi.mock("@/server/securite/envois-pieges", () => ({
  MESSAGE_NON_GARDE: "non gardé",
  retenirEnvoiPiege: vi.fn(async () => true),
}));

function formulaire(extra: Record<string, string> = {}): FormData {
  const f = new FormData();
  f.set("firstName", "Camille");
  f.set("lastName", "Durand");
  f.set("email", "visiteur@example.com");
  f.set("rating", "4");
  f.set("offre", "implementation");
  f.set("experienceMois", "3");
  f.set("experienceAnnee", String(new Date().getFullYear() - 1));
  f.set("companyName", "Boulangerie Durand");
  f.set("comment", "Avant, nous perdions du temps. Maintenant, c'est réglé et simple.");
  f.set("consent", "true");
  f.set("locale", "fr");
  for (const [k, v] of Object.entries(extra)) f.set(k, v);
  return f;
}
const vide = { ok: false, error: "" } as const;

describe("submitReviewAction — formulaire complet (L4)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    m.lienGoogle = null;
    m.rate.mockResolvedValue({ allowed: true });
    m.create.mockResolvedValue({ id: "avis-1" });
  });

  it("débit du dépôt spontané vérifié : 12 envois par 10 minutes et par IP", async () => {
    await submitReviewAction(vide, formulaire());
    expect(m.rate).toHaveBeenCalledWith(expect.stringContaining("203.0.113.9"), {
      limit: 12,
      windowSec: 600,
    });
    m.rate.mockResolvedValue({ allowed: false });
    m.create.mockClear();
    const r = await submitReviewAction(vide, formulaire());
    expect(r.ok).toBe(false);
    expect(m.create).not.toHaveBeenCalled();
  });

  it("écrit la prestation, la date de l'expérience (1er du mois) et l'origine spontanée", async () => {
    const r = await submitReviewAction(vide, formulaire());
    expect(r.ok).toBe(true);
    const data = m.create.mock.calls[0]![0].data;
    expect(data.offre).toBe("implementation");
    expect(data.serviceLine).toBe("implementations"); // compatibilité ancienne app
    expect(data.dateExperience).toEqual(new Date(Date.UTC(new Date().getFullYear() - 1, 2, 1)));
    expect(data.origine).toBe("spontane");
    expect(data.isVerified ?? false).toBe(false);
    expect(data.consentVersion).toMatch(/^reviews-v2-/);
  });

  it("la Journée IA n'a pas de service_line : offre écrite, service_line vide", async () => {
    await submitReviewAction(vide, formulaire({ offre: "journee_ia" }));
    const data = m.create.mock.calls[0]![0].data;
    expect(data.offre).toBe("journee_ia");
    expect(data.serviceLine ?? null).toBeNull();
  });

  it("l'entreprise n'est pas montrée par défaut : non stockée sur l'avis, absente du slug", async () => {
    await submitReviewAction(vide, formulaire());
    const data = m.create.mock.calls[0]![0].data;
    expect(data.entrepriseAffichee).toBe(false);
    expect(data.companyName ?? null).toBeNull();
    expect(String(data.slug)).not.toContain("boulangerie");
    // le CRM, lui, reçoit la fiche complète
    expect(m.syncCrm.mock.calls[0]![0].company).toEqual({ name: "Boulangerie Durand" });
  });

  it("case cochée : l'entreprise est gardée et montrable", async () => {
    await submitReviewAction(vide, formulaire({ entrepriseAffichee: "on" }));
    const data = m.create.mock.calls[0]![0].data;
    expect(data.entrepriseAffichee).toBe(true);
    expect(data.companyName).toBe("Boulangerie Durand");
  });

  it("fonction et taille d'entreprise facultatives sont enregistrées", async () => {
    await submitReviewAction(vide, formulaire({ authorRole: "Gérante", companySize: "1_9" }));
    const data = m.create.mock.calls[0]![0].data;
    expect(data.authorRole).toBe("Gérante");
    expect(data.companySize).toBe("1_9");
  });

  it("59 caractères refusés, rien n'est créé", async () => {
    const r = await submitReviewAction(vide, formulaire({ comment: "x".repeat(59) }));
    expect(r.ok).toBe(false);
    expect(m.create).not.toHaveBeenCalled();
  });

  it("leurre rempli : succès silencieux, rien créé, aucun e-mail", async () => {
    const r = await submitReviewAction(vide, formulaire({ website: "http://spam.example" }));
    expect(r).toEqual({ ok: true, reviewId: "" });
    expect(m.create).not.toHaveBeenCalled();
    expect(m.enqueueEmail).not.toHaveBeenCalled();
    expect(retenirEnvoiPiege).toHaveBeenCalled();
  });

  it("C5 : renvoie le lien Google s'il est réglé, sans condition de note", async () => {
    m.lienGoogle = "https://g.page/r/exemple/review";
    const r = await submitReviewAction(vide, formulaire({ rating: "1" }));
    expect(r).toMatchObject({ ok: true, lienGoogle: "https://g.page/r/exemple/review" });
  });

  it("C5 : lien vide = pas de bouton", async () => {
    const r = await submitReviewAction(vide, formulaire());
    expect(r).toMatchObject({ ok: true });
    expect((r as { lienGoogle?: string | null }).lienGoogle ?? null).toBeNull();
  });
});
