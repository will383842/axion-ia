// @vitest-environment node

/**
 * Vérification en ligne du 04/12/2026 (VERIF-PROD-1), points qui viennent du CODE :
 *   1. `/fr/avis` (404 sans avis publié) ne figure pas dans pages.xml ;
 *   2. une adresse redirigée n'est pas annoncée ;
 *   3. la marque n'est jamais écrite deux fois dans un titre, quelle que soit son écriture
 *      (« Axion-IA » ou « Axion IA ») ;
 *   4. « cabinet » et « appel de cadrage » ne reviennent pas dans les titres et descriptions
 *      codés en dur des pages concernées.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ avis: false }));
vi.mock("@/server/reviews/presence", () => ({
  avisPublies: async () => h.avis,
  statsAvisPublies: async () => ({ count: h.avis ? 1 : 0, avg: 0 }),
}));

import sitemap from "@/app/sitemap";
import { buildProductMetadata, ensureArticleMetaTitle } from "@/lib/seo";

const RACINE = path.resolve(__dirname, "../../..");
const lire = (p: string) => readFileSync(path.join(RACINE, p), "utf8");

async function urlsPages(): Promise<string[]> {
  const entrees = await sitemap({ id: Promise.resolve("pages") });
  return entrees.map((e) => e.url);
}

beforeEach(() => {
  h.avis = false;
});

describe("pages.xml : jamais une adresse qui répond 404 ou une redirection", () => {
  it("sans avis publié, /fr/avis n'y est pas ; avec un avis publié, il revient seul", async () => {
    h.avis = false;
    expect((await urlsPages()).filter((u) => /\/fr\/avis$/.test(u))).toEqual([]);
    h.avis = true;
    expect((await urlsPages()).filter((u) => /\/fr\/avis$/.test(u))).toHaveLength(1);
  });

  it("les adresses redirigées relevées en ligne n'y sont pas", async () => {
    const urls = await urlsPages();
    expect(urls.filter((u) => /\/fr\/(audit\/tpe-1-jour|cas-concrets)$/.test(u))).toEqual([]);
  });
});

describe("la marque n'est jamais écrite deux fois dans un titre", () => {
  it.each([
    ["Axion-IA", "À propos : équipe · Axion-IA"],
    ["Axion IA", "À propos : équipe et méthode · Axion IA"],
    ["Axion IA", "Apporteur d'affaires IA · Axion IA"],
  ])("« %s » : le titre est servi tel quel, sans gabarit", async (_m, title) => {
    const meta = await buildProductMetadata({
      locale: "fr",
      path: "/a-propos",
      title,
      description: "Une description.",
    });
    expect(meta.title).toEqual({ absolute: title });
  });

  it("articles : un titre court « … · Axion IA » ne reçoit pas une seconde marque", async () => {
    const titre = "Apporteur d'affaires IA · Axion IA";
    expect(titre.length).toBeGreaterThanOrEqual(30);
    expect(titre.length).toBeLessThan(45);
    expect(ensureArticleMetaTitle(titre, titre)).toBe(titre);
    const meta = await buildProductMetadata({
      locale: "fr",
      path: "/blog/x",
      title: titre,
      description: "Une description.",
      ogType: "article",
    });
    expect(meta.title).toEqual({ absolute: titre });
  });

  it("un titre sans marque reçoit le gabarit du layout (une seule fois)", async () => {
    const meta = await buildProductMetadata({
      locale: "fr",
      path: "/x",
      title: "Un titre sans marque",
      description: "Une description.",
    });
    expect(meta.title).toBe("Un titre sans marque");
  });
});

describe("titres et descriptions codés en dur : ni « cabinet » ni « appel de cadrage »", () => {
  const FICHIERS = [
    "src/app/[locale]/layout.tsx",
    "src/app/[locale]/stack-ia/[tool]/page.tsx",
    "src/app/[locale]/demande-devis/page.tsx",
  ];

  it("le titre de la fiche outil Stack IA et les métadonnées racine", () => {
    const outil = lire("src/app/[locale]/stack-ia/[tool]/page.tsx");
    const titre = /const title = isFr\s*\?\s*`([^`]+)`\s*:\s*`([^`]+)`/.exec(outil);
    expect(titre, "titre de la fiche outil introuvable").not.toBeNull();
    expect(`${titre![1]} ${titre![2]}`).not.toMatch(/cabinet|consultancy/i);

    const racine = lire("src/app/[locale]/layout.tsx");
    const bloc = /title: \{[\s\S]*?template:/.exec(racine)?.[0] ?? "";
    const description = /description: isFr[\s\S]*?:\s*[`"][^`"]+[`"],/.exec(racine)?.[0] ?? "";
    expect(bloc).not.toBe("");
    expect(`${bloc} ${description}`).not.toMatch(/cabinet|consultancy/i);
  });

  it("la fonction generateMetadata de ces pages ne dit pas « appel de cadrage »", () => {
    for (const f of FICHIERS) {
      const src = lire(f);
      const debut = src.indexOf("generateMetadata");
      if (debut < 0) continue;
      const bloc = src.slice(debut, debut + 1500);
      expect(bloc, f).not.toMatch(/appel de cadrage/i);
    }
  });
});
