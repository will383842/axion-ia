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

function image(licenseType: string, module = "presse") {
  return {
    id: "img-1",
    filePath: "images/portrait.webp",
    module,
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

describe("fichier source réservé sans l'usage de presse", () => {
  it("photo du fondateur : le JPG dit la même chose que la fiche", async () => {
    bd.image = { ...image("all-rights-reserved"), slug: "williams-jullin-portrait-a-son-bureau" };
    bd.fichier = await pixels()
      .withXmp(
        xmpBanque({
          creditText: "Axion IA SAS",
          copyrightNotice: "© 2026 Axion IA SAS — Tous droits réservés.",
          droitsReserves: true,
          ficheUrl: "https://axion-ia.com/fr/galerie/x",
        }),
      )
      .webp()
      .toBuffer();
    expect(await jpg()).toContain("Tous droits réservés, usage de presse et de citation autorisé");
  });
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
    expect(xmp).toContain("<photoshop:Credit>Axion-IA.com</photoshop:Credit>");
    expect(xmp).toContain("<plus:CopyrightOwnerName>Axion IA SAS</plus:CopyrightOwnerName>");
    expect(xmp).toContain("Licence CC BY 4.0");
    expect(xmp).toMatch(/creativecommons\.org\/licenses\/by/);
    expect(xmp).not.toContain("Tous droits réservés");
  });
});

describe.each([
  ["logo", "logo", SLUG],
  ["photo du fondateur", "audits", "axion-ia-williams-jullin-reunion-dirigeant"],
])("téléchargement : %s noté CC BY en base, jamais de licence libre", (_o, module, slug) => {
  const source = () =>
    pixels()
      .withXmp(
        xmpBanque({
          creditText: "Axion-IA.com",
          copyrightNotice: "© 2026 Axion IA SAS — Licence CC BY 4.0",
          licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
          ficheUrl: "https://axion-ia.com/fr/galerie/x",
        }),
      )
      .webp({ lossless: true })
      .toBuffer();

  it.each([
    ["JPG, fichier sans crédit", "?format=jpeg", false],
    ["JPG, fichier qui annonce CC BY", "?format=jpeg", true],
    ["WebP, fichier sans crédit", "?watermark=false", false],
    ["WebP, fichier qui annonce CC BY", "?watermark=false", true],
  ])("%s", async (_n, requete, avecCcBy) => {
    bd.image = image("cc-by-4.0", module);
    if (avecCcBy) bd.fichier = await source();
    const res = await GET(
      new Request(`https://axion-ia.com/fr/galerie/${slug}/telecharger${requete}`) as never,
      { params: Promise.resolve({ locale: "fr" as const, slug }) },
    );
    const sortie = Buffer.from(await res.arrayBuffer());
    expect(sortie.toString("latin1")).not.toMatch(/creativecommons|CC BY|WebStatement/);
    const xmp = (await sharp(sortie).metadata()).xmp?.toString("utf8");
    expect(xmp).toContain("Tous droits réservés, usage de presse et de citation autorisé");
    expect(xmp).toContain("<photoshop:Credit>Axion-IA.com</photoshop:Credit>");
    expect(xmp).toContain("<plus:CopyrightOwnerName>Axion IA SAS</plus:CopyrightOwnerName>");
    if (res.headers.get("Content-Type") === "image/webp") {
      const brut = (b: Buffer) => sharp(b).raw().toBuffer();
      expect((await brut(sortie)).equals(await brut(bd.fichier as Buffer))).toBe(true);
    }
  });
});

it("JPG d'un logo détouré : le tour transparent sort blanc, jamais noir", async () => {
  bd.image = image("all-rights-reserved-press", "logo");
  bd.fichier = await sharp({
    create: { width: 8, height: 8, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .webp({ lossless: true })
    .toBuffer();
  const res = await GET(
    new Request(`https://axion-ia.com/fr/galerie/${SLUG}/telecharger?format=jpeg`) as never,
    { params: Promise.resolve({ locale: "fr" as const, slug: SLUG }) },
  );
  const brut = await sharp(Buffer.from(await res.arrayBuffer()))
    .raw()
    .toBuffer();
  expect(Math.min(...brut)).toBeGreaterThan(250);
});
