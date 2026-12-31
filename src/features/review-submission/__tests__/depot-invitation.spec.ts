// L4 — arrivée par lien à jeton : pas de Turnstile, origine « invitation », avis vérifié,
// `utilisee_at` posé dans la MÊME transaction que la création, un seul avis par jeton.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";

const m = vi.hoisted(() => ({
  findUnique: vi.fn(),
  updateMany: vi.fn(),
  create: vi.fn(),
  txCreate: vi.fn(),
  devisFind: vi.fn(),
  enqueueEmail: vi.fn(),
  verifyTurnstile: vi.fn(),
  checkRateLimit: vi.fn(),
  syncCrm: vi.fn(),
  signalerHoneypot: vi.fn(),
  storeCv: vi.fn(),
  deleteCv: vi.fn(),
  ordre: [] as string[],
}));

vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    reviewInvitation: { findUnique: m.findUnique },
    customerReview: { create: m.create },
    devis: { findUnique: m.devisFind },
    city: { findFirst: vi.fn() },
    $transaction: async (fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        reviewInvitation: { updateMany: m.updateMany },
        customerReview: { create: m.txCreate },
      }),
  },
}));
vi.mock("@/server/crm-sync", () => ({ syncReviewToCrm: m.syncCrm }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: m.checkRateLimit }));
vi.mock("@/lib/turnstile", () => ({ verifyTurnstile: m.verifyTurnstile }));
vi.mock("@/lib/pii-crypto", () => ({
  encryptPii: (s: string) => `enc:${s}`,
  decryptPii: (s: string) => s.replace(/^enc:/, ""),
}));
vi.mock("@/lib/security/ip-hash", () => ({ hashIp: () => "h" }));
vi.mock("@/lib/client-ip", () => ({ getClientIp: async () => "203.0.113.9" }));
vi.mock("@/server/notifications", () => ({ notify: vi.fn() }));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: m.enqueueEmail }));
vi.mock("@/lib/admin-path", () => ({ adminPath: () => "/admin/avis" }));
vi.mock("@/server/careers/cv-storage", () => ({ storeCv: m.storeCv, deleteCv: m.deleteCv }));
vi.mock("@/lib/security/honeypot-observable", () => ({ signalerHoneypot: m.signalerHoneypot }));
vi.mock("@/server/reviews/lien-google", () => ({ lireLienGoogle: async () => null }));

import { signerInvitation } from "@/lib/reviews/jeton-invitation";
import { deposerAvisInvitation } from "../depot-invitation";

vi.mock("@/server/securite/envois-pieges", () => ({
  MESSAGE_NON_GARDE: "non gardé",
  retenirEnvoiPiege: vi.fn(async () => true),
}));

const ID = randomUUID();
const maintenant = () => Math.floor(Date.now() / 1000);
const jetonValable = () => signerInvitation(ID, maintenant() + 3600)!;

function ligne(extra: Record<string, unknown> = {}) {
  return {
    id: ID,
    publicCible: "client",
    offre: "audit",
    emailEnc: "enc:client@example.com",
    prenomEnc: "enc:Camille",
    entreprise: "Atelier Durand",
    dateExperience: new Date(Date.UTC(2026, 9, 1)),
    entiteType: null,
    entiteId: null,
    utiliseeAt: null,
    revoqueeAt: null,
    expireAt: new Date(Date.now() + 3600_000),
    ...extra,
  };
}

function formulaire(jeton: string, extra: Record<string, string> = {}): FormData {
  const f = new FormData();
  f.set("invitationId", ID);
  f.set("jeton", jeton);
  f.set("firstName", "Camille");
  f.set("lastName", "Durand");
  f.set("rating", "5");
  f.set("offre", "audit");
  f.set("experienceMois", "10");
  f.set("experienceAnnee", "2026");
  f.set("comment", "Nous avons gagné du temps tous les jours, et l'équipe a suivi.");
  f.set("consent", "on");
  for (const [k, v] of Object.entries(extra)) f.set(k, v);
  return f;
}

