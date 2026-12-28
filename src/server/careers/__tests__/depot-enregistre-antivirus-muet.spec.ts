// @vitest-environment node
/**
 * Candidature et avis sont enregistrés quel que soit l'état de l'antivirus.
 * Vraies actions, vrai disque, antivirus simulé ; base, file et anti-spam simulés.
 */
import { randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { FauxClamd, type EtatSimule } from "./faux-clamd";

const m = vi.hoisted(() => ({
  apres: [] as Array<() => Promise<void>>,
  candidature: vi.fn(),
  avis: vi.fn(),
  avisCollab: vi.fn(),
  invitation: vi.fn(),
  enqueueEmail: vi.fn(),
  signaler: vi.fn(),
  consentement: vi.fn(),
}));

vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  after: (f: () => Promise<void>) => void m.apres.push(f),
}));
vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ get: () => undefined }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/server/securite/alertes-fichiers", () => ({ signalerVerdict: m.signaler }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: async () => ({ allowed: true, count: 1, remaining: 5, resetAt: 0, panne: false }),
}));
vi.mock("@/lib/turnstile", () => ({ verifyTurnstile: async () => true }));
vi.mock("@/lib/client-ip", () => ({ getClientIp: async () => "203.0.113.9" }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    jobApplication: { create: m.candidature },
    reviewInvitation: { findUnique: m.invitation },
    apporteurReseau: { findUnique: async () => ({ statut: "signe" }) },
    city: { findFirst: async () => null },
    $transaction: async (fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        reviewInvitation: { updateMany: async () => ({ count: 1 }) },
        customerReview: { create: m.avis },
        collaboratorReview: { create: m.avisCollab },
      }),
  },
}));
vi.mock("@/lib/pii-crypto", () => ({
  encryptPii: (s: string) => `enc:${s}`,
  decryptPii: (s: string) => s.replace(/^enc:/, ""),
}));
vi.mock("@/lib/security/ip-hash", () => ({ hashIp: () => "h" }));
vi.mock("@/lib/security/honeypot-observable", () => ({ signalerHoneypot: vi.fn() }));
vi.mock("@/server/notifications", () => ({ notify: async () => ({ ok: true }) }));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: m.enqueueEmail }));
vi.mock("@/server/crm-sync", () => ({ syncCandidateToCrm: vi.fn(), syncReviewToCrm: vi.fn() }));
vi.mock("@/lib/consents", () => ({
  recordConsentEvent: m.consentement,
  CONSENT_FORM_REFS: { jobApplication: "a", jobApplicationVivier: "b" },
}));
vi.mock("@/lib/admin-path", () => ({ adminPath: () => "/admin" }));
vi.mock("@/server/reviews/lien-google", () => ({ lireLienGoogle: async () => null }));

const clamd = new FauxClamd();
const dossier = mkdtempSync(join(tmpdir(), "depot-"));
const PDF = Buffer.from("%PDF-1.7\nessai\n%%EOF");
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
const ID = randomUUID();

beforeAll(async () => {
  await clamd.demarrer();
  vi.stubEnv("CLAMAV_HOST", "127.0.0.1");
  vi.stubEnv("CLAMAV_PORT", String(clamd.port));
  vi.stubEnv("CV_STORAGE_PATH", dossier);
  vi.stubEnv("CV_ANTIVIRUS_OUVERTURE", "true");
  // Premier chargement des actions : hors du délai des tests.
  await import("@/features/job-application/actions");
  await import("@/features/review-submission/depot-invitation");
  await import("@/features/avis-collaborateurs/depot");
}, 60_000);
afterAll(async () => {
  await clamd.arreter();
  vi.unstubAllEnvs();
  rmSync(dossier, { recursive: true, force: true });
});
beforeEach(() => {
  vi.clearAllMocks();
  m.apres.length = 0;
  m.candidature.mockResolvedValue({ id: "c1", submittedAt: new Date() });
  m.consentement.mockResolvedValue(true);
  m.avis.mockResolvedValue({ id: "a1" });
  m.avisCollab.mockResolvedValue({ id: "a2" });
});

function formulaire(champs: Record<string, string>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(champs)) f.set(k, v);
  return f;
}

