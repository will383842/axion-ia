// @vitest-environment node
/**
 * Réponse perdue après l'enregistrement : le même envoi, refait, ne crée ni seconde candidature, ni
 * second accusé, ni seconde alerte. Une vraie seconde candidature passe. Un doute n'écarte personne.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  lignes: new Map<string, Record<string, unknown>>(),
  chercher: vi.fn(),
  notify: vi.fn(async (..._a: unknown[]) => ({ ok: true })),
  enqueue: vi.fn(async (..._a: unknown[]) => undefined),
  aboutis: vi.fn(),
  effaces: [] as unknown[],
  ecrits: 0,
}));

vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: async (cle: string) => {
    if (cle.includes(":accepted:")) m.aboutis();
    return { allowed: true, count: 1, remaining: 1, resetAt: 0, panne: false };
  },
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    jobOffer: { findUnique: vi.fn(async () => null) },
    jobApplication: {
      findUnique: m.chercher,
      findMany: vi.fn(async () => []),
      create: async ({ data }: { data: Record<string, unknown> }) => {
        const id = (data["id"] as string | undefined) ?? crypto.randomUUID();
        if (m.lignes.has(id)) throw Object.assign(new Error("unique"), { code: "P2002" });
        const ligne = { ...data, id, submittedAt: new Date() };
        m.lignes.set(id, ligne);
        return ligne;
      },
    },
    emailLog: { findFirst: vi.fn(async () => null) },
  },
}));
vi.mock("@/server/careers/cv-storage", () => ({
  storeCv: async () => `/var/data/cv/${++m.ecrits}/CV.pdf`,
  deleteCv: async (c: unknown) => void m.effaces.push(c),
  CV_MAX_BYTES: 8 * 1024 * 1024,
  CV_ALLOWED_EXTENSIONS: [".pdf", ".doc", ".docx"] as const,
  CV_ALLOWED_MIME: ["application/pdf"] as const,
}));
vi.mock("@/lib/turnstile", () => ({ verifyTurnstile: async () => true }));
vi.mock("@/lib/client-ip", () => ({ getClientIp: async () => "203.0.113.9" }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "user-agent": "vitest" }),
  cookies: async () => ({ get: () => undefined }),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("@sentry/nextjs", () => ({ captureException: () => undefined }));
vi.mock("@/lib/pii-crypto", () => ({ encryptPii: (v: string) => `enc:${v}` }));
vi.mock("@/lib/security/ip-hash", () => ({ hashIp: () => "hash" }));
vi.mock("@/server/notifications", () => ({ notify: m.notify }));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: m.enqueue }));
vi.mock("@/server/crm-sync", () => ({ syncCandidateToCrm: async () => undefined }));
vi.mock("@/lib/consents", () => ({
  recordConsentEvent: async () => true,
  CONSENT_FORM_REFS: {
    jobApplication: "job-application-form",
    jobApplicationVivier: "job-application-vivier",
  },
}));
vi.mock("@/lib/admin-path", () => ({ adminPath: () => "/admin" }));

import { submitJobApplicationAction } from "../actions";

const ENVOI = "3f0c1c1e-8a55-4a0e-9d5b-0d7a3c1b2e4f";
function formulaire(champs: Record<string, string> = {}): FormData {
  const fd = new FormData();
  const tous = {
    firstName: "Camille",
    lastName: "Essai",
    email: "camille@example.com",
    phone: "0600000001",
    consent: "true",
    locale: "fr",
    posteVise: "Monteur vidéo",
    envoiId: ENVOI,
    "cf-turnstile-response": crypto.randomUUID(),
    ...champs,
  };
  for (const [k, v] of Object.entries(tous)) fd.set(k, v);
  return fd;
}
const envoyer = (fd: FormData) => submitJobApplicationAction({ ok: false, error: "" }, fd);
const accuses = () => m.enqueue.mock.calls.filter((c) => c[0] === "candidature-recue").length;

beforeEach(() => {
  vi.clearAllMocks();
  m.lignes.clear();
  m.effaces.length = 0;
  m.notify.mockResolvedValue({ ok: true });
  m.enqueue.mockResolvedValue(undefined);
  m.chercher.mockImplementation(async ({ where }: { where: { id: string } }) => {
    const l = m.lignes.get(where.id);
    return l ? { id: l["id"] } : null;
  });
});

describe("renvoi d'une candidature déjà enregistrée", () => {
  it("🔴 le même envoi répond « reçu » à l'identique, sans second effet", async () => {
    const premier = await envoyer(formulaire());
    const second = await envoyer(formulaire());
    expect(premier.ok).toBe(true);
    expect(second).toEqual(premier);
    expect(m.lignes.size).toBe(1);
    expect(accuses()).toBe(1);
    expect(m.notify).toHaveBeenCalledTimes(1);
    // Un renvoi ne consomme pas le quota des candidatures abouties.
    expect(m.aboutis).toHaveBeenCalledTimes(1);
  });

  it("🔴 deux envois simultanés : une candidature, et le CV en trop est retiré du disque", async () => {
    const avecCv = () => {
      const fd = formulaire();
      fd.set("cv", new File(["%PDF-1.4 essai"], "cv.pdf", { type: "application/pdf" }));
      return fd;
    };
    const [a, b] = await Promise.all([envoyer(avecCv()), envoyer(avecCv())]);
    expect(a.ok && b.ok).toBe(true);
    expect(m.lignes.size).toBe(1);
    expect(accuses()).toBe(1);
    expect(m.effaces.filter(Boolean)).toHaveLength(1);
    const garde = [...m.lignes.values()][0]!["cvStoragePath"];
    expect(m.effaces).not.toContain(garde);
  });

  it("une vraie seconde candidature (autre envoi) est acceptée", async () => {
    await envoyer(formulaire());
    expect((await envoyer(formulaire({ envoiId: crypto.randomUUID() }))).ok).toBe(true);
    expect(m.lignes.size).toBe(2);
  });

  it("🔴 une saisie corrigée avant le renvoi n'est jamais perdue", async () => {
    await envoyer(formulaire());
    await envoyer(formulaire({ phone: "0600000002" }));
    expect(m.lignes.size).toBe(2);
  });

  it("l'identifiant d'autrui ne révèle rien : la personne est enregistrée comme les autres", async () => {
    const autrui = await envoyer(formulaire());
    const moi = await envoyer(formulaire({ email: "autre@example.com" }));
    expect(moi.ok).toBe(true);
    expect(moi).not.toEqual(autrui);
    expect(m.lignes.size).toBe(2);
    // L'identifiant de l'envoi ne se retrouve pas dans la référence affichée.
    expect(JSON.stringify(autrui)).not.toContain(ENVOI);
  });

  it.each([
    ["absent", ""],
    ["mal formé", "1"],
  ])("identifiant %s : la candidature passe, chaque envoi compte", async (_nom, envoiId) => {
    await envoyer(formulaire({ envoiId }));
    expect((await envoyer(formulaire({ envoiId }))).ok).toBe(true);
    expect(m.lignes.size).toBe(2);
  });

  it("mécanisme en panne : la candidature est acceptée", async () => {
    m.chercher.mockRejectedValue(new Error("lecture impossible"));
    expect((await envoyer(formulaire())).ok).toBe(true);
    expect(m.lignes.size).toBe(1);
  });

  it("🔴 l'alerte échoue après l'enregistrement : « reçu », et l'accusé part quand même", async () => {
    m.notify.mockRejectedValue(new Error("alerte"));
    expect((await envoyer(formulaire())).ok).toBe(true);
    expect(accuses()).toBe(1);
  });

  it("🔴 l'accusé échoue après l'enregistrement : « reçu », le renvoi n'est pas demandé", async () => {
    m.enqueue.mockRejectedValue(new Error("file"));
    expect((await envoyer(formulaire())).ok).toBe(true);
    expect(m.lignes.size).toBe(1);
  });
});
