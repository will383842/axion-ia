// @vitest-environment node
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { ajouterXmpJpeg, lireXmpJpeg } from "../xmp-jpeg";

const source = () =>
  sharp({ create: { width: 9, height: 7, channels: 3, background: "#b23f16" } }) // hex-ok: pixel d'essai
    .withExif({ IFD0: { Artist: "Essai" } })
    .jpeg()
    .toBuffer();

describe("XMP dans un JPEG", () => {
  it("lu par Sharp, pixels et EXIF inchangés, remplacé sans doublon", async () => {
    const avant = await source();
    expect(lireXmpJpeg(avant)).toBeNull();
    const apres = ajouterXmpJpeg(ajouterXmpJpeg(avant, "<x>ancien</x>"), "<x>é</x>");
    const meta = await sharp(apres).metadata();
    expect(meta.xmp?.toString("utf8")).toBe("<x>é</x>");
    expect(meta.exif?.equals((await sharp(avant).metadata()).exif as Buffer)).toBe(true);
    expect(lireXmpJpeg(apres)).toBe("<x>é</x>");
    expect(apres.includes("ancien")).toBe(false);
    const brut = (b: Buffer) => sharp(b).raw().toBuffer();
    expect((await brut(apres)).equals(await brut(avant))).toBe(true);
  });

  it("refuse un autre format, un fichier tronqué, un XMP trop long", async () => {
    const coupe = (await source()).subarray(0, 8); // au milieu du premier segment
    expect(() => ajouterXmpJpeg(Buffer.from("RIFF0000WEBP"), "x")).toThrow(/JPEG/);
    expect(() => lireXmpJpeg(coupe)).toThrow(/tronqué/);
    const jpeg = await source();
    expect(() => ajouterXmpJpeg(jpeg, "x".repeat(70_000))).toThrow(/trop long/);
  });
});
