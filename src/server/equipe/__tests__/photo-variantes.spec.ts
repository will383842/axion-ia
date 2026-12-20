import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { FICHIERS_LOGO } from "@/lib/images/logo";
import { urlLicenceDesImages } from "@/lib/licence-images";
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  tm: { findUnique: vi.fn(), updateMany: vi.fn() },
  ev: { create: vi.fn() },
}));
const ecriture = vi.hoisted(() => ({
  impl: null as unknown as (...a: unknown[]) => Promise<void>,
}));
vi.mock("node:fs/promises", async (orig) => {
  const reel = await orig<typeof import("node:fs/promises")>();
  ecriture.impl = reel.writeFile as never;
  const ecrire = (...a: unknown[]) => ecriture.impl(...a);
  return { ...reel, default: { ...reel, writeFile: ecrire }, writeFile: ecrire };
});
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/prisma", () => {
  const tx = { teamMember: m.tm, teamMemberEvent: m.ev };
  return {
    prisma: {
      teamMember: m.tm,
      teamMemberEvent: m.ev,
      $transaction: async (f: (t: typeof tx) => unknown) => f(tx),
    },
  };
});

const racine = mkdtempSync(join(tmpdir(), "equipe-variantes-"));
process.env["TEAM_PHOTO_PRIVATE_PATH"] = join(racine, "prive");
process.env["TEAM_PHOTO_PUBLIC_PATH"] = join(racine, "public");

import { deposerPhotoCollaborateur, purgerFichiers, traiterPhoto } from "../photo-collaborateur";
import {
  DIMENSIONS_PHOTO,
  composerLogo,
  jetonDeUrl,
  nomDisque,
  PART_LARGEUR_LOGO,
  poseCartouche,
  purgerVariantesDuJeton,
  tousLesNomsDisque,
} from "../photo-variantes";

const ID = "11111111-1111-4111-8111-111111111111";

async function source(): Promise<Buffer> {
  const bruit = Buffer.alloc(1600 * 1200 * 3);
  for (let i = 0; i < bruit.length; i++) bruit[i] = (i * 7 + (i >> 5)) & 255;
  return sharp(bruit, { raw: { width: 1600, height: 1200, channels: 3 } })
    .withExif({ IFD0: { Copyright: "secret-copyright" } })
    .jpeg()
    .toBuffer();
}

const membre = () => ({
  id: ID,
  slug: "julie",
  firstName: "Julie",
  photoKind: "avatar",
  photoStoragePath: null,
  photoUrl256: null,
  photoUrl1024: null,
  photoAlt: null,
  photoConsentAt: new Date("2026-11-01"),
  consentNote: null,
  erasureRequestedAt: null,
  apporteurReseauId: null,
  updatedAt: new Date("2026-11-02"),
});

beforeEach(() => {
  vi.clearAllMocks();
  m.tm.updateMany.mockResolvedValue({ count: 1 });
  m.ev.create.mockResolvedValue({});
});

describe("noms", () => {
  it("20 noms par jeton (dont 6 anciens `-l`, purgés), un seul gabarit", () => {
    const j = "b".repeat(32);
    const noms = tousLesNomsDisque(j);
    expect(noms).toHaveLength(20);
    expect(new Set(noms).size).toBe(20);
    expect(nomDisque(j, 1024, "avif", false)).toBe(`${j}-p1024.avif`);
    expect(nomDisque(j, 640, "webp", true)).toBe(`${j}-p640-l2.webp`);
    expect(nomDisque(j, 256, "webp", true)).toBe(`${j}-c256-l2.webp`);
    expect(noms).toContain(`${j}-p640-l.webp`);
    expect(noms).toContain(`${j}-256.webp`);
    expect(noms).toContain(`${j}-1024.webp`);
  });
  it("jetonDeUrl", () => {
    expect(jetonDeUrl(`/api/equipe/photo/${"c".repeat(32)}/256`)).toBe("c".repeat(32));
    expect(jetonDeUrl("/api/equipe/photo/../256")).toBeNull();
    expect(jetonDeUrl(null)).toBeNull();
  });
});

describe("traiterPhoto : variantes", () => {
  it("12 variantes aux dimensions exactes, plus les 2 hérités, sans EXIF", async () => {
    const r = await traiterPhoto(await source());
    if (!r.ok) throw new Error(r.erreur);
    expect(r.variantes).toHaveLength(12);
    const jeton = "d".repeat(32);
    const noms = r.variantes.map((v) => v.nom(jeton));
    expect(new Set(noms).size).toBe(12);
    for (const v of r.variantes) {
      const n = v.nom(jeton);
      const meta = await sharp(v.octets).metadata();
      const l = n.includes("-p1024") ? 1024 : n.includes("-p640") ? 640 : 256;
      expect([meta.width, meta.height]).toEqual([
        DIMENSIONS_PHOTO[l].largeur,
        DIMENSIONS_PHOTO[l].hauteur,
      ]);
      expect(meta.exif).toBeUndefined();
      expect(v.octets.includes(Buffer.from("secret-copyright"))).toBe(false);
    }
    expect((await sharp(r.v256).metadata()).width).toBe(256);
    expect((await sharp(r.v1024).metadata()).width).toBe(1024);
  }, 60_000);
});

