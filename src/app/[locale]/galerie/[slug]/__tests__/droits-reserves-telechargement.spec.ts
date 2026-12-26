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

describe("fichier source réservé, mais à d'autres conditions que la fiche", () => {
  it("photo du fondateur : le JPG n'autorise ni la presse ni la citation", async () => {
    bd.image = { ...image("all-rights-reserved"), slug: "williams-jullin-portrait-a-son-bureau" };
    bd.fichier = await pixels()
      .withXmp(
        xmpBanque({
          creditText: "Axion IA SAS",
          copyrightNotice:
            "© 2026 Axion IA SAS — Tous droits réservés, usage de presse et de citation autorisé.",
          droitsReserves: true,
          conditions: "Tous droits réservés, usage de presse et de citation autorisé",
          ficheUrl: "https://axion-ia.com/fr/galerie/x",
        }),
      )
      .webp()
      .toBuffer();
    const xmp = await jpg();
    expect(xmp).toContain("© 2026 Axion IA SAS — Tous droits réservés.");
    expect(xmp).not.toMatch(/usage de presse|citation/);
  });
});

describe("JPG d'une ancienne image CC BY : crédit « Axion-IA.com »", () => {
  const ancien = (creditText: string) =>
    pixels()
      .withXmp(
        xmpBanque({
          creditText,
          copyrightNotice: `© 2025 ${creditText} — Licence CC BY 4.0`,
          licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
          ficheUrl: "https://axion-ia.com/fr/galerie/x",
        }),
      )
      .webp()
      .toBuffer();

  it("la ligne de crédit change, le titulaire, l'année et la licence restent", async () => {
    bd.image = image("cc-by-4.0", "audits");
    bd.fichier = await ancien("Axion IA SAS");
    const xmp = await jpg();
    expect(xmp).toContain("<photoshop:Credit>Axion-IA.com</photoshop:Credit>");
    expect(xmp).not.toContain("<photoshop:Credit>Axion IA SAS");
    expect(xmp).toContain("© 2025 Axion IA SAS — Licence CC BY 4.0");
    expect(xmp).toContain("creativecommons.org/licenses/by/4.0/");
  });

  it("un vrai fichier de la banque, tel qu'il est servi", async () => {
    const { readFileSync } = await vi.importActual<typeof import("node:fs")>("node:fs");
    bd.image = image("cc-by-4.0", "implementations");
    bd.fichier = readFileSync(
      "public/images/axion-ia-5-heures-saisie-supprimees-gain-temps-entreprise-ia-banniere.webp",
    );
    // Le fichier du dépôt porte déjà la ligne de crédit (IMAGES-152) : le JPG la garde.
    expect(bd.fichier.toString("latin1")).toContain("<photoshop:Credit>Axion-IA.com<");
    expect(await jpg()).toContain("<photoshop:Credit>Axion-IA.com</photoshop:Credit>");
  });

  it("le crédit d'un tiers est gardé", async () => {
    bd.image = image("cc-by-4.0", "audits");
    bd.fichier = await ancien("Jeanne Photo");
    expect(await jpg()).toContain("<photoshop:Credit>Jeanne Photo</photoshop:Credit>");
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
  ["logo", "logo", "axion-ia-logo-x", true],
  ["photo du fondateur", "audits", "axion-ia-williams-jullin-reunion-dirigeant", false],
])(
  "téléchargement : %s noté CC BY en base, jamais de licence libre",
  (_o, module, slug, presse) => {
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
      expect(xmp).toContain("Tous droits réservés");
      expect(xmp?.includes("usage de presse et de citation autorisé")).toBe(presse);
      expect(xmp).toContain("<photoshop:Credit>Axion-IA.com</photoshop:Credit>");
      expect(xmp).toContain("<plus:CopyrightOwnerName>Axion IA SAS</plus:CopyrightOwnerName>");
      if (res.headers.get("Content-Type") === "image/webp") {
        const brut = (b: Buffer) => sharp(b).raw().toBuffer();
        expect((await brut(sortie)).equals(await brut(bd.fichier as Buffer))).toBe(true);
      }
    });
  },
);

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

