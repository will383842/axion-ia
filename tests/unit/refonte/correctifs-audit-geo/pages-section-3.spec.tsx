/**
 * Audit GEO du 22/12/2026, S6 et section 3 : un test par correction, sur le rendu réel (`renderToStaticMarkup`) ou sur
 * les métadonnées telles que la page les rend (`metadata`, fonctions `meta…2027`). Les corrections de Tarifs, Équipe,
 * Appel et de l'Observatoire sont verrouillées dans leurs tests de page.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/search/site-search", () => ({
  searchSite: async () => ({ kb: [], articles: [], villes: [], services: [], total: 0 }),
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={`/fr${href}`}>{children}</a>
  ),
}));
vi.mock("@/components/epingles/InfographiesDeLaPage", () => ({
  InfographiesDeLaPage: () => null,
}));
vi.mock("@/server/press/queries", () => ({
  getPressGalleryImages: async () => [],
  getPublishedPressMedia: async () => [],
  getPublishedPressDossier: async () => null,
  getPublishedPressReleases: async () => [],
}));
vi.mock("@/components/forms/UnifiedContactForm", () => ({
  UnifiedContactForm: () => <form data-formulaire-presse />,
}));

const RACINE = resolve(__dirname, "../../../..");
const MARQUE = " · Axion-IA.com";

const texteDe = (html: string) =>
  html
    .replace(/<style[\s\S]*?<\/style>/g, " ")
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&#39;/g, "’")
    .replace(/&amp;/g, "&")
    .replace(/[\u00a0\u202f]/g, " ")
    .replace(/\s+/g, " ");

/** Title tel que le navigateur le reçoit : une chaîne passe par le gabarit du layout, un titre absolu est servi tel quel. */
function titreServi(title: unknown): string {
  const gabarit =
    readFileSync(resolve(RACINE, "src/app/[locale]/layout.tsx"), "utf8").match(
      /template:\s*"([^"]+)"/,
    )?.[1] ?? "";
  expect(gabarit).toBe(`%s${MARQUE}`);
  if (typeof title === "string") return gabarit.replace("%s", title);
  return (title as { absolute: string }).absolute;
}
const uneSeuleMarque = (t: string) => expect(t.match(/Axion-IA\.com/g), t).toHaveLength(1);

describe("S6 : title de la page 404", () => {
  it("« Page introuvable · Axion-IA.com » : marque une seule fois, plus de partie anglaise, toujours noindex", async () => {
    const { metadata } = await import("@/app/[locale]/not-found");
    const servi = titreServi(metadata.title);
    expect(servi).toBe("Page introuvable · Axion-IA.com");
    uneSeuleMarque(servi);
    expect(servi).not.toMatch(/not found/i);
    expect(metadata.robots).toEqual({ index: false, follow: false });
  });
});

describe("cartographie (§ 3.1)", () => {
  it("la réponse « Par où commencer… » est complète, visible et dans le FAQPage ; le lien de suite va à l'audit", async () => {
    const { CorpsCartographie2027 } = await import("@/app/[locale]/cartographie/_v2027/Corps");
    const html = renderToStaticMarkup(<CorpsCartographie2027 />);
    const reponse =
      "Pour commencer avec l’IA dans une entreprise, partez de vos tâches, pas d’un outil. La cartographie les passe en revue service par service, les classe par gain, et le rapport les chiffre en heures et en euros.";
    expect(reponse.split(/\s+/).length).toBeGreaterThanOrEqual(30);
    expect(texteDe(html)).toContain("Par où commencer avec l’IA dans une entreprise ?");
    expect(texteDe(html)).toContain(reponse);
    const faq = [
      ...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g),
    ]
      .map((m) => m[1]!)
      .find((j) => j.includes("FAQPage"));
    expect(faq).toContain("les classe par gain");
    expect(html).toContain('href="/fr/audit"');
    expect(texteDe(html)).not.toContain("L’accueil d’Axion-IA.com");
  });
});

