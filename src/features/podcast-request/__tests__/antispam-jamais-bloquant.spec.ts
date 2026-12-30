// Une demande de tournage n'est jamais perdue par la vérification anti-spam : enregistrée,
// marquée, sans accusé de réception vers l'adresse saisie.
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  create: vi.fn(),
  enqueueEmail: vi.fn(),
  notify: vi.fn(),
  rate: vi.fn(),
  turnstile: vi.fn(),
}));

vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { podcastRequest: { create: m.create } } }));
vi.mock("@/server/crm-sync", () => ({ syncFormSubmissionToCrm: vi.fn() }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: m.rate }));
vi.mock("@/lib/turnstile", () => ({ verifyTurnstile: m.turnstile }));
vi.mock("@/lib/pii-crypto", () => ({ encryptPii: (s: string) => `enc:${s}` }));
vi.mock("@/lib/security/email-hash", () => ({ hashEmailForLookup: () => "e" }));
vi.mock("@/lib/security/ip-hash", () => ({ hashIp: () => "h" }));
vi.mock("@/lib/client-ip", () => ({ getClientIp: async () => "203.0.113.9" }));
vi.mock("@/server/notifications", () => ({ notify: m.notify }));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: m.enqueueEmail }));
vi.mock("@/lib/admin-path", () => ({ adminPath: () => "/admin/podcast" }));
vi.mock("@/lib/security/honeypot-observable", () => ({ signalerHoneypot: vi.fn() }));

import { submitPodcastRequestAction } from "../actions";

function formulaire(): FormData {
  const f = new FormData();
  const champs: Record<string, string> = {
    companyName: "Boulangerie Durand",
    leaderName: "Camille Durand",
    email: "visiteur@example.com",
    phone: "0600000000",
    city: "Grenoble",
    postalCode: "38000",
    activity: "Boulangerie artisanale, huit personnes.",
    consent: "true",
    locale: "fr",
    source: "qr",
  };
  for (const [k, v] of Object.entries(champs)) f.set(k, v);
  return f;
}
const vide = { ok: false, error: "" } as const;

describe("demande de tournage sans vérification anti-spam", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    m.rate.mockResolvedValue({ allowed: true, count: 1 });
    m.turnstile.mockResolvedValue(false);
    m.create.mockResolvedValue({ id: "p-1" });
  });

  it("est enregistrée et marquée, sans perdre l'origine, sans accusé de réception", async () => {
    const r = await submitPodcastRequestAction(vide, formulaire());
    expect(r.ok).toBe(true);
    expect(m.create.mock.calls[0]![0].data.source).toBe("qr-non-verifie");
    expect(m.enqueueEmail).not.toHaveBeenCalled();
    expect(m.notify.mock.calls[0]![0].payload).toMatchObject({
      source: "qr",
      antispamNonVerifie: true,
    });
  });

  it("vérifiée : inchangée", async () => {
    m.turnstile.mockResolvedValue(true);
    await submitPodcastRequestAction(vide, formulaire());
    expect(m.create.mock.calls[0]![0].data.source).toBe("qr");
    expect(m.enqueueEmail).toHaveBeenCalledTimes(1);
  });

  it("a sa propre limite de fréquence, avec une autre voie", async () => {
    m.rate.mockImplementation(async (cle: string) => ({
      allowed: !cle.startsWith("podcast-request:non-verifie:"),
      count: 9,
    }));
    const r = await submitPodcastRequestAction(vide, formulaire());
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("contact@axion-ia.com") });
    expect(m.create).not.toHaveBeenCalled();
  });
});
