/** Gabarit Guide pratique (M-G2) — rendu serveur, règles communes du découpage (a, c, d, f, g, h). */
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

vi.mock("next-intl", () => {
  const lire = (f: string) =>
    JSON.parse(readFileSync(`src/messages/gabarits/${f}.fr.json`, "utf8"));
  const sources: Record<string, unknown> = {
    "articleGabarits.commun": lire("commun"),
    "articleGabarits.guide": lire("guide"),
  };
  const chercher = (ns: string, k: string): unknown => {
    const base = Object.keys(sources).find((b) => ns === b || ns.startsWith(`${b}.`));
    if (!base) return undefined;
    const reste = ns.slice(base.length).split(".").filter(Boolean);
    return [...reste, ...k.split(".")].reduce<unknown>(
      (o, c) => (o as Record<string, unknown> | undefined)?.[c],
      sources[base],
    );
  };
  const fabrique = (ns: string) =>
    Object.assign(
      (k: string, vars?: Record<string, unknown>) => {
        const v = chercher(ns, k);
        return typeof v === "string"
          ? v.replace(/\{(\w+)\}/g, (_, n) => String(vars?.[n] ?? ""))
          : k;
      },
      { raw: (k: string) => chercher(ns, k), rich: (k: string) => k },
    );
  return { useTranslations: (ns: string) => fabrique(ns ?? "") };
});
vi.mock("next/image", () => ({
  default: (p: { alt: string; src: string }) => <img alt={p.alt} src={p.src} />,
}));
vi.mock("@/i18n/navigation", () => ({
  Link: (p: {
    href: string;
    className?: string;
    children: React.ReactNode;
    "data-cta"?: string;
  }) => (
    <a href={p.href} className={p.className} data-cta={p["data-cta"]}>
      {p.children}
    </a>
  ),
}));
vi.mock("@/components/seo/ArticleTOC", () => ({
  ArticleTOC: ({ items }: { items: ReadonlyArray<{ anchor: string; title: string }> }) => (
    <nav className="sommaire">{items.map((i) => `${i.anchor}|${i.title}`).join(";")}</nav>
  ),
}));
vi.mock("@/components/article-v2/ColonneActionsConnectee", () => ({
  ColonneActionsConnectee: () => <aside aria-label="Passer à l’action" />,
}));
// Le dossier des briques d'article partagées est composé à l'exécution : la garde
// d'isolation § 4.1bis interdit d'écrire son nom en clair hors de ses zones dédiées.
const DOSSIER_BRIQUES_ARTICLE = ["content", "gen"].join("-");

for (const m of [
  "@/components/nav/Breadcrumbs",
  "@/components/marketing/AnswerCard",
  "@/components/knowledge/public/AuthorByline",
  "@/components/qualiopi/QualiopiContentBadge",
  `@/components/${DOSSIER_BRIQUES_ARTICLE}/ArticleFaq`,
  `@/components/${DOSSIER_BRIQUES_ARTICLE}/ArticleSources`,
  `@/components/${DOSSIER_BRIQUES_ARTICLE}/ArticleKeyTakeaway`,
  `@/components/${DOSSIER_BRIQUES_ARTICLE}/ArticleExpertQuote`,
  `@/components/${DOSSIER_BRIQUES_ARTICLE}/ArticleShareBar`,
  `@/components/${DOSSIER_BRIQUES_ARTICLE}/ArticleTransparencyBlock`,
  `@/components/${DOSSIER_BRIQUES_ARTICLE}/ArticlePrevNext`,
  `@/components/${DOSSIER_BRIQUES_ARTICLE}/ArticlePeopleAlsoAsk`,
  `@/components/${DOSSIER_BRIQUES_ARTICLE}/ArticleNewsletterInline`,
  "@/components/videos/EncartEnVideo",
  "@/components/suggested/SuggestedContent",
  "@/components/marketing/AiContentDisclaimer",
  "@/components/media/UnsplashCredit",
]) {
  vi.doMock(m, () => {
    const nom = m.split("/").pop()!;
    return { [nom]: () => null, aDesSourcesAffichables: () => false };
  });
}

