// @vitest-environment node
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Lot L5 — « Documents envoyés aux apporteurs » avec VERSIONS : remplacer = nouvelle version (l'ancienne reste),
// chaque envoi mémorise la version envoyée, la page dit qui a reçu laquelle, rôle vérifié côté serveur.
// Ici le registre et le stockage sont des mémoires locales : seul le vrai code de `annexes-versions.ts`,
// `documents-annexes-console.ts` et des actions s'exécute.

const m = vi.hoisted(() => {
  const versions: Array<Record<string, unknown>> = [];
  const remis: Array<Record<string, unknown>> = [];
  const remisOrigine: Array<Record<string, unknown>> = [];
  const objets = new Map<string, Buffer>();
  const uploads: string[] = [];
  return {
    versions,
    remis,
    remisOrigine,
    objets,
    uploads,
    auth: vi.fn(),
    tableAbsente: { value: false },
  };
});

const absente = () => Object.assign(new Error("table absente"), { code: "P2021" });
const tri = <T extends { deposeAt: Date }>(l: T[]) =>
  [...l].sort((a, b) => +a.deposeAt - +b.deposeAt);

vi.mock("@/auth", () => ({ auth: () => m.auth() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    activityLog: { create: vi.fn() },
    documentAnnexeVersion: {
      findMany: vi.fn().mockResolvedValue([]),
      findFirst: vi.fn().mockResolvedValue(null),
      findUnique: vi.fn().mockResolvedValue(null),
      upsert: vi.fn(),
    },
    documentEnvoyeVersion: {
      findMany: vi.fn(async ({ where }: { where: { documentId: string } }) => {
        if (m.tableAbsente.value) throw absente();
        return tri(m.versions.filter((v) => v.documentId === where.documentId) as never[]);
      }),
      findFirst: vi.fn(async () => {
        if (m.tableAbsente.value) throw absente();
        const l = tri(m.versions.filter((v) => v.retireeAt === null) as never[]);
        return l.at(-1) ?? null;
      }),
      findUnique: vi.fn(async ({ where }: { where: { documentId_sha256: { sha256: string } } }) => {
        if (m.tableAbsente.value) throw absente();
        return m.versions.find((v) => v.sha256 === where.documentId_sha256.sha256) ?? null;
      }),
      upsert: vi.fn(async ({ create }: { create: Record<string, unknown> }) => {
        if (m.tableAbsente.value) throw absente();
        m.versions.push({
          ...create,
          deposeAt: new Date(2026, 11, 4, 10, m.versions.length),
          retireeAt: null,
        });
      }),
    },
    documentEnvoyeRemis: {
      findMany: vi.fn(async () => m.remis),
      createMany: vi.fn(async ({ data }: { data: Array<Record<string, unknown>> }) => {
        m.remis.push(...data.map((d) => ({ ...d, remisAt: new Date(2026, 11, 4, 12) })));
      }),
    },
    apporteurDocumentRemis: {
      findMany: vi.fn().mockResolvedValue([]),
      createMany: vi.fn(async ({ data }: { data: Array<Record<string, unknown>> }) => {
        m.remisOrigine.push(...data);
      }),
    },
    apporteurReseau: {
      findMany: vi.fn().mockResolvedValue([{ id: "app-1", prenom: "Awa", nom: "Diop" }]),
    },
  },
}));
vi.mock("@/lib/r2-storage", () => ({
  isR2Configured: () => true,
  enteteObjetR2: async (cle: string) => {
    const o = m.objets.get(cle);
    return o ? { taille: o.byteLength } : null;
  },
  getObjectBufferR2: async (cle: string) => m.objets.get(cle) ?? null,
  uploadToR2: async (cle: string, buf: Buffer) => {
    m.uploads.push(cle);
    m.objets.set(cle, buf);
  },
}));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));

import { remplacerDocumentAnnexeAction } from "../actions-documents-annexes";
import { cleVersionnee, noterDocumentsRemis } from "../annexes-versions";
import { lireDocumentsAnnexes } from "../documents-annexes-console";
import { CLE_R2_FICHE_LOI_IA } from "../documents-prives";

const ADMIN = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const pdf = (contenu: string) => Buffer.from(`%PDF-1.7\n${contenu}`);
const sha = (b: Buffer) => createHash("sha256").update(b).digest("hex");
function formulaire(id: string, contenu: Buffer) {
  const f = new FormData();
  f.set("documentId", id);
  f.set("fichier", new File([new Uint8Array(contenu)], "loi-ia.pdf", { type: "application/pdf" }));
  return f;
}

beforeEach(() => {
  m.versions.length = 0;
  m.remis.length = 0;
  m.remisOrigine.length = 0;
  m.objets.clear();
  m.uploads.length = 0;
  m.tableAbsente.value = false;
  m.auth.mockResolvedValue({ user: { id: ADMIN, role: "admin" } });
});

