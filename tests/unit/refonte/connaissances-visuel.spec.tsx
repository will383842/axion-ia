// @vitest-environment node
/**
 * Connaissances v2027, version visuelle (liste et fiche) : rien n'est inventé, tout est fabriqué avec la fiche.
 * - fiche : un seul h1 ; chiffre → grand chiffre (anneau si pourcentage) ; sans chiffre → pictogramme de famille ;
 *   carte « Source » avec lien externe ; prestation liée ; le texte du fait n'est jamais répété trois fois ;
 *   aucun « Axion-IA » seul dans le texte rendu ; JSON-LD : citation, isBasedOn, about, appartenance à la base ;
 * - liste : chaque rubrique est une ancre vers un groupe de la page ; aucune tuile ne finit au milieu d'un mot ;
 *   titre et extrait jamais redondants ; chaque fiche liée une fois ;
 * - feuille `connaissances-visuel.css` : sous `.p27`, jetons seulement, texte ≥ 16 px, poids borné.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { gzipSync } from "node:zlib";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import { sansCommentaires, trouverInterdits } from "./outils/garde-valeurs";

const m = vi.hoisted(() => ({
  service: null as string | null,
  liees: [] as Array<{ slug: string; title: string; excerpt: string | null; type: string }>,
  connexes: [] as Array<Record<string, unknown>>,
}));

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/knowledge/public-fetch", () => ({ fetchPublicKbBySlug: async () => null }));
vi.mock("@/lib/knowledge/readers", () => ({ getServiceForEntrySlug: async () => m.service }));
vi.mock("@/lib/knowledge/related-entries", () => ({ findRelatedKbEntries: async () => m.liees }));
vi.mock("@/server/content-gen/links/related-articles", () => ({
  findRelatedArticles: async () => m.connexes,
  segmentForArticleType: (t: string) => (t === "news" ? "actualites" : t),
}));

const RACINE = resolve(__dirname, "../../..");
const lire = (rel: string) => readFileSync(resolve(RACINE, rel), "utf8");

const PARIS =
  "Paris intra-muros compte environ 2,1 millions d'habitants (INSEE 2021). L'aire urbaine de Paris regroupe plus de 12 millions de personnes, soit 18 % de la population française.";
const COACHING_EN_BASE =
  "Le coaching individuel Axion-IA est conçu pour les dirigeants qui veulent intégrer l'IA dans leur pratique quotidienne.";
/** Le même fait tel qu'il doit être montré. */
const COACHING = COACHING_EN_BASE.replace("Axion-IA", "Axion-IA.com");
const AUDIT =
  "Un audit IA comprend cinq dimensions : conformité au règlement, sécurité des accès, qualité des modèles et gouvernance des données, puis un plan d'action classé par priorité pour la direction et les équipes concernées. Chaque dimension est notée. Le plan est remis à la direction.";

/** Fiche telle que l'import l'écrit : titre à 120 caractères + « … », extrait à 300, corps = fait + ligne de source. */
function ficheImportee(
  slug: string,
  fait: string,
  source?: { nom: string; url: string },
): Record<string, unknown> {
  return {
    slug,
    title: fait.slice(0, 120).replace(/[.…]$/, "") + "…",
    excerpt: fait.slice(0, 300),
    body:
      `<p>${fait}</p>` +
      (source
        ? `<p><em>Source : <a href="${source.url}" rel="noopener noreferrer">${source.nom}</a></em></p>`
        : ""),
    type: "industry_use_case",
    publishedAt: new Date("2026-05-25T00:00:00Z"),
    updatedAt: new Date("2026-05-25T00:00:00Z"),
    readingTime: 1,
    wordCount: 40,
    metaTitle: fait.slice(0, 70),
    metaDescription: null,
  };
}