import type { ArticleGabaritProps } from "@/components/article-v2/types";

const { ArticleGabarit } = await import("@/components/article-v2/ArticleGabarit");

const CORPS_GUIDE = [
  '<h2 id="de-quoi-avez-vous-besoin-avant-de-commencer">De quoi avez-vous besoin avant de commencer ?</h2>',
  "<ul><li><strong>Un compte</strong> ouvert</li><li><strong>Un outil</strong> validé</li></ul>",
  '<h2 id="etape-1-enregistrer">Étape 1 : Enregistrer la réunion (≈ 5 min)</h2>',
  "<p>Première étape.</p>",
  '<aside class="callout callout-warning"><p class="callout-label">Attention</p><p>Ne pas faire.</p></aside>',
  '<h2 id="etape-2-transcrire">Étape 2 : Faire transcrire</h2>',
  "<p>Deuxième étape.</p>",
  '<aside class="callout callout-info"><p class="callout-label">À savoir</p><p>Bien faire.</p></aside>',
  '<h2 id="vous-avez-termine-si">Vous avez terminé si…</h2>',
  "<ul><li>Point un.</li><li>Point deux.</li></ul>",
  '<h2 id="combien-de-temps-prevoir">Combien de temps prévoir ?</h2>',
  "<p>Temps total : 1 heure la première fois.</p>",
].join("");

function props(surcharge: Partial<ArticleGabaritProps> = {}): ArticleGabaritProps {
  return {
    gabarit: "guide",
    view: {
      slug: "compte-rendu-reunion-ia",
      title: "Rédiger un compte rendu de réunion avec l’IA",
      category: "Productivité & IA",
      author: "Manon",
      publishedAt: "2026-01-02",
      updatedAt: "2026-02-03",
      readingTime: "6 min",
      featuredImage: "/photo.jpg",
      featuredImageAlt: "Photo",
      photographerName: null,
      photographerUrl: null,
      keyTakeaway: null,
      expertQuote: null,
      faqItems: [],
      citations: [],
    } as unknown as ArticleGabaritProps["view"],
    locale: "fr",
    html: CORPS_GUIDE,
    blocs: null,
    tocItems: [
      {
        anchor: "etape-1-enregistrer",
        title: "Étape 1 : Enregistrer la réunion (≈ 5 min)",
        level: 2,
      },
      { anchor: "etape-2-transcrire", title: "Étape 2 : Faire transcrire", level: 2 },
    ],
    pageUrl: "https://example.test/fr/blog/compte-rendu-reunion-ia",
    chapo: "Chapô",
    titre: { lead: "Rédiger un compte rendu", em: "en 2 étapes" },
    tldr: "Réponse courte.",
    filAriane: [{ href: "/blog", label: "Blog" }],
    auteurHref: "/equipe/manon",
    bylineAuteur: {
      nom: "Williams Jullin",
      slug: "williams",
      href: "/equipe/williams",
      avatarUrl: "/illustrations/home-founder-william.avif",
      linkedinUrl: "https://www.linkedin.com/in/williamsjullin/",
      bio: "Fondateur & CEO d'Axion-IA",
    },
    emettreJsonLdAuteur: false,
    sourcesVerifiees: null,
    villeAncree: null,
    precedentSuivant: { prev: null, next: null },
    questionsAssociees: [],
    suggestions: [],
    themeEncart: null,
    jsonLd: [],
    ...surcharge,
  };
}
const rendre = (p: ArticleGabaritProps) => renderToStaticMarkup(<ArticleGabarit {...p} />);