describe("composerLogo (pixels bruts)", () => {
  it("égal hors du carré bas droit, différent dedans", async () => {
    const L = 640;
    const H = 800;
    const base = await sharp(await source())
      .resize(L, H, { fit: "cover" })
      .png()
      .toBuffer();
    const avec = await composerLogo(base, L, H);
    const a = await sharp(base).removeAlpha().raw().toBuffer();
    const b = await sharp(avec).removeAlpha().raw().toBuffer();
    // Vraie pose du cartouche (logo 28 % de la largeur, cadre blanc, marge 4 %), calculée avec les
    // constantes et la fonction de `photo-variantes`, sur la hauteur réelle du logo redimensionné.
    const logoRedimensionne = await sharp(
      readFileSync(join(process.cwd(), "public", FICHIERS_LOGO.clair)),
    )
      .resize({ width: Math.round(L * PART_LARGEUR_LOGO) })
      .png()
      .toBuffer();
    const hauteurLogo = (await sharp(logoRedimensionne).metadata()).height ?? 0;
    expect(hauteurLogo).toBeGreaterThan(0);
    const pose = poseCartouche(L, H, hauteurLogo);
    let dehors = 0;
    let dedans = 0;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < L; x++) {
        const i = (y * L + x) * 3;
        const different = a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2];
        const dansLeCarre =
          x >= pose.gauche && x < pose.gauche + pose.l && y >= pose.haut && y < pose.haut + pose.h;
        if (different && !dansLeCarre) dehors++;
        if (different && dansLeCarre) dedans++;
      }
    }
    expect(dehors).toBe(0);
    expect(dedans).toBeGreaterThan(0);
  });
});

describe("purges", () => {
  it("dépôt puis purgerFichiers : plus aucun fichier du jeton", async () => {
    m.tm.findUnique.mockResolvedValue(membre());
    const r = await deposerPhotoCollaborateur({
      memberId: ID,
      octets: await source(),
      acteur: "admin",
    });
    expect(r.ok).toBe(true);
    const pub = join(racine, "public");
    const fichiers = readdirSync(pub);
    expect(fichiers).toHaveLength(14); // 2 hérités + 12 variantes (les 6 anciens `-l` ne sont jamais écrits)
    const data = m.tm.updateMany.mock.calls[0]![0].data;
    const restants = await purgerFichiers({
      photoStoragePath: null,
      photoUrl256: data.photoUrl256,
      photoUrl1024: data.photoUrl1024,
    });
    expect(restants).toEqual([]);
    expect(readdirSync(pub)).toEqual([]);
  }, 60_000);

  it("purgerVariantesDuJeton (voie du worker) supprime les 14 et ignore ENOENT", async () => {
    const dossier = mkdtempSync(join(tmpdir(), "purge-"));
    const jeton = "e".repeat(32);
    for (const n of tousLesNomsDisque(jeton)) writeFileSync(join(dossier, n), "x");
    writeFileSync(join(dossier, `${"f".repeat(32)}-p640.webp`), "x");
    expect(await purgerVariantesDuJeton(dossier, jeton)).toEqual([]);
    expect(readdirSync(dossier)).toEqual([`${"f".repeat(32)}-p640.webp`]);
    expect(await purgerVariantesDuJeton(dossier, jeton)).toEqual([]);
  });

  it("un échec d'écriture au milieu ne laisse aucun fichier", async () => {
    m.tm.findUnique.mockResolvedValue(membre());
    m.tm.updateMany.mockResolvedValue({ count: 0 }); // la fiche a changé : tout est retiré
    const pub = join(racine, "public");
    mkdirSync(pub, { recursive: true });
    const avant = readdirSync(pub).length;
    const r = await deposerPhotoCollaborateur({
      memberId: ID,
      octets: await source(),
      acteur: "admin",
    });
    expect(r.ok).toBe(false);
    expect(readdirSync(pub)).toHaveLength(avant);

    // Panne d'écriture réelle au milieu de la série.
    m.tm.updateMany.mockResolvedValue({ count: 1 });
    let n = 0;
    const vrai = ecriture.impl;
    ecriture.impl = async (...a) => {
      if (++n === 6) throw new Error("disque plein");
      return vrai(...a);
    };
    await expect(
      deposerPhotoCollaborateur({ memberId: ID, octets: await source(), acteur: "admin" }),
    ).rejects.toThrow("disque plein");
    ecriture.impl = vrai;
    expect(readdirSync(pub)).toHaveLength(avant);
  }, 60_000);
});

describe("XMP des variantes publiques", () => {
  it("relu dans le WebP et l'AVIF produits, avec et sans logo", async () => {
    const t = await traiterPhoto(await source());
    if (!t.ok) throw new Error("photo refusée");
    expect(t.variantes.length).toBe(12);
    for (const v of t.variantes) {
      const nom = v.nom("a".repeat(32));
      const meta = await sharp(v.octets).metadata();
      expect(meta.xmp, nom).toBeDefined();
      const xmp = meta.xmp!.toString("utf8");
      expect(xmp, nom).toContain("<photoshop:Credit>Axion-IA.com</photoshop:Credit>");
      expect(xmp, nom).toContain("© Axion-IA.com");
      expect(xmp, nom).toContain("réutilisation sur demande");
      expect(xmp, nom).toContain(
        `<xmpRights:WebStatement>${urlLicenceDesImages()}</xmpRights:WebStatement>`,
      );
      expect(xmp, nom).toContain("<plus:LicensorURL>");
      expect(xmp, nom).toContain("/fr/contact</plus:LicensorURL>");
    }
  }, 120_000);
});
