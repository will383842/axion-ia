// @vitest-environment node
/**
 * Une image dont le titre ou le slug FINIT par « williams-jullin » est un portrait du fondateur :
 * tous droits réservés, jamais CC BY. Un test par chemin de dépôt : règle, console, semis des
 * lots, semis de la banque, conversion.
 */
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { afterAll, describe, expect, it, vi } from "vitest";

const faux = vi.hoisted(() => ({
  importImage: vi.fn(async () => ({ uuid: "u", fileHash: "h" })),
  create: vi.fn(async (_d: { licenseType?: string }) => ({ id: "u" })),
  upsert: vi.fn(async (_a: unknown) => ({ id: "1" })),
  processeur: { courant: null as null | ((job: { data: unknown }) => Promise<unknown>) },
}));

vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("next/cache", () => ({ revalidateTag: vi.fn() }));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { role: "admin" } }) }));
vi.mock("@/lib/prisma", () => ({ prisma: { imageAsset: { findFirst: async () => null } } }));
vi.mock("@/server/image-bank/services/image-import.service", () => ({
  imageImportService: { importImage: faux.importImage },
}));
vi.mock("@/server/image-bank/services/image-bank.service", () => ({
  imageBankService: { create: faux.create },
}));
vi.mock("@/server/queue/queues", () => ({ enqueueImageBankEnrich: vi.fn() }));
vi.mock("bullmq", () => ({
  Worker: class {
    constructor(_n: string, processeur: (job: { data: unknown }) => Promise<unknown>) {
      faux.processeur.courant = processeur;
    }
    on() {}
  },
}));
vi.mock("@/server/queue/connection", () => ({ getBullConnectionOrThrow: () => ({}) }));
// Semis de la banque : aucune de ses entrées ne porte le nom du fondateur. On fait passer une
// entrée existante pour la sienne, pour prouver que le semis consulte bien la règle.
const TEMOIN = "axion-ia-hero-ville-villeurbanne-consultant-ia-formation-pme";
vi.mock("../../../../prisma/generated/client", () => ({
  PrismaClient: class {
    imageAsset = { upsert: faux.upsert, findMany: async () => [] };
    imageAssetTranslation = { upsert: async () => ({}) };
    imageCategory = { findUnique: async () => null, findFirst: async () => null };
    imageAssetCategory = { upsert: async () => ({}) };
    imageTag = { findUnique: async () => null };
    imageAssetTag = { upsert: async () => ({}) };
    $disconnect = async () => {};
  },
}));
vi.mock("@/content/galerie/photos-fondateur", async (original) => {
  const vrai = await original<typeof import("@/content/galerie/photos-fondateur")>();
  return {
    ...vrai,
    photoDuFondateurAuDepot: (slug: string) =>
      slug === TEMOIN || vrai.photoDuFondateurAuDepot(slug),
  };
});

import { estNomDePhotoDuFondateur } from "@/content/galerie/photos-fondateur";
import { uploadImageAction } from "@/server/actions/image-bank/upload.action";
import { startImageBankAutoConvertWorker } from "@/server/queue/workers/image-bank-auto-convert-worker";

const SLUG = "portrait-de-williams-jullin";
const dossiers: string[] = [];
afterAll(async () => {
  await Promise.all(dossiers.map((d) => rm(d, { recursive: true, force: true })));
});