describe("centre d'aide (§ 3.5) : titles et descriptions propres à chaque page", () => {
  it("six thèmes : descriptions de 120 à 158 caractères, toutes différentes, title de 30 à 60", async () => {
    const { metaCategorieAide, DESCRIPTIONS_THEMES_AIDE } =
      await import("@/app/[locale]/centre-aide/_v2027/meta-2027");
    const slugs = Object.keys(DESCRIPTIONS_THEMES_AIDE);
    expect(slugs).toHaveLength(6);
    const descriptions: string[] = [];
    for (const slug of slugs) {
      const m = await metaCategorieAide(slug, "Libellé d’origine");
      const d = String(m.description);
      expect(d.length, d).toBeGreaterThanOrEqual(120);
      expect(d.length, d).toBeLessThanOrEqual(158);
      expect(d).not.toContain("dans la catégorie");
      descriptions.push(d);
      const t = titreServi(m.title);
      uneSeuleMarque(t);
      expect(t.length, t).toBeGreaterThanOrEqual(30);
      expect(t.length, t).toBeLessThanOrEqual(60);
      expect(t).not.toContain("Libellé d’origine");
    }
    expect(new Set(descriptions).size).toBe(6);
    const t = titreServi((await metaCategorieAide("implementation-ia", "Implémentation IA")).title);
    expect(t).toBe("Mise en place de l’IA : centre d’aide · Axion-IA.com");
  });

  it("six articles : title de 30 à 60 caractères, description de 120 à 158, marque une seule fois", async () => {
    const { metaArticleAide, METAS_ARTICLES_AIDE } =
      await import("@/app/[locale]/centre-aide/_v2027/meta-2027");
    const { STRUCTURE_ARTICLES } = await import("@/app/[locale]/centre-aide/_v2027/structure-2027");
    expect(Object.keys(METAS_ARTICLES_AIDE).sort()).toEqual(Object.keys(STRUCTURE_ARTICLES).sort());
    for (const slug of Object.keys(METAS_ARTICLES_AIDE)) {
      const s = STRUCTURE_ARTICLES[slug]!;
      const m = await metaArticleAide({
        slug,
        categorie: s.categorie,
        categorieSlug: "x",
        titre: s.titre,
        extrait: s.extrait,
        corps: "",
        lectureMin: 1,
      });
      const t = titreServi(m.title);
      uneSeuleMarque(t);
      expect(t.length, t).toBeGreaterThanOrEqual(30);
      expect(t.length, t).toBeLessThanOrEqual(60);
      const d = String(m.description);
      expect(d.length, d).toBeGreaterThanOrEqual(120);
      expect(d.length, d).toBeLessThanOrEqual(158);
    }
  });
});

describe("titles et robots (§ 3.5 et 3.7)", () => {
  it("base de connaissances, page 2 : plus de tiret long dans le title", async () => {
    const { metaConnaissances2027 } = await import("@/app/[locale]/connaissances/_v2027/meta-2027");
    const t = titreServi((await metaConnaissances2027(2)).title);
    expect(t).toBe("Base de connaissances IA, page 2 · Axion-IA.com");
    expect(t).not.toMatch(/[—|]/);
  });

  it("FAQ par sujet : « FAQ IA » revient dans le title", async () => {
    const { metaThematiques } = await import("@/app/[locale]/faq/_v2027/meta-2027");
    const t = titreServi((await metaThematiques()).title);
    expect(t).toContain("FAQ IA par sujet");
    uneSeuleMarque(t);
    expect(t.length).toBeLessThanOrEqual(60);
  });

  it("ressources : le title de l'ancienne page (« gratuites ») est repris, 60 caractères au plus", async () => {
    const { metaRessources2027 } = await import("@/app/[locale]/ressources/_v2027/meta-2027");
    const t = titreServi((await metaRessources2027()).title);
    expect(t).toBe("Ressources IA gratuites pour dirigeants · Axion-IA.com");
  });

  it("salle de presse : title ramené à 60 caractères au plus", async () => {
    const { metaPresse2027 } = await import("@/app/[locale]/presse/_v2027/meta-2027");
    const t = titreServi((await metaPresse2027()).title);
    expect(t).toBe("Espace presse Axion-IA.com : faits, communiqués, contact");
    expect(t.length).toBeLessThanOrEqual(60);
  });

  it("préférences de cookies : noindex, follow", async () => {
    const { metaPreferencesCookies2027 } =
      await import("@/app/[locale]/preferences-cookies/_v2027/meta-2027");
    expect((await metaPreferencesCookies2027()).robots).toEqual({ index: false, follow: true });
  });
});

