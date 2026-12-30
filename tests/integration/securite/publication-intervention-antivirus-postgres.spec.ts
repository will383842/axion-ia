// @vitest-environment node
/**
 * Publication d'un document d'intervention pendant que le brouillon change : la version n'est
 * écrite que si le brouillon est resté celui qui a été analysé. Vrai Postgres, antivirus simulé.
 *
 * `DATABASE_URL` : base migrée. Sans elle, ce fichier ÉCHOUE : il ne se saute pas.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { FauxClamd } from "@/server/careers/__tests__/faux-clamd";

const m = vi.hoisted(() => ({
  pendant: null as null | (() => Promise<unknown>),
  etags: new Map<string, string>(),
  notifier: vi.fn(async () => ({ enqueued: 0 })),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/server/securite/alertes", () => ({ actives: () => false, envoyer: vi.fn() }));
vi.mock("@/lib/r2-storage", () => ({
  isR2Configured: () => true,
  enteteObjetR2: async (cle: string) => ({ taille: 10, etag: m.etags.get(cle) ?? "e1" }),
  fluxObjetGeneralR2: async () =>
    (async function* () {
      // Le geste concurrent a lieu une fois, au milieu de la première lecture.
      const geste = m.pendant;
      m.pendant = null;
      await geste?.();
      yield Buffer.from("%PDF-1.7 essai");
    })(),
  getSignedUploadUrlR2: vi.fn(),
  deleteFromR2: vi.fn(),
}));
vi.mock("@/server/actions/intervention-documents/_guards", () => ({
  requireAdminWrite: vi.fn(),
  requireAdminPublish: vi.fn(async () => ({ userId: null, email: "", role: "admin" })),
}));
vi.mock("@/server/intervention-documents/notifications", () => ({ notifyNewVersion: m.notifier }));
vi.mock("@/server/intervention-documents/activity-log", () => ({ logActivity: vi.fn() }));

const clamd = new FauxClamd();
const SLUG = `essai-antivirus-${randomUUID().slice(0, 8)}`;
const SOURCE = `interventions/${SLUG}/source.pptx`;
const PDF = `interventions/${SLUG}/pdf.pdf`;

let prisma: typeof import("@/lib/prisma").prisma;
let actions: typeof import("@/server/actions/intervention-documents/documents.actions");
let versionId = "";

beforeAll(async () => {
  if (!process.env["DATABASE_URL"]) throw new Error("DATABASE_URL est requise.");
  await clamd.demarrer();
  vi.stubEnv("CLAMAV_HOST", "127.0.0.1");
  vi.stubEnv("CLAMAV_PORT", String(clamd.port));
  vi.stubEnv("CV_ANTIVIRUS_OUVERTURE", "true");
  ({ prisma } = await import("@/lib/prisma"));
  actions = await import("@/server/actions/intervention-documents/documents.actions");
});

afterAll(async () => {
  await prisma.interventionDocument.deleteMany({ where: { interventionSlug: SLUG } });
  await prisma.$disconnect();
  await clamd.arreter();
  vi.unstubAllEnvs();
});

beforeEach(async () => {
  vi.clearAllMocks();
  m.etags.clear();
  m.pendant = null;
  await clamd.passer("sain");
  await prisma.interventionDocument.deleteMany({ where: { interventionSlug: SLUG } });
  const doc = await prisma.interventionDocument.create({
    data: {
      interventionSlug: SLUG,
      famille: "formation",
      categorie: "formateur",
      slot: "support",
      titre: "Essai",
      visibilite: "formateur",
      source: "upload",
    },
  });
  const v = await prisma.interventionDocumentVersion.create({
    data: {
      documentId: doc.id,
      version: 1,
      statut: "brouillon",
      sourceKey: SOURCE,
      sourceSizeBytes: 10,
    },
  });
  versionId = v.id;
});

const publier = () => actions.publishVersionAction({ versionId });
const lire = () =>
  prisma.interventionDocumentVersion.findUniqueOrThrow({
    where: { id: versionId },
    include: { document: true },
  });
const attacher = (kind: "source" | "pdf", key: string, sizeBytes: number) =>
  actions.attachFileAction({ versionId, kind, key, sizeBytes });

async function nonPubliee(): Promise<Awaited<ReturnType<typeof lire>>> {
  const v = await lire();
  expect(v.statut).toBe("brouillon");
  expect(v.document.currentVersionId).toBeNull();
  expect(m.notifier).not.toHaveBeenCalled();
  return v;
}

describe("brouillon inchangé", () => {
  it("fichier sain : publié, devient la version courante", async () => {
    expect(await publier()).toEqual({ ok: true, version: 1 });
    const v = await lire();
    expect(v.statut).toBe("publie");
    expect(v.document.currentVersionId).toBe(versionId);
    expect(await attacher("pdf", PDF, 10)).toEqual({ ok: false, error: "Version déjà publiée." });
  });

  it("fichier refusé : détaché, pas publié", async () => {
    await clamd.passer("infecte");
    expect((await publier()).error).toContain("antivirus a refusé");
    expect((await nonPubliee()).sourceKey).toBeNull();
  });
});

describe("brouillon changé pendant le contrôle", () => {
  it("fichier ajouté : rien n'est publié sans contrôle", async () => {
    m.pendant = () => attacher("pdf", PDF, 10);
    expect((await publier()).error).toContain("Réessayez");
    expect((await nonPubliee()).pdfKey).toBe(PDF);
  });

  it("autre fichier redéposé après un refus : il n'est pas détaché", async () => {
    await clamd.passer("infecte");
    m.pendant = () => attacher("source", SOURCE, 25);
    expect((await publier()).error).toContain("Réessayez");
    expect((await nonPubliee()).sourceKey).toBe(SOURCE);
  });

  it("même clé et même taille réécrites : l'empreinte le voit", async () => {
    await clamd.passer("infecte");
    m.pendant = async () => void m.etags.set(SOURCE, "e2");
    expect((await publier()).error).toContain("Réessayez");
    expect((await nonPubliee()).sourceKey).toBe(SOURCE);
  });

  it("deux publications en même temps : une seule, un seul envoi", async () => {
    const [a, b] = await Promise.all([publier(), publier()]);
    expect([a.ok, b.ok].sort()).toEqual([false, true]);
    expect(m.notifier).toHaveBeenCalledTimes(1);
    expect((await lire()).statut).toBe("publie");
  });
});
