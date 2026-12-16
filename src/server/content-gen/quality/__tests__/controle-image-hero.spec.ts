/**
 * Tests — contrôle réel de l'image d'en-tête (lot 6) : existence, type, dimensions, poids,
 * og:image résolue, garde anti-SSRF. Aucun réseau : la lecture est injectée.
 */
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import {
  barriereImageHero,
  controlerImageHero,
  controleImageHeroActif,
  hotesAutorises,
  resoudreOgImage,
  type LectureImage,
} from "../controle-image-hero";

const ORIGINE = "https://axion-ia.com";

async function png(l: number, h: number): Promise<Uint8Array> {
  const b = await sharp({
    create: { width: l, height: h, channels: 3, background: "#faf8f3" },
  })
    .png({ palette: true })
    .toBuffer();
  return new Uint8Array(b);
}

const lecture = (o: Partial<LectureImage> & { octets: Uint8Array }) =>
  vi.fn(async (url: string): Promise<LectureImage> => ({
    statut: 200,
    typeMime: "image/png",
    urlFinale: url,
    depasse: false,
    ...o,
  }));

const CARTE = "/api/og/carte/marque?v=1";

describe("controlerImageHero", () => {
  it("image saine : aucun motif, pas de barrière", async () => {
    const lire = lecture({ octets: await png(1200, 675) });
    const r = await controlerImageHero({ image: CARTE, origine: ORIGINE, lire });
    expect(r.ok).toBe(true);
    expect(barriereImageHero(r)).toBeNull();
    expect(lire).toHaveBeenCalledWith(`${ORIGINE}${CARTE}`, 300 * 1024, 5000);
  });

  it("absente : relecture, aucune lecture réseau", async () => {
    const lire = lecture({ octets: new Uint8Array(1) });
    for (const image of [null, undefined, "  "]) {
      const r = await controlerImageHero({ image, origine: ORIGINE, lire });
      expect(r.motifs).toEqual(["absente"]);
    }
    expect(lire).not.toHaveBeenCalled();
  });

  it("404 : introuvable et og:image non résolue", async () => {
    const lire = lecture({ statut: 404, octets: new Uint8Array(0) });
    const r = await controlerImageHero({ image: CARTE, origine: ORIGINE, lire });
    expect(r.motifs).toEqual(["http-erreur", "og-non-resolue"]);
    expect(barriereImageHero(r)?.code).toBe("image-hero");
    expect(barriereImageHero(r)?.libelle).toContain("introuvable");
  });

  it("trop petite", async () => {
    const lire = lecture({ octets: await png(1080, 607) });
    const r = await controlerImageHero({ image: CARTE, origine: ORIGINE, lire });
    expect(r.motifs).toEqual(["trop-petite"]);
    expect(r.detail["largeur"]).toBe(1080);
  });

  it("trop lourde", async () => {
    const lire = lecture({ octets: new Uint8Array(300 * 1024 + 1), depasse: true });
    const r = await controlerImageHero({ image: CARTE, origine: ORIGINE, lire });
    expect(r.motifs).toEqual(["trop-lourde"]);
  });

  it("type non admis (webp annoncé) et fichier illisible", async () => {
    const w = await controlerImageHero({
      image: CARTE,
      origine: ORIGINE,
      lire: lecture({ typeMime: "image/webp", octets: await png(1200, 675) }),
    });
    expect(w.motifs).toContain("type-non-admis");
    const i = await controlerImageHero({
      image: CARTE,
      origine: ORIGINE,
      lire: lecture({ octets: new Uint8Array([1, 2, 3]) }),
    });
    expect(i.motifs).toEqual(["illisible"]);
  });

  it("hors charte : chemin local hors banque de la marque", async () => {
    const lire = lecture({ octets: await png(1200, 675) });
    const r = await controlerImageHero({ image: "/divers/photo.png", origine: ORIGINE, lire });
    expect(r.motifs).toEqual(["hors-charte"]);
  });

  it("anti-SSRF : hôte tiers jamais lu (Unsplash, IP interne, proto-relatif, javascript:)", async () => {
    const lire = lecture({ octets: await png(1200, 675) });
    for (const image of [
      "https://images.unsplash.com/photo-1?w=1080",
      "http://169.254.169.254/latest/meta-data",
      "http://localhost:3000/x.png",
      "https://axion-ia.com.evil.test/x.png",
    ]) {
      const r = await controlerImageHero({ image, origine: ORIGINE, lire });
      expect(r.motifs).toEqual(["hote-non-autorise", "hors-charte"]);
    }
    for (const image of ["//evil.test/x.png", "javascript:alert(1)"]) {
      const r = await controlerImageHero({ image, origine: ORIGINE, lire });
      expect(r.motifs).toContain("url-invalide");
    }
    expect(lire).not.toHaveBeenCalled();
  });

  it("redirection vers un autre hôte : refusée", async () => {
    const lire = lecture({
      octets: await png(1200, 675),
      urlFinale: "https://evil.test/x.png",
    });
    const r = await controlerImageHero({ image: CARTE, origine: ORIGINE, lire });
    expect(r.motifs).toEqual(["hote-non-autorise", "og-non-resolue"]);
  });

  it("délai ou réseau en échec : injoignable, sans lever", async () => {
    const lire = vi.fn(async () => {
      throw new Error("timeout");
    });
    const r = await controlerImageHero({ image: CARTE, origine: ORIGINE, lire });
    expect(r.motifs).toEqual(["injoignable", "og-non-resolue"]);
    expect(r.detail["erreur"]).toBe("timeout");
  });
});

describe("helpers", () => {
  it("hôtes autorisés : le site et sa variante www seulement", () => {
    expect([...hotesAutorises("https://www.axion-ia.com")].sort()).toEqual([
      "axion-ia.com",
      "www.axion-ia.com",
    ]);
  });
  it("résolution de l'og:image", () => {
    expect(resoudreOgImage("/a.png", ORIGINE)).toBe("https://axion-ia.com/a.png");
    expect(resoudreOgImage("//x.test/a.png", ORIGINE)).toBeNull();
    expect(resoudreOgImage("ftp://x/a.png", ORIGINE)).toBeNull();
  });
  it("interrupteur : actif par défaut, éteignable", () => {
    expect(controleImageHeroActif({} as NodeJS.ProcessEnv)).toBe(true);
    const eteint = { CONTENU_CONTROLE_IMAGE_HERO: "false" } as unknown as NodeJS.ProcessEnv;
    expect(controleImageHeroActif(eteint)).toBe(false);
  });
});

describe("image d'un autre site", () => {
  it("Unsplash : image hors charte, barrière bloquante (relecture) — charte v3.4", async () => {
    const r = await controlerImageHero({
      image: "https://images.unsplash.com/photo-1?w=1080",
      origine: ORIGINE,
    });
    expect(r.motifs).toContain("hote-non-autorise");
    expect(r.motifs).toContain("hors-charte");
    const barriere = barriereImageHero(r);
    expect(barriere?.code).toBe("image-hero");
    expect(barriere?.libelle).toContain("hors charte");
  });

  it("l'illustration de rubrique du site est dans la charte (4:3 et 1:1 aussi)", async () => {
    for (const chemin of ["/api/og/article/audit", "/api/og/article/audit/4x3"]) {
      const r = await controlerImageHero({
        image: chemin,
        origine: ORIGINE,
        lire: lecture({ octets: await png(1200, 675) }),
      });
      expect(r.motifs).not.toContain("hors-charte");
    }
  });
});