describe("nom du fondateur en fin de titre ou de slug", () => {
  it("la règle le reconnaît", () => {
    expect(estNomDePhotoDuFondateur(SLUG)).toBe(true);
    expect(estNomDePhotoDuFondateur("williams-jullin")).toBe(true);
    expect(estNomDePhotoDuFondateur("williams-jullinette")).toBe(false);
  });

  it("console : tous droits réservés, même avec « CC BY 4.0 » au formulaire", async () => {
    const f = new FormData();
    f.set("file", new File(["x"], "photo.jpg", { type: "image/jpeg" }));
    f.set("title", "Portrait de Williams Jullin");
    f.set("licenseType", "cc-by-4.0");
    expect((await uploadImageAction(f)).success).toBe(true);
    expect(faux.create.mock.calls[0]![0].licenseType).toBe("all-rights-reserved");
  });

  it("semis des lots : tous droits réservés", () => {
    const seed = createRequire(import.meta.url)(
      join(process.cwd(), "scripts", "seed-images.cjs"),
    ) as { licenceDe: (e: { slug: string; module: string }) => { licenseType: string } };
    expect(seed.licenceDe({ slug: SLUG, module: "audit" }).licenseType).toBe("all-rights-reserved");
  });

  it("semis de la banque : consulte la règle, jamais CC BY pour une photo du fondateur", async () => {
    await import("../../../../prisma/seeds/image-bank/seed-images");
    const appel = () =>
      faux.upsert.mock.calls
        .map((c) => c[0] as { where: { slug: string }; create: Record<string, unknown> })
        .find((a) => a.where.slug === TEMOIN);
    await vi.waitFor(() => expect(appel()).toBeDefined());
    expect(appel()!.create).toMatchObject({
      licenseType: "all-rights-reserved",
      licenseUrl: null,
    });
  });

  it("conversion : le fichier ne porte pas « CC BY »", async () => {
    const dossier = await mkdtemp(join(tmpdir(), "conversion-"));
    dossiers.push(dossier);
    const source = join(dossier, "source.jpg");
    await writeFile(
      source,
      await sharp({ create: { width: 1200, height: 800, channels: 3, background: "#888888" } })
        .jpeg()
        .toBuffer(),
    );
    const ici = vi.spyOn(process, "cwd").mockReturnValue(dossier);
    try {
      startImageBankAutoConvertWorker();
      await faux.processeur.courant!({
        data: { sourcePath: source, targetSlug: SLUG, category: "x", imageType: "photo" },
      });
    } finally {
      ici.mockRestore();
    }
    const exif = (
      await sharp(await readFile(join(dossier, "public", "images", `${SLUG}.webp`))).metadata()
    ).exif!;
    expect(exif.toString("latin1")).not.toContain("CC BY");
  });
});

// IMAGES-152 — image faite par IA : aucune licence écrite par les deux chemins de dépôt.
describe("image faite par IA au dépôt", () => {
  const IA = "axion-ia-home-bandeau-team";

  it("console : crédit seul dans le fichier, aucune adresse de licence", async () => {
    faux.importImage.mockClear();
    const f = new FormData();
    f.set("file", new File(["x"], "photo.jpg", { type: "image/jpeg" }));
    f.set("title", "Axion-IA home bandeau team");
    expect((await uploadImageAction(f)).success).toBe(true);
    const appel = faux.importImage.mock.calls[0] as unknown as [{ xmp: string }];
    expect(appel[0].xmp).toContain("<photoshop:Credit>Axion-IA.com</photoshop:Credit>");
    expect(appel[0].xmp).not.toMatch(/creativecommons|CC BY|©/);
  });

  it("conversion : ni « © » ni « CC BY » dans l'EXIF", async () => {
    const dossier = await mkdtemp(join(tmpdir(), "conversion-ia-"));
    dossiers.push(dossier);
    const source = join(dossier, "source.jpg");
    await writeFile(
      source,
      await sharp({ create: { width: 1200, height: 800, channels: 3, background: "#888888" } })
        .jpeg()
        .toBuffer(),
    );
    const ici = vi.spyOn(process, "cwd").mockReturnValue(dossier);
    try {
      startImageBankAutoConvertWorker();
      await faux.processeur.courant!({
        data: { sourcePath: source, targetSlug: IA, category: "x", imageType: "photo" },
      });
    } finally {
      ici.mockRestore();
    }
    const exif = (
      await sharp(await readFile(join(dossier, "public", "images", `${IA}.webp`))).metadata()
    ).exif!;
    expect(exif.toString("utf8")).not.toMatch(/CC BY|©|\(C\)/);
  });
});
