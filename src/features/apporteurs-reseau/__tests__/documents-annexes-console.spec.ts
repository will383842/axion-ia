// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

// Onglet « Documents envoyés aux apporteurs » : remplacement par un PDF, droits, nouvelle version.

const h = vi.hoisted(() => ({
  auth: vi.fn(),
  depot: vi.fn(),
  entete: vi.fn(),
  getBuf: vi.fn(),
  upload: vi.fn(),
  activite: vi.fn(),
}));

vi.mock("@/auth", () => ({ auth: () => h.auth() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    activityLog: { create: (...a: unknown[]) => h.activite(...a) },
    documentAnnexeVersion: { findMany: vi.fn().mockResolvedValue([]) },
    documentEnvoyeVersion: { findMany: vi.fn().mockResolvedValue([]) },
  },
}));
vi.mock("@/lib/r2-storage", () => ({
  isR2Configured: () => true,
  enteteObjetR2: (...a: unknown[]) => h.entete(...a),
  getObjectBufferR2: (...a: unknown[]) => h.getBuf(...a),
  uploadToR2: (...a: unknown[]) => h.upload(...a),
}));
vi.mock("../annexes-versions", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../annexes-versions")>()),
  versionCourante: vi.fn().mockResolvedValue(null),
  deposerVersionAnnexe: (...a: unknown[]) => h.depot(...a),
}));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));

import { remplacerDocumentAnnexeAction } from "../actions-documents-annexes";
import { TAILLE_MAX_DOCUMENT_OCTETS } from "../documents-annexes-console";

const ADMIN = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const pdf = (octets = 100) => Buffer.concat([Buffer.from("%PDF-1.7\n"), Buffer.alloc(octets)]);

function formulaire(
  id: string,
  contenu: Buffer | string,
  nom = "doc.pdf",
  type = "application/pdf",
) {
  const f = new FormData();
  f.set("documentId", id);
  f.set(
    "fichier",
    new File([typeof contenu === "string" ? contenu : new Uint8Array(contenu)], nom, { type }),
  );
  return f;
}

beforeEach(() => {
  vi.clearAllMocks();
  h.auth.mockResolvedValue({ user: { id: ADMIN, role: "admin" } });
  h.entete.mockResolvedValue(null);
  h.getBuf.mockResolvedValue(null);
  h.depot.mockResolvedValue({ sha256: "a".repeat(64), cleR2: "k", taille: 1, dejaDeposee: false });
});

describe("remplacer un document joint", () => {
  it("refuse un non-administrateur, sans rien écrire", async () => {
    h.auth.mockResolvedValue({ user: { id: ADMIN, role: "editor" } });
    const r = await remplacerDocumentAnnexeAction(formulaire("livret", pdf()));
    expect(r).toEqual({ ok: false, message: "Réservé aux administrateurs." });
    expect(h.depot).not.toHaveBeenCalled();
  });

  it("refuse une session absente", async () => {
    h.auth.mockResolvedValue(null);
    const r = await remplacerDocumentAnnexeAction(formulaire("livret", pdf()));
    expect(r.ok).toBe(false);
    expect(h.depot).not.toHaveBeenCalled();
  });

  it("refuse un fichier qui n'est pas un PDF (type, nom ou contenu)", async () => {
    for (const f of [
      formulaire("livret", pdf(), "doc.docx", "application/vnd.ms-word"),
      formulaire("livret", pdf(), "doc.pdf", "text/html"),
      formulaire("livret", "<html>pas un pdf</html>"),
    ]) {
      const r = await remplacerDocumentAnnexeAction(f);
      expect(r.ok).toBe(false);
    }
    expect(h.depot).not.toHaveBeenCalled();
  });

  it("refuse un document inconnu et un fichier trop lourd", async () => {
    expect((await remplacerDocumentAnnexeAction(formulaire("inconnu", pdf()))).ok).toBe(false);
    const lourd = await remplacerDocumentAnnexeAction(
      formulaire("livret", pdf(TAILLE_MAX_DOCUMENT_OCTETS)),
    );
    expect(lourd.ok).toBe(false);
    expect(h.depot).not.toHaveBeenCalled();
  });

  it("un PDF valide crée une nouvelle version par le mécanisme de dépôt existant", async () => {
    const r = await remplacerDocumentAnnexeAction(formulaire("guide-demarrage", pdf()));
    expect(r.ok).toBe(true);
    expect(h.depot).toHaveBeenCalledTimes(1);
    const [doc, contenu, options] = h.depot.mock.calls[0]!;
    expect(doc).toMatchObject({ id: "guide-demarrage", versionnee: true });
    expect((contenu as Buffer).subarray(0, 5).toString()).toBe("%PDF-");
    expect(options).toEqual({ deposePar: `console:${ADMIN}` });
    expect(h.activite).toHaveBeenCalled();
  });

  it("fiche Loi IA (versionnée) : l'ancien fichier est gardé en archive ET repris comme première version", async () => {
    h.getBuf.mockResolvedValue(pdf(10));
    h.entete.mockImplementation(async (cle: string) =>
      cle.includes("/archives/") || cle.includes("fiche")
        ? { taille: pdf(10).byteLength, etag: "e" }
        : null,
    );
    const r = await remplacerDocumentAnnexeAction(formulaire("fiche-loi-ia", pdf(50)));
    expect(r.ok).toBe(true);
    expect(h.upload.mock.calls[0]![0]).toMatch(/^documents-apporteurs\/archives\/fiche-loi-ia-/);
    // 1er dépôt : l'ancien fichier (reprise) ; 2e : le nouveau (console).
    expect(h.depot).toHaveBeenCalledTimes(2);
    expect(h.depot.mock.calls[0]![0]).toMatchObject({ id: "fiche-loi-ia", versionnee: true });
    expect(h.depot.mock.calls[0]![2]).toEqual({ deposePar: "reprise-ancien-fichier" });
    expect(h.depot.mock.calls[1]![2]).toEqual({ deposePar: `console:${ADMIN}` });
  });

  it("version déjà enregistrée : le dit, sans prétendre à une nouvelle version", async () => {
    h.depot.mockResolvedValue({ sha256: "a".repeat(64), cleR2: "k", taille: 1, dejaDeposee: true });
    const r = await remplacerDocumentAnnexeAction(formulaire("livret", pdf()));
    expect(r).toMatchObject({ ok: true });
    expect(r.message).toContain("déjà enregistré");
  });
});

