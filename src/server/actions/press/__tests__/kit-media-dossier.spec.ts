// REFONTE-584 : chaque changement du kit média rafraîchit la salle de presse ET le kit ; le dossier de presse.
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  revalidatePath: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  findFirst: vi.fn(),
  deleteFile: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: m.revalidatePath }));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "u1", role: "admin" } }) }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    pressMediaAsset: { create: m.create, update: m.update, findFirst: m.findFirst },
    $transaction: async (f: (tx: unknown) => Promise<unknown>) =>
      f({ pressMediaAsset: { update: m.update }, pressMediaAssetTranslation: {} }),
  },
}));
vi.mock("@/server/press/pdf-extract", () => ({ pdfPageCount: async () => 12 }));
vi.mock("@/server/console-documents/storage", () => ({
  CONSOLE_DOC_MAX_BYTES: 10 * 1024 * 1024,
  sanitizeConsoleDocFileName: (n: string) => n,
  storeConsoleDoc: async (_b: Buffer, n: string) => ({
    storagePath: `/docs/${n}`,
    hashSha256: "h",
  }),
  deleteConsoleDocFile: m.deleteFile,
}));

import { deletePressMediaAsset, updatePressMediaAsset, uploadPressMediaAsset } from "../media";

const PAGES = ["/fr/presse", "/fr/presse/kit-media"];
const chemins = () => m.revalidatePath.mock.calls.map((c) => c[0] as string);

function envoi(extra: Record<string, string | File> = {}): FormData {
  const f = new FormData();
  f.set("file", new File(["%PDF-1.4"], "dossier.pdf", { type: "application/pdf" }));
  f.set("kind", "press_dossier");
  f.set("title", "Dossier fictif");
  f.set("status", "published");
  for (const [k, v] of Object.entries(extra)) f.set(k, v);
  return f;
}

beforeEach(() => {
  vi.clearAllMocks();
  m.create.mockResolvedValue({ id: "a1" });
  m.findFirst.mockResolvedValue({
    id: "a1",
    fileFormat: "pdf",
    storagePath: "/docs/dossier.pdf",
    coverStoragePath: "/docs/couverture.jpg",
  });
});

describe("kit média : rafraîchissements", () => {
  it("ajout, modification et retrait rafraîchissent les deux pages", async () => {
    for (const geste of [
      () => uploadPressMediaAsset(envoi()),
      () => updatePressMediaAsset("a1", { status: "draft" }),
      () => deletePressMediaAsset("a1"),
    ]) {
      m.revalidatePath.mockClear();
      expect((await geste()).ok).toBe(true);
      for (const p of PAGES) expect(chemins()).toContain(p);
    }
  });
});

describe("dossier de presse", () => {
  it("garde le nombre de pages et la couverture", async () => {
    const cover = new File(["x"], "couverture.jpg", { type: "image/jpeg" });
    expect((await uploadPressMediaAsset(envoi({ cover }))).ok).toBe(true);
    expect(m.create.mock.calls[0]![0].data).toMatchObject({
      kind: "press_dossier",
      pageCount: 12,
      coverStoragePath: "/docs/couverture.jpg",
      coverFormat: "jpg",
    });
  });

  it("refuse un dossier qui n'est pas un PDF, au dépôt comme au changement de type", async () => {
    const png = new File(["x"], "dossier.png", { type: "image/png" });
    expect(await uploadPressMediaAsset(envoi({ file: png }))).toEqual({
      ok: false,
      error: "dossier_must_be_pdf",
    });
    m.findFirst.mockResolvedValue({ id: "a1", fileFormat: "png" });
    expect(await updatePressMediaAsset("a1", { kind: "press_dossier" })).toEqual({
      ok: false,
      error: "dossier_must_be_pdf",
    });
    expect(m.create).not.toHaveBeenCalled();
    expect(m.update).not.toHaveBeenCalled();
  });

  it("retire aussi le fichier de couverture", async () => {
    await deletePressMediaAsset("a1");
    expect(m.deleteFile).toHaveBeenCalledWith("/docs/couverture.jpg");
  });
});
