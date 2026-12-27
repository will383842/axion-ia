/**
 * Gabarit unique des pages d'image (2027) : cadre identique, paragraphes, ordre du HTML, page au ton neutre quand
 * l'image montre le fondateur. Le rendu passe par la VRAIE page (`page.tsx`), base simulée.
 */
import { renderToStaticMarkup } from "react-dom/server";
import type { ReactNode } from "react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const bd = vi.hoisted(() => ({ findFirst: vi.fn(), findMany: vi.fn(), preload: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    imageAssetTranslation: { findFirst: bd.findFirst },
    imageAsset: { findMany: bd.findMany },
  },
}));
// Aucun texte en anglais n'est affiché aujourd'hui (les deux visuels portent des chiffres) : entrée d'essai.
vi.mock("@/content/galerie/textes-des-images.json", async (original) => {
  const vrai = await original<{ default: Array<object> }>();
  return {
    default: [...vrai.default, { slug: "image-en-anglais", lignes: ["Hello"], langue: "en" }],
  };
});
vi.mock("react-dom", async (original) => {
  const vrai = await original<typeof import("react-dom")>();
  return { ...vrai, default: { ...vrai, preload: bd.preload }, preload: bd.preload };
});

import ImageDetailPublicPage from "../[slug]/page";
import { TEXTES_PHOTOS_FONDATEUR } from "@/content/galerie/textes-photos-fondateur";
import { SCRIPT_CHOIX_ATTENDU } from "@/lib/galerie/choix-cookies-attendu";
import { montreLeFondateur } from "@/server/image-bank/droits-reserves";

const DESCRIPTION =
  "Le dirigeant est assis à une table. Devant lui, une tasse blanche, une tablette et un ordinateur portable. " +
  "Derrière, des cloisons vitrées laissent voir un couloir et deux personnes qui passent avec des dossiers. " +
  "La lumière vient de la gauche. Un carnet ouvert porte des notes manuscrites prises pendant la réunion du matin.";

function fiche(sur: Record<string, unknown> = {}, image: Record<string, unknown> = {}) {
  const slug = (sur.slug as string | undefined) ?? "axion-ia-atelier";
  return {
    slug,
    languageCode: "fr",
    isPublished: true,
    title: "Un atelier en réunion",
    alt: "Alt de l'image",
    caption: "Mise en situation : une réunion.",
    description: DESCRIPTION,
    aiSummary: "Résumé qui vante une offre.",
    embeddedText: null,
    metaTitle: null,
    metaDescription: null,
    ogTitle: null,
    ogDescription: null,
    faq: null,
    liens: null,
    ...sur,
    image: {
      id: "i1",
      slug,
      filePath: "images/a.webp",
      avifPath: "images/a.avif",
      thumbnailPath: null,
      fileHash: "abcdef1234567890",
      width: 1200,
      height: 630,
      fileFormat: "webp",
      fileSize: 1,
      module: "audits",
      copyrightHolder: "Axion-IA",
      licenseType: "cc-by-4.0",
      licenseUrl: null,
      keywordsPrimary: null,
      keywordsSecondary: ["réunion", "atelier"],
      tags: [],
      publishedAt: new Date("2026-12-01T10:00:00Z"),
      updatedAt: new Date("2026-12-01T10:00:00Z"),
      createdAt: new Date("2026-12-01T10:00:00Z"),
      ...image,
    },
  };
}

async function rendre(sur = {}, image = {}) {
  bd.findFirst.mockResolvedValue(fiche(sur, image));
  const page = await ImageDetailPublicPage({
    params: Promise.resolve({ locale: "fr" as const, slug: "axion-ia-atelier" }),
  });
  const html = renderToStaticMarkup(page as ReactNode);
  return {
    html,
    // Le nom de marque insécable (`<span class="nw">`) est retiré : on compare des textes.
    visible: html
      .replace(/<(script|style)[\s\S]*?<\/\1>/g, "")
      .replace(/&#x27;/g, "'")
      .replace(/<span class="nw">([^<]*)<\/span>/g, "$1"),
    jsonld: [
      ...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g),
    ].flatMap((m) => {
      const j = JSON.parse(m[1]!) as Record<string, unknown>;
      return (j["@graph"] as Record<string, unknown>[] | undefined) ?? [j];
    }),
  };
}

