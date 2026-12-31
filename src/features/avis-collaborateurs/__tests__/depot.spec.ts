// @vitest-environment node
// L5 — dépôt d'un avis collaborateur par lien à jeton. Table `collaborator_reviews` SEULEMENT.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";

const m = vi.hoisted(() => ({
  findUnique: vi.fn(),
  updateMany: vi.fn(),
  txCreate: vi.fn(),
  customerCreate: vi.fn(),
  apporteurFind: vi.fn(),
  checkRateLimit: vi.fn(),
  notify: vi.fn(),
  signalerHoneypot: vi.fn(),
  verifyTurnstile: vi.fn(),
  storeCv: vi.fn(),
  deleteCv: vi.fn(),
  syncCrm: vi.fn(),
  enqueueEmail: vi.fn(),
  ordre: [] as string[],
}));

vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    reviewInvitation: { findUnique: m.findUnique },
    customerReview: { create: m.customerCreate },
    apporteurReseau: { findUnique: m.apporteurFind },
    $transaction: async (fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        reviewInvitation: { updateMany: m.updateMany },
        collaboratorReview: { create: m.txCreate },
      }),
  },
}));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: m.checkRateLimit }));
vi.mock("@/lib/turnstile", () => ({ verifyTurnstile: m.verifyTurnstile }));
vi.mock("@/lib/pii-crypto", () => ({
  encryptPii: (s: string) => `enc:${s}`,
  decryptPii: (s: string) => s.replace(/^enc:/, ""),
}));
vi.mock("@/lib/security/ip-hash", () => ({ hashIp: () => "h" }));
vi.mock("@/lib/client-ip", () => ({ getClientIp: async () => "203.0.113.9" }));
vi.mock("@/server/notifications", () => ({ notify: m.notify }));
vi.mock("@/server/careers/cv-storage", () => ({ storeCv: m.storeCv, deleteCv: m.deleteCv }));
vi.mock("@/lib/security/honeypot-observable", () => ({ signalerHoneypot: m.signalerHoneypot }));
vi.mock("@/server/crm-sync", () => ({ syncReviewToCrm: m.syncCrm }));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: m.enqueueEmail }));
vi.mock("@/lib/admin-path", () => ({ adminPath: () => "/admin/avis/collaborateurs" }));

import { signerInvitation } from "@/lib/reviews/jeton-invitation";
import { deposerAvisCollaborateur } from "../depot";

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
    publicCible: "collaborateur",
    role: "apporteur",
    prenomEnc: "enc:Sami",
    emailEnc: "enc:sami@example.com",
    dateExperience: new Date(Date.UTC(2026, 5, 1)),
    entiteType: "apporteur_reseau",
    entiteId: randomUUID(),
    offre: null,
    entreprise: null,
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
  f.set("lastName", "Martin");
  f.set("rating", "4");
  f.set("comment", "La collaboration est claire et les échanges sont simples et respectueux.");
  f.set("consent", "on");
  for (const [k, v] of Object.entries(extra)) f.set(k, v);
  return f;
}

