// @vitest-environment node
// Lot 39 — dépôt depuis un téléphone : HEIC et WebP convertis en JPEG, rotation EXIF appliquée,
// EXIF/GPS retirés, 25 Mo accepté / 26 refusé, faux type et SVG refusés.
import { readFileSync } from "node:fs";
import { join } from "node:path";

import sharp from "sharp";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Fixture `photo-iphone-exemple.heic` : image d'exemple HEIC (HEVC) tirée des exemples du dépôt
// libheif (https://github.com/strukturag/libheif, LGPL-3.0 pour le code ; image d'exemple
// utilisée uniquement comme jeu d'essai, jamais livrée). Aucune donnée personnelle.
const { analyserOctets, heicConvert } = vi.hoisted(() => ({
  analyserOctets: vi.fn(),
  heicConvert: vi.fn(),
}));
const sentry = vi.hoisted(() => ({ captureException: vi.fn() }));
vi.mock("@sentry/nextjs", () => sentry);
vi.mock("heic-convert", () => ({ default: (...a: unknown[]) => heicConvert(...a) }));
vi.mock("@/server/careers/clamav", () => ({
  analyserOctets: (...a: unknown[]) => analyserOctets(...a),
}));
vi.mock("@/lib/pii-crypto", () => ({ chiffrerOctetsPii: (b: Buffer) => b }));

import { MESSAGES_DEPOT, TAILLE_MAX_PIECE_MOBILE, controlerPiece } from "../depot-controle";
import { detecterType, dimensionsHeic, nomCoherent, normaliserPiece } from "../photo-mobile";

const alerter = vi.fn();
const mobile = { alerterAntivirusIndisponible: alerter, photosMobile: true } as const;
const HEIC = new Uint8Array(readFileSync(join(__dirname, "photo-iphone-exemple.heic")));

/** Un JPEG 40×20, orientation EXIF 6 (à tourner de 90°), avec une position GPS. */
async function jpegAvecGps(): Promise<Uint8Array> {
  const b = await sharp({
    create: { width: 40, height: 20, channels: 3, background: { r: 200, g: 30, b: 30 } },
  })
    .withMetadata({
      orientation: 6,
      exif: {
        IFD3: {
          GPSLatitudeRef: "N",
          GPSLatitude: "45/1 45/1 0/1",
          GPSLongitudeRef: "E",
          GPSLongitude: "4/1 50/1 0/1",
        },
      },
    })
    .jpeg()
    .toBuffer();
  return new Uint8Array(b);
}

beforeEach(() => {
  vi.clearAllMocks();
  analyserOctets.mockResolvedValue({ issue: "sain" });
  // Par défaut, le vrai décodeur ; les tests qui le surveillent le remplacent.
  heicConvert.mockImplementation(async (...a: unknown[]) => {
    const vrai = await vi.importActual<{ default: (...x: unknown[]) => Promise<unknown> }>(
      "heic-convert",
    );
    return vrai.default(...a);
  });
});

function boite(type: string, ...contenu: Uint8Array[]): Uint8Array {
  const corps = Buffer.concat(contenu);
  const e = Buffer.alloc(8);
  e.writeUInt32BE(8 + corps.length, 0);
  e.write(type, 4, "ascii");
  return Buffer.concat([e, corps]);
}
function u32(...n: number[]): Uint8Array {
  const b = Buffer.alloc(4 * n.length);
  n.forEach((v, i) => b.writeUInt32BE(v, 4 * i));
  return b;
}
/** Un HEIC forgé : seul l'en-tête est réel (ftyp + meta/iprp/ipco/ispe), pas d'image. */
function heicForge(largeur: number, hauteur: number, dansMdat = false): Uint8Array {
  const ispe = boite("ispe", u32(0, largeur, hauteur));
  const ftyp = boite("ftyp", Buffer.from("heic"), u32(0), Buffer.from("mif1"));
  const meta = boite("meta", u32(0), dansMdat ? boite("iprp") : boite("iprp", boite("ipco", ispe)));
  const mdat = boite("mdat", dansMdat ? ispe : Buffer.alloc(16));
  return new Uint8Array(Buffer.concat([ftyp, meta, mdat]));
}