describe("WebP d'une image sous licence libre : même crédit que le JPG", () => {
  const AVEC =
    "public/images/axion-ia-5-heures-saisie-supprimees-gain-temps-entreprise-ia-banniere.webp";

  async function vraisWebp() {
    const fs = await vi.importActual<typeof import("node:fs")>("node:fs");
    const sansXmp = fs
      .readdirSync("public/images")
      .filter((f) => f.endsWith(".webp"))
      .sort()
      .find((f) => !fs.readFileSync(`public/images/${f}`).includes("xmpmeta"));
    expect(sansXmp).toBeDefined();
    return { avec: fs.readFileSync(AVEC), sans: fs.readFileSync(`public/images/${sansXmp}`) };
  }

  async function webp(requete: string) {
    const res = await GET(
      new Request(`https://axion-ia.com/fr/galerie/${SLUG}/telecharger${requete}`) as never,
      { params: Promise.resolve({ locale: "fr" as const, slug: SLUG }) },
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("image/webp");
    const octets = Buffer.from(await res.arrayBuffer());
    expect(res.headers.get("Content-Length")).toBe(String(octets.length));
    return octets;
  }

  const xmpDe = async (b: Buffer) => (await sharp(b).metadata()).xmp?.toString("utf8") ?? "";
  const brut = (b: Buffer) => sharp(b).raw().toBuffer();

  it.each(["avec", "sans"] as const)("vrai fichier %s crédit : pixels identiques", async (cas) => {
    const source = (await vraisWebp())[cas];
    bd.image = image("cc-by-4.0", "implementations");
    bd.fichier = source;
    const sortie = await webp("?watermark=false");
    const xmp = await xmpDe(sortie);
    expect(xmp).toContain("<photoshop:Credit>Axion-IA.com</photoshop:Credit>");
    expect(xmp).not.toContain("<photoshop:Credit>Axion IA SAS");
    expect(xmp).toContain("CC BY 4.0");
    expect(xmp).toContain("creativecommons.org/licenses/by/4.0/");
    expect((await brut(sortie)).equals(await brut(source))).toBe(true);
    expect(bd.fichier).toBe(source);
  });

  it("avec filigrane (cas par défaut) : le crédit est écrit après le filigrane", async () => {
    bd.image = { ...image("cc-by-4.0", "implementations"), watermarkEnabled: true };
    bd.fichier = (await vraisWebp()).avec;
    const xmp = await xmpDe(await webp(""));
    expect(xmp).toContain("<photoshop:Credit>Axion-IA.com</photoshop:Credit>");
    expect(xmp).toContain("creativecommons.org/licenses/by/4.0/");
  });

  it.each([
    ["octets quelconques", Buffer.from("ceci n'est pas une image")],
    ["WebP tronqué", Buffer.from("RIFF\xff\xff\0\0WEBPVP8 \xff\xff\0\0", "latin1")],
  ])("fichier illisible (%s) : servi tel quel", async (_n, octets) => {
    for (const [licence, filigrane] of [
      ["cc-by-4.0", false],
      ["cc-by-4.0", true],
      ["all-rights-reserved", true],
    ] as const) {
      bd.image = { ...image(licence), watermarkEnabled: filigrane };
      bd.fichier = octets;
      expect((await webp("")).equals(octets)).toBe(true);
    }
  });
});

describe("fichiers illisibles ou hors WebP", () => {
  const appeler = (requete: string) =>
    GET(new Request(`https://axion-ia.com/fr/galerie/${SLUG}/telecharger${requete}`) as never, {
      params: Promise.resolve({ locale: "fr" as const, slug: SLUG }),
    });

  it("JPG demandé d'un fichier illisible : 422, pas 500", async () => {
    bd.image = image("cc-by-4.0", "audits");
    bd.fichier = Buffer.from("ceci n'est pas une image");
    expect((await appeler("?format=jpeg")).status).toBe(422);
  });

  it("image réservée illisible : servie, avec une trace au journal", async () => {
    const journal = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    bd.image = image("all-rights-reserved");
    bd.fichier = Buffer.from("ceci n'est pas une image");
    expect((await appeler("")).status).toBe(200);
    expect(journal).toHaveBeenCalledWith(
      "[telecharger] image réservée remise sans mention de droits",
      "img-1",
    );
    journal.mockRestore();
  });

  it.each(["jpeg", "png"] as const)(
    "original %s sans filigrane : remis en WebP, avec son crédit",
    async (type) => {
      bd.image = { ...image("cc-by-4.0", "audits"), filePath: "/image-bank/x" };
      bd.fichier = await pixels().toFormat(type).toBuffer();
      const res = await appeler("?variant=original&watermark=false");
      expect(res.headers.get("Content-Type")).toBe("image/webp");
      const meta = await sharp(Buffer.from(await res.arrayBuffer())).metadata();
      expect(meta.format).toBe("webp");
      expect(meta.xmp?.toString("utf8")).toContain(
        "<photoshop:Credit>Axion-IA.com</photoshop:Credit>",
      );
    },
  );
});
