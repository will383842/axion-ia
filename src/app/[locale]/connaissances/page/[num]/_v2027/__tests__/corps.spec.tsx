/**
 * Page N de la base de connaissances v2027 (« le tiroir à fiches ») : un seul H1 qui porte le numéro, les 48 fiches
 * toutes liées, positions absolues dans l'ItemList, chaîne précédent / suivant, 404 hors bornes (sauf au build stub),
 * titre et description propres à chaque numéro.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

const TYPES = ["guide", "comparison", "glossary_term", "implementation_playbook"];
const TOTAL = 130;
const fiches = Array.from({ length: TOTAL }, (_, i) => ({
  slug: `fiche-${i + 1}`,
  title: `Fiche ${i + 1}`,
  excerpt: "Résumé de la fiche.",
  type: TYPES[i % TYPES.length] as string,
  publishedAt: new Date("2026-12-20T08:00:00Z"),
  readingTime: 3,
}));

vi.mock("@/lib/knowledge/public-fetch", () => ({
  countPublicKbEntries: vi.fn(async () => TOTAL),
  fetchPublicKbList: vi.fn(async ({ take, skip }: { take: number; skip: number }) =>
    fiches.slice(skip, skip + take),
  ),
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, ...p }: { children: React.ReactNode }) => <a {...p}>{children}</a>,
}));
vi.mock("@/components/pages-2027/socle/CadrePage2027", () => ({
  CadrePage2027: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/components/pages-2027/socle/FeuillePages2027", () => ({
  FeuillePage2027: () => null,
  FeuillePages2027: () => null,
}));

import { CorpsConnaissancesPage2027 } from "../Corps";
import { descriptionMetaKbPage2027, onglet2027, titreMetaKbPage2027 } from "../contenu-2027";

const rendre = async (page: number) =>
  renderToStaticMarkup(await CorpsConnaissancesPage2027({ page }));

afterEach(() => vi.unstubAllEnvs());

describe("connaissances v2027, page N", () => {
  it("rubriques : chaque pastille est une ancre vers un groupe de la page ; les comptes font le total", async () => {
    const html = await rendre(2);
    const nav = html.match(/<nav class="kv-rub"[\s\S]*?<\/nav>/)?.[0] ?? "";
    const ancres = [...nav.matchAll(/href="#(famille-[a-z-]+)"/g)].map((m) => m[1]);
    expect(ancres.length).toBeGreaterThanOrEqual(2);
    for (const a of ancres) expect(html).toContain(`<section id="${a}"`);
    const total = [...nav.matchAll(/<b>(\d+)</g)].reduce((n, m) => n + Number(m[1]), 0);
    expect(total).toBe(48);
    // Groupes repliables au doigt, ouverts d'emblée : tout le contenu est visible et dans le HTML.
    expect(html.match(/<details open="">/g)?.length).toBe(ancres.length);
  });

  it("un seul H1 qui porte le numéro ; réponse courte de 30 à 45 mots", async () => {
    const html = await rendre(2);
    const h1 = html.match(/<h1[\s\S]*?<\/h1>/g) ?? [];
    expect(h1).toHaveLength(1);
    expect(h1[0]?.replace(/<[^>]+>/g, "").replace(/\u00a0/g, " ")).toBe(
      "Base de connaissances IA : les fiches, page 2",
    );
    expect(h1[0]).toContain('id="hero-heading"');
    const bref = html.match(/data-en-bref="true">([^<]+)</)?.[1] ?? "";
    expect(bref).toContain("les fiches 49 à 96 sur 130");
    const mots = bref.trim().split(/\s+/).length;
    expect(mots).toBeGreaterThanOrEqual(30);
    expect(mots).toBeLessThanOrEqual(45);
  });

  it("les 48 fiches de la page sont liées, une fois chacune ; positions absolues dans l'ItemList", async () => {
    const html = await rendre(2);
    for (let i = 49; i <= 96; i++) {
      expect(html.match(new RegExp(`href="/fr/connaissances/fiche-${i}"`, "g"))).toHaveLength(1);
    }
    expect(html).not.toContain('href="/fr/connaissances/fiche-48"');
    expect(html).not.toContain('href="/fr/connaissances/fiche-97"');
    expect(html).toContain('"position":49');
    expect(html).toContain('"position":96');
  });

  it("ItemList et hasPart suivent l'ordre AFFICHÉ (groupes par famille) ; le numéro de chaque carte aussi", async () => {
    const html = await rendre(2);
    const visible = html.replace(/<script[\s\S]*?<\/script>/g, "");
    const liens = [...visible.matchAll(/href="\/fr\/connaissances\/(fiche-\d+)"/g)].map(
      (m) => m[1],
    );
    expect(liens).toHaveLength(48);
    // Le regroupement change l'ordre : ce n'est plus celui de la base.
    expect(liens).not.toEqual(Array.from({ length: 48 }, (_, i) => `fiche-${49 + i}`));
    const noeuds = [...html.matchAll(/<script[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/g)].flatMap(
      (m) => {
        const d = JSON.parse(m[1] ?? "{}") as { "@graph"?: Array<Record<string, unknown>> };
        return d["@graph"] ?? [d as Record<string, unknown>];
      },
    );
    const liste = noeuds.find((n) => n["@type"] === "ItemList") as {
      itemListElement: Array<{ position: number; url: string; name: string }>;
    };
    expect(liste.itemListElement.map((e) => e.url.split("/").pop())).toEqual(liens);
    expect(liste.itemListElement.map((e) => e.position)).toEqual(
      Array.from({ length: 48 }, (_, i) => 49 + i),
    );
    const collection = noeuds.find((n) => n["@type"] === "CollectionPage") as {
      hasPart: Array<{ url: string }>;
    };
    expect(collection.hasPart.map((a) => a.url.split("/").pop())).toEqual(liens.slice(0, 12));
    // Numéros des cartes : croissants, de 49 à 96, comme les positions.
    const rangs = [
      ...visible.matchAll(/<span class="kp-rang" aria-hidden="true">(\d+)<\/span>/g),
    ].map((m) => Number(m[1]));
    expect(rangs).toEqual(Array.from({ length: 48 }, (_, i) => 49 + i));
  });

  it("nom d'une fiche importée dans l'ItemList : le H1 de sa page, 110 caractères au plus, sans « … » quand la phrase tient", async () => {
    const f = fiches[48]!;
    const avant = { title: f.title, excerpt: f.excerpt };
    const fait =
      "L'AI Act définit quatre niveaux de risque pour les systèmes : risque inacceptable (interdit), haut risque (obligations strictes), risque limité (obligations de transparence) et risque minimal.";
    f.title = fait.slice(0, 120) + "…";
    f.excerpt = fait;
    try {
      const html = await rendre(2);
      const ld = [...html.matchAll(/<script[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/g)]
        .map((m) => m[1])
        .join("");
      const nom = "L'AI Act définit quatre niveaux de risque pour les systèmes";
      expect(ld).toContain(`"name":${JSON.stringify(nom)}`);
      expect(ld).toContain(`"headline":${JSON.stringify(nom)}`);
      expect(ld).not.toContain("risque inacceptable");
    } finally {
      Object.assign(f, avant);
    }
  });

  it("la fiche vedette porte sa classe, séparée de la teinte", async () => {
    const html = await rendre(2);
    expect(html).toMatch(/class="kp-fiche kp-t--\w+ kp-fiche--vedette"/);
  });

  it("chaîne précédent / suivant : page 2 renvoie au hub, la dernière page n'a pas de suivant", async () => {
    const deux = await rendre(2);
    expect(deux).toContain('<link rel="prev" href="/fr/connaissances"/>');
    expect(deux).toContain('<link rel="next" href="/fr/connaissances/page/3"/>');
    const nav = deux.match(/<nav class="kp-pages"[\s\S]*?<\/nav>/)?.[0] ?? "";
    expect(nav).toContain('href="/fr/connaissances"');
    expect(nav).not.toContain('href="/fr/connaissances/page/1"');
    expect(nav).toContain('aria-current="page"');
    const trois = await rendre(3);
    expect(trois).toContain('<link rel="prev" href="/fr/connaissances/page/2"/>');
    expect(trois).not.toContain('<link rel="next"');
    expect(trois).toContain("Fin de la base");
  });

  it("hors bornes : 404 franc ; au build stub : coquille rendue (l'ISR repeuple)", async () => {
    await expect(rendre(4)).rejects.toThrow("NEXT_NOT_FOUND");
    vi.stubEnv("DATABASE_URL", "postgresql://stub:stub@stub.invalid:5432/stub");
    const vide = await rendre(4);
    expect(vide).toContain("Aucune fiche sur cette page");
    // Ni dans le texte visible ni dans le JSON-LD : aucune fourchette sans fiche.
    expect(vide).not.toMatch(/fiches \d+ à \d+/);
    expect(vide).toContain("Page 4 de la base de connaissances d’Axion-IA.com. Chaque fiche");
  });

  it("titre et description portent le numéro et tiennent dans les bornes ; aucun mot interdit", () => {
    for (const p of [2, 11]) {
      expect(titreMetaKbPage2027(p)).toContain(`page ${p}`);
      expect(`${titreMetaKbPage2027(p)} · Axion-IA.com`.length).toBeLessThanOrEqual(60);
      const d = descriptionMetaKbPage2027(p);
      expect(d).toContain(`Page ${p}`);
      expect(d.length).toBeGreaterThanOrEqual(120);
      expect(d.length).toBeLessThanOrEqual(155);
      expect(d).not.toMatch(/grand groupe|ETI/i);
    }
  });

  it("onglet : famille des fiches importées, type des autres, « Repère » à défaut", () => {
    expect(onglet2027("industry_use_case", "kb-fact-ai-act-001-fr").nom).toBe("Règlement");
    expect(onglet2027("industry_use_case", "kb-fact-roi-ia-001-fr").nom).toBe("Chiffre");
    expect(onglet2027("industry_use_case", "kb-fact-web-001-fr").nom).toBe("Site web");
    expect(onglet2027("industry_use_case", "kb-fact-inconnue-001-fr").nom).toBe("Repère");
    expect(onglet2027("industry_use_case", "autre").nom).toBe("Exemple");
    expect(onglet2027("type_inconnu", "autre").nom).toBe("Repère");
  });

  it("titre coupé en base : carte, tiroir et ItemList sans mot coupé", async () => {
    const f = fiches[48]!;
    const avant = f.title;
    f.title =
      "Un audit IA comprend cinq dimensions : conformité au règlement, sécurité des accès, qualité des modèles et gouvernance des don…";
    try {
      const html = await rendre(2);
      const visible = html.replace(/<script[\s\S]*?<\/script>/g, "");
      expect(visible).not.toContain("gouvernance des don");
      expect(visible.match(/>Un audit IA comprend cinq dimensions…</g)).toHaveLength(2);
      // JSON-LD compris : le nom d'un ListItem est le titre affichable.
      expect(html).not.toContain("gouvernance des don");
      expect(html).toContain('"name":"Un audit IA comprend cinq dimensions…"');
    } finally {
      f.title = avant;
    }
  });
});
