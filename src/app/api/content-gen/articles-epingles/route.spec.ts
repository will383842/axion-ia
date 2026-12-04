// @vitest-environment node
//
// `GET /api/content-gen/articles-epingles` — secret des guides, signature, nonce,
// expiration, rotation, débit, filtres de lien et forme exacte des épingles.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import crypto from "node:crypto";
import { readFileSync } from "node:fs";
import { NextRequest } from "next/server";
import type { ArticleSummary } from "@/lib/knowledge/readers";

const { etat } = vi.hoisted(() => ({
  etat: {
    lectures: 0,
    langues: [] as string[],
    liste: [] as ArticleSummary[],
    erreur: null as Error | null,
    clesDebit: [] as string[],
    limiteRefusee: false,
    derniereSignature: "",
    dernierNonce: "",
  },
}));

vi.mock("@/lib/knowledge/readers", () => ({
  listPublishedArticles: async (locale: string) => {
    etat.lectures++;
    etat.langues.push(locale);
    if (etat.erreur !== null) throw etat.erreur;
    return etat.liste;
  },
}));

vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: async (cle: string) => {
    etat.clesDebit.push(cle);
    return { allowed: !etat.limiteRefusee };
  },
}));

import * as moduleRoute from "./route";
import { GET } from "./route";
import { signerRequete } from "@/server/videos/signature";
import { SITE_URL } from "@/lib/site-url";

const SECRET = "g".repeat(40);
const SECRET_PRECEDENT = "p".repeat(40);
const SECRET_VIDEOS = "v".repeat(40);
const CHEMIN = "/api/content-gen/articles-epingles";
const T0 = 1_800_000_000;

function article(over: {
  slug: string;
  id?: string;
  title?: string;
  excerpt?: string | null;
  publishedAt?: Date | null;
  readingTime?: number | null;
  author?: { slug: string; name: string } | null;
  category?: { slug: string; name: string } | null;
  indexationTier?: ArticleSummary["indexationTier"];
  featuredImage?: string | null;
  featuredImageAlt?: string | null;
}): ArticleSummary {
  return {
    id: over.id ?? `id-${over.slug}`,
    slug: over.slug,
    title: over.title ?? "Article de test",
    excerpt: over.excerpt === undefined ? "Extrait" : over.excerpt,
    publishedAt:
      over.publishedAt === undefined ? new Date("2026-01-02T03:04:05.000Z") : over.publishedAt,
    readingTime: over.readingTime === undefined ? 4 : over.readingTime,
    author: over.author === undefined ? null : over.author,
    category: over.category === undefined ? null : over.category,
    indexationTier: over.indexationTier ?? "tier_1_indexable",
    featuredImage: over.featuredImage === undefined ? null : over.featuredImage,
    featuredImageAlt: over.featuredImageAlt === undefined ? null : over.featuredImageAlt,
  };
}

function espionnerConsole() {
  return {
    log: vi.spyOn(console, "log").mockImplementation(() => undefined),
    info: vi.spyOn(console, "info").mockImplementation(() => undefined),
    warn: vi.spyOn(console, "warn").mockImplementation(() => undefined),
    error: vi.spyOn(console, "error").mockImplementation(() => undefined),
    debug: vi.spyOn(console, "debug").mockImplementation(() => undefined),
  };
}

const espions = espionnerConsole();

function sortiesJournal(): string {
  return Object.values(espions)
    .flatMap((espion) => espion.mock.calls.flat().map((argument) => String(argument)))
    .join("\n");
}

function appel(
  opt: {
    secret?: string;
    decalage?: number;
    cheminSigne?: string;
    sansEntetes?: boolean;
    recherche?: string;
  } = {},
): Promise<Response> {
  const horodatage = String(T0 + (opt.decalage ?? 0));
  const nonce = crypto.randomBytes(16).toString("hex");
  const signature = signerRequete({
    secret: opt.secret ?? SECRET,
    horodatage,
    nonce,
    methode: "GET",
    chemin: opt.cheminSigne ?? CHEMIN,
    corps: "",
  });
  etat.derniereSignature = signature;
  etat.dernierNonce = nonce;
  const entetes: Record<string, string> = opt.sansEntetes
    ? {}
    : {
        "x-axion-horodatage": horodatage,
        "x-axion-nonce": nonce,
        "x-axion-signature": signature,
      };
  return GET(
    new NextRequest(`http://localhost${CHEMIN}${opt.recherche ?? ""}`, {
      method: "GET",
      headers: entetes,
    }),
  );
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T0 * 1000);
  etat.lectures = 0;
  etat.langues.length = 0;
  etat.liste = [];
  etat.erreur = null;
  etat.clesDebit.length = 0;
  etat.limiteRefusee = false;
  etat.derniereSignature = "";
  etat.dernierNonce = "";
  for (const espion of Object.values(espions)) espion.mockClear();
  process.env.GUIDES_RESEAU_HMAC_SECRET = SECRET;
  delete process.env.GUIDES_RESEAU_HMAC_SECRET_PRECEDENT;
  delete process.env.VIDEOS_STUDIO_HMAC_SECRET;
  process.env.DATABASE_URL = "postgresql://u:p@db.example.test:5432/x";
});

