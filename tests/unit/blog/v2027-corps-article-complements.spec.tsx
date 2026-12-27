/**
 * C17 — CorpsArticle2027 rend chaque complément déclaré (point clé, citation, ville,
 * infographies, questions associées) et le maillage commercial avant l'appel final.
 * Un complément absent ne laisse aucun bloc vide.
 */
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/image", () => ({
  default: (p: Record<string, unknown>) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={String(p.src)} alt={String(p.alt)} />
  ),
}));
vi.mock("next/link", () => ({
  default: (p: { href: string; children?: ReactNode }) => <a href={p.href}>{p.children}</a>,
}));
vi.mock("@/components/content-gen/ArticleSources", () => ({ ArticleSources: () => null }));
vi.mock("@/components/content-gen/ArticleTransparencyBlock", () => ({
  ArticleTransparencyBlock: () => null,
}));
vi.mock("@/components/pages-2027/socle/CadrePage2027", () => ({
  CadrePage2027: (p: { children?: ReactNode }) => <div>{p.children}</div>,
}));
vi.mock("@/components/pages-2027/socle/FilAriane", () => ({ FilAriane: () => null }));
vi.mock("@/components/pages-2027/socle/JsonLd", () => ({ JsonLd: () => null }));
vi.mock("@/components/pages-2027/socle/Section", () => ({ Section: () => null }));
vi.mock("@/components/pages-2027/socle/Titre", () => ({ Titre: () => <h1>t</h1> }));
vi.mock("../../../src/app/[locale]/blog/_v2027/commun", async (orig) => {
  const m = (await orig()) as Record<string, unknown>;
  return {
    ...m,
    Feuille2027: () => null,
    AppelFinal2027: () => <section data-test="appel-final" />,
  };
});

import {
  CorpsArticle2027,
  type PropsArticle2027,
} from "../../../src/app/[locale]/blog/_v2027/CorpsArticle";
import {
  hrefVilleComplement,
  lienVilleComplement,
} from "../../../src/app/[locale]/blog/_v2027/href-ville";

const BASE: PropsArticle2027 = {
  titre: "Un titre",
  chapo: "Chapo",
  categorySlug: "blog-audits-ia",
  categorie: "Audit IA",
  publieLe: "2026-12-01",
  majLe: null,
  lecture: "5 min",
  auteur: { nom: "A B", href: "/equipe/a", role: "Fondateur", avatarUrl: "/a.png" },
  html: "<p>corps</p>",
  sommaire: [],
  essentiel: null,
  faqNode: <section data-test="faq" />,
  photo: null,
  jsonLd: [],
  fil: [],
  sources: [],
  sourcesVerifiees: null,
  voisins: { prev: null, next: null },
  lies: [],
  markdown: null,
  complements: null,
  fin: null,
};

const TOUS: PropsArticle2027 = {
  ...BASE,
  complements: {
    keyTakeaway: "Commencez par une seule tâche.",
    citation: <figure data-test="citation" />,
    ville: { href: "/fr/implantations/auvergne-rhone-alpes/lyon", nom: "Lyon" },
    infographies: (
      // eslint-disable-next-line @next/next/no-img-element
      <img data-test="infographie" src="/i.png" alt="Schéma des étapes d’un diagnostic" />
    ),
    questions: <section data-test="paa" />,
  },
  liensCommerciaux: <aside data-bloc="liens-commerciaux" />,
};

