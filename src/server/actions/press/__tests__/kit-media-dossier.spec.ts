// REFONTE-584 : chaque changement du kit média rafraîchit la salle de presse ET le kit ; le dossier de presse.
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  revalidatePath: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  findFirst: vi.fn(),
  deleteFile: vi.fn(),
  store: vi.fn(),
  pages: vi.fn(),
  fetch: vi.fn(),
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
vi.mock("@/server/press/pdf-extract", () => ({ pdfPageCount: m.pages }));
vi.mock("@/server/console-documents/storage", () => ({
  CONSOLE_DOC_MAX_BYTES: 10 * 1024 * 1024,
  sanitizeConsoleDocFileName: (n: string) => n,
  storeConsoleDoc: m.store,
  deleteConsoleDocFile: m.deleteFile,
}));

import { deletePressMediaAsset, updatePressMediaAsset, uploadPressMediaAsset } from "../media";

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
const couverture = () => new File([JPEG], "couverture.jpg", { type: "image/jpeg" });
const purgees = () =>
  m.fetch.mock.calls.flatMap((c) => (JSON.parse(c[1].body as string) as { files: string[] }).files);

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
  vi.resetAllMocks();
  vi.stubEnv("CLOUDFLARE_API_TOKEN", "jeton");
  vi.stubEnv("CLOUDFLARE_ZONE_ID", "zone");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://axion-ia.com");
  vi.stubGlobal("fetch", m.fetch);
  m.fetch.mockResolvedValue({ ok: true });
  m.pages.mockResolvedValue(12);
  m.store.mockImplementation(async (_b: Buffer, n: string) => ({
    storagePath: `/docs/${n}`,
    hashSha256: "h",
  }));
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
      m.fetch.mockClear();
      expect((await geste()).ok).toBe(true);
      for (const p of PAGES) expect(chemins()).toContain(p);
      // La copie Cloudflare du kit média est purgée à chaque geste.
      expect(purgees()).toEqual(["https://axion-ia.com/fr/presse/kit-media"]);
    }
  });
});

describe("kit média : purge en panne", () => {
  it("le dépôt réussit quand même", async () => {
    m.fetch.mockRejectedValue(new Error("injoignable"));
    expect(await uploadPressMediaAsset(envoi())).toEqual({ ok: true, id: "a1" });
    expect(m.deleteFile).not.toHaveBeenCalled();
  });
});

describe("type réel des fichiers", () => {
  it("refuse un contenu qui ne correspond pas à l'extension, sans rien écrire", async () => {
    for (const [nom, type] of [
      ["faux.pdf", "application/pdf"],
      ["faux.png", "image/png"],
      ["faux.jpg", "image/jpeg"],
      ["faux.webp", "image/webp"],
    ] as const) {
      const file = new File(["<html>"], nom, { type });
      const r = await uploadPressMediaAsset(envoi({ file, kind: "photo" }));
      expect(r.error).toMatch(/ne correspond pas à son extension/);
    }
    const cover = new File(["x"], "couverture.jpg", { type: "image/jpeg" });
    expect((await uploadPressMediaAsset(envoi({ cover }))).error).toMatch(/couverture/);
    expect(m.store).not.toHaveBeenCalled();
    expect(m.create).not.toHaveBeenCalled();
  });

  it("accepte PNG, WEBP et laisse le SVG tel quel", async () => {
    for (const [nom, type, octets] of [
      ["a.png", "image/png", [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]],
      ["a.webp", "image/webp", [...Buffer.from("RIFF0000WEBP")]],
      ["a.svg", "image/svg+xml", [...Buffer.from("<svg/>")]],
    ] as const) {
      const file = new File([new Uint8Array(octets)], nom, { type });
      expect((await uploadPressMediaAsset(envoi({ file, kind: "logo" }))).ok).toBe(true);
    }
  });
});

describe("aucun fichier orphelin", () => {
  it("couverture refusée par l'antivirus : le PDF écrit est retiré", async () => {
    m.store
      .mockResolvedValueOnce({ storagePath: "/docs/dossier.pdf", hashSha256: "h" })
      .mockRejectedValueOnce(new Error("refus"));
    expect((await uploadPressMediaAsset(envoi({ cover: couverture() }))).ok).toBe(false);
    expect(m.deleteFile.mock.calls).toEqual([["/docs/dossier.pdf"]]);
  });

  it("écriture en base en échec : les deux fichiers écrits sont retirés", async () => {
    m.create.mockRejectedValue(new Error("base"));
    expect((await uploadPressMediaAsset(envoi({ cover: couverture() }))).ok).toBe(false);
    expect(m.deleteFile.mock.calls).toEqual([["/docs/dossier.pdf"], ["/docs/couverture.jpg"]]);
  });
});

describe("lecture du PDF", () => {
  it("après l'antivirus ; illisible : pas de nombre de pages, pas d'erreur", async () => {
    m.pages.mockResolvedValue(null);
    expect((await uploadPressMediaAsset(envoi())).ok).toBe(true);
    expect(m.store.mock.invocationCallOrder[0]!).toBeLessThan(m.pages.mock.invocationCallOrder[0]!);
    expect(m.create.mock.calls[0]![0].data).not.toHaveProperty("pageCount");
  });

  it("refusé par l'antivirus : jamais lu", async () => {
    m.store.mockRejectedValue(new Error("refus"));
    expect((await uploadPressMediaAsset(envoi())).ok).toBe(false);
    expect(m.pages).not.toHaveBeenCalled();
  });
});

describe("dossier de presse", () => {
  it("garde le nombre de pages et la couverture", async () => {
    expect((await uploadPressMediaAsset(envoi({ cover: couverture() }))).ok).toBe(true);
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

  it("retire le PDF et la couverture", async () => {
    await deletePressMediaAsset("a1");
    expect(m.deleteFile).toHaveBeenCalledWith("/docs/dossier.pdf");
    expect(m.deleteFile).toHaveBeenCalledWith("/docs/couverture.jpg");
  });
});