describe("jamais de fichier perdu avant l'écrasement de la clé fixe", () => {
  const present = (taille: number) => ({ taille, etag: "e" });

  it("en-tête présent mais lecture nulle : aucun envoi, aucun dépôt, ok:false", async () => {
    h.entete.mockResolvedValue(present(500));
    h.getBuf.mockResolvedValue(null);
    const r = await remplacerDocumentAnnexeAction(formulaire("fiche-loi-ia", pdf(50)));
    expect(r.ok).toBe(false);
    expect(r.message).toContain("Rien n'a été changé");
    expect(h.upload).not.toHaveBeenCalled();
    expect(h.depot).not.toHaveBeenCalled();
  });

  it("lecture d'une autre taille que l'en-tête : arrêt, rien écrit", async () => {
    h.entete.mockResolvedValue(present(500));
    h.getBuf.mockResolvedValue(pdf(10));
    const r = await remplacerDocumentAnnexeAction(formulaire("fiche-loi-ia", pdf(50)));
    expect(r.ok).toBe(false);
    expect(h.upload).not.toHaveBeenCalled();
    expect(h.depot).not.toHaveBeenCalled();
  });

  it("en-tête qui lève (stockage en panne) : rien n'a été changé", async () => {
    h.entete.mockRejectedValue(new Error("503"));
    const r = await remplacerDocumentAnnexeAction(formulaire("fiche-loi-ia", pdf(50)));
    expect(r.ok).toBe(false);
    expect(h.upload).not.toHaveBeenCalled();
    expect(h.depot).not.toHaveBeenCalled();
  });

  it("archive relue d'une mauvaise taille : la clé fixe n'est pas écrasée", async () => {
    const ancien = pdf(10);
    h.getBuf.mockResolvedValue(ancien);
    h.entete.mockImplementation(async (cle: string) =>
      cle.includes("/archives/") ? present(1) : present(ancien.byteLength),
    );
    const r = await remplacerDocumentAnnexeAction(formulaire("fiche-loi-ia", pdf(50)));
    expect(r.ok).toBe(false);
    expect(h.upload).toHaveBeenCalledTimes(1);
    expect(h.depot).not.toHaveBeenCalled();
  });

  it("archive absente à la relecture : la clé fixe n'est pas écrasée", async () => {
    const ancien = pdf(10);
    h.getBuf.mockResolvedValue(ancien);
    h.entete.mockImplementation(async (cle: string) =>
      cle.includes("/archives/") ? null : present(ancien.byteLength),
    );
    const r = await remplacerDocumentAnnexeAction(formulaire("fiche-loi-ia", pdf(50)));
    expect(r.ok).toBe(false);
    expect(h.depot).not.toHaveBeenCalled();
  });

  it("versionné sans aucune version connue : l'ancien contenu est archivé avant l'écrasement", async () => {
    const ancien = pdf(10);
    h.getBuf.mockResolvedValue(ancien);
    h.entete.mockResolvedValue(present(ancien.byteLength));
    const r = await remplacerDocumentAnnexeAction(formulaire("livret", pdf(50)));
    expect(r.ok).toBe(true);
    expect(h.upload.mock.calls[0]![0]).toMatch(/^documents-apporteurs\/archives\/livret-/);
    expect(h.upload.mock.invocationCallOrder[0]!).toBeLessThan(
      h.depot.mock.invocationCallOrder[0]!,
    );
  });

  it("versionné : clé fixe dont l'empreinte est une version connue, pas d'archive superflue", async () => {
    const { createHash } = await import("node:crypto");
    const { prisma } = await import("@/lib/prisma");
    const ancien = pdf(10);
    const sha = createHash("sha256").update(ancien).digest("hex");
    vi.mocked(prisma.documentAnnexeVersion.findMany).mockResolvedValueOnce([
      { sha256: sha, cleR2: "k", taille: ancien.byteLength, deposeAt: new Date(), retireeAt: null },
    ] as never);
    h.getBuf.mockResolvedValue(ancien);
    h.entete.mockResolvedValue(present(ancien.byteLength));
    const r = await remplacerDocumentAnnexeAction(formulaire("livret", pdf(50)));
    expect(r.ok).toBe(true);
    expect(h.upload).not.toHaveBeenCalled();
    expect(h.depot).toHaveBeenCalledTimes(1);
  });
});