beforeEach(() => {
  bd.findMany.mockReset().mockResolvedValue([]);
  bd.preload.mockReset();
});

describe("données structurées : un `@id`, un seul nœud", () => {
  it.each([
    ["illustration", "axion-ia-atelier"],
    ["photo du fondateur", "williams-jullin-portrait-au-bord-de-la-mer"],
  ])("%s : Organization et WebSite laissés au layout, cités par référence", async (_n, slug) => {
    const { jsonld } = await rendre({ slug });
    const types = jsonld.map((n) => n["@type"]);
    expect([...types].sort()).toEqual(["BreadcrumbList", "FAQPage", "ImageObject", "WebPage"]);
    const page = jsonld.find((n) => n["@type"] === "WebPage");
    expect(page?.isPartOf).toEqual({ "@id": expect.stringMatching(/\/#website$/) });
    expect(page?.publisher).toEqual({ "@id": expect.stringMatching(/\/#organization$/) });
  });
});

describe("cadre identique, place réservée, LCP", () => {
  it.each([
    ["bannière", 1200, 630],
    ["carré", 1080, 1080],
    ["portrait", 1000, 1500],
    ["petit logo", 300, 80],
  ])("%s : même cadre, dimensions réelles, image prioritaire", async (_n, width, height) => {
    const { visible } = await rendre({}, { width, height });
    expect(visible).toContain(`<span class="gf-cadre" style="--l:${width};--h:${height}">`);
    const img = /<figure class="gf-fig">[\s\S]*?(<img[^>]*>)/.exec(visible)?.[1] ?? "";
    expect(img).toContain(`width="${width}" height="${height}"`);
    expect(img).toContain('fetchPriority="high"');
    expect(img).not.toContain('loading="lazy"');
  });
  it("préchargement : mêmes variantes que l'image, et rien qui empêche React de la précharger en tête", async () => {
    const { visible } = await rendre({}, { width: 1000, height: 1500 });
    const img = /<figure class="gf-fig">[\s\S]*?(<img[^>]*>)/.exec(visible)?.[1] ?? "";
    const sizes = /sizes="([^"]*)"/.exec(img)?.[1];
    expect(sizes).toMatch(/2\.5dppx\) 39vw, 58vw$/);
    // Une image dans un `<picture>` n'est pas préchargée par React : LCP +0,4 s au téléphone (mesuré).
    expect(/<figure class="gf-fig">[\s\S]*?<\/figure>/.exec(visible)?.[0]).not.toContain(
      "<picture",
    );
    expect(visible).toMatch(/<link rel="preload" as="image" [^>]*a\.webp[^>]*fetchPriority="high"/);
    expect(bd.preload).toHaveBeenCalledWith(
      expect.stringContaining("a.avif"),
      expect.objectContaining({
        fetchPriority: "high",
        imageSizes: sizes,
        imageSrcSet: /srcSet="([^"]*)"/.exec(img)?.[1]?.replace(/&amp;/g, "&"),
      }),
    );
  });
});

describe("logo : fond uni, rien derrière le dessin", () => {
  const feuille = readFileSync(
    resolve(process.cwd(), "public/refonte/pages/galerie-fiche.css"),
    "utf8",
  );

  it("la page d'un logo porte la teinte « logo », et la feuille y retire décor et ombre", async () => {
    const { html } = await rendre(
      { slug: "axion-ia-icone-app-transparent" },
      { module: "logo", slug: "axion-ia-icone-app-transparent" },
    );
    expect(html).toContain('data-teinte="logo"');
    const logo = '.p27 .gf-page[data-teinte="logo"] .gf-cadre';
    expect(feuille).toContain(`${logo}::before,\n${logo}::after {\n  content: none;`);
    expect(feuille).toContain(`${logo} img {\n  box-shadow: none;`);
  });

  it("témoin : une autre image garde la teinte de sa rubrique", async () => {
    expect((await rendre()).html).toContain('data-teinte="audits"');
  });
});

describe("galerie : le repère « CC BY » ne cache jamais l'image", () => {
  it("il est posé dans le flux, sous le cadre", () => {
    const css = readFileSync(
      resolve(process.cwd(), "public/refonte/pages/galerie-guides-stack.css"),
      "utf8",
    );
    const regle = /\.p27 \.gg-lic \{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(regle).toContain("display: inline-block");
    expect(regle).not.toContain("position");
  });
});

describe("structure de la page", () => {
  it("un h1 ; image, titre, une phrase, bouton, puis les blocs et le fil dans cet ordre", async () => {
    const { visible } = await rendre();
    expect(visible.match(/<h1/g)).toHaveLength(1);
    const reperes = [
      "<figure",
      "<img",
      "<figcaption",
      "<h1",
      "data-en-bref",
      "Télécharger JPG",
      'id="description"',
      'id="cles"',
      'id="licence"',
      'id="faq"',
      'id="loin"',
      "<nav",
    ];
    const places = reperes.map((r) => visible.indexOf(r));
    expect(places).not.toContain(-1);
    expect(places).toEqual([...places].sort((a, b) => a - b));
  });
  it("bandeau cookies : le script qui réserve sa place passe avant l'image, dans la fiche", async () => {
    const { html } = await rendre();
    // Après l'image, la page serait déjà peinte et le bouton se déplacerait (CLS).
    expect(html).toContain(
      `><script>${SCRIPT_CHOIX_ATTENDU}</script><div class="p27-in gf-grille">`,
    );
    expect(html).toMatch(/<article class="gf-page"[^>]*><script>/);
  });
  it("description en plusieurs paragraphes, jamais un bloc", async () => {
    const { visible } = await rendre();
    const bloc = /id="description"([\s\S]*?)<\/section>/.exec(visible)?.[1] ?? "";
    expect(bloc.match(/<p>/g)?.length).toBeGreaterThan(1);
    expect(bloc).not.toContain(DESCRIPTION);
  });
  it("en tête, le résumé court entier ; « À propos » ne commence pas par un pronom orphelin", async () => {
    const resume =
      "Un brouillon de devis peut être préparé par l'IA. Axion-IA.com le met en place sur mesure.";
    const { visible } = await rendre({ aiSummary: resume });
    expect(visible).toContain(`data-en-bref="true">${resume}</p>`);
    expect(visible.split("le met en place sur mesure.")).toHaveLength(2);
    expect(visible).toMatch(/id="description"[\s\S]*?<p>Le dirigeant est assis à une table\./);
  });
  it("téléphone : tout ce qui suit le bouton est dans un details fermé, aucun bloc hors pli", async () => {
    const { visible } = await rendre();
    const apres = visible
      .slice(visible.indexOf("Télécharger JPG"), visible.indexOf('<section id="appel-final"'))
      // Vue agrandie : fermée, elle n'est pas affichée.
      .replace(/<dialog[\s\S]*?<\/dialog>/, "")
      // Repli des navigateurs sans `popover` : jamais affiché en même temps que le bouton.
      .replace(/<a class="[^"]*gf-repli"[\s\S]*?<\/a>/g, "");
    const horsPlis = (html: string) => {
      let niveau = 0;
      let dehors = "";
      for (const m of html.matchAll(/<(\/?)details[^>]*>|<[^>]+>|([^<]+)/g)) {
        if (m[0].startsWith("<details")) niveau++;
        else if (m[0].startsWith("</details")) niveau--;
        else if (m[2] && niveau === 0) dehors += m[2];
      }
      return dehors.trim();
    };
    expect(horsPlis(apres)).toBe("Télécharger JPGVoir en grand");
    expect(apres).not.toMatch(/<details[^>]* open/);
  });
  it("sans résumé : la description ouvre la page et n'est pas répétée plus bas", async () => {
    const { visible } = await rendre({ aiSummary: null });
    expect(visible).toMatch(
      /data-en-bref="true">Le dirigeant est assis à une table\. Devant lui, [^<]*portable\.<\/p>/,
    );
    expect(visible).toMatch(/id="description"[\s\S]*?<p>Derrière, des cloisons/);
    expect(visible.split("Le dirigeant est assis à une table.")).toHaveLength(2);
  });
});

describe("« Voir en grand » : vue agrandie sans JavaScript", () => {
  const ouvrir =
    /<button type="button" class="([^"]*)gf-ouvrir" popoverTarget="vue-en-grand"[^>]*>/gi;
  const vue = (html: string) => /<dialog[\s\S]*?<\/dialog>/.exec(html)?.[0] ?? "";

  it.each([
    ["libre", {}],
    ["réservée", { licenseType: "all-rights-reserved" }],
    ["logo", { module: "logo" }],
  ])(
    "%s : deux boutons d'ouverture, chacun avec son lien direct vers le fichier",
    async (_n, image) => {
      const { visible } = await rendre({}, image);
      const boutons = [...visible.matchAll(ouvrir)];
      expect(boutons).toHaveLength(2);
      const replis = [...visible.matchAll(/<a class="[^"]*gf-repli" href="([^"]*)"/g)];
      expect(replis).toHaveLength(2);
      for (const r of replis) expect(r[1]).toMatch(/\/images\/a\.webp\?v=/);
      // Ce qui est posé sur la grande image s'annonce « Voir en grand », jamais par le seul texte alternatif.
      const surImage = /<span class="gf-vitrine">([\s\S]*?)<p class="gf-type">/.exec(visible)![1]!;
      const boite = document.createElement("div");
      boite.innerHTML = surImage;
      const declencheurs = [...boite.querySelectorAll("button, a")];
      expect(declencheurs).toHaveLength(2);
      for (const d of declencheurs) {
        expect(d.textContent).toBe("Voir en grand");
        expect(d.querySelector("img")).toBeNull();
      }
    },
  );

  it("une seule vue, nommée, fermée au départ ; Fermer est le premier élément qui prend le focus", async () => {
    const { visible } = await rendre();
    expect(visible.match(/<dialog/g)).toHaveLength(1);
    expect(vue(visible)).toMatch(
      /^<dialog id="vue-en-grand" popover="auto"[^>]* aria-labelledby="vue-en-grand-titre"/,
    );
    expect(vue(visible)).not.toMatch(/^<dialog[^>]* open/);
    const prenables = [...vue(visible).matchAll(/<(?:button|a|input)\b[^>]*>/g)]
      .map((m) => m[0])
      .filter((b) => !/tabindex="-1"/i.test(b));
    expect(prenables[0]).toContain('class="gf-fermer"');
    expect(prenables[0]).toMatch(/popoverTargetAction="hide"/i);
  });

  it("la grande image n'est demandée qu'à l'ouverture, et n'est jamais préchargée", async () => {
    const { visible } = await rendre();
    const img = /<img[^>]*>/.exec(vue(visible))?.[0] ?? "";
    expect(img).toContain('loading="lazy"');
    expect(img).toMatch(/src="[^"]*\/images\/a\.webp\?v=/);
    expect(img).toContain(`alt="Alt de l'image"`);
    expect(img).not.toContain("fetchPriority");
  });

  it("les règles de la vue sont écrites après l'image de la page, juste avant la vue (LCP)", async () => {
    const { html } = await rendre();
    const feuille = html.indexOf('data-feuille="/refonte/pages/galerie-fiche-vue.css"');
    expect(feuille).toBeGreaterThan(html.indexOf("</h1>"));
    expect(feuille).toBeLessThan(html.indexOf("<dialog"));
    expect(html.slice(0, html.indexOf('<figure class="gf-fig"'))).not.toContain(".gf-vue");
  });

  it("photo réservée : la vue ne propose pas le fichier", async () => {
    const libre = await rendre();
    expect(vue(libre.visible)).toContain("Ouvrir le fichier");
    const reservee = await rendre({}, { licenseType: "all-rights-reserved" });
    expect(vue(reservee.visible)).not.toContain("Ouvrir le fichier");
  });
});