describe("glossaire (§ 3.5) : la WebPage d'une fiche a son propre @id", () => {
  it("WebPage en #webpage, DefinedTerm en #term, et subjectOf pointe la WebPage", async () => {
    const { jsonLdFiche2027 } = await import("@/app/[locale]/glossaire/[slug]/_v2027/jsonld-2027");
    const { ALL_GLOSSARY_TERMS_EXTENDED } = await import("@/content/glossary-extension");
    const terme = ALL_GLOSSARY_TERMS_EXTENDED[0]!;
    const [page, defini] = jsonLdFiche2027(terme, "Titre") as unknown as [
      Record<string, unknown>,
      Record<string, unknown>,
    ];
    const url = `/fr/glossaire/${terme.slug}`;
    expect(String(page["@id"])).toMatch(new RegExp(`${url}#webpage$`));
    expect(String(defini["@id"])).toMatch(new RegExp(`${url}#term$`));
    expect((defini["subjectOf"] as Record<string, unknown>)["@id"]).toBe(page["@id"]);
  });
});

describe("avis (§ 3.6) : la phrase sous le H1 est la même au téléphone et à l'ordinateur", () => {
  it("le bloc « En bref » n'est plus masqué sous 768 px, la version courte n'est plus rendue", async () => {
    const { HeroAvis } = await import("@/app/[locale]/avis/_v2027/commun");
    const html = renderToStaticMarkup(
      <HeroAvis
        titre={{ avant: "Avis ", accent: "clients" }}
        intro="Phrase complète, citable."
        introTel="Courte."
      />,
    );
    const bref = html.match(/<p[^>]*data-en-bref[^>]*>([^<]*)<\/p>/);
    expect(bref?.[1]).toBe("Phrase complète, citable.");
    expect(bref?.[0]).not.toContain("av-tel-non");
    expect(html).not.toContain("av-tel-seul");
    expect(html).not.toContain("Courte.");
  });
});

describe("recherche (§ 3.6)", () => {
  it("les recherches proposées sont en rel=nofollow", async () => {
    const { CorpsRecherche2027 } = await import("@/app/[locale]/recherche/_v2027/Corps");
    const html = renderToStaticMarkup(await CorpsRecherche2027({}));
    const liens = [...html.matchAll(/<a [^>]*href="\/fr\/recherche\?q=[^"]*"[^>]*>/g)].map(
      (m) => m[0],
    );
    expect(liens.length).toBeGreaterThanOrEqual(3);
    for (const l of liens) expect(l).toContain('rel="nofollow"');
  });
});

describe("charte éditoriale (§ 3.7) : des questions entières", () => {
  it("les trois questions tronquées sont réécrites, visibles et dans le FAQPage", async () => {
    const { CorpsCharte2027 } = await import("@/app/[locale]/charte-editoriale/_v2027/Corps");
    const html = renderToStaticMarkup(
      <NextIntlClientProvider locale="fr" messages={{}}>
        <CorpsCharte2027 />
      </NextIntlClientProvider>,
    );
    const texte = texteDe(html);
    for (const q of [
      "Vos contenus sont-ils écrits par une IA ?",
      "Comment signaler une erreur dans un contenu ?",
      "Publiez-vous des contenus sponsorisés ?",
    ]) {
      expect(texte).toContain(q);
    }
    for (const ancienne of ["Qui écrit vos contenus", "Contenus sponsorisés ?"])
      expect(texte).not.toContain(ancienne);
    const faq = [
      ...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g),
    ]
      .map((m) => m[1]!)
      .find((j) => j.includes("FAQPage"));
    expect(faq).toContain("Publiez-vous des contenus sponsoris");
  });
});

describe("kit média (§ 3.7) : date de mise à jour visible", () => {
  it("un <time> sous le H1, à la date de la salle de presse", async () => {
    const { CorpsKitMedia2027 } = await import("@/app/[locale]/presse/_v2027/CorpsKit");
    const { DATE_MAJ_ISO, DATE_MAJ_LISIBLE } =
      await import("@/app/[locale]/presse/_v2027/contenu-2027");
    const html = renderToStaticMarkup(await CorpsKitMedia2027());
    expect(html).toContain(`<time dateTime="${DATE_MAJ_ISO}">${DATE_MAJ_LISIBLE}</time>`);
    expect(html.indexOf("<time")).toBeGreaterThan(html.indexOf("<h1"));
  });
});
