/**
 * Tests — `/api/markdown/[type]/[slug]` (audit GEO/AEO 2026-08-15, LOT 4).
 *
 * Findings couverts : GEO-038 (`glossaire` et `centre-aide` annoncés en
 * `<link rel="alternate" type="text/markdown">` et répondant 404) et GEO-039
 * (`cas-concrets` répondant 200 avec un corps VIDE — pire qu'un 404, un moteur
 * de réponse en conclut que la page n'a rien à dire).
 *
 * La garde ci-dessous ferme la CLASSE entière, pas les trois cas :
 * elle relit les pages publiques, en extrait les types réellement annoncés aux
 * crawlers, puis vérifie que chacun est servi. Déclarer demain un
 * `<link rel="alternate">` vers un type non enregistré fera rougir ce fichier.
 *
 * Les trois types adossés à la base (blog / actualites / guides) ne peuvent pas
 * rendre un corps sans DB : pour eux la garde vérifie l'enregistrement du type
 * (la route ne répond pas « Unknown content type »), et le contenu est couvert
 * par la route elle-même en production. Les quatre types adossés à un SSOT
 * fichier sont, eux, vérifiés de bout en bout : 200 + corps substantiel.
 */

import { describe, it, expect, vi, beforeAll } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

vi.mock("@/lib/seo", () => ({
  SITE_URL: "https://axion-ia.com",
  SITE_EDITORIAL_DATE: "2026-06-08T00:00:00.000Z",
}));

// Aucune DB en test : le mock rend `null` / `[]` pour toutes les lectures, ce
// qui suffit — les types vérifiés de bout en bout lisent des SSOT fichiers.
const faqFindFirstMock = vi.hoisted(() => vi.fn(async () => null));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    articleTranslation: { findFirst: async () => null },
    caseStudyTranslation: { findFirst: async () => null },
    helpArticleTranslation: { findFirst: async () => null },
    fAQ: { findFirst: faqFindFirstMock, findMany: async () => [] },
    knowledgeEntry: { findMany: async () => [] },
  },
}));

// V2-18 : base de connaissances — le lecteur public est simulé (aucune base).
const fetchPublicKbBySlugMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/knowledge/public-fetch", () => ({
  fetchPublicKbBySlug: fetchPublicKbBySlugMock,
}));
const ficheKbPublique = (slug: string) =>
  slug === "fiche-kb-test"
    ? {
        slug,
        title: "Fiche de test",
        excerpt: "Résumé de la fiche.",
        body: "<h2>Section</h2><p>Un paragraphe de la base de connaissances. Audit : {{price:audit-cible-solo}}. Journée IA : {{price:journee-ia}}.</p>",
        type: "guide",
        publishedAt: new Date("2026-10-01T00:00:00Z"),
        updatedAt: new Date("2026-10-02T00:00:00Z"),
        readingTime: 2,
        wordCount: 100,
        metaTitle: null,
        metaDescription: null,
      }
    : null;
fetchPublicKbBySlugMock.mockImplementation(async (slug: string) => ficheKbPublique(slug));

import { GET } from "./route";
import { listGlossaryTermSlugs } from "@/content/glossary-extension";
import { getAllSlugs as getAllCaseSlugs } from "@/content/case-studies";
import { FAQ_GLOBAL, HELP_ARTICLES } from "@/content/transversal";

/** Appelle la route comme le ferait Next, avec ses `params` asynchrones. */
async function fetchMarkdown(type: string, slug: string): Promise<Response> {
  const url = `https://axion-ia.com/api/markdown/${type}/${slug}`;
  return GET(new Request(url) as never, { params: Promise.resolve({ type, slug }) });
}

/**
 * Relit les pages publiques et retourne les types annoncés aux crawlers via
 * `<link rel="alternate" type="text/markdown" href="/api/markdown/<type>/…">`.
 * C'est la source de vérité de la promesse faite aux moteurs : ce qui est
 * annoncé ici DOIT être servi par la route.
 */
