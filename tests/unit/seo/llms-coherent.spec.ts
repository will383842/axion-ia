// @vitest-environment node
/**
 * Lot 17 — `llms.txt` cohérent avec le sitemap et l'indexation.
 *
 * Une IA qui suit un lien de `llms.txt` doit tomber sur une page que le site demande
 * lui-même d'indexer : chaque URL française citée figure dans le sitemap et ne porte aucun
 * `noindex`. (Le lien est déjà vérifié comme « page existante » par `_llms/llms-cible.spec.ts` ;
 * ce fichier-ci vérifie l'accord avec le sitemap et le noindex.)
 *
 * Périmètre honnête : le sitemap est construit par ses vrais constructeurs, sans base. Les
 * entrées qui viennent de la base (blog, vidéos) ne peuvent pas être listées ici : leurs
 * préfixes sont déclarés ci-dessous. Le 200 réel d'une URL est un contrôle de production
 * (workflow), pas un test unitaire.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it, vi } from "vitest";

// Contrat de build (AGENTS.md, ADR 0026) : la magic string `stub.invalid` fait répondre le client
// Prisma par des listes vides, sans connexion. Posée AVANT les imports (hoisted).
vi.hoisted(() => {
  process.env.DATABASE_URL = "postgresql://stub:stub@stub.invalid:5432/stub";
  process.env.REDIS_URL = "redis://stub.invalid:6379";
  process.env.SKIP_ENV_VALIDATION = "true";
  process.env.BULLMQ_DISABLED = "true";
});

vi.mock("@/lib/seo", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/seo")>();
  return { ...actual, SITE_URL: "https://axion-ia.com" };
});
// Le plan des cas concrets lit l'adresse du site à sa source.
vi.mock("@/lib/site-url", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/site-url")>();
  return { ...actual, SITE_URL: "https://axion-ia.com" };
});
// Cas concrets : sans base ici, l'état effectif est le plancher du code.
vi.mock("@/lib/cas-concrets/etat-effectif", async () => {
  const { casConcretsAllumes } = await import("@/lib/cas-concrets/cle");
  const { VAGUES } = await import("@/lib/cas-concrets/vagues-config");
  const etat = async () => ({ allume: casConcretsAllumes(), vagues: VAGUES });
  return { etatEffectif: etat, etatEffectifOuPlancher: etat };
});
vi.mock("@/server/videos/lecture", () => ({ videosPubliees: async () => [] }));
vi.mock("@/server/reviews/presence", () => ({ avisPublies: async () => false }));
vi.mock("@/app/_llms/blog", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/app/_llms/blog")>();
  return { ...actual, articlesBlogPourLlms: async () => [] };
});

import { GET as getLlms } from "@/app/llms.txt/route";
import { GET as getLlmsFull } from "@/app/llms-full.txt/route";
import { GET as getSitemapCasConcrets } from "@/app/sitemap-cas-concrets.xml/route";
import { GET as getSitemapRecrutement } from "@/app/sitemap-recrutement.xml/route";
import { GET as getSitemapEquipe } from "@/app/sitemaps/equipe.xml/route";
import sitemap, { generateSitemaps } from "@/app/sitemap";
import { routing } from "@/i18n/routing";
import { isNoindexStubRoute } from "@/lib/seo-noindex-routes";

const SITE = "https://axion-ia.com";
const RACINE = join(__dirname, "..", "..", "..");

/**
 * Préfixes dont les URL viennent de la base (sitemaps `force-dynamic` : blog, vidéos). Non
 * listables sans base : on ne les contrôle pas ici, on les déclare.
 */
const PREFIXES_SITEMAP_BASE_DE_DONNEES: readonly string[] = ["/fr/blog/", "/fr/videos/"];

/**
 * Pages dont le source cite `index: false` SANS que l'URL nominale soit noindex : le `noindex`
 * n'est posé que dans une branche particulière de `generateMetadata` (lues à la main le
 * 2026-12-04). L'analyse statique ne sait pas distinguer ces branches : on les déclare, avec
 * la raison, et un test vérifie qu'elles portent toujours ce noindex conditionnel.
 */
const NOINDEX_CONDITIONNEL: Readonly<Record<string, string>> = {
  "/fr/appel": "noindex seulement pour un rendez-vous « en privé » (paramètre de requête)",
  "/fr/actualites": "noindex seulement hors FR, ou sans actualité à indexer (soft-404 évité)",
};

/** Ressources qui ne sont pas des pages HTML : flux, exports, fichiers (pas de sitemap de pages). */
const estUneRessource = (u: string) => /\.(?:xml|json|csv|txt|rss)$/i.test(u);