async function deposerAvis(public_: "client" | "collaborateur") {
  const { signerInvitation } = await import("@/lib/reviews/jeton-invitation");
  m.invitation.mockResolvedValue({
    id: ID,
    publicCible: public_,
    role: "apporteur",
    prenomEnc: "enc:Camille",
    emailEnc: "enc:essai@example.com",
    dateExperience: new Date(Date.UTC(2026, 9, 1)),
    entiteType: public_ === "client" ? null : "apporteur_reseau",
    entiteId: public_ === "client" ? null : randomUUID(),
    offre: "audit",
    entreprise: null,
    utiliseeAt: null,
    revoqueeAt: null,
    expireAt: new Date(Date.now() + 3_600_000),
  });
  const f = formulaire({
    invitationId: ID,
    jeton: signerInvitation(ID, Math.floor(Date.now() / 1000) + 3600)!,
    firstName: "Camille",
    lastName: "Durand",
    rating: "5",
    offre: "audit",
    experienceMois: "10",
    experienceAnnee: "2026",
    comment: "Nous avons gagné du temps tous les jours, et l'équipe a suivi.",
    consent: "on",
    photoKind: "visage",
  });
  f.set("photo", new File([JPEG], "moi.jpg", { type: "image/jpeg" }));
  if (public_ === "client") {
    const { deposerAvisInvitation } = await import("@/features/review-submission/depot-invitation");
    return deposerAvisInvitation(f);
  }
  const { deposerAvisCollaborateur } = await import("@/features/avis-collaborateurs/depot");
  return deposerAvisCollaborateur(f);
}

async function deposerCandidature() {
  const { submitJobApplicationAction } = await import("@/features/job-application/actions");
  const f = formulaire({
    firstName: "Camille",
    lastName: "Roux",
    email: "essai@example.com",
    phone: "0600000001",
    city: "Grenoble",
    consent: "true",
    locale: "fr",
    posteVise: "Formateur",
    "cf-turnstile-response": "jeton",
  });
  f.set("cv", new File([PDF], "cv.pdf", { type: "application/pdf" }));
  return submitJobApplicationAction({ ok: false, error: "" }, f);
}

describe("dossier désigné au signalement", () => {
  it.each([
    ["candidature", deposerCandidature, { type: "JobApplication", id: "c1" }],
    ["avis client", () => deposerAvis("client"), { type: "customer_review", id: "a1" }],
    [
      "avis collaborateur",
      () => deposerAvis("collaborateur"),
      { type: "collaborator_review", id: "a2" },
    ],
  ])("%s", async (_nom, deposer, dossierAttendu) => {
    await clamd.passer("infecte");
    expect(await deposer()).toMatchObject({ ok: true });
    for (const f of m.apres) await f();
    expect(m.signaler).toHaveBeenCalledWith(
      expect.objectContaining({ issue: "infecte" }),
      expect.objectContaining({ conserve: true, dossier: dossierAttendu }),
    );
  });
});

it("candidature : dossier désigné même si une étape suivant l'enregistrement échoue", async () => {
  await clamd.passer("infecte");
  m.consentement.mockRejectedValue(new Error("registre"));
  expect(await deposerCandidature()).toMatchObject({ ok: true });
  for (const f of m.apres) await f();
  expect(m.signaler).toHaveBeenCalledWith(
    expect.objectContaining({ issue: "infecte" }),
    expect.objectContaining({ dossier: { type: "JobApplication", id: "c1" } }),
  );
});

describe.each<EtatSimule>(["sain", "infecte", "lent", "absent", "illisible"])(
  "antivirus %s",
  (etat) => {
    beforeEach(() => clamd.passer(etat));

    it("candidature enregistrée, CV conservé", async () => {
      expect((await deposerCandidature()).ok).toBe(true);
      expect(readFileSync(m.candidature.mock.calls[0]![0].data.cvStoragePath)).toEqual(PDF);
      const envoisAvant = m.enqueueEmail.mock.calls.length;
      if (etat !== "lent") for (const f of m.apres) await f();
      expect(m.enqueueEmail.mock.calls.length, "aucun e-mail né du contrôle").toBe(envoisAvant);
    });

    it.each(["client", "collaborateur"] as const)(
      "avis %s enregistré, photo conservée",
      async (public_) => {
        expect(await deposerAvis(public_)).toMatchObject({ ok: true });
        const table = public_ === "client" ? m.avis : m.avisCollab;
        expect(readFileSync(table.mock.calls[0]![0].data.photoStoragePath)).toEqual(JPEG);
      },
    );
  },
);
