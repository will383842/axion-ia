// @vitest-environment node
/** Téléchargement JPG d'une image à droits réservés : le XMP de droits est conservé. */
import sharp from "sharp";
import { beforeEach, describe, expect, it, vi } from "vitest";

const bd = vi.hoisted(() => ({
  image: null as Record<string, unknown> | null,
  fichier: null as Buffer | null,
}));

vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    imageAsset: { findFirst: async () => bd.image },
    imageAssetTranslation: { findFirst: async () => null },
    imageDownloadLog: { create: async () => ({}) },
    $executeRaw: async () => 1,
  },
}));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: async () => ({ allowed: true, remaining: 9, resetAt: Date.now() + 1000 }),
}));
vi.mock("@/lib/client-ip", () => ({ ipDepuisEntetes: () => "127.0.0.1" }));
vi.mock("@/server/image-bank/utils/ip-hash", () => ({ hashImageBankIp: () => "h" }));
vi.mock("@/lib/galerie/filet-slug-g9-3", () => ({
  lireAvecFiletSlug: async (_l: string, _s: string, lire: (s: string) => Promise<unknown>) => ({
    ligne: await lire("x"),
    filet: false,
  }),
}));
vi.mock("node:fs/promises", () => ({
  default: { readFile: async () => bd.fichier },
}));

import { GET } from "../telecharger/route";
import { xmpBanque } from "@/server/image-bank/xmp-banque";

const SLUG = "williams-jullin-portrait";

function image(licenseType: string) {
  return {
    id: "img-1",
    filePath: "images/portrait.webp",
    module: "presse",
    licenseType,
    copyrightHolder: "Axion IA SAS",
    watermarkEnabled: false,
    publishedAt: new Date("2026-01-02T10:00:00Z"),
    updatedAt: new Date("2026-01-03T10:00:00Z"),
    createdAt: new Date("2026-01-01T10:00:00Z"),
    translations: [{ slug: SLUG }],
  };
}

async function jpg(): Promise<string> {
  const res = await GET(
    new Request(`https://axion-ia.com/fr/galerie/${SLUG}/telecharger?format=jpeg`) as never,
    { params: Promise.resolve({ locale: "fr" as const, slug: SLUG }) },
  );
  expect(res.status).toBe(200);
  expect(res.headers.get("Content-Type")).toBe("image/jpeg");
  const sortie = Buffer.from(await res.arrayBuffer());
  return ((await sharp(sortie).metadata()).xmp ?? Buffer.alloc(0)).toString("utf8");
}

const pixels = () =>
  sharp({ create: { width: 8, height: 8, channels: 3, background: { r: 255, g: 255, b: 255 } } });

beforeEach(async () => {
  bd.fichier = await pixels().webp().toBuffer();
});

describe("JPG d'une image à droits réservés", () => {
  it("reconstruit le XMP de droits quand le WebP n'en porte pas", async () => {
    bd.image = image("all-rights-reserved");
    const xmp = await jpg();
    expect(xmp).toContain("Tous droits réservés");
    expect(xmp).toContain("<xmpRights:Marked>True</xmpRights:Marked>");
    expect(xmp).not.toMatch(/creativecommons|WebStatement/);
  });

  it("reprend le XMP du fichier source quand il existe", async () => {
    bd.image = image("all-rights-reserved");
    bd.fichier = await pixels()
      .withXmp(
        xmpBanque({
          creditText: "Source",
          copyrightNotice: "© 2026 Source — Tous droits réservés.",
          droitsReserves: true,
          ficheUrl: "https://axion-ia.com/fr/galerie/x",
        }),
      )
      .webp()
      .toBuffer();
    expect(await jpg()).toContain("© 2026 Source — Tous droits réservés.");
  });

  it("une image CC BY garde aussi son crédit XMP (titulaire et licence)", async () => {
    bd.image = image("CC BY 4.0");
    const xmp = await jpg();
    expect(xmp).toContain("Axion IA SAS");
    expect(xmp).toMatch(/creativecommons\.org\/licenses\/by/);
    expect(xmp).not.toContain("Tous droits réservés");
  });
});
