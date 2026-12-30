// @vitest-environment node
// Un avis spontané d'une vraie personne n'est jamais bloqué par la vérification anti-spam :
// il est enregistré « en attente », marqué, sans e-mail vers l'adresse saisie.
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  create: vi.fn(),
  enqueueEmail: vi.fn(),
  notify: vi.fn(),
  rate: vi.fn(),
  turnstile: vi.fn(),
  storeCv: vi.fn(),
  crm: vi.fn(),
  ip: vi.fn(),
}));

vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: { customerReview: { create: m.create }, city: { findFirst: vi.fn() } },
}));
vi.mock("@/server/crm-sync", () => ({ syncReviewToCrm: m.crm }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: m.rate }));
vi.mock("@/lib/turnstile", () => ({ verifyTurnstile: m.turnstile }));
vi.mock("@/lib/pii-crypto", () => ({ encryptPii: (s: string) => `enc:${s}` }));
vi.mock("@/lib/security/ip-hash", () => ({ hashIp: () => "h" }));
vi.mock("@/lib/client-ip", () => ({ getClientIp: m.ip }));
vi.mock("@/server/notifications", () => ({ notify: m.notify }));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: m.enqueueEmail }));
vi.mock("@/lib/admin-path", () => ({ adminPath: () => "/admin/avis" }));
vi.mock("@/server/careers/cv-storage", () => ({ storeCv: m.storeCv, deleteCv: vi.fn() }));
vi.mock("@/lib/security/honeypot-observable", () => ({ signalerHoneypot: vi.fn() }));
vi.mock("@/server/reviews/lien-google", () => ({ lireLienGoogle: async () => null }));

import { submitReviewAction } from "../actions";

function formulaire(photo = false): FormData {
  const f = new FormData();
  const champs: Record<string, string> = {
    firstName: "Camille",
    lastName: "Durand",
    email: "visiteur@example.com",
    rating: "4",
    offre: "implementation",
    experienceMois: "3",
    experienceAnnee: String(new Date().getFullYear() - 1),
    comment: "Avant, nous perdions du temps. Maintenant, c'est réglé et simple.",
    consent: "true",
    locale: "fr",
  };
  for (const [k, v] of Object.entries(champs)) f.set(k, v);
  if (photo) {
    const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
    f.set("photo", new File([jpg], "p.jpg", { type: "image/jpeg" }));
  }
  return f;
}
const vide = { ok: false, error: "" } as const;
/** Compteurs : `count` = rang de l'envoi, tout est permis sauf les clés nommées. */
function compteurs(count = 1, refuses: string[] = []) {
  m.rate.mockImplementation(async (cle: string) => ({
    allowed: !refuses.some((r) => cle.startsWith(r)),
    count,
  }));
}

describe("avis spontané sans vérification anti-spam", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    compteurs();
    m.ip.mockResolvedValue("203.0.113.9");
    m.turnstile.mockResolvedValue(false);
    m.create.mockResolvedValue({ id: "avis-1" });
    m.storeCv.mockResolvedValue("prive/p.jpg");
  });

  it("est enregistré, marqué, et jamais publié", async () => {
    const r = await submitReviewAction(vide, formulaire());
    expect(r.ok).toBe(true);
    const data = m.create.mock.calls[0]![0].data;
    expect(data.source).toBe("form-non-verifie");
    expect(data.status ?? "pending").toBe("pending");
  });

  it("n'envoie aucun e-mail à l'adresse saisie et le dit dans l'alerte interne", async () => {
    await submitReviewAction(vide, formulaire());
    expect(m.enqueueEmail).not.toHaveBeenCalled();
    expect(m.notify.mock.calls[0]![0].payload.antispamNonVerifie).toBe(true);
  });

  it("une vérification en panne ne perd pas l'avis", async () => {
    m.turnstile.mockRejectedValue(new Error("panne"));
    expect((await submitReviewAction(vide, formulaire())).ok).toBe(true);
  });

  it("vérifié : inchangé (source d'origine, remerciement envoyé)", async () => {
    m.turnstile.mockResolvedValue(true);
    await submitReviewAction(vide, formulaire());
    expect(m.create.mock.calls[0]![0].data.source).toBe("form");
    expect(m.enqueueEmail).toHaveBeenCalledTimes(1);
  });

  it("a sa propre limite de fréquence : au-delà, refus avec une autre voie", async () => {
    compteurs(9, ["review-submit:non-verifie:"]);
    const r = await submitReviewAction(vide, formulaire());
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("contact@axion-ia.com") });
    expect(m.create).not.toHaveBeenCalled();
  });

  it("au-delà des premiers envois, l'avis est gardé sans la photo, et la personne le sait", async () => {
    compteurs(4);
    const r = await submitReviewAction(vide, formulaire(true));
    expect(r).toMatchObject({ ok: true, photoEcartee: true });
    expect(m.storeCv).not.toHaveBeenCalled();
    expect(m.create.mock.calls[0]![0].data.moderationNotes).toContain("Photo non enregistrée");
  });

  it("les alertes internes sont plafonnées", async () => {
    compteurs(1, ["antispam:alerte:", "antispam:alerte-suite:"]);
    await submitReviewAction(vide, formulaire());
    expect(m.create).toHaveBeenCalled();
    expect(m.notify).not.toHaveBeenCalled();
  });

  const cles = () => m.rate.mock.calls.map((c) => c[0] as string);

  it("marque l'envoi au CRM quand l'adresse n'est pas vérifiée", async () => {
    await submitReviewAction(vide, formulaire());
    expect(m.crm.mock.calls[0]![0].payload).toEqual({ rating: 4, antispamNonVerifie: true });
  });

  it("vérifié : l'envoi au CRM ne porte aucune marque", async () => {
    m.turnstile.mockResolvedValue(true);
    await submitReviewAction(vide, formulaire());
    expect(m.crm.mock.calls[0]![0].payload).toEqual({ rating: 4 });
  });

  it("une saisie à corriger ne consomme aucun envoi", async () => {
    const f = formulaire();
    f.set("comment", "trop court");
    expect((await submitReviewAction(vide, f)).ok).toBe(false);
    expect(cles()).toEqual(["review-submit:essai:203.0.113.9"]);
    expect(m.rate.mock.calls[0]![1]).toEqual({ limit: 30, windowSec: 600 });
  });

  it("vérifié : 12 envois par adresse, pour ne pas gêner les collègues", async () => {
    m.turnstile.mockResolvedValue(true);
    await submitReviewAction(vide, formulaire());
    const appel = m.rate.mock.calls.find((c) => c[0] === "review-submit:203.0.113.9");
    expect(appel?.[1]).toEqual({ limit: 12, windowSec: 600 });
  });

  it("vérifié : la limite porte sur l'adresse exacte, pas sur le réseau", async () => {
    m.turnstile.mockResolvedValue(true);
    m.ip.mockResolvedValue("2001:db8:1:2::1");
    await submitReviewAction(vide, formulaire());
    expect(cles()).toContain("review-submit:2001:db8:1:2::1");
  });

  it("deux adresses IPv6 du même réseau partagent le compteur", async () => {
    m.ip.mockResolvedValue("2001:db8:1:2::1");
    await submitReviewAction(vide, formulaire());
    const premier = cles().find((c) => c.startsWith("review-submit:non-verifie:"));
    m.rate.mockClear();
    m.ip.mockResolvedValue("2001:db8:1:2:ffff::9");
    await submitReviewAction(vide, formulaire());
    expect(premier).toBeDefined();
    expect(cles()).toContain(premier);
  });
});