describe("deposerAvisCollaborateur (L5)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    m.ordre.length = 0;
    m.findUnique.mockResolvedValue(ligne());
    m.apporteurFind.mockResolvedValue({ statut: "signe" });
    m.checkRateLimit.mockResolvedValue({ allowed: true });
    m.updateMany.mockImplementation(async () => {
      m.ordre.push("utilisee");
      return { count: 1 };
    });
    m.txCreate.mockImplementation(async () => {
      m.ordre.push("creation");
      return { id: "avis-c1" };
    });
  });

  it("crée une ligne collaborator_reviews, JAMAIS customer_reviews", async () => {
    const r = await deposerAvisCollaborateur(formulaire(jetonValable()));
    expect(r).toMatchObject({ ok: true, reviewId: "avis-c1" });
    expect(m.txCreate).toHaveBeenCalledTimes(1);
    expect(m.customerCreate).not.toHaveBeenCalled();
    expect(m.syncCrm).not.toHaveBeenCalled(); // jamais au CRM
    expect(m.verifyTurnstile).not.toHaveBeenCalled();
  });

  it("reprend prénom, rôle et mois de contresignature de l'invitation ; n'invente rien", async () => {
    await deposerAvisCollaborateur(formulaire(jetonValable()));
    const data = m.txCreate.mock.calls[0]![0].data;
    expect(data.auteurPrenom).toBe("Sami");
    expect(data.auteurInitiale).toBe("M.");
    expect(data.role).toBe("apporteur");
    expect(data.collaborateurDepuis).toEqual(new Date(Date.UTC(2026, 5, 1)));
    expect(data.note).toBe(4);
    expect(data.contactEmailEnc).toBe("enc:sami@example.com");
    expect(data.entiteType).toBe("apporteur_reseau");
    expect(data.invitation).toEqual({ connect: { id: ID } });
    expect(data.consentVersion).toMatch(/^collaborateurs-v1-/);
    expect(data.status ?? "pending").toBe("pending");
    expect(String(data.slug)).toMatch(/^[a-z0-9-]+$/);
  });

  it("pose utilisee_at avant la création, dans la même transaction", async () => {
    await deposerAvisCollaborateur(formulaire(jetonValable()));
    expect(m.ordre).toEqual(["utilisee", "creation"]);
  });

  it("jeton d'un CLIENT refusé sur la page collaborateur", async () => {
    m.findUnique.mockResolvedValue(ligne({ publicCible: "client" }));
    expect(await deposerAvisCollaborateur(formulaire(jetonValable()))).toMatchObject({
      ok: false,
      code: "invalide",
    });
    expect(m.txCreate).not.toHaveBeenCalled();
  });

  it("jeton altéré, utilisé, révoqué, expiré : refus", async () => {
    expect(
      await deposerAvisCollaborateur(formulaire(jetonValable().slice(0, -2) + "xx")),
    ).toMatchObject({ code: "invalide" });
    m.findUnique.mockResolvedValue(ligne({ utiliseeAt: new Date() }));
    expect(await deposerAvisCollaborateur(formulaire(jetonValable()))).toMatchObject({
      code: "utilisee",
    });
    m.findUnique.mockResolvedValue(ligne({ revoqueeAt: new Date() }));
    expect(await deposerAvisCollaborateur(formulaire(jetonValable()))).toMatchObject({
      code: "revoquee",
    });
    m.findUnique.mockResolvedValue(ligne({ expireAt: new Date(Date.now() - 1000) }));
    expect(await deposerAvisCollaborateur(formulaire(jetonValable()))).toMatchObject({
      code: "expiree",
    });
    expect(m.txCreate).not.toHaveBeenCalled();
  });

  it("deux envois simultanés : un seul avis", async () => {
    let premier = true;
    m.updateMany.mockImplementation(async () => {
      const count = premier ? 1 : 0;
      premier = false;
      return { count };
    });
    const [a, b] = await Promise.all([
      deposerAvisCollaborateur(formulaire(jetonValable())),
      deposerAvisCollaborateur(formulaire(jetonValable())),
    ]);
    expect([a.ok, b.ok].filter(Boolean)).toHaveLength(1);
    expect(m.txCreate).toHaveBeenCalledTimes(1);
  });

  it("contrainte unique invitation_id : « déjà donné »", async () => {
    m.txCreate.mockRejectedValue(
      Object.assign(new Error("x"), { code: "P2002", meta: { target: ["invitation_id"] } }),
    );
    expect(await deposerAvisCollaborateur(formulaire(jetonValable()))).toMatchObject({
      ok: false,
      code: "utilisee",
    });
  });

  it("jeton consommé pendant l'envoi : la photo déjà stockée est retirée", async () => {
    m.storeCv.mockResolvedValue("prive/orpheline.jpg");
    m.deleteCv.mockResolvedValue(undefined);
    m.updateMany.mockResolvedValue({ count: 0 });
    const f = formulaire(jetonValable());
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
    f.set("photo", new File([jpeg], "moi.jpg", { type: "image/jpeg" }));
    expect(await deposerAvisCollaborateur(f)).toMatchObject({ ok: false, code: "utilisee" });
    expect(m.deleteCv).toHaveBeenCalledWith("prive/orpheline.jpg");
  });

  it("leurre rempli : rien n'est consommé ni créé", async () => {
    const r = await deposerAvisCollaborateur(formulaire(jetonValable(), { website: "x" }));
    expect(r.ok).toBe(true);
    expect(m.updateMany).not.toHaveBeenCalled();
    expect(m.txCreate).not.toHaveBeenCalled();
  });

  it("M17 : débit 5/h par jeton et 10/h par IP", async () => {
    await deposerAvisCollaborateur(formulaire(jetonValable()));
    const appels = m.checkRateLimit.mock.calls.map((c) => [c[0], c[1]]);
    expect(appels).toContainEqual([expect.stringContaining(ID), { limit: 5, windowSec: 3600 }]);
    expect(appels).toContainEqual([
      expect.stringContaining("203.0.113.9"),
      { limit: 10, windowSec: 3600 },
    ]);
  });

  it("M21 : collaborateur plus sous contrat signé → pas d'avis", async () => {
    m.apporteurFind.mockResolvedValue({ statut: "resilie" });
    expect(await deposerAvisCollaborateur(formulaire(jetonValable()))).toMatchObject({
      ok: false,
      code: "revoquee",
    });
    expect(m.txCreate).not.toHaveBeenCalled();
  });

  it("59 caractères ou consentement manquant : refus, ligne non consommée", async () => {
    expect(
      await deposerAvisCollaborateur(formulaire(jetonValable(), { comment: "x".repeat(59) })),
    ).toMatchObject({ code: "champs" });
    const f = formulaire(jetonValable());
    f.delete("consent");
    expect(await deposerAvisCollaborateur(f)).toMatchObject({ code: "consentement" });
    expect(m.updateMany).not.toHaveBeenCalled();
  });

  it("photo facultative : stockée en privé, URL publique vide avant validation", async () => {
    m.storeCv.mockResolvedValue("prive/abc.jpg");
    const f = formulaire(jetonValable());
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
    f.set("photo", new File([jpeg], "moi.jpg", { type: "image/jpeg" }));
    await deposerAvisCollaborateur(f);
    const data = m.txCreate.mock.calls[0]![0].data;
    expect(data.photoStoragePath).toBe("prive/abc.jpg");
    expect(data.photoUrl ?? null).toBeNull();
  });

  it("M11 : alerte Telegram COLLABORATOR_REVIEW_SUBMITTED, sans e-mail ni nom de famille", async () => {
    await deposerAvisCollaborateur(formulaire(jetonValable()));
    const evt = m.notify.mock.calls[0]![0];
    expect(evt.category).toBe("COLLABORATOR_REVIEW_SUBMITTED");
    expect(JSON.stringify(evt)).not.toContain("sami@example.com");
    expect(JSON.stringify(evt)).not.toContain("Martin");
  });
});
