// Une demande de tournage n'est jamais perdue par la vérification anti-spam : enregistrée,
// marquée, sans accusé de réception vers l'adresse saisie.
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  create: vi.fn(),
  enqueueEmail: vi.fn(),
  notify: vi.fn(),
  rate: vi.fn(),
  turnstile: vi.fn(),
  crm: vi.fn(),
}));

vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { podcastRequest: { create: m.create } } }));
vi.mock("@/server/crm-sync", () => ({ syncFormSubmissionToCrm: m.crm }));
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

  it("marque l'envoi au CRM quand l'adresse n'est pas vérifiée", async () => {
    await submitPodcastRequestAction(vide, formulaire());
    expect(m.crm.mock.calls[0]![0].payload).toEqual({ source: "qr", antispamNonVerifie: true });
  });

  it("vérifiée : l'envoi au CRM ne porte aucune marque", async () => {
    m.turnstile.mockResolvedValue(true);
    await submitPodcastRequestAction(vide, formulaire());
    expect(m.crm.mock.calls[0]![0].payload).toEqual({ source: "qr" });
  });

  it("trois saisies à corriger ne bloquent pas la suivante : seuls les essais sont comptés", async () => {
    const f = formulaire();
    f.set("email", "pas-une-adresse");
    for (let i = 0; i < 3; i++) await submitPodcastRequestAction(vide, f);
    expect(m.rate.mock.calls.map((c) => c[0])).toEqual(
      Array(3).fill("podcast-request:essai:203.0.113.9"),
    );
    expect(m.rate.mock.calls[0]![1]).toEqual({ limit: 30, windowSec: 600 });
  });

  it("vérifiée : 12 envois par adresse, pour ne pas gêner les collègues", async () => {
    m.turnstile.mockResolvedValue(true);
    await submitPodcastRequestAction(vide, formulaire());
    const appel = m.rate.mock.calls.find((c) => c[0] === "podcast-request:203.0.113.9");
    expect(appel?.[1]).toEqual({ limit: 12, windowSec: 600 });
  });

  it("les alertes internes sont plafonnées, la demande reste enregistrée", async () => {
    m.rate.mockImplementation(async (cle: string) => ({
      allowed: !cle.startsWith("antispam:alerte"),
      count: 1,
    }));
    expect((await submitPodcastRequestAction(vide, formulaire())).ok).toBe(true);
    expect(m.create).toHaveBeenCalled();
    expect(m.notify).not.toHaveBeenCalled();
  });
});