describe("dépôt mobile — conversions", () => {
  it("HEIC d'iPhone → JPEG lisible, sans métadonnées", async () => {
    expect(detecterType(HEIC)).toBe("heic");
    expect(dimensionsHeic(HEIC)).not.toBeNull();
    const r = await controlerPiece("IMG_0042.HEIC", HEIC, mobile);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.typeMime).toBe("image/jpeg");
    expect(r.nomFichier).toBe("IMG_0042.jpg");
    expect(detecterType(r.octets)).toBe("jpeg");
    const m = await sharp(r.octets).metadata();
    expect(m.format).toBe("jpeg");
    expect(m.width).toBeGreaterThan(0);
    expect(m.exif).toBeUndefined();
  }, 60_000);

  it("WebP → JPEG", async () => {
    const webp = new Uint8Array(
      await sharp({ create: { width: 30, height: 30, channels: 3, background: "#336699" } })
        .webp()
        .toBuffer(),
    );
    const r = await controlerPiece("photo.webp", webp, mobile);
    expect(r.ok && r.typeMime).toBe("image/jpeg");
    if (r.ok) expect(detecterType(r.octets)).toBe("jpeg");
  });

  it("rotation EXIF appliquée, puis EXIF et GPS retirés", async () => {
    const avant = await jpegAvecGps();
    expect((await sharp(avant).metadata()).orientation).toBe(6);
    expect((await sharp(avant).metadata()).exif).toBeDefined();
    const r = await controlerPiece("selfie.jpg", avant, mobile);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const m = await sharp(r.octets).metadata();
    // 40×20 orienté « 6 » → 20×40 une fois redressé
    expect([m.width, m.height]).toEqual([20, 40]);
    expect(m.orientation).toBeUndefined();
    expect(m.exif).toBeUndefined();
    expect(Buffer.from(r.octets).includes(Buffer.from("GPS"))).toBe(false);
  });

  it("PDF : inchangé", async () => {
    const pdf = new Uint8Array(Buffer.from("%PDF-1.4\n%fin"));
    const r = await controlerPiece("kbis.pdf", pdf, mobile);
    expect(r.ok && r.octets).toBe(pdf);
  });

  it("le nom d'origine n'est gardé que nettoyé (pas de chemin)", async () => {
    const r = await controlerPiece("../../etc/passwd\u0000.heic", HEIC, mobile);
    expect(r.ok && r.nomFichier).toBe("passwd.jpg");
  }, 60_000);
});

