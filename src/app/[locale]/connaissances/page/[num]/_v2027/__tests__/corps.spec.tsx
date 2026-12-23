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

  it("fiches groupées par famille : chaque rubrique est une ancre vers un groupe de la page, comptes justes", async () => {
    const html = await rendre(2);
    const sansStyle = html.replace(/<style[\s\S]*?<\/style>/g, "");
    const ancres = [...sansStyle.matchAll(/class="kv-rubrique [^"]*" href="#([^"]+)"/g)].map(
      (m) => m[1] ?? "",
    );
    // Types de la page : guide, comparison et implementation_playbook (« Méthode »), glossary_term (« Repère »).
    expect(ancres).toEqual(["famille-methode", "famille-repere"]);
    for (const a of ancres) expect(sansStyle).toContain(`<section id="${a}"`);
    const tuiles = (id: string) =>
      (sansStyle.split(`<section id="${id}"`)[1]?.split("</section>")[0] ?? "").match(
        /<article class="kv-tuile /g,
      )?.length;
    expect(tuiles("famille-methode")).toBe(36);
    expect(tuiles("famille-repere")).toBe(12);
    expect(sansStyle).toContain("36<span");
    // Tuile : teinte de la famille, pictogramme décoratif, titre lié.
    expect(sansStyle).toMatch(/<article class="kv-tuile kv-t--framboise">/);
    expect(sansStyle).toMatch(/<svg class="kv-picto"[^>]*aria-hidden="true"/);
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
    expect(onglet2027("industry_use_case", "kb-fact-web-001-fr").nom).toBe("Repère");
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
      // JSON-LD compris : le nom d'une fiche n'est jamais un titre coupé au milieu d'un mot.
      expect(html).not.toContain("gouvernance des don");
      expect(html).toContain('"name":"Un audit IA comprend cinq dimensions…"');
    } finally {
      f.title = avant;
    }
  });
});