function typesAnnoncesParLesPages(): string[] {
  const racine = path.resolve(process.cwd(), "src/app/[locale]");
  const entrees = readdirSync(racine, { recursive: true, encoding: "utf8" });
  const types = new Set<string>();
  for (const rel of entrees) {
    if (!rel.endsWith(".tsx")) continue;
    const source = readFileSync(path.join(racine, rel), "utf8");
    // On ne retient que les déclarations `rel="alternate"` markdown, pas les
    // simples mentions d'URL en prose ou en commentaire.
    for (const bloc of source.matchAll(/<link[^>]*rel="alternate"[^>]*>/g)) {
      if (!bloc[0].includes('type="text/markdown"')) continue;
      const href = bloc[0].match(/\/api\/markdown\/([a-z0-9-]+)\//);
      const type = href?.[1];
      if (type) types.add(type);
    }
  }
  return [...types].sort();
}

/**
 * Types dont le contenu vient d'un SSOT fichier → vérifiables sans DB.
 *
 * Le `?? ""` n'est pas un adoucissement : un SSOT vide rend un slug vide, et
 * l'assertion `toBeTruthy()` du test rougit alors en le disant. Sans lui, c'est
 * `noUncheckedIndexedAccess` qui refuserait le fichier au typecheck.
 */
const SLUGS_SANS_DB: Record<string, () => string> = {
  glossaire: () => listGlossaryTermSlugs()[0] ?? "",
  "cas-concrets": () => getAllCaseSlugs()[0] ?? "",
  "centre-aide": () => HELP_ARTICLES[0]?.slug ?? "",
  faq: () => FAQ_GLOBAL[0]?.id ?? "",
};

let annonces: string[] = [];
beforeAll(() => {
  annonces = typesAnnoncesParLesPages();
});

describe("/api/markdown — tout type annoncé aux crawlers est enregistré", () => {
  it("relit bien les pages publiques (garde anti-test-vide)", () => {
    // Un scan qui ne trouve rien rendrait tous les tests suivants verts sans
    // rien vérifier. C'est le mode d'échec n°1 de ce genre de garde.
    expect(annonces.length).toBeGreaterThanOrEqual(5);
    expect(annonces).toContain("glossaire");
    expect(annonces).toContain("centre-aide");
    expect(annonces).toContain("cas-concrets");
  });

  it("n'annonce aucun type que la route refuse (« Unknown content type »)", async () => {
    for (const type of annonces) {
      const res = await fetchMarkdown(type, "slug-inexistant-pour-le-test");
      const corps = await res.text();
      expect(corps, `le type « ${type} » est annoncé aux crawlers mais non enregistré`).not.toMatch(
        /Unknown content type/,
      );
    }
  });
});

describe("/api/markdown — les types adossés à un SSOT fichier servent un vrai corps", () => {
  // cas-concrets : éteints le 2026-11-08 (CAS_CONCRETS_AFFICHES = false) → 404, voir plus bas.
  for (const [type, slugDe] of Object.entries(SLUGS_SANS_DB).filter(
    ([t]) => t !== "cas-concrets",
  )) {
    it(`${type} : 200 avec un corps substantiel`, async () => {
      const slug = slugDe();
      expect(slug, `aucun slug de test pour ${type}`).toBeTruthy();
      const res = await fetchMarkdown(type, slug);
      expect(res.status, `/api/markdown/${type}/${slug} doit répondre 200`).toBe(200);
      const corps = await res.text();

      // GEO-039 : un 200 dont le corps se réduit au titre et au pied de page
      // est PIRE qu'un 404 — le moteur conclut que la fiche est vide.
      // On isole donc le contenu entre le titre et le séparateur de pied.
      const contenu = (corps.split("\n---\n")[0] ?? "").split("\n").slice(1).join("\n").trim();
      expect(contenu.length, `corps vide servi pour ${type}/${slug}`).toBeGreaterThan(80);
    });
  }

  it("ne sert JAMAIS de token de prix brut aux moteurs de réponse", async () => {
    for (const [type, slugDe] of Object.entries(SLUGS_SANS_DB)) {
      const res = await fetchMarkdown(type, slugDe());
      expect(await res.text(), `${type} sert un gabarit non résolu`).not.toContain("{{price:");
    }
  });
});

describe("/api/markdown — base de connaissances (V2-18)", () => {
  it("annonce le type « connaissances » dans la page de détail", () => {
    expect(annonces).toContain("connaissances");
  });

  it("sert du Markdown en 200 pour une fiche publique", async () => {
    const res = await fetchMarkdown("connaissances", "fiche-kb-test");
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toMatch(/^text\/markdown/);
    const corps = await res.text();
    expect(corps).toContain("# Fiche de test");
    expect(corps).toContain("## Section");
    expect(corps).toContain("Source: https://axion-ia.com/fr/connaissances/fiche-kb-test");
  });

  it("lit la fiche uniquement via fetchPublicKbBySlug (lecteur à triple filtre)", async () => {
    fetchPublicKbBySlugMock.mockClear();
    await fetchMarkdown("connaissances", "fiche-kb-test");
    expect(fetchPublicKbBySlugMock).toHaveBeenCalledTimes(1);
    expect(fetchPublicKbBySlugMock).toHaveBeenCalledWith("fiche-kb-test");
  });

  it("R7 : aucun montant dans le Markdown, sauf celui de la Journée IA", async () => {
    const corps = await (await fetchMarkdown("connaissances", "fiche-kb-test")).text();
    expect(corps).not.toContain("{{price:");
    expect(corps).toMatch(/sur devis/i);
    expect(corps).toMatch(/1\s?490/);
    // Aucun autre montant en euros que la Journée IA.
    const montants = [...corps.matchAll(/\d[\d\s  ]*\s?€/g)].map((m) => m[0].replace(/\D/g, ""));
    expect(montants.every((m) => m === "1490")).toBe(true);
  });

  it("répond 404 pour une fiche absente ou non publique", async () => {
    const res = await fetchMarkdown("connaissances", "brouillon-inconnu");
    expect(res.status).toBe(404);
  });
});

describe("/api/markdown — panne de base (KB)", () => {
  it("lecteur qui lève → 503 non caché avec Retry-After (jamais 404)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    fetchPublicKbBySlugMock.mockRejectedValueOnce(new Error("base injoignable"));
    const res = await fetchMarkdown("connaissances", "fiche-kb-test");
    expect(res.status).toBe(503);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(res.headers.get("Retry-After")).toBe("120");
  });
});