describe("dépôt mobile — limites et refus", () => {
  const pdfDeTaille = (n: number) => {
    const o = new Uint8Array(n);
    o.set(Buffer.from("%PDF-1.4"));
    return o;
  };
  it("25 Mo pile accepté, 25 Mo + 1 octet refusé avec un message clair", async () => {
    const ok = await controlerPiece("a.pdf", pdfDeTaille(TAILLE_MAX_PIECE_MOBILE), mobile);
    expect(ok.ok).toBe(true);
    const ko = await controlerPiece("a.pdf", pdfDeTaille(TAILLE_MAX_PIECE_MOBILE + 1), mobile);
    expect(ko).toEqual({ ok: false, message: MESSAGES_DEPOT.tailleMobile });
    expect(MESSAGES_DEPOT.tailleMobile).toContain("25 Mo");
  });
  it("la taille est vérifiée avant l'antivirus et la conversion", async () => {
    await controlerPiece("a.heic", pdfDeTaille(TAILLE_MAX_PIECE_MOBILE + 1), mobile);
    expect(analyserOctets).not.toHaveBeenCalled();
  });
  it("fichier vide refusé", async () => {
    expect(await controlerPiece("a.jpg", new Uint8Array(0), mobile)).toEqual({
      ok: false,
      message: MESSAGES_DEPOT.vide,
    });
  });
  it("faux type : un texte nommé .jpg, un PDF nommé .jpg, un .exe, un SVG", async () => {
    const texte = new Uint8Array(Buffer.from("MZ pas une image"));
    expect((await controlerPiece("a.jpg", texte, mobile)).ok).toBe(false);
    const pdf = new Uint8Array(Buffer.from("%PDF-1.4"));
    expect(await controlerPiece("a.jpg", pdf, mobile)).toEqual({
      ok: false,
      message: MESSAGES_DEPOT.formatMobile,
    });
    const jpeg = await jpegAvecGps();
    expect((await controlerPiece("a.exe", jpeg, mobile)).ok).toBe(false);
    const svg = new Uint8Array(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'));
    expect((await controlerPiece("a.svg", svg, mobile)).ok).toBe(false);
    expect((await controlerPiece("a.jpg", svg, mobile)).ok).toBe(false);
  });
  it("antivirus : infecté et muet refusés", async () => {
    const jpeg = await jpegAvecGps();
    analyserOctets.mockResolvedValue({ issue: "infecte" });
    expect(await controlerPiece("a.jpg", jpeg, mobile)).toEqual({
      ok: false,
      message: MESSAGES_DEPOT.infecte,
    });
    analyserOctets.mockResolvedValue({ issue: "indisponible", raison: "x" });
    expect((await controlerPiece("a.jpg", jpeg, mobile)).ok).toBe(false);
    expect(alerter).toHaveBeenCalled();
  });
  it("image corrompue : message simple, pas d'exception", async () => {
    const faux = new Uint8Array([0xff, 0xd8, 0xff, 0, 1, 2, 3, 4, 5]);
    expect(await controlerPiece("a.jpg", faux, mobile)).toEqual({
      ok: false,
      message: MESSAGES_DEPOT.photoIllisible,
    });
  });
  it("bombe de décompression : trop de pixels refusé", async () => {
    // PNG 20 000 × 20 000 (400 Mpx) quasi vide : petit en octets, énorme décodé
    const bombe = new Uint8Array(
      await sharp({
        create: { width: 20000, height: 20000, channels: 3, background: "#000" },
        limitInputPixels: false,
      })
        .png({ compressionLevel: 9 })
        .toBuffer(),
    );
    expect(bombe.length).toBeLessThan(TAILLE_MAX_PIECE_MOBILE);
    expect(await controlerPiece("a.png", bombe, mobile)).toEqual({
      ok: false,
      message: MESSAGES_DEPOT.photoTropGrande,
    });
  }, 60_000);
  it("HEIC forgé annonçant 10 000 × 10 000 : refusé (photoTropGrande) sans appeler heic-convert", async () => {
    const forge = heicForge(10_000, 10_000);
    expect(detecterType(forge)).toBe("heic");
    expect(dimensionsHeic(forge)).toEqual({ largeur: 10_000, hauteur: 10_000 });
    expect(await controlerPiece("a.heic", forge, mobile)).toEqual({
      ok: false,
      message: MESSAGES_DEPOT.photoTropGrande,
    });
    expect(heicConvert).not.toHaveBeenCalled();
  });

  it("un nom « rib » sans extension est accepté pour une photo", () => {
    expect(nomCoherent("rib", "heic")).toBe(true);
    expect(nomCoherent("rib", "jpeg")).toBe(true);
  });

  it("un `ispe` caché dans mdat n'est pas lu", () => {
    expect(dimensionsHeic(heicForge(10_000, 10_000, true))).toBeNull();
  });

  it("la conversion HEIC qui échoue : message utilisateur, une seule alerte sans donnée personnelle", async () => {
    heicConvert.mockRejectedValue(new Error("secret IMG_Dupont.heic"));
    const r = await normaliserPiece("heic", HEIC);
    expect(r).toEqual({ ok: false, motif: "illisible" });
    expect(sentry.captureException).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(sentry.captureException.mock.calls)).not.toContain("Dupont");
  });

  it("les conversions HEIC passent une à une", async () => {
    let enCours = 0;
    let max = 0;
    heicConvert.mockImplementation(async () => {
      enCours++;
      max = Math.max(max, enCours);
      await new Promise((r) => setTimeout(r, 20));
      enCours--;
      return Buffer.from(await jpegAvecGps());
    });
    await Promise.all([normaliserPiece("heic", HEIC), normaliserPiece("heic", HEIC)]);
    expect(heicConvert).toHaveBeenCalledTimes(2);
    expect(max).toBe(1);
  }, 60_000);

  it("sans l'option, le contrôle historique (10 Mo, PDF/PNG/JPG) est inchangé", async () => {
    const r = await controlerPiece("a.heic", HEIC, { alerterAntivirusIndisponible: alerter });
    expect(r).toEqual({ ok: false, message: MESSAGES_DEPOT.format });
  });
});