describe("deposerAvisInvitation (L4)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    m.ordre.length = 0;
    m.findUnique.mockResolvedValue(ligne());
    m.checkRateLimit.mockResolvedValue({ allowed: true });
    m.updateMany.mockImplementation(async () => {
      m.ordre.push("utilisee");
      return { count: 1 };
    });
    m.txCreate.mockImplementation(async () => {
      m.ordre.push("creation");
      return { id: "avis-9" };
    });
    m.verifyTurnstile.mockResolvedValue(false); // si on l'appelait, tout échouerait
  });

  it("crée un avis vérifié d'origine « invitation », sans Turnstile", async () => {
    const r = await deposerAvisInvitation(formulaire(jetonValable()));
    expect(r).toMatchObject({ ok: true, reviewId: "avis-9" });
    expect(m.verifyTurnstile).not.toHaveBeenCalled();
    const data = m.txCreate.mock.calls[0]![0].data;
    expect(data.origine).toBe("invitation");
    expect(data.isVerified).toBe(true);
    expect(data.invitationId ?? data.invitation).toBeTruthy();
    expect(data.contactEmailEnc).toBe("enc:client@example.com"); // e-mail de l'invitation
    expect(data.status ?? "pending").toBe("pending"); // la publication reste validée par Will
  });

  it("pose utilisee_at AVANT la création, dans la même transaction (la ligne ne sert qu'une fois)", async () => {
    await deposerAvisInvitation(formulaire(jetonValable()));
    expect(m.ordre).toEqual(["utilisee", "creation"]);
    const filtre = m.updateMany.mock.calls[0]![0].where;
    expect(filtre).toMatchObject({ id: ID, utiliseeAt: null, revoqueeAt: null });
    expect(filtre.expireAt).toBeDefined();
    expect(m.create).not.toHaveBeenCalled(); // jamais hors transaction
  });

  it("jeton consommé pendant l'envoi : la photo déjà stockée est retirée", async () => {
    m.storeCv.mockResolvedValue("prive/orpheline.jpg");
    m.deleteCv.mockResolvedValue(undefined);
    m.updateMany.mockResolvedValue({ count: 0 });
    const f = formulaire(jetonValable(), { photoKind: "visage" });
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
    const photo = new File([jpeg], "moi.jpg", { type: "image/jpeg" });
    Object.defineProperty(photo, "arrayBuffer", { value: async () => jpeg.buffer });
    f.set("photo", photo);
    const r = await deposerAvisInvitation(f);
    expect(r).toMatchObject({ ok: false, code: "utilisee" });
    expect(m.deleteCv).toHaveBeenCalledWith("prive/orpheline.jpg");
  });

  it("le leurre rempli ne crée rien", async () => {
    const r = await deposerAvisInvitation(formulaire(jetonValable(), { website: "x" }));
    expect(r.ok).toBe(true);
    expect(m.txCreate).not.toHaveBeenCalled();
    expect(m.updateMany).not.toHaveBeenCalled();
  });

  it("jeton altéré : refusé sans lire la base", async () => {
    const r = await deposerAvisInvitation(formulaire(jetonValable().slice(0, -2) + "xx"));
    expect(r).toMatchObject({ ok: false, code: "invalide" });
    expect(m.txCreate).not.toHaveBeenCalled();
  });

  it("jeton déjà utilisé : « déjà donné »", async () => {
    m.findUnique.mockResolvedValue(ligne({ utiliseeAt: new Date() }));
    const r = await deposerAvisInvitation(formulaire(jetonValable()));
    expect(r).toMatchObject({ ok: false, code: "utilisee" });
    expect(m.txCreate).not.toHaveBeenCalled();
  });

  it("invitation révoquée ou expirée : refus", async () => {
    m.findUnique.mockResolvedValue(ligne({ revoqueeAt: new Date() }));
    expect(await deposerAvisInvitation(formulaire(jetonValable()))).toMatchObject({
      ok: false,
      code: "revoquee",
    });
    m.findUnique.mockResolvedValue(ligne({ expireAt: new Date(Date.now() - 1000) }));
    expect(await deposerAvisInvitation(formulaire(jetonValable()))).toMatchObject({
      ok: false,
      code: "expiree",
    });
  });

  it("le jeton d'un collaborateur est refusé sur la page client", async () => {
    m.findUnique.mockResolvedValue(ligne({ publicCible: "collaborateur" }));
    const r = await deposerAvisInvitation(formulaire(jetonValable()));
    expect(r).toMatchObject({ ok: false, code: "invalide" });
  });

  it("deux envois simultanés : un seul avis (le second ne trouve plus la ligne libre)", async () => {
    let premier = true;
    m.updateMany.mockImplementation(async () => {
      const count = premier ? 1 : 0;
      premier = false;
      return { count };
    });
    const [a, b] = await Promise.all([
      deposerAvisInvitation(formulaire(jetonValable())),
      deposerAvisInvitation(formulaire(jetonValable())),
    ]);
    expect([a.ok, b.ok].filter(Boolean)).toHaveLength(1);
    expect(m.txCreate).toHaveBeenCalledTimes(1);
  });

  it("la contrainte unique sur invitation_id vaut « déjà donné »", async () => {
    m.txCreate.mockRejectedValue(
      Object.assign(new Error("x"), { code: "P2002", meta: { target: ["invitation_id"] } }),
    );
    const r = await deposerAvisInvitation(formulaire(jetonValable()));
    expect(r).toMatchObject({ ok: false, code: "utilisee" });
  });

  it("M17 : débit par jeton (5/h) et par IP (10/h)", async () => {
    await deposerAvisInvitation(formulaire(jetonValable()));
    const appels = m.checkRateLimit.mock.calls.map((c) => [c[0], c[1]]);
    expect(appels).toContainEqual([expect.stringContaining(ID), { limit: 5, windowSec: 3600 }]);
    expect(appels).toContainEqual([
      expect.stringContaining("203.0.113.9"),
      { limit: 10, windowSec: 3600 },
    ]);
    m.checkRateLimit.mockResolvedValue({ allowed: false });
    expect(await deposerAvisInvitation(formulaire(jetonValable()))).toMatchObject({
      ok: false,
      code: "trop-de-tentatives",
    });
  });

  it("59 caractères : refus, la ligne n'est pas consommée", async () => {
    const r = await deposerAvisInvitation(formulaire(jetonValable(), { comment: "x".repeat(59) }));
    expect(r).toMatchObject({ ok: false, code: "champs" });
    expect(m.updateMany).not.toHaveBeenCalled();
  });

  it("sans consentement : refus", async () => {
    const f = formulaire(jetonValable());
    f.delete("consent");
    expect(await deposerAvisInvitation(f)).toMatchObject({ ok: false, code: "consentement" });
  });

  it("M21 : devis refusé ou expiré depuis l'invitation : pas d'avis vérifié", async () => {
    const devisId = randomUUID();
    m.findUnique.mockResolvedValue(ligne({ entiteType: "devis", entiteId: devisId }));
    m.devisFind.mockResolvedValue({ statut: "refuse" });
    const r = await deposerAvisInvitation(formulaire(jetonValable()));
    expect(r).toMatchObject({ ok: false, code: "revoquee" });
    expect(m.txCreate).not.toHaveBeenCalled();
  });

  it("M12 : même synchro CRM que le chemin spontané, avec l'e-mail de l'invitation", async () => {
    await deposerAvisInvitation(formulaire(jetonValable()));
    expect(m.syncCrm).toHaveBeenCalledTimes(1);
    expect(m.syncCrm.mock.calls[0]![0].person.email).toBe("client@example.com");
  });
});
