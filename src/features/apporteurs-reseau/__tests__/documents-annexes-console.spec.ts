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