afterEach(() => {
  vi.useRealTimers();
});

describe("a · configuration", () => {
  it("secret absent → 503 reception_non_configuree, aucune lecture", async () => {
    delete process.env.GUIDES_RESEAU_HMAC_SECRET;
    const r = await appel();
    expect(r.status).toBe(503);
    expect((await r.json()).erreur).toBe("reception_non_configuree");
    expect(etat.lectures).toBe(0);
  });

  it("secret de 31 caractères → 503, aucune lecture", async () => {
    process.env.GUIDES_RESEAU_HMAC_SECRET = "g".repeat(31);
    const r = await appel({ secret: "g".repeat(31) });
    expect(r.status).toBe(503);
    expect((await r.json()).erreur).toBe("reception_non_configuree");
    expect(etat.lectures).toBe(0);
  });
});

describe("b · base factice", () => {
  it("DATABASE_URL en stub.invalid → 503 base_indisponible, aucune lecture", async () => {
    process.env.DATABASE_URL = "postgresql://u:p@stub.invalid:5432/x";
    const r = await appel();
    expect(r.status).toBe(503);
    expect((await r.json()).erreur).toBe("base_indisponible");
    expect(etat.lectures).toBe(0);
  });
});

describe("c · signature", () => {
  it("sans en-têtes → 400", async () => {
    const r = await appel({ sansEntetes: true });
    expect(r.status).toBe(400);
    expect(etat.lectures).toBe(0);
  });

  it("signé avec un autre secret → 401", async () => {
    const r = await appel({ secret: "z".repeat(40) });
    expect(r.status).toBe(401);
    expect(etat.lectures).toBe(0);
  });

  it("signé avec le secret des vidéos (guides toujours posé) → 401", async () => {
    process.env.VIDEOS_STUDIO_HMAC_SECRET = SECRET_VIDEOS;
    const r = await appel({ secret: SECRET_VIDEOS });
    expect(r.status).toBe(401);
    expect(etat.lectures).toBe(0);
  });

  it("signé pour un autre chemin → 401", async () => {
    const r = await appel({ cheminSigne: "/api/interne/reglages-publics" });
    expect(r.status).toBe(401);
    expect(etat.lectures).toBe(0);
  });
});

describe("d · expiration", () => {
  it("horodatage à -301 s → 401", async () => {
    expect((await appel({ decalage: -301 })).status).toBe(401);
    expect(etat.lectures).toBe(0);
  });

  it("horodatage à +301 s → 401", async () => {
    expect((await appel({ decalage: 301 })).status).toBe(401);
    expect(etat.lectures).toBe(0);
  });

  it("horodatage à -299 s → 200", async () => {
    expect((await appel({ decalage: -299 })).status).toBe(200);
    expect(etat.lectures).toBe(1);
  });
});

describe("e · rotation", () => {
  it("signé avec le secret précédent (40 caractères) → 200", async () => {
    process.env.GUIDES_RESEAU_HMAC_SECRET_PRECEDENT = SECRET_PRECEDENT;
    const r = await appel({ secret: SECRET_PRECEDENT });
    expect(r.status).toBe(200);
    expect(etat.lectures).toBe(1);
  });
});

describe("f · débit", () => {
  it("refusé → 429 trop_de_requetes, aucune lecture, seau propre", async () => {
    etat.limiteRefusee = true;
    const r = await appel();
    expect(r.status).toBe(429);
    expect((await r.json()).erreur).toBe("trop_de_requetes");
    expect(etat.lectures).toBe(0);
    expect(etat.clesDebit[0]).toMatch(/^internal:articles-epingles:/);
  });
});

