// @vitest-environment node
import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { TOUTES_LES_FIXTURES } from "../fixtures";
import { FORMATS } from "../formats";
import { FORMATS_KIT, OCTETS_MAX_KIT, formatKit, imageObjetKit, rendreImageKit } from "../kit";

describe("formats du kit réseaux", () => {
  it("les cinq formats demandés, rien d'autre", () => {
    expect(FORMATS_KIT.map((f) => `${f.l}x${f.h}`)).toEqual([
      "1080x1080",
      "1080x1350",
      "1080x1920",
      "1000x1500",
      "1280x720",
    ]);
  });

  it("un format se retrouve par identifiant, nom du module ou dimensions", () => {
    expect(formatKit("portrait-4-5")?.format).toBe("portrait45");
    expect(formatKit("1000×1500")?.id).toBe("epingle");
    expect(formatKit("story")?.l).toBe(1080);
    expect(formatKit("inconnu")).toBeNull();
  });

  it("ImageObject : dimensions et texte alternatif", () => {
    const f = formatKit("carre")!;
    const o = imageObjetKit("https://exemple.test/i.png", f, "Axion-IA.com");
    expect(o).toMatchObject({
      "@type": "ImageObject",
      width: 1080,
      height: 1080,
      caption: "Axion-IA.com",
    });
  });

  const photos = TOUTES_LES_FIXTURES.filter((f) =>
    ["article/photo", "service/audit-photo", "fondateur/defaut"].includes(`${f.role}/${f.nom}`),
  );

  it.each(FORMATS_KIT.map((f) => [f.id, f] as const))(
    "%s : dimensions exactes et moins de 300 Ko, même avec une photo",
    async (_id, f) => {
      for (const fx of photos) {
        const r = await rendreImageKit(fx.role, fx.donnees as never, f.format);
        expect(r.octets.length, `${fx.role}/${fx.nom}`).toBeLessThanOrEqual(OCTETS_MAX_KIT);
        const m = await sharp(r.octets).metadata();
        expect({ l: m.width, h: m.height }).toEqual(FORMATS[f.format]);
        expect(m.format).toBe(r.typeMime === "image/png" ? "png" : "jpeg");
        expect(r.alt).toContain("Axion-IA.com");
      }
    },
    60_000,
  );
});