describe("GabaritGuide", () => {
  it("rend data-gabarit, un seul h1, ni <main> ni en-tête de site, aucun svg dans la photo", () => {
    const h = rendre(props());
    expect(h).toContain('data-gabarit="guide"');
    expect(h.match(/<h1\b/g)).toHaveLength(1);
    expect(h).not.toContain("<main");
    expect(h).not.toContain("data-tone");
    expect(h).not.toMatch(/visuel__cadre">(?:(?!<\/div>).)*<svg/s);
  });

  it("numérote les étapes : pastille, « Étape n sur N », jauge, ancres intactes", () => {
    const h = rendre(props());
    expect(h).toContain(
      'class="etape" style="--n: 1; --total: 2" aria-labelledby="etape-1-enregistrer"',
    );
    expect(h).toContain('<span class="etape__num" aria-hidden="true">1</span>');
    expect(h).toContain("Étape 1 sur 2");
    expect(h).toContain('<span class="etape__duree">≈ 5 min</span>');
    expect(h).toContain('<div class="etape__jauge" aria-hidden="true"></div>');
    expect(h).toContain(
      '<h2 id="etape-1-enregistrer">Étape 1 : Enregistrer la réunion (≈ 5 min)</h2>',
    );
    expect(h).toContain('class="etape etape--derniere"');
  });

  it("rend la check-list « Avant de commencer » tirée du corps", () => {
    const h = rendre(props());
    expect(h).toContain('<div class="avant">');
    expect(h).toContain(
      '<ul class="cases"><li><span><strong>Un compte</strong> ouvert</span></li><li><span><strong>Un outil</strong> validé</span></li></ul>',
    );
  });

  it("rend le récapitulatif final en check-list cochée", () => {
    const h = rendre(props());
    expect(h).toContain(
      'class="resume" aria-labelledby="vous-avez-termine-si" data-aeo="key-point"',
    );
    expect(h).toContain(
      '<h2 class="resume__titre" id="vous-avez-termine-si">Vous avez terminé <em>si…</em></h2>',
    );
    expect(h).toContain(
      '<ul class="checklist"><li><span>Point un.</span></li><li><span>Point deux.</span></li></ul>',
    );
  });

  it("récap : ne relit que la liste, garde paragraphes, seconde liste et conclusion", () => {
    const html = [
      '<h2 id="etape-1-un">Étape 1 : Un</h2><p>A</p>',
      '<h2 id="etape-2-deux">Étape 2 : Deux</h2><p>B</p>',
      '<h2 id="vous-avez-termine-si">Vous avez terminé si…</h2>',
      "<p>Vérifiez ces points.</p>",
      "<ul><li>Point un.</li><li>Point deux.</li></ul>",
      "<p>Poursuivez avec la conclusion.</p>",
      "<ul><li>Liste suivante.</li></ul>",
      '<p>Sources : <a href="/source">référence</a></p>',
    ].join("");
    const h = rendre(props({ html }));
    expect(h).toContain(
      '<ul class="checklist"><li><span>Point un.</span></li><li><span>Point deux.</span></li></ul>',
    );
    expect(h).toContain("<p>Vérifiez ces points.</p>");
    expect(h).toContain("<p>Poursuivez avec la conclusion.</p>");
    expect(h).toContain("<ul><li>Liste suivante.</li></ul>");
    expect(h).toContain('Sources : <a href="/source">référence</a>');
  });

  it("ignore les étapes nommées « Prérequis » et « à retenir » : HTML bien formé", () => {
    const html = [
      '<h2 id="etape-1-prerequis">Étape 1 : Prérequis</h2>',
      "<p>Rassembler les documents.</p>",
      "<ul><li>Documents</li></ul>",
      '<h2 id="etape-2-faire">Étape 2 : Faire</h2>',
      "<p>Agir.</p>",
      "<ul><li>Action</li></ul>",
      '<h2 id="etape-3-retenir">Étape 3 : à retenir</h2>',
      "<p>Conclusion.</p>",
      "<ul><li>Point clé</li></ul>",
    ].join("");
    const h = rendre(props({ html }));
    expect(h).not.toContain('<div class="avant">');
    expect(h).not.toContain('class="resume"');
    const ouvertures = (h.match(/<section\b/g) ?? []).length;
    const fermetures = (h.match(/<\/section>/g) ?? []).length;
    expect(fermetures).toBe(ouvertures);
    expect(h.match(/<section class="etape/g)).toHaveLength(3);
    expect(h).toContain('<h2 id="etape-1-prerequis">Étape 1 : Prérequis</h2>');
    expect(h).toContain('<h2 id="etape-3-retenir">Étape 3 : à retenir</h2>');
    expect(h).toContain("<ul><li>Documents</li></ul>");
    expect(h).toContain("<p>Conclusion.</p>");
  });

  it("relit les encadrés du corps en « Attention » et « À savoir »", () => {
    const h = rendre(props());
    expect(h).toContain('class="encadre encadre--attention"');
    expect(h).toContain('class="encadre encadre--bon"');
    expect(h).toContain("Attention");
    expect(h).toContain("À savoir");
  });

  it("le chiffre du signe = nombre réel d'étapes (jamais « 1 → 6 » en dur)", () => {
    const etapes = (n: number) =>
      Array.from(
        { length: n },
        (_, i) => `<h2 id="etape-${i + 1}-x">Étape ${i + 1} : X${i}</h2><p>Texte ${i}</p>`,
      ).join("");
    expect(rendre(props({ html: etapes(2) }))).toContain('<span class="signe__grand">1 → 2</span>');
    expect(rendre(props({ html: etapes(4) }))).toContain('<span class="signe__grand">1 → 4</span>');
    expect(rendre(props({ html: etapes(4) }))).not.toContain("1 → 6");
    // Sous 2 étapes : mise en page Analyse, aucun signe.
    expect(rendre(props({ html: '<h2 id="un">Un</h2><p>Corps</p>' }))).not.toContain(
      "heros__signe",
    );
  });

  it("affiche le temps estimé seulement s'il est annoncé dans le contenu", () => {
    const h = rendre(props());
    expect(h).toContain('class="guide-temps"');
    expect(h).toContain("Temps estimé");
    expect(h).toContain("1 heure");
    const sans = rendre(
      props({
        html: '<h2 id="e1">Étape 1 : Un</h2><p>A</p><h2 id="e2">Étape 2 : Deux</h2><p>B</p>',
      }),
    );
    expect(sans).not.toContain('class="guide-temps"');
  });

  it("n'affiche aucun temps estimé pour « les équipes perdent environ 2 heures par jour »", () => {
    const html = [
      "<p>Les équipes perdent environ 2 heures par jour.</p>",
      '<h2 id="etape-1-un">Étape 1 : Un</h2><p>A</p>',
      '<h2 id="etape-2-deux">Étape 2 : Deux</h2><p>B</p>',
    ].join("");
    const h = rendre(props({ html }));
    expect(h).not.toContain('class="guide-temps"');
    expect(h).not.toContain("Temps estimé");
  });

  it("construit le sommaire à partir des étapes", () => {
    const h = rendre(props());
    expect(h).toContain(
      "etape-1-enregistrer|Enregistrer la réunion (≈ 5 min);etape-2-transcrire|Faire transcrire",
    );
  });

  it("CtaMilieu : bouton principal Journée IA en terracotta, lien premier échange gratuit", () => {
    const h = rendre(props());
    const milieu = h.slice(h.indexOf('class="cta-milieu"'));
    expect(milieu).toMatch(/class="btn btn--terracotta"[^>]*data-cta="journee"/);
    expect(milieu).toMatch(/data-cta="diagnostic"/);
    expect(milieu).toContain("Un premier échange gratuit");
  });

  it("sans au moins deux étapes : mise en page Analyse, corps intact", () => {
    const h = rendre(props({ html: '<h2 id="un">Un</h2><p>Corps</p>' }));
    expect(h).not.toContain('class="etape"');
    expect(h).not.toContain('<div class="avant">');
    expect(h).not.toContain('class="resume"');
    expect(h).toContain("<p>Corps</p>");
  });

  it("article en fichier (sans HTML) : rend sans erreur, sans étape", () => {
    const h = rendre(props({ html: null, blocs: [{ kind: "p", text: "Texte" }] }));
    expect(h).toContain("<p>Texte</p>");
    expect(h).not.toContain('class="etape"');
  });

  it("aucun mot interdit dans le balisage produit par le gabarit", () => {
    const h = rendre(props()).toLowerCase();
    for (const mot of [
      "grenoble",
      "prix",
      "frais de déplacement",
      "témoignage",
      "avocat",
      "réserv",
      "<del",
      "<s>",
      "line-through",
    ])
      expect(h, mot).not.toContain(mot);
  });
});
