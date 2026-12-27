import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// Mock du provider Unsplash (pas d'appel réseau réel en test).
const generateMock = vi.fn();
vi.mock("../../providers/unsplash", () => ({
  unsplashProvider: { generate: (...args: unknown[]) => generateMock(...args) },
}));

// Ces specs couvrent le comportement d'AVANT (CONTENT_IMAGES_QUALITE="false").
vi.mock("../used-photos", () => ({ loadUsedPhotoKeys: vi.fn(), makePhotoGate: vi.fn() }));
import { injectBodyImages, __testInternals } from "../inject-body-images";

const { h2ToQuery, h2Offsets, buildFigure } = __testInternals;

function fakePhoto(id: string) {
  return {
    photoId: id,
    width: 1600,
    height: 1067,
    alt: "Bureau lumineux",
    downloadUrl: `https://images.unsplash.com/${id}`,
    hotlinkUrl: `https://images.unsplash.com/${id}`,
    attribution: {
      source: "unsplash" as const,
      photoId: id,
      photographer: "Jane Doe",
      photographerUrl: "https://unsplash.com/@jane?utm_source=axion-ia&utm_medium=referral",
      photoUrl: `https://unsplash.com/photos/${id}?utm_source=axion-ia&utm_medium=referral`,
      photoCredit: "Photo de Jane Doe sur Unsplash",
      downloadTriggeredAt: "2026-06-22T00:00:00.000Z",
    },
  };
}

const BODY_3H2 =
  "<h2>Introduction</h2><p>Texte un.</p>" +
  "<h2>Pourquoi automatiser ses process</h2><p>Texte deux.</p>" +
  "<h2>Mettre en oeuvre la solution</h2><p>Texte trois.</p>" +
  "<h2>Maîtriser le budget</h2><p>Texte quatre.</p>";

