// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

import { CACHE_NON_VERSIONNE, CACHE_VERSIONNE, VERSION_CARTES_PAGE } from "@/lib/images/cache";
import { urlCarteParDefaut } from "@/lib/seo";

import { GET } from "./route";

// Les sources de contenu (base de données) ne sont pas jouées ici : le résolveur est simulé.
const lecture = vi.hoisted(() => ({
  titres: new Map<string, string>(),
}));
vi.mock("@/lib/seo/titre-article-par-chemin", async (original) => {
  const reel = await original<typeof import("@/lib/seo/titre-article-par-chemin")>();
  return {
    ...reel,
    titreArticleDuChemin: async (segments: readonly string[]) => {
      if (segments.length !== 2) return { article: false };
      const brut = lecture.titres.get(segments.join("/"));
      if (!brut) return { article: true };
      const titre = reel.titreDeCarteArticle(brut);
      const accent = reel.accentDeCarteArticle(titre);
      return { article: true, titre, ...(accent ? { accent } : {}) };
    },
  };
});

async function appeler(url: string) {
  const u = new URL(url);
  const chemin = u.pathname.replace("/api/og/carte/page", "").split("/").filter(Boolean);
  return GET(new Request(url), { params: Promise.resolve({ chemin }) });
}

describe("GET /api/og/carte/page/[[...chemin]]", () => {
  it("l'URL émise par seo.ts se rend sans aucune clé, sous 300 Ko, cache d'un an", async () => {
    delete process.env["IMAGES_SIGNATURE_CLE"];
    const r = await appeler(urlCarteParDefaut("/implantations/auvergne-rhone-alpes/saint-etienne"));
    expect(r.status).toBe(200);
    expect(r.headers.get("cache-control")).toBe(CACHE_VERSIONNE);
    expect((await r.arrayBuffer()).byteLength).toBeLessThanOrEqual(300 * 1024);
  }, 30_000);

  it("chemin inconnu : carte neutre, jamais de cache immuable", async () => {
    const r = await appeler(`https://x.test/api/og/carte/page/inconnue?v=${VERSION_CARTES_PAGE}`);
    expect(r.status).toBe(200);
    expect(r.headers.get("cache-control")).toBe(CACHE_NON_VERSIONNE);
  }, 30_000);

  it("les pages qui retombaient sur la carte de l'accueil rendent leur propre carte", async () => {
    const accueil = Buffer.from(
      await (
        await appeler(`https://x.test/api/og/carte/page?v=${VERSION_CARTES_PAGE}`)
      ).arrayBuffer(),
    );
    const vues: Buffer[] = [accueil];
    for (const chemin of ["a-propos", "devenir-commercial-ia", "contact"]) {
      const r = await appeler(
        `https://x.test/api/og/carte/page/${chemin}?v=${VERSION_CARTES_PAGE}`,
      );
      expect(r.status).toBe(200);
      expect(r.headers.get("cache-control")).toBe(CACHE_VERSIONNE);
      const octets = Buffer.from(await r.arrayBuffer());
      expect(
        vues.some((v) => v.equals(octets)),
        chemin,
      ).toBe(false);
      vues.push(octets);
    }
  }, 60_000);

  it("version périmée : revalidation, pas de cache d'un an", async () => {
    const r = await appeler("https://x.test/api/og/carte/page/blog/x?v=0");
    expect(r.headers.get("cache-control")).toBe(CACHE_NON_VERSIONNE);
  }, 30_000);

  it("deux articles d'une même rubrique rendent deux cartes différentes (titre lu côté serveur)", async () => {
    lecture.titres.set("connaissances/un", "Comprendre les agents IA");
    lecture.titres.set("connaissances/deux", "Choisir un assistant pour votre équipe");
    const lire = async (slug: string) =>
      Buffer.from(
        await (
          await appeler(
            `https://x.test/api/og/carte/page/connaissances/${slug}?v=${VERSION_CARTES_PAGE}`,
          )
        ).arrayBuffer(),
      );
    const [a, b, rubrique] = [
      await lire("un"),
      await lire("deux"),
      await lire("inconnu"), // titre introuvable : carte de la rubrique
    ];
    expect(a.equals(b)).toBe(false);
    expect(a.equals(rubrique)).toBe(false);
    expect(b.equals(rubrique)).toBe(false);
  }, 60_000);

  it("carte d'article : jamais de cache immuable (le titre peut changer), repli compris", async () => {
    lecture.titres.set("blog/titre", "Pourquoi former ses équipes");
    for (const slug of ["blog/titre", "blog/absent"]) {
      const r = await appeler(`https://x.test/api/og/carte/page/${slug}?v=${VERSION_CARTES_PAGE}`);
      expect(r.status, slug).toBe(200);
      expect(r.headers.get("cache-control"), slug).toBe(CACHE_NON_VERSIONNE);
    }
  }, 60_000);

  it("le titre n'est jamais lu dans l'URL : un ?titre= ou ?title= ne change pas les octets", async () => {
    lecture.titres.set("presse/communique", "Un communiqué de la rédaction");
    const base = `https://x.test/api/og/carte/page/presse/communique?v=${VERSION_CARTES_PAGE}`;
    const [sans, avec] = [
      Buffer.from(await (await appeler(base)).arrayBuffer()),
      Buffer.from(await (await appeler(`${base}&title=Autre&titre=Autre`)).arrayBuffer()),
    ];
    expect(avec.equals(sans)).toBe(true);
  }, 60_000);
});