/** URL du sitemap normalisées (sans `/` final), pour la comparaison. */
const normaliser = (u: string) => u.replace(/\/+$/, "").replace(/#.*$/, "").replace(/\?.*$/, "");

export function urlsFrancaises(texte: string): string[] {
  const trouvees = [...texte.matchAll(/https:\/\/axion-ia\.com\/fr(?:\/[^\s)<>"']*)?/g)].map((m) =>
    normaliser(m[0].replace(/[.,;:]+$/, "")),
  );
  return [...new Set(trouvees)];
}

/** Fichier `page.tsx` d'une URL `/fr/…` si la route est statique et déclarée dans le routage. */
export function pageDeUrl(url: string): string | null {
  const chemin = url.slice(`${SITE}/fr`.length) || "/";
  for (const [cle, valeur] of Object.entries(routing.pathnames)) {
    const fr = typeof valeur === "string" ? valeur : (valeur as { fr: string }).fr;
    if (fr === chemin) {
      const f = join(RACINE, "src/app/[locale]", cle === "/" ? "" : cle, "page.tsx");
      return existsSync(f) ? f : null;
    }
  }
  return null;
}

/** Une page qui se déclare elle-même `noindex` (métadonnées de la page). */
export function sourceDeclareNoindex(source: string): boolean {
  const sansCommentaires = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  return /index\s*:\s*false|noindex\s*:\s*true|["']noindex["']/.test(sansCommentaires);
}

/** Les violations d'un ensemble d'URL : hors sitemap, ou noindex. Vide = cohérent. */
export function violations(
  urls: readonly string[],
  sitemapUrls: ReadonlySet<string>,
  lirePage: (url: string) => string | null,
): string[] {
  const sortie: string[] = [];
  for (const u of urls) {
    const chemin = u.slice(SITE.length);
    if (estUneRessource(u)) continue;
    const dependDeLaBase = PREFIXES_SITEMAP_BASE_DE_DONNEES.some((p) => chemin.startsWith(p));
    if (!dependDeLaBase && !sitemapUrls.has(u)) sortie.push(`${u} : absente du sitemap`);
    if (isNoindexStubRoute(chemin)) sortie.push(`${u} : noindex (en-tête, route pSEO)`);
    const page = lirePage(u);
    if (page && !(chemin in NOINDEX_CONDITIONNEL) && sourceDeclareNoindex(page))
      sortie.push(`${u} : la page se déclare noindex`);
  }
  return sortie;
}

const lirePageReelle = (u: string): string | null => {
  const f = pageDeUrl(u);
  return f ? readFileSync(f, "utf8") : null;
};

let sitemapUrls: Set<string>;

beforeAll(async () => {
  sitemapUrls = new Set();
  for (const { id } of await generateSitemaps()) {
    for (const e of await sitemap({ id: Promise.resolve(id) })) sitemapUrls.add(normaliser(e.url));
  }
  // Plans dédiés (routes XML lisibles sans base) : recrutement, cas concrets, fiches de l'équipe.
  for (const reponse of [
    await getSitemapRecrutement(),
    await getSitemapCasConcrets(),
    await getSitemapEquipe(),
  ]) {
    const xml = await reponse.text();
    for (const m of xml.matchAll(/<loc>([^<]+)<\/loc>/g)) sitemapUrls.add(normaliser(m[1] ?? ""));
  }
}, 120_000);

describe("le contrôle échoue d'abord sur des cas faux connus", () => {
  const vide = new Set<string>();

  it("une URL absente du sitemap est refusée", () => {
    const v = violations([`${SITE}/fr/page-fantome`], vide, () => null);
    expect(v.join(" ")).toMatch(/absente du sitemap/);
  });

  it("une URL de page service × ville (noindex par en-tête) est refusée", () => {
    const u = `${SITE}/fr/audit/par-ville/lyon`;
    expect(violations([u], new Set([u]), () => null).join(" ")).toMatch(/noindex \(en-tête/);
  });

  it("une page qui se déclare noindex est refusée, même présente au sitemap", () => {
    const u = `${SITE}/fr/merci`;
    const v = violations(
      [u],
      new Set([u]),
      () => "export const metadata = { robots: { index: false, follow: false } };",
    );
    expect(v.join(" ")).toMatch(/se déclare noindex/);
  });

  it("une URL en base de données n'est pas jugée absente (préfixe déclaré)", () => {
    expect(violations([`${SITE}/fr/blog/un-article`], vide, () => null)).toEqual([]);
  });

  it("un commentaire qui cite noindex ne déclenche pas de faux positif", () => {
    expect(sourceDeclareNoindex("// pas de noindex ici\nexport const metadata = {};")).toBe(false);
  });
});

describe("les exceptions de noindex conditionnel ne pourrissent pas", () => {
  it.each(Object.keys(NOINDEX_CONDITIONNEL))(
    "%s porte toujours son noindex conditionnel",
    (chemin) => {
      const page = lirePageReelle(`${SITE}${chemin}`);
      expect(page, `page introuvable pour ${chemin}`).not.toBeNull();
      expect(sourceDeclareNoindex(page ?? "")).toBe(true);
    },
  );

  it("une page d'exception qui n'a plus de noindex serait signalée", () => {
    expect(sourceDeclareNoindex("export const metadata = { robots: { index: true } };")).toBe(
      false,
    );
  });

  it("un flux .xml n'est pas jugé comme une page", () => {
    expect(violations([`${SITE}/fr/actualites/feed.xml`], new Set(), () => null)).toEqual([]);
  });
});

describe("le sitemap construit sans base est exploitable", () => {
  it("il contient les pages stratégiques", () => {
    expect(sitemapUrls.size).toBeGreaterThan(100);
    for (const p of ["/fr", "/fr/audit", "/fr/contact"]) {
      expect(sitemapUrls.has(`${SITE}${p}`), `${p} absent du sitemap`).toBe(true);
    }
  });
});

describe.each([
  ["llms.txt", getLlms],
  ["llms-full.txt", getLlmsFull],
] as const)("%s : chaque URL française est au sitemap et sans noindex", (_nom, lire) => {
  it("cohérence", async () => {
    const urls = urlsFrancaises(await (await lire()).text());
    expect(urls.length).toBeGreaterThan(10);
    expect(violations(urls, sitemapUrls, lirePageReelle)).toEqual([]);
  });
});