describe("g · réponse", () => {
  it("une lecture en fr, filtres de lien, ordre et forme exacte", async () => {
    etat.liste = [
      article({
        slug: "article-a",
        title: "  Article   A  ",
        excerpt: "  Résumé   A  ",
        category: { slug: "theme-a", name: "Thème A" },
      }),
      article({ slug: "article-tier2", indexationTier: "tier_2_noindex_follow" }),
      article({ slug: "glossaire/x" }),
      article({ slug: "guide-x" }),
      article({ slug: "article-sans-titre", title: "(sans titre)" }),
      article({ slug: "article-vide", title: "     " }),
      article({ slug: "article-b", title: "Article B", excerpt: null, publishedAt: null }),
    ];

    const r = await appel();
    expect(r.status).toBe(200);
    expect(etat.lectures).toBe(1);
    expect(etat.langues).toEqual(["fr"]);
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(r.headers.get("x-robots-tag")).toContain("noindex");

    const j = (await r.json()) as {
      schemaVersion: number;
      articles: Array<Record<string, unknown>>;
    };
    expect(j.schemaVersion).toBe(1);
    expect(j.articles.map((a) => a.slug)).toEqual(["article-a", "article-b"]);

    const base = SITE_URL.replace(/\/+$/, "");
    expect(j.articles[0]).toMatchObject({
      titre: "Article A",
      extrait: "Résumé A",
      theme: { slug: "theme-a", nom: "Thème A" },
      url: `${base}/fr/blog/article-a`,
      publieLe: "2026-01-02T03:04:05.000Z",
    });
    expect(j.articles[1]).toMatchObject({
      extrait: "",
      theme: null,
      url: `${base}/fr/blog/article-b`,
      publieLe: null,
    });

    for (const a of j.articles) {
      expect(Object.keys(a).sort()).toEqual(
        ["extrait", "publieLe", "slug", "theme", "titre", "url"].sort(),
      );
    }
  });
});

describe("h · plafond", () => {
  it("600 articles valides → 500 rendus, les 500 premiers dans l'ordre", async () => {
    etat.liste = Array.from({ length: 600 }, (_, i) => article({ slug: `article-${i}` }));
    const r = await appel();
    expect(r.status).toBe(200);
    const j = (await r.json()) as { articles: Array<{ slug: string }> };
    expect(j.articles).toHaveLength(500);
    expect(j.articles.map((a) => a.slug)).toEqual(
      Array.from({ length: 500 }, (_, i) => `article-${i}`),
    );
  });
});

describe("i · chaîne de requête", () => {
  it("un paramètre ajouté à l'adresse ne change pas les articles", async () => {
    etat.liste = [article({ slug: "article-a" })];
    const sans = (await (await appel()).json()) as { articles: unknown };
    const avec = (await (await appel({ recherche: "?limite=1&slug=x" })).json()) as {
      articles: unknown;
    };
    expect(avec.articles).toEqual(sans.articles);
  });
});

describe("j · lecture impossible", () => {
  it("503 lecture_impossible, sans fuite dans le corps ni dans les journaux", async () => {
    etat.erreur = new Error(`boom ${SECRET}`);
    const r = await appel();
    expect(r.status).toBe(503);
    const texte = await r.text();
    expect((JSON.parse(texte) as { erreur: string }).erreur).toBe("lecture_impossible");

    const tout = `${texte}\n${sortiesJournal()}`;
    for (const interdit of ["boom", SECRET, etat.derniereSignature, etat.dernierNonce]) {
      expect(tout).not.toContain(interdit);
    }
  });
});

describe("k · exports de la route", () => {
  it("exactement GET, dynamic et runtime", () => {
    expect(Object.keys(moduleRoute).sort()).toEqual(["GET", "dynamic", "runtime"]);
  });
});

describe("l · garde texte", () => {
  it("aucun calcul de HMAC ni secret des vidéos dans les deux sources", () => {
    const route = readFileSync(new URL("./route.ts", import.meta.url), "utf8");
    const articles = readFileSync(
      new URL("../../../../server/content-gen/epingles/articles-du-site.ts", import.meta.url),
      "utf8",
    );

    for (const source of [route, articles]) {
      expect(source).not.toContain("createHmac");
      expect(source).not.toContain("timingSafeEqual");
      expect(source).not.toContain("VIDEOS_STUDIO_HMAC_SECRET");
    }
    expect(articles).not.toContain("process.env");
    expect(articles).not.toContain("@/lib/prisma");
  });
});