describe("remplacer la fiche Loi IA = nouvelle version, l'ancienne reste", () => {
  it("🔴 deux remplacements : deux versions, chacune à sa clé immuable, aucune réécrite", async () => {
    const v1 = pdf("version un");
    const v2 = pdf("version deux");
    expect((await remplacerDocumentAnnexeAction(formulaire("fiche-loi-ia", v1))).ok).toBe(true);
    expect((await remplacerDocumentAnnexeAction(formulaire("fiche-loi-ia", v2))).ok).toBe(true);

    expect(m.versions.map((v) => v.sha256)).toEqual([sha(v1), sha(v2)]);
    const k1 = cleVersionnee("fiche-loi-ia", sha(v1));
    const k2 = cleVersionnee("fiche-loi-ia", sha(v2));
    // L'ancienne version est toujours là, intacte, et n'a été écrite qu'UNE fois.
    expect(m.objets.get(k1)).toEqual(v1);
    expect(m.objets.get(k2)).toEqual(v2);
    expect(m.uploads.filter((k) => k === k1)).toHaveLength(1);
    // La clé fixe (anciens lecteurs) porte la dernière version.
    expect(m.objets.get(CLE_R2_FICHE_LOI_IA)).toEqual(v2);
  });

  it("🔴 l'ancien fichier (clé fixe, sans version) est repris comme première version, jamais perdu", async () => {
    const ancien = pdf("fichier historique");
    m.objets.set(CLE_R2_FICHE_LOI_IA, ancien);
    await remplacerDocumentAnnexeAction(formulaire("fiche-loi-ia", pdf("nouveau")));
    expect(m.versions).toHaveLength(2);
    expect(m.versions[0]).toMatchObject({
      sha256: sha(ancien),
      deposePar: "reprise-ancien-fichier",
    });
    expect(m.objets.get(cleVersionnee("fiche-loi-ia", sha(ancien)))).toEqual(ancien);
  });

  it("🔴 rôle refusé : aucune écriture, ni version ni fichier", async () => {
    m.auth.mockResolvedValue({ user: { id: ADMIN, role: "editor" } });
    const r = await remplacerDocumentAnnexeAction(formulaire("fiche-loi-ia", pdf("x")));
    expect(r.ok).toBe(false);
    expect(m.versions).toHaveLength(0);
    expect(m.uploads).toHaveLength(0);
  });

  it("avant la migration (table absente) : message clair, rien d'écrit", async () => {
    m.tableAbsente.value = true;
    const r = await remplacerDocumentAnnexeAction(formulaire("fiche-loi-ia", pdf("x")));
    expect(r.ok).toBe(false);
    expect(r.message).toContain("mise en service");
    expect(m.uploads).toHaveLength(0);
  });
});

describe("chaque envoi mémorise la version envoyée", () => {
  it("🔴 une pièce versionnée de la fiche Loi IA est notée avec son empreinte (registre étendu)", async () => {
    const s = "b".repeat(64);
    await noterDocumentsRemis(
      "app-1",
      [
        { r2Key: cleVersionnee("fiche-loi-ia", s) },
        { r2Key: cleVersionnee("livret", "c".repeat(64)) },
      ],
      "contrat_signe",
      "job-1",
    );
    expect(m.remis).toHaveLength(1);
    expect(m.remis[0]).toMatchObject({
      apporteurId: "app-1",
      documentId: "fiche-loi-ia",
      versionSha256: s,
    });
    // Les trois documents d'origine restent dans leur table d'origine.
    expect(m.remisOrigine).toHaveLength(1);
    expect(m.remisOrigine[0]).toMatchObject({ documentId: "livret" });
  });

  it("la page dit, pour chaque version, qui l'a reçue", async () => {
    const v1 = pdf("un");
    m.versions.push({
      documentId: "fiche-loi-ia",
      sha256: sha(v1),
      cleR2: cleVersionnee("fiche-loi-ia", sha(v1)),
      taille: v1.byteLength,
      deposeAt: new Date(2026, 11, 4),
      deposePar: `console:${ADMIN}`,
      retireeAt: null,
    });
    m.objets.set(cleVersionnee("fiche-loi-ia", sha(v1)), v1);
    m.remis.push({
      apporteurId: "app-1",
      documentId: "fiche-loi-ia",
      versionSha256: sha(v1),
      contexte: "contrat_signe",
      remisAt: new Date(2026, 11, 4, 12),
    });
    const docs = await lireDocumentsAnnexes();
    const loi = docs.find((d) => d.id === "fiche-loi-ia")!;
    expect(loi.versionCourante).toBe(1);
    expect(loi.historique[0]!.recus).toEqual([
      expect.objectContaining({ apporteurId: "app-1", nom: "Awa Diop", quand: "Contrat signé" }),
    ]);
  });
});

describe("la migration est strictement additive", () => {
  const dossier = readdirSync(join(process.cwd(), "prisma/migrations")).find((d) =>
    d.endsWith("_documents_envoyes_versions_loi_ia"),
  )!;
  const sql = readFileSync(
    join(process.cwd(), "prisma/migrations", dossier, "migration.sql"),
    "utf8",
  )
    .split("\n")
    .filter((l) => !l.trim().startsWith("--"))
    .join("\n");

  it("🔴 aucun DROP, RENAME, DELETE de données, UPDATE de données, TRUNCATE ni type", () => {
    expect(sql).not.toMatch(/\bDROP\b/i);
    expect(sql).not.toMatch(/\bRENAME\b/i);
    expect(sql).not.toMatch(/\bDELETE\s+FROM\b/i);
    expect(sql).not.toMatch(/\bUPDATE\s+"/i);
    expect(sql).not.toMatch(/\b(CREATE|ALTER)\s+TYPE\b/i);
    expect(sql).not.toMatch(/\bALTER\s+COLUMN\b|\bADD\s+COLUMN\b/i);
  });

  it("🔴 ne touche que ses deux tables neuves", () => {
    const touchees = [...sql.matchAll(/(?:ALTER|CREATE)\s+TABLE\s+"([a-z_]+)"/gi)].map((x) => x[1]);
    expect(new Set(touchees)).toEqual(
      new Set(["documents_envoyes_versions", "documents_envoyes_remis"]),
    );
    for (const [, t] of sql.matchAll(/ALTER\s+TABLE\s+"([a-z_]+)"/gi))
      expect(t).toMatch(/^documents_envoyes_/);
  });
});