describe("inject-body-images", () => {
  const OLD = process.env.UNSPLASH_ACCESS_KEY;
  beforeEach(() => {
    process.env.CONTENT_IMAGES_QUALITE = "false";
    generateMock.mockReset();
    process.env.UNSPLASH_ACCESS_KEY = "test-key";
  });
  afterEach(() => {
    delete process.env.CONTENT_IMAGES_QUALITE;
    if (OLD === undefined) delete process.env.UNSPLASH_ACCESS_KEY;
    else process.env.UNSPLASH_ACCESS_KEY = OLD;
  });

  it("retourne le corps inchangé sans clé Unsplash", async () => {
    delete process.env.UNSPLASH_ACCESS_KEY;
    const out = await injectBodyImages(BODY_3H2, { jobId: "j", contentType: "blog_article" });
    expect(out).toBe(BODY_3H2);
    expect(generateMock).not.toHaveBeenCalled();
  });

  it("retourne le corps inchangé si moins de 2 H2", async () => {
    const body = "<h2>Seul titre</h2><p>texte</p>";
    const out = await injectBodyImages(body, { jobId: "j", contentType: "blog_article" });
    expect(out).toBe(body);
    expect(generateMock).not.toHaveBeenCalled();
  });

  it("injecte des <figure> Unsplash avec attribution devant les sections (pas la 1re)", async () => {
    let n = 0;
    generateMock.mockImplementation(async () => ({ output: JSON.stringify(fakePhoto(`p${n++}`)) }));
    const out = await injectBodyImages(BODY_3H2, {
      jobId: "j",
      contentType: "blog_article",
      maxImages: 2,
    });
    expect(out).not.toBe(BODY_3H2);
    expect(out).toContain("<figure>");
    expect(out).toContain('loading="lazy"');
    expect(out).toContain("Photo : <a");
    expect(out).toContain('sur <a href="https://unsplash.com/?utm_source=axion-ia');
    // 2 images demandées, 2 photos distinctes mockées.
    expect((out.match(/<figure>/g) ?? []).length).toBe(2);
    // La 1re section (Introduction) n'est pas illustrée : la 1re figure suit le 1er <h2>.
    expect(out.indexOf("<figure>")).toBeGreaterThan(out.indexOf("<h2>Introduction</h2>"));
  });

  it("best-effort : aucune image si le provider échoue toujours", async () => {
    generateMock.mockRejectedValue(new Error("rate limited"));
    const out = await injectBodyImages(BODY_3H2, { jobId: "j", contentType: "blog_article" });
    expect(out).toBe(BODY_3H2);
  });

  it("ne duplique pas une même photo", async () => {
    generateMock.mockResolvedValue({ output: JSON.stringify(fakePhoto("same")) });
    const out = await injectBodyImages(BODY_3H2, {
      jobId: "j",
      contentType: "blog_article",
      maxImages: 2,
    });
    expect((out.match(/<figure>/g) ?? []).length).toBe(1);
  });

  it("h2ToQuery nettoie titre, accents et mots vides", () => {
    expect(h2ToQuery("Pourquoi l'IA pour les PME ?")).toBe("pourquoi ia");
    expect(h2ToQuery("<strong>Données</strong> sensibles")).toBe("donnees sensibles");
    expect(h2ToQuery("le", "intelligence artificielle")).toBe("intelligence artificielle");
  });

  it("h2Offsets compte les balises h2", () => {
    expect(h2Offsets(BODY_3H2)).toHaveLength(4);
  });

  it("buildFigure échappe le nom du photographe", () => {
    const fig = buildFigure({
      ...fakePhoto("x"),
      attribution: { ...fakePhoto("x").attribution, photographer: 'A<b>"&' },
    });
    expect(fig).toContain("A&lt;b&gt;&quot;&amp;");
    expect(fig).not.toContain('A<b>"&</a>');
  });

  describe("F122 : retour des photos dans le corps", () => {
    const BODY_7H2 = Array.from(
      { length: 7 },
      (_, i) => `<h2>Section numéro ${i} budget</h2><p>Texte ${i}.</p>`,
    ).join("");

    it("2 photos au plus, même si l'appelant en demande davantage", async () => {
      let n = 0;
      generateMock.mockImplementation(async () => ({
        output: JSON.stringify(fakePhoto(`photo-${++n}`)),
      }));
      const out = await injectBodyImages(BODY_7H2, {
        jobId: "j",
        contentType: "blog_article",
        maxImages: 3,
      });
      expect((out.match(/<figure>/g) ?? []).length).toBe(2);
    });

    it("jamais la photo de l'en-tête", async () => {
      const hero = fakePhoto("photo-hero");
      const autre = fakePhoto("photo-autre");
      generateMock
        .mockResolvedValueOnce({ output: JSON.stringify(hero) })
        .mockResolvedValueOnce({ output: JSON.stringify(autre) })
        .mockResolvedValue({ output: JSON.stringify(autre) });
      const out = await injectBodyImages(BODY_7H2, {
        jobId: "j",
        contentType: "blog_article",
        heroImageUrl: hero.hotlinkUrl,
      });
      expect(out).not.toContain("photo-hero");
    });

    it("un rejeu sur un corps déjà illustré n'ajoute aucune photo", async () => {
      generateMock.mockImplementation(async () => ({ output: JSON.stringify(fakePhoto("p-1")) }));
      const premier = await injectBodyImages(BODY_7H2, { jobId: "j", contentType: "blog_article" });
      expect(premier).toContain("<figure>");
      generateMock.mockClear();
      const rejeu = await injectBodyImages(premier, { jobId: "j", contentType: "blog_article" });
      expect(rejeu).toBe(premier);
      expect(generateMock).not.toHaveBeenCalled();
      expect(__testInternals.corpsPorteDejaDesPhotos(premier)).toBe(true);
      expect(__testInternals.corpsPorteDejaDesPhotos(BODY_7H2)).toBe(false);
    });

    it("crédit « Photo : Nom sur Unsplash » avec les deux liens dans chaque légende", async () => {
      generateMock.mockImplementation(async () => ({ output: JSON.stringify(fakePhoto("p-2")) }));
      const out = await injectBodyImages(BODY_3H2, { jobId: "j", contentType: "blog_article" });
      expect(out).toMatch(
        /<figcaption>Photo : <a href="https:\/\/unsplash\.com\/@jane[^"]*"[^>]*>Jane Doe<\/a> sur <a href="https:\/\/unsplash\.com\/\?utm_source=axion-ia[^"]*"[^>]*>Unsplash<\/a><\/figcaption>/,
      );
    });

    it("alt anglais du fournisseur : repli français, jamais l'anglais", async () => {
      const anglais = { ...fakePhoto("p-3"), alt: "a man sitting at a desk with a laptop" };
      generateMock.mockImplementation(async () => ({ output: JSON.stringify(anglais) }));
      const out = await injectBodyImages(BODY_3H2, {
        jobId: "j",
        contentType: "blog_article",
        topicHint: "automatiser ses process",
      });
      expect(out).not.toContain("a man sitting");
      expect(out).toContain('alt="Illustration : automatiser ses process"');
    });
  });
});