describe("CorpsArticle2027 : compléments", () => {
  it("rend chaque complément déclaré, à sa place", () => {
    const h = renderToStaticMarkup(<CorpsArticle2027 {...TOUS} />);
    expect(h).toContain("data-en-bref");
    expect(h).toContain("Commencez par une seule tâche.");
    expect(h).toContain('data-test="citation"');
    expect(h).toContain("l’IA à Lyon");
    expect(h).toContain('href="/fr/implantations/auvergne-rhone-alpes/lyon"');
    expect(h).toContain('data-test="infographie"');
    expect(h).toContain('alt="Schéma des étapes d’un diagnostic"');
    expect(h).toContain('data-test="paa"');
    const pos = (m: string) => h.indexOf(m);
    expect(pos('data-aeo="key-point"')).toBeLessThan(pos("corps-article"));
    expect(pos('data-test="citation"')).toBeGreaterThan(pos("<p>corps</p>"));
    expect(pos('data-test="faq"')).toBeLessThan(pos('data-test="paa"'));
  });
  it("rend le maillage commercial avant l'appel final", () => {
    const h = renderToStaticMarkup(<CorpsArticle2027 {...TOUS} />);
    expect(h).toContain('data-bloc="liens-commerciaux"');
    expect(h.indexOf('data-bloc="liens-commerciaux"')).toBeLessThan(h.indexOf('id="appel-final"'));
  });
  it("sans compléments : aucun bloc vide", () => {
    const h = renderToStaticMarkup(<CorpsArticle2027 {...BASE} />);
    expect(h).not.toContain("key-point");
    expect(h).not.toContain("implantations/");
    expect(h).not.toContain("liens-commerciaux");
    expect(h).not.toContain("Point clé");
    const vide = renderToStaticMarkup(
      <CorpsArticle2027 {...BASE} complements={{ keyTakeaway: "  ", ville: null }} />,
    );
    expect(vide).not.toContain("key-point");
    expect(vide).not.toContain("implantations/");
  });
  it("le lien ville porte le préfixe de langue (next/link ne le pose pas)", () => {
    const href = hrefVilleComplement("auvergne-rhone-alpes", "lyon");
    expect(href.startsWith("/fr/implantations/")).toBe(true);
    const h = renderToStaticMarkup(
      <CorpsArticle2027 {...BASE} complements={{ ville: { href, nom: "Lyon" } }} />,
    );
    expect(h).toContain('href="/fr/implantations/auvergne-rhone-alpes/lyon"');
    expect(h).not.toContain("bl-ville");
  });
});

describe("complément ville : page ville toujours, page formation en plus pour la formation", () => {
  const lyon = { region: "auvergne-rhone-alpes", slug: "lyon", nom: "Lyon" };
  const grenoble = { region: "auvergne-rhone-alpes", slug: "grenoble", nom: "Grenoble" };
  const rendre = (ville: ReturnType<typeof lienVilleComplement>) =>
    renderToStaticMarkup(<CorpsArticle2027 {...BASE} complements={{ ville }} />);
  const pageVille = '<a href="/fr/implantations/auvergne-rhone-alpes/lyon">l’IA à Lyon</a>';

  it.each(["formation-ia-lyon", "formations-ia-lyon", "devenir-formateur-ia-lyon"])(
    "%s → les deux liens",
    (s) => {
      const h = rendre(lienVilleComplement(lyon, s));
      expect(h).toContain(`${pageVille} : voir la page locale. Voir aussi <a `);
      expect(h).toContain(
        '<a href="/fr/formations/par-ville/lyon">la formation IA en entreprise à Lyon</a>.',
      );
    },
  );

  it.each([
    ["autre sujet", lyon, "automatiser-ses-devis-a-lyon"],
    ["« transformation »", lyon, "transformation-ia-pme-lyon"],
    ["« information »", lyon, "information-ia-lyon"],
    ["ville sans page de référence", grenoble, "formation-ia-grenoble"],
  ])("%s → le seul lien vers la page ville", (_n, ville, s) => {
    const lien = lienVilleComplement(ville, s);
    expect(lien).toEqual({
      href: hrefVilleComplement(ville.region, ville.slug),
      nom: ville.nom,
    });
    const h = rendre(lien);
    expect(h).toContain(`>l’IA à ${ville.nom}</a> : voir la page locale.</p>`);
    expect(h).not.toContain("par-ville");
  });
});