describe("questions fréquentes", () => {
  it("une question qui porte la marque tient dans UN seul élément du `summary` (sinon, trois colonnes)", async () => {
    const { html } = await rendre({
      faq: [
        {
          question: "Que propose Axion-IA.com pour les devis ?",
          reponse: "Un essai sur vos devis.",
        },
        { question: "Qui relit le brouillon du devis ?", reponse: "Une personne de votre équipe." },
      ],
    });
    const questions = [...html.matchAll(/<summary data-faq-q="[^"]*">([\s\S]*?)<\/summary>/g)];
    expect(questions.length).toBeGreaterThan(0);
    const boite = document.createElement("div");
    for (const q of questions) {
      boite.innerHTML = q[1]!;
      expect(boite.childNodes).toHaveLength(1);
    }
    expect(questions.some((q) => q[1]!.includes('<span class="nw">Axion-IA.com</span>'))).toBe(
      true,
    );
  });
});

describe("l'image montre le fondateur : ton de portrait de presse", () => {
  const SLUGS = ["axion-ia-williams-jullin-reunion", "williams-jullin-portrait"];

  it("reconnaît ses photos et ses mises en situation, rien d'autre", () => {
    for (const slug of SLUGS) expect(montreLeFondateur({ slug })).toBe(true);
    expect(montreLeFondateur({ slug: "axion-ia-atelier" })).toBe(false);
    expect(montreLeFondateur({ slug: null })).toBe(false);
  });

  it.each(SLUGS)(
    "%s : ni offre, ni appel, ni résumé commercial ; un seul lien, discret",
    async (slug) => {
      const reserve = slug.startsWith("williams") ? { licenseType: "all-rights-reserved" } : {};
      const { visible, jsonld } = await rendre({ slug }, reserve);
      expect(visible).not.toContain("Réserver un appel");
      expect(visible).not.toContain("Résumé qui vante une offre.");
      expect(visible).not.toContain('id="loin"');
      expect(visible).not.toMatch(/href="\/fr\/(?:audit|contact|journee-ia|appel)/);
      expect(visible.match(/href="\/fr\/equipe\/williams"/g)).toHaveLength(1);
      expect(visible).not.toContain("gf-btn--plein");
      const image = jsonld.find((n) => n["@type"] === "ImageObject");
      expect(image).toBeDefined();
      expect(image).not.toHaveProperty("abstract");
    },
  );

  it("témoin : une autre image garde le résumé, le service lié et l'appel", async () => {
    const { visible, jsonld } = await rendre();
    expect(visible).toContain("Résumé qui vante une offre.");
    expect(visible).toContain("Réserver un appel");
    expect(visible).toContain('href="/fr/audit"');
    expect(visible).not.toContain("/fr/equipe/williams");
    expect(jsonld.find((n) => n["@type"] === "ImageObject")).toHaveProperty(
      "abstract",
      "Résumé qui vante une offre.",
    );
  });
});

describe("fondateur : questions neutres, droits, auteur", () => {
  const FAQ_VENTE = [
    {
      question: "Je travaille seul : un accompagnement a-t-il du sens ?",
      reponse: "Oui, avec nous.",
    },
    { question: "Et si je me débrouille mal ?", reponse: "Une formation suffit." },
  ];
  it("mise en situation : la FAQ de la base est remplacée, ses mots-clés ne sortent nulle part", async () => {
    const slug = "axion-ia-williams-jullin-echange-atelier-ceramique";
    const { html, visible } = await rendre(
      { slug, faq: FAQ_VENTE },
      { keywordsPrimary: "offre à vendre", keywordsSecondary: ["accompagnement individuel IA"] },
    );
    expect(html).not.toMatch(/accompagnement|débrouille|offre à vendre/);
    expect(visible).toContain("Qui est sur cette image\u00a0?");
    expect(visible).toContain(
      "C'est une mise en situation. Elle se passe dans un atelier de céramique.",
    );
  });
  it("photo réservée : « Voir en grand » seul, aucun téléchargement, WebPage signée par lui", async () => {
    const { visible, jsonld } = await rendre(
      { slug: "williams-jullin-portrait-sur-une-terrasse", faq: FAQ_VENTE },
      { licenseType: "all-rights-reserved" },
    );
    expect(visible).not.toMatch(/telecharger/i);
    expect(visible).not.toContain("mise en situation");
    expect(visible).toContain("Voir en grand");
    expect(visible).toContain('href="#droits"');
    expect(visible).toContain('id="droits"');
    expect(jsonld.find((n) => n["@type"] === "WebPage")?.author).toEqual({
      "@id": expect.stringContaining("williams"),
    });
  });
});

const bloc = (html: string) => /<section id="texte-image"[\s\S]*?<\/section>/.exec(html)?.[0] ?? "";

describe("« Ce que dit l'image »", () => {
  it("aucun texte : aucun bloc", async () => {
    const { visible } = await rendre();
    expect(visible).not.toContain('id="texte-image"');
    expect(visible).not.toContain("Ce que dit");
  });
  it("texte neutre : dans le HTML, replié au téléphone, après la description, sans mention", async () => {
    const { visible, jsonld } = await rendre({ embeddedText: "Comprendre\nFormer <b>" });
    const b = bloc(visible);
    expect(b).toContain('<details class="gf-pli">');
    expect(b).toMatch(/<h2[^>]*>Ce que dit <em[^>]*>l’image<\/em><\/h2>/);
    expect(b).toContain("<blockquote");
    expect(b).toContain("<p>Comprendre</p><p>Former &lt;b&gt;</p>");
    expect(b).not.toContain("Le dirigeant est assis");
    expect(visible.split("<p>Comprendre</p>")).toHaveLength(2);
    expect(visible.indexOf('id="description"')).toBeLessThan(visible.indexOf('id="texte-image"'));
    expect(jsonld.find((n) => n["@type"] === "ImageObject")?.text).toBe("Comprendre\nFormer <b>");
  });
  it.each([
    "axion-ia-cas-concret-saisie-commandes-unique-zero-erreur-carre",
    "axion-ia-audit-ia-choix-rentable-benefices-immediats-roi-garanti-carre",
  ])("image qui promet un résultat : ni bloc ni `text` structuré (%s)", async (slug) => {
    const { visible, jsonld } = await rendre({ slug, embeddedText: "Un texte de la base" });
    expect(visible).not.toContain('id="texte-image"');
    expect(visible).not.toContain("Ce que dit");
    expect(jsonld.find((n) => n["@type"] === "ImageObject")).not.toHaveProperty("text");
  });
});

describe("« Ce que dit l'image » : répétition et langue", () => {
  it("tout est déjà dans la description : aucun bloc", async () => {
    const { visible } = await rendre({
      slug: "axion-ia-boite-mail-liberte-automatisation-emails-ia-affiche",
      description: "Une affiche. On y lit « Votre boîte mail ne devrait pas vous définir ».",
    });
    expect(visible).not.toContain('id="texte-image"');
  });
  it("fondateur : le résumé n'est pas affiché, il ne fait donc pas disparaître le bloc", async () => {
    const { visible } = await rendre({
      slug: "axion-ia-williams-jullin-essai",
      aiSummary: "On y lit « Comprendre et former ».",
      embeddedText: "Comprendre et former",
    });
    expect(visible).not.toContain("On y lit");
    expect(bloc(visible)).toContain("<p>Comprendre et former</p>");
  });
  it("texte en anglais : langue déclarée", async () => {
    const { visible } = await rendre({ slug: "image-en-anglais" });
    expect(visible).toMatch(/<blockquote class="gf-ocr" lang="en">/);
  });
});

describe("typographie", () => {
  it("nom de marque entier et insécable, signes doubles jamais seuls en début de ligne", async () => {
    bd.findFirst.mockResolvedValue(
      fiche({
        title: "Un atelier avec Axion-IA à Lyon",
        description: "Pourquoi Axion-IA ? Pour voir.",
      }),
    );
    const html = renderToStaticMarkup(
      (await ImageDetailPublicPage({
        params: Promise.resolve({ locale: "fr" as const, slug: "axion-ia-atelier" }),
      })) as ReactNode,
    );
    expect(html).toContain("Pourquoi Axion-IA.com\u00a0? Pour voir.</p>");
    expect(html).toMatch(/<style>#hero-heading,\.p27 \.gf-bref\{text-wrap:wrap\}@container fiche/);
    // Titre et résumé d'un seul tenant : c'est leur largeur qui garde la marque entière (`lignes-reservees.ts`).
    expect(html).toMatch(/<h1[^>]*>Un atelier avec Axion-IA\.com à <em/);
  });
  it("sujets affichés = mots-clés du JSON-LD, le principal compris", async () => {
    const { visible, jsonld } = await rendre({}, { keywordsPrimary: "atelier IA" });
    const cles = jsonld.find((n) => n["@type"] === "ImageObject")?.keywords as string;
    for (const mot of cles.split(", ")) expect(visible).toContain(`>${mot}</dd>`);
    expect(cles).toContain("atelier IA");
  });
});

describe("données structurées = visible", () => {
  it("la licence porte son nom, jamais le code de la base", async () => {
    const { visible } = await rendre();
    expect(visible).toContain("CC BY 4.0, avec crédit");
    expect(visible).not.toContain("cc-by-4.0");
  });
  it("un seul nœud de chaque type, et la FAQ structurée est affichée mot pour mot", async () => {
    const { visible, jsonld } = await rendre();
    for (const type of ["ImageObject", "BreadcrumbList", "FAQPage", "WebPage"]) {
      expect(
        jsonld.filter((n) => n["@type"] === type),
        type,
      ).toHaveLength(1);
    }
    const faq = jsonld.find((n) => n["@type"] === "FAQPage") as {
      mainEntity: Array<{ name: string; acceptedAnswer: { text: string } }>;
    };
    expect(faq.mainEntity.length).toBeGreaterThan(0);
    for (const q of faq.mainEntity) {
      expect(visible).toContain(q.name);
      expect(visible).toContain(q.acceptedAnswer.text);
    }
  });
});

describe("images voisines", () => {
  it("cadre carré commun, un seul lien par image, chargement différé", async () => {
    bd.findMany.mockResolvedValue([
      {
        ...fiche({ slug: "v1" }).image,
        id: "v1",
        slug: "v1",
        translations: [fiche({ slug: "v1", title: "Voisine un" })],
      },
      {
        ...fiche({ slug: "v2" }, { width: 900, height: 1600 }).image,
        id: "v2",
        slug: "v2",
        translations: [fiche({ slug: "v2", title: "Voisine deux" })],
      },
    ]);
    const { visible } = await rendre();
    const bloc = /class="gf-voisines">([\s\S]*?)<\/ul>/.exec(visible)?.[1] ?? "";
    expect(bloc.match(/class="gf-cadre gf-cadre--vignette"/g)).toHaveLength(2);
    expect(bloc.match(/<a /g)).toHaveLength(2);
    expect(bloc.match(/loading="lazy"/g)).toHaveLength(2);
    expect(bloc).toContain("--l:900;--h:1600");
  });
  it.each([
    ["williams-jullin-", "axion-ia-williams-jullin-", 5],
    ["axion-ia-williams-jullin-", "williams-jullin-", 6],
  ])(
    "fondateur (%s) : un nom par vignette, seulement des images du même genre",
    async (genre, autre, combien) => {
      const slugs = [
        ...Object.keys(TEXTES_PHOTOS_FONDATEUR),
        "axion-ia-devis-banniere",
        "axion-ia-accueil-client-banniere",
      ];
      const slug = slugs.find((s) => s.startsWith(genre))!;
      bd.findMany.mockResolvedValue(
        slugs
          .filter((s) => s !== slug)
          .map((s) => ({
            ...fiche({ slug: s }).image,
            id: s,
            translations: [fiche({ slug: s, title: "Portrait", alt: "Portrait" })],
          })),
      );
      const { visible } = await rendre({ slug });
      const bloc = /class="gf-voisines">([\s\S]*?)<\/ul>/.exec(visible)?.[1] ?? "";
      const liens = [...bloc.matchAll(/href="\/fr\/galerie\/([^"]+)"/g)].map((m) => m[1]!);
      const noms = [...bloc.matchAll(/class="gf-voisine-t">([^<]+)</g)].map((m) => m[1]!);
      const alts = [...bloc.matchAll(/alt="([^"]+)"/g)].map((m) => m[1]!);
      expect(liens).toHaveLength(combien);
      expect(liens.every((l) => l.startsWith(genre) && !l.startsWith(autre))).toBe(true);
      expect(new Set(noms).size).toBe(combien);
      expect(new Set(alts).size).toBe(combien);
      expect([...noms, ...alts]).not.toContain("Portrait");
    },
  );
});
