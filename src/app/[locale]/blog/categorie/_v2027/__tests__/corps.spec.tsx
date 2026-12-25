/**
 * Vue d'ensemble des rubriques du blog v2027 (« l'éventail ») : un seul H1, les cinq rubriques liées, la réponse
 * courte de 30 à 45 mots, les titres et descriptions dans les bornes, aucun mot interdit.
 */
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@/server/content-gen/blog/category-loader", () => ({
  getBlogCategoryCounts: vi.fn(async () => ({ "blog-audits-ia": 12, "blog-formations-ia": 1 })),
  getBlogLatestArticleDate: vi.fn(async () => "2026-12-20T08:00:00.000Z"),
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

import { RUBRIQUES_BLOG_2027 } from "@/content/contenu-2027/blog";
import { CorpsCategories2027 } from "../Corps";
import {
  BREF_RUBRIQUES_2027,
  DESCRIPTION_META_RUBRIQUES,
  FAQ_RUBRIQUES,
  QUESTIONS_RUBRIQUES,
  TITRE_META_RUBRIQUES,
} from "../contenu-2027";

describe("blog v2027, vue d'ensemble des rubriques", () => {
  it("un seul H1 ; chaque rubrique est liée, avec sa question et son nombre d'articles", async () => {
    const html = renderToStaticMarkup(await CorpsCategories2027());
    const h1 = html.match(/<h1[\s\S]*?<\/h1>/g) ?? [];
    expect(h1).toHaveLength(1);
    expect(h1[0]?.replace(/<[^>]+>/g, "")).toBe("Rubriques du blog : partez de votre question");
    const grille = html.match(/<ol class="br-grille"[\s\S]*?<\/ol>/)?.[0] ?? "";
    for (const r of RUBRIQUES_BLOG_2027) {
      expect(grille).toContain(`href="/fr/blog/categorie/${r.slug}"`);
      expect(grille).toContain(QUESTIONS_RUBRIQUES[r.slug]?.question);
      expect(grille).toContain(r.libelle);
    }
    expect(grille).toContain("12 articles");
    expect(grille).toContain("1 article ");
    expect(grille).toContain("Voir les articles");
    expect(html).toContain('<time dateTime="2026-12-20">20 décembre 2026</time>');
  });

  it("l'éventail du premier écran est un décor : hors de l'arbre d'accessibilité et du parcours clavier", async () => {
    const html = renderToStaticMarkup(await CorpsCategories2027());
    const eventail = html.match(/<ul class="br-eventail"[\s\S]*?<\/ul>/)?.[0] ?? "";
    expect(eventail).toContain('aria-hidden="true"');
    expect(eventail.match(/<a /g)).toHaveLength(5);
    expect(eventail.match(/tabindex="-1"/g)).toHaveLength(5);
  });

  it("réponse courte : 30 à 45 mots, citée dans le JSON-LD", async () => {
    const mots = BREF_RUBRIQUES_2027.split(/\s+/).length;
    expect(mots).toBeGreaterThanOrEqual(30);
    expect(mots).toBeLessThanOrEqual(45);
    const html = renderToStaticMarkup(await CorpsCategories2027());
    expect(html).toContain('id="axion-direct-answer"');
    expect(html).toContain('"@type":"ItemList"');
    // Un seul FAQPage, qui reprend les questions affichées.
    expect(html.match(/"@type":"FAQPage"/g)).toHaveLength(1);
    for (const x of FAQ_RUBRIQUES) expect(html).toContain(`"name":"${x.q}"`);
    expect(html).not.toContain("HowTo");
  });

  it("titre et description dans les bornes ; aucun mot interdit", () => {
    expect(`${TITRE_META_RUBRIQUES} · Axion-IA.com`.length).toBeLessThanOrEqual(60);
    expect(`${TITRE_META_RUBRIQUES} · Axion-IA.com`.length).toBeGreaterThanOrEqual(30);
    expect(DESCRIPTION_META_RUBRIQUES.length).toBeGreaterThanOrEqual(120);
    expect(DESCRIPTION_META_RUBRIQUES.length).toBeLessThanOrEqual(155);
    const tout = [
      BREF_RUBRIQUES_2027,
      DESCRIPTION_META_RUBRIQUES,
      ...FAQ_RUBRIQUES.flatMap((f) => [f.q, f.r]),
      ...Object.values(QUESTIONS_RUBRIQUES).flatMap((q) => [q.question, q.gain]),
    ].join(" ");
    expect(tout).not.toMatch(
      /ETI|grands? groupes?|garanti|offert|Qualiopi|certifi|abonnement|cas clients|Diagnostic IA/i,
    );
    expect(tout).not.toMatch(/Axion-IA(?!\.com)/);
  });
});