const sansStyleNiScript = (html: string) => html.replace(/<(script|style)\b[\s\S]*?<\/\1>/g, " ");
const visible = (html: string) =>
  sansStyleNiScript(html)
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/[\s\u00a0]+/g, " ");
const jsonLd = (html: string) =>
  [...html.matchAll(/<script[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/g)].map((x) => x[1]).join("");
const occurrences = (texte: string, motif: string) => texte.split(motif).length - 1;

async function rendreFiche(entry: Record<string, unknown>): Promise<string> {
  const { CorpsConnaissance2027 } = await import(
    `@/app/[locale]/connaissances/[slug]/_v2027/CorpsFiche`
  );
  // Les feuilles sont écrites dans la page : on les retire, sinon chaque nom de classe « existe » toujours.
  return renderToStaticMarkup(await CorpsConnaissance2027({ entry: entry as never })).replace(
    /<style\b[\s\S]*?<\/style>/g,
    "",
  );
}

beforeEach(() => {
  m.service = null;
  m.liees = [];
  m.connexes = [];
});

describe("fiche : visuel fabriqué avec les données de la fiche", () => {
  const paris = ficheImportee("kb-fact-ville-001-fr", PARIS, {
    nom: "INSEE — Recensement 2021",
    url: "https://www.insee.fr/fr/statistiques/2011101?geo=COM-75056",
  });

  it("un seul h1 : la première phrase entière, sans « … » ; famille en pastille", async () => {
    const html = await rendreFiche(paris);
    const h1 = sansStyleNiScript(html).match(/<h1[\s\S]*?<\/h1>/g) ?? [];
    expect(h1).toHaveLength(1);
    expect(visible(h1[0] ?? "").trim()).toBe(
      "Paris intra-muros compte environ 2,1 millions d'habitants (INSEE 2021)",
    );
    expect(html).toMatch(/<p class="kv-fam kv-fam--pastille kv-t--lime">.*?Territoire<\/p>/);
  });

  it("chiffre en pourcentage : grand chiffre, anneau à la valeur réelle, nom accessible", async () => {
    const html = await rendreFiche(paris);
    expect(html).toContain('<p class="kv-grand">18 %</p>');
    expect(html).toMatch(
      /class="kv-visuel kv-visuel--chiffre" role="img" aria-label="18 % : [^"]+"/,
    );
    // 18 % d'un tour de rayon 68 : 2 × π × 68 × 0,18 = 76,9.
    expect(html).toContain('stroke-dasharray="76.9 427.3"');
    expect(html).not.toContain("kv-visuel--picto");
    // La légende est la phrase qui porte le chiffre, pas une phrase écrite pour l'occasion.
    expect(html).toContain(
      '<figcaption class="kv-legende">L&#x27;aire urbaine de Paris regroupe plus de 12 millions de personnes, soit 18 % de la population française.</figcaption>',
    );
  });

  it("chiffre qui n'est pas un pourcentage : grand chiffre sans anneau", async () => {
    const html = await rendreFiche(
      ficheImportee(
        "kb-fact-form-002-fr",
        "La formation dure 3 jours et réunit une équipe entière autour de ses propres dossiers.",
      ),
    );
    expect(html).toContain('<p class="kv-grand">3 jours</p>');
    expect(html).not.toContain("kv-anneau");
  });

  it("sans chiffre : pictogramme de la famille, décoratif, et carte d'identité en <dl>", async () => {
    const html = await rendreFiche(ficheImportee("kb-fact-ua-001-fr", COACHING_EN_BASE));
    expect(html).not.toContain("kv-grand");
    expect(html).toMatch(
      /<div class="kv-visuel kv-visuel--picto" aria-hidden="true"><svg class="kv-picto"/,
    );
    expect(html).toMatch(/<figure class="kv-carte kv-t--peche">/);
    expect(html).toMatch(/<dl class="kv-id"><div><dt>Famille<\/dt><dd>Accompagnement<\/dd><\/div>/);
  });

  it("carte « Source » : nom, domaine, lien externe, date de vérification", async () => {
    const html = await rendreFiche(paris);
    const carte = html.match(
      /<section class="kv-boite" aria-labelledby="t-source">[\s\S]*?<\/section>/,
    );
    expect(carte?.[0]).toContain("INSEE — Recensement 2021");
    expect(carte?.[0]).toMatch(
      /<a class="kv-src-lien" href="https:\/\/www\.insee\.fr\/fr\/statistiques\/2011101\?geo=COM-75056" target="_blank" rel="noopener noreferrer">insee\.fr/,
    );
    expect(carte?.[0]).toMatch(/Vérifiée le <time dateTime="2026-05-25">25 mai 2026<\/time>/);
    expect(html).toMatch(/<aside class="kv-aside" aria-label="[^"]+">/);
  });

  it("fiche sans source ni prestation : pas de colonne de droite vide", async () => {
    const html = await rendreFiche(ficheImportee("kb-fact-ua-001-fr", COACHING_EN_BASE));
    expect(html).not.toContain("<aside");
    expect(html).toContain('<div class="kv-corps">');
  });

  it("prestation liée : carte avec le nom du service et un lien interne, sans prix", async () => {
    m.service = "audit";
    const html = await rendreFiche(ficheImportee("kb-fact-audit-001-fr", AUDIT));
    const carte =
      html.match(/<section class="kv-boite kv-boite--presta"[\s\S]*?<\/section>/)?.[0] ?? "";
    expect(carte).toContain("Prestation liée");
    expect(carte).toContain('<p class="kv-presta-nom">Audit IA</p>');
    expect(carte).toContain('href="/fr/audit"');
    expect(carte).not.toMatch(/€|\d+\s?euros?/);
  });

  it("jamais trois fois le même texte ; le fait reste entier une fois", async () => {
    // Fait d'une phrase : le titre et « En bref », rien d'autre (ni points clés, ni corps répété).
    const une = visible(await rendreFiche(ficheImportee("kb-fact-ua-001-fr", COACHING_EN_BASE)));
    const phrase = COACHING.slice(0, -1);
    expect(occurrences(une, phrase)).toBe(2);
    expect(une).not.toContain("Les points clés");
    expect(une).toContain("En bref");

    // Fait de deux phrases courtes : « En bref » les porte toutes les deux, une fois ; pas de liste d'un seul point.
    const html = await rendreFiche(paris);
    const texte = visible(html);
    const seconde =
      "L'aire urbaine de Paris regroupe plus de 12 millions de personnes, soit 18 % de la population française.";
    expect(html).toMatch(
      /<p data-en-bref="true" data-aeo="answer">Paris intra-muros[^<]+\(INSEE 2021\)\. L(?:'|&#x27;)aire urbaine[^<]+française\.<\/p>/,
    );
    expect(texte).not.toContain("Les points clés");
    // Première phrase : titre, fil d'Ariane, « En bref ». Jamais une quatrième fois.
    expect(occurrences(texte, "Paris intra-muros compte environ 2,1 millions")).toBe(3);
    // Seconde phrase : « En bref » et la légende du chiffre qu'elle porte.
    expect(occurrences(texte, seconde)).toBe(2);
    expect(html).not.toContain('class="ac-art"');
    // « En bref » porte les deux attributs que lisent les sélecteurs « speakable ».
    expect(jsonLd(html)).toContain('[data-aeo=\\"answer\\"]');
  });

  it("fait de trois phrases ou plus : « En bref » puis les points clés numérotés, chaque phrase une fois", async () => {
    const html = await rendreFiche(ficheImportee("kb-fact-audit-001-fr", AUDIT));
    const texte = visible(html);
    expect(html).toMatch(
      /<p data-en-bref="true" data-aeo="answer">Un audit IA comprend cinq dimensions[^<]+concernées\.<\/p>/,
    );
    const points = html.match(/<section class="kv-points"[\s\S]*?<\/section>/)?.[0] ?? "";
    expect(points).toContain("Les points clés");
    expect(points).toMatch(
      /<ol><li><p>Chaque dimension est notée\.<\/p><\/li><li><p>Le plan est remis à la direction\.<\/p><\/li><\/ol>/,
    );
    for (const phrase of ["Chaque dimension est notée.", "Le plan est remis à la direction."]) {
      expect(occurrences(texte, phrase)).toBe(1);
    }
    // Le fait est entier dans la page : sa première phrase, complète, une seule fois (le titre est raccourci).
    expect(occurrences(texte, "pour la direction et les équipes concernées.")).toBe(1);
    expect(html).not.toContain('class="ac-art"');
  });

  it("corps riche : rendu une fois, « En bref » = l'extrait, pas de points clés", async () => {
    const html = await rendreFiche({
      slug: "guide-audit",
      title: "Préparer un audit IA",
      excerpt: "Les étapes pour préparer un audit, de l'inventaire au plan d'action.",
      body: "<h2>Avant</h2><p>Faire l'inventaire avec Axion-IA.</p><h2>Pendant</h2><p>Mesurer.</p><h2>Après</h2><p>Décider.</p>",
      type: "guide",
      publishedAt: new Date("2026-11-18T09:00:00Z"),
      updatedAt: new Date("2026-12-16T09:00:00Z"),
      readingTime: 4,
      wordCount: 300,
      metaTitle: null,
      metaDescription: null,
    });
    expect(html.match(/class="ac-art"/g)).toHaveLength(1);
    expect(html).not.toContain("Les points clés");
    expect(html).toContain("Les étapes pour préparer un audit");
    expect(html).toMatch(/Faire l(?:'|&#x27;|&#39;)inventaire avec Axion-IA\.com\./);
    expect(html).toMatch(/<nav class="kv-boite kv-som" aria-labelledby="t-som">/);
    expect(html).toMatch(/<p class="kv-fam kv-fam--pastille kv-t--framboise">.*?Guide<\/p>/);
  });

  it("aucun « Axion-IA » seul dans le texte rendu", async () => {
    m.liees = [
      { slug: "kb-fact-ua-002-fr", title: "Le programme Axion-IA dure…", excerpt: null, type: "x" },
      { slug: "kb-fact-ua-003-fr", title: "Une fiche", excerpt: "Avec Axion-IA.", type: "guide" },
    ];
    m.connexes = [
      {
        slug: "article-lie",
        title: "Un article Axion-IA",
        excerpt: "Extrait écrit par Axion-IA.",
        publishedAt: "12 déc. 2026",
        readingTime: "2 min",
        type: "blog",
      },
    ];
    const html = await rendreFiche(
      ficheImportee("kb-fact-ua-001-fr", COACHING_EN_BASE, {
        nom: "Axion-IA, étude 2026",
        url: "https://exemple.fr/Axion-IA/etude",
      }),
    );
    expect(visible(html)).not.toMatch(/Axion-IA(?!\.com)/);
    expect(visible(html)).toContain("Le coaching individuel Axion-IA.com est conçu");
    // Les adresses ne sont pas touchées.
    expect(html).toContain('href="https://exemple.fr/Axion-IA/etude"');
  });

  it("fiches liées et « À lire aussi » : tuiles à pictogramme, liens internes, ItemList", async () => {
    m.liees = [
      {
        slug: "kb-fact-ville-002-fr",
        title: PARIS.slice(0, 120) + "…",
        excerpt: PARIS,
        type: "industry_use_case",
      },
      { slug: "a-ou-b", title: "A ou B", excerpt: "Un comparatif.", type: "comparison" },
    ];
    m.connexes = [
      {
        slug: "article-lie",
        title: "Un article lié",
        excerpt: "Son extrait.",
        publishedAt: "12 déc. 2026",
        readingTime: "2 min",
        type: "guides",
      },
    ];
    const html = await rendreFiche(paris);
    expect(html).toContain('href="/fr/connaissances/kb-fact-ville-002-fr"');
    expect(html).toMatch(/<article class="kv-tuile kv-t--lime">/);
    expect(html).toMatch(/<article class="kv-tuile kv-t--framboise">/);
    expect(html).toContain('href="/fr/guides/article-lie"');
    expect(html).toContain('"name":"À lire aussi"');
    expect(html).toContain("/fr/guides/article-lie");
  });

  it("JSON-LD : Article, Person et fil d'Ariane ; source en citation et isBasedOn ; famille en about", async () => {
    const html = await rendreFiche(paris);
    const ld = jsonLd(html);
    for (const type of ["Article", "Person", "BreadcrumbList"]) {
      expect(ld).toContain(`"@type":"${type}"`);
    }
    expect(ld).toContain('"inLanguage":"fr-FR"');
    expect(ld).toContain('"about":{"@type":"Thing","name":"Territoire"}');
    expect(ld).toMatch(
      /"isBasedOn":\[\{"@type":"CreativeWork","name":"INSEE — Recensement 2021","url":"https:\/\/www\.insee\.fr/,
    );
    expect(ld).toContain('"citation":[');
    expect(ld).toContain('"dateModified":"2026-05-25T00:00:00.000Z"');
    expect(ld).toMatch(
      /"mainEntityOfPage":\{"@type":"WebPage","@id":"[^"]+\/fr\/connaissances\/kb-fact-ville-001-fr"\}/,
    );
    expect(ld).toMatch(
      /"isPartOf":\{"@type":"CollectionPage","@id":"[^"]+\/fr\/connaissances#collection"/,
    );
    const titre = /"headline":"([^"]+)"/.exec(ld)?.[1] ?? "";
    expect(titre).toBe("Paris intra-muros compte environ 2,1 millions d'habitants (INSEE 2021)");
    expect(titre.length).toBeLessThanOrEqual(110);
    expect(ld).not.toContain('"@type":"FAQPage"');
  });
});

describe("liste : rubriques, groupes et tuiles", () => {
  const FAITS: ReadonlyArray<[string, string, string | null]> = [
    ["kb-fact-ville-001-fr", PARIS, "INSEE — Recensement 2021"],
    ["kb-fact-audit-001-fr", AUDIT, null],
    ["kb-fact-ua-001-fr", COACHING_EN_BASE, null],
    [
      "kb-fact-roi-ia-001-fr",
      "Selon McKinsey Global Institute (2023), l'adoption de l'IA générative pourrait ajouter 2 600 à 4 400 milliards USD par an à l'économie mondiale, avec des gains de productivité de 40 % dans certains processus administratifs.",
      "McKinsey Global Institute — The Economic Potential of Generative AI 2023",
    ],
    [
      "kb-fact-ai-act-001-fr",
      "L'AI Act européen (Règlement UE 2024/1689) est entré en vigueur le 1er août 2024, avec une application par étapes : pratiques interdites et maîtrise de l'IA (art. 4) depuis le 2 février 2025, modèles d'IA à usage général depuis le 2 août 2025, transparence (art. 50) depuis le 2 août 2026.",
      "EUR-Lex — Règlement (UE) 2024/1689",
    ],
  ];
  // 14 fiches : les 6 premières vont en tête de page, les 8 suivantes dans les groupes.
  const items = Array.from({ length: 14 }, (_, i) => {
    const [slug, fait, source] = FAITS[i % FAITS.length]!;
    return {
      slug: slug.replace("-001-", `-${String(i + 1).padStart(3, "0")}-`),
      title: fait.slice(0, 120).replace(/[.…]$/, "") + "…",
      excerpt: fait.slice(0, 300),
      type: "industry_use_case",
      publishedAt: new Date("2026-11-18T09:00:00Z"),
      readingTime: 1,
      source,
    };
  });

  const montre = (fait: string) => fait.replace("Axion-IA est", "Axion-IA.com est");

  async function rendreListe(page = 1): Promise<string> {
    const { CorpsConnaissances2027 } = await import(
      `@/app/[locale]/connaissances/_v2027/CorpsListe`
    );
    return renderToStaticMarkup(
      <CorpsConnaissances2027 page={page} totalPages={3} parPage={48} items={items} />,
    );
  }

  it("chaque rubrique est une ancre vers un groupe présent dans la page, avec le bon nombre de fiches", async () => {
    const html = sansStyleNiScript(await rendreListe());
    const rubriques = [
      ...html.matchAll(
        /class="kv-rubrique [^"]*" href="#([^"]+)">[\s\S]*?<span class="kv-rub-n">(\d+)/g,
      ),
    ];
    expect(rubriques.length).toBeGreaterThanOrEqual(4);
    for (const r of rubriques) {
      const groupe = html.split(`<section id="${r[1]}"`)[1]?.split("</section>")[0] ?? "";
      expect(groupe, r[1]).not.toBe("");
      expect(groupe.match(/<article class="kv-tuile /g)).toHaveLength(Number(r[2]));
    }
    // Ni paramètre d'adresse, ni adresse nouvelle : des ancres de la même page.
    expect(html).not.toMatch(/href="[^"]*\?famille/);
    expect(html).toMatch(/<nav class="kv-rubriques" aria-label="[^"]+">/);
  });

  it("chaque fiche est liée une seule fois ; une grande tuile et cinq petites en tête", async () => {
    const html = sansStyleNiScript(await rendreListe());
    for (const f of items) {
      expect(
        html.match(new RegExp(`href="/fr/connaissances/${f.slug}"`, "g")),
        f.slug,
      ).toHaveLength(1);
    }
    const tete = html.split('<ul class="kv-une">')[1]?.split("</ul>")[0] ?? "";
    expect(tete.match(/<article class="kv-tuile /g)).toHaveLength(6);
    expect(tete.match(/kv-tuile--grande/g)).toHaveLength(1);
    // Le chiffre de la fiche, en grand.
    expect(tete).toContain('<p class="kv-nb">18 %</p>');
  });

  it("aucune tuile ne finit au milieu d'un mot ; titre et extrait jamais redondants", async () => {
    const html = sansStyleNiScript(await rendreListe());
    const tuiles = html.match(/<article class="kv-tuile [\s\S]*?<\/article>/g) ?? [];
    expect(tuiles).toHaveLength(items.length);
    for (const t of tuiles) {
      const slug = /href="\/fr\/connaissances\/([^"]+)"/.exec(t)?.[1] ?? "";
      const fait = montre(FAITS.find(([s]) => s.slice(0, -7) === slug.slice(0, -7))?.[1] ?? "");
      const titre = visible(
        /<h[34] class="kv-titre">([\s\S]*?)<\/h[34]>/.exec(t)?.[1] ?? "",
      ).trim();
      expect(titre.length).toBeGreaterThan(20);
      // Le texte montré est le début du fait, arrêté à une limite de mot.
      const base = titre.replace(/…$/, "").trimEnd();
      expect(fait.startsWith(base), `${slug} : « ${titre} »`).toBe(true);
      const suivant = fait[base.length];
      expect(suivant === undefined || !/[\p{L}\d]/u.test(suivant), `${slug} : « ${titre} »`).toBe(
        true,
      );
      // Fiche importée : le titre est le début de l'extrait, donc un seul texte.
      expect(t).not.toContain('class="kv-extrait"');
    }
  });

  it("pied de tuile : le nom de la source, jamais la date", async () => {
    const html = sansStyleNiScript(await rendreListe());
    expect(html).toContain('<p class="kv-source"><span>Source</span> INSEE</p>');
    expect(html).toContain(
      '<p class="kv-source"><span>Source</span> McKinsey Global Institute</p>',
    );
    const tuiles = html.match(/<article class="kv-tuile [\s\S]*?<\/article>/g) ?? [];
    for (const t of tuiles) expect(t).not.toMatch(/<time|nov\. 2026/);
  });

  it("groupes : titres de niveau 3, tuiles de niveau 4 ; tête de page : tuiles de niveau 3", async () => {
    const html = sansStyleNiScript(await rendreListe());
    const groupes = html.split('<div class="kv-groupes">')[1] ?? "";
    expect(groupes).toMatch(/<header class="kv-bandeau">[\s\S]*?<h3 id="t-famille-[a-z-]+">/);
    expect(groupes).toContain('<h4 class="kv-titre">');
    expect(groupes).not.toContain('<h3 class="kv-titre">');
    const tete = html.split('<ul class="kv-une">')[1]?.split("</ul>")[0] ?? "";
    expect(tete).toContain('<h3 class="kv-titre">');
  });

  it("page 2 : pas de tête de page, toutes les fiches dans les groupes ; FAQ visible en page 1 seulement", async () => {
    const deux = sansStyleNiScript(await rendreListe(2));
    expect(deux).not.toContain('class="kv-une"');
    expect(deux.match(/<article class="kv-tuile /g)).toHaveLength(items.length);
    expect(deux).not.toContain("p27-faq");
    const une = await rendreListe();
    expect(une).toContain('"@type":"FAQPage"');
    // Réponses visibles : chaque réponse du JSON-LD est écrite dans la page.
    expect(visible(une)).toContain("Des fiches courtes sur l’IA en entreprise");
  });

  it("JSON-LD de la liste : CollectionPage et ItemList, noms sans mot coupé", async () => {
    const ld = jsonLd(await rendreListe());
    expect(ld).toContain('"@type":"CollectionPage"');
    expect(ld).toContain('"@type":"ItemList"');
    const noms = [
      ...ld.matchAll(/"@type":"ListItem","position":\d+,"name":"([^"]+)","url":"[^"]*kb-fact/g),
    ];
    expect(noms).toHaveLength(items.length);
    for (const nom of noms) {
      const base = (nom[1] ?? "").replace(/…$/, "").trimEnd();
      const fait = FAITS.map(([, f]) => montre(f)).find((f) => f.startsWith(base));
      expect(fait, nom[1]).toBeDefined();
      expect(/[\p{L}\d]/u.test(fait?.[base.length] ?? " "), nom[1]).toBe(false);
    }
  });
});

describe("sources et feuille de la version visuelle", () => {
  const SOURCES = [
    "src/app/[locale]/connaissances/_v2027/visuel.tsx",
    "src/app/[locale]/connaissances/_v2027/CorpsListe.tsx",
    "src/app/[locale]/connaissances/[slug]/_v2027/CorpsFiche.tsx",
    "src/app/[locale]/connaissances/page/[num]/_v2027/Corps.tsx",
    "src/lib/knowledge/visuel-fiche.ts",
  ];
  it("composants serveur seulement, aucune image distante, aucun mot interdit", () => {
    for (const f of SOURCES) {
      const src = sansCommentaires(lire(f));
      expect(src, f).not.toMatch(/["']use client["']/);
      expect(src, f).not.toMatch(/unsplash|<img\b|next\/image/i);
      expect(trouverInterdits(src), f).toEqual([]);
      expect(src, f).not.toMatch(
        /Qualiopi|certifi[ée]|\bETI\b|grands groupes|interlocuteur unique/i,
      );
      // Le module pur porte le motif qui corrige « Axion-IA » seul : il est le seul à pouvoir l'écrire.
      if (!f.endsWith("visuel-fiche.ts")) expect(src, f).not.toMatch(/Axion-IA(?!\.com)/);
    }
  });

  const brut = lire("public/refonte/pages/connaissances-visuel.css");
  const css = brut.replace(/\/\*[\s\S]*?\*\//g, "");
  it("aucun hex, aucun rgba : jetons de la charte seulement", () => {
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|%23|rgba?\(|hsla?\(/);
    const jetons = new Set([...css.matchAll(/var\((--color-[a-z0-9-]+)/g)].map((x) => x[1]));
    const globals = lire("src/app/globals.css");
    for (const j of jetons) expect(globals, j).toContain(`${j}:`);
  });
  it("toutes les règles sont sous .p27, classes préfixées kv-", () => {
    const selecteurs = [...css.matchAll(/([^{}@]+)\{/g)]
      .map((x) => (x[1] ?? "").trim())
      .filter((s) => s && !/^(?:from|to|\d+%|media\b.*)$/.test(s))
      .flatMap((s) => s.split(","))
      .map((s) => s.trim())
      .filter(Boolean);
    expect(selecteurs.filter((s) => !s.startsWith(".p27 "))).toEqual([]);
    expect(selecteurs.filter((s) => !/\.kv-/.test(s))).toEqual([]);
  });
  it("texte de 16 px au moins ; cibles tactiles de 44 px au moins", () => {
    for (const x of css.matchAll(/font-size:\s*([^;]+);/g)) {
      const v = x[1] ?? "";
      const mini = /clamp\(\s*([\d.]+)rem/.exec(v)?.[1] ?? /^([\d.]+)rem$/.exec(v)?.[1];
      expect(mini, v).toBeDefined();
      expect(Number(mini), v).toBeGreaterThanOrEqual(1);
    }
    for (const classe of ["kv-rubrique", "kv-src-lien", "kv-lien-fort", "kv-by a", "kv-ia a"]) {
      const regle = new RegExp(`\\.p27 \\.${classe}[^{]*\\{[^}]*min-height:\\s*(\\d+)px`).exec(css);
      expect(Number(regle?.[1]), classe).toBeGreaterThanOrEqual(44);
    }
  });
  it("mouvement seulement sans « mouvement réduit » ; ≤ 5 Ko gzip", () => {
    for (const x of css.matchAll(/transition|animation/g)) {
      const avant = css.slice(0, x.index);
      expect(avant.lastIndexOf("prefers-reduced-motion: no-preference")).toBeGreaterThan(-1);
    }
    expect(gzipSync(brut).length).toBeLessThanOrEqual(5 * 1024);
  });
});