describe("/api/markdown — en-têtes anti-indexation (tous types)", () => {
  it("envoie Link canonical vers la page HTML et X-Robots-Tag noindex", async () => {
    const cas: Array<[string, string]> = [
      ["connaissances", "fiche-kb-test"],
      ["glossaire", listGlossaryTermSlugs()[0] ?? ""],
      ["faq", FAQ_GLOBAL[0]?.id ?? ""],
      ["centre-aide", HELP_ARTICLES[0]?.slug ?? ""],
    ];
    for (const [type, slug] of cas) {
      const res = await fetchMarkdown(type, slug);
      expect(res.status, `${type}/${slug}`).toBe(200);
      expect(res.headers.get("X-Robots-Tag")).toBe("noindex");
      expect(res.headers.get("Link")).toBe(
        `<https://axion-ia.com/fr/${type}/${slug}>; rel="canonical"`,
      );
    }
  });
});

describe("/api/markdown — cas-concrets éteints", () => {
  it("répond 404 : les cas inventés ne sont plus servis aux moteurs de réponse", async () => {
    const res = await fetchMarkdown("cas-concrets", getAllCaseSlugs()[0] ?? "");
    expect(res.status).toBe(404);
  });
});

describe("/api/markdown — les types inconnus restent en 404", () => {
  it("refuse un type non enregistré", async () => {
    const res = await fetchMarkdown("recettes-de-cuisine", "quiche");
    expect(res.status).toBe(404);
    expect(await res.text()).toMatch(/Unknown content type/);
  });
});

describe("/api/markdown — panne de base (FAQ, lecture de la date)", () => {
  it("fiche éditoriale présente mais lecture de la date en panne → 503 non caché, jamais une 200 à date inventée", async () => {
    const erreurs = vi.spyOn(console, "error").mockImplementation(() => {});
    faqFindFirstMock.mockRejectedValueOnce(new Error("base injoignable"));
    const readers = await import("@/lib/knowledge/readers");
    vi.spyOn(readers, "getFaqBySlug").mockResolvedValueOnce({
      slug: "faq-test",
      questionFr: "Question ?",
      answerFr: "Réponse.",
    } as never);
    const slug = "faq-test";
    const res = await fetchMarkdown("faq", slug);
    expect(res.status).toBe(503);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    // Même erreur typée que les autres lectures publiques (readers.getFaqBySlug).
    const { LectureBaseIndisponibleError } = await import("@/lib/knowledge/lecture-indisponible");
    expect(
      erreurs.mock.calls.some((c) => c.some((a) => a instanceof LectureBaseIndisponibleError)),
    ).toBe(true);
  });
});
