/**
 * Pages des cas concrets : les cinq gabarits, le JSON-LD, les métadonnées tirées du cas, le plan du site, les textes.
 * Rendu serveur (HTML statique) : ce que reçoit un moteur sans JavaScript.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ href, children, prefetch: _p, ...reste }: Record<string, unknown>) => (
    <a href={String(href)} {...reste}>
      {children as React.ReactNode}
    </a>
  ),
}));

import { tousLesCas } from "@/lib/cas-concrets/chargeur";
import {
  GABARITS,
  GABARIT_DU_GAIN,
  IDEE_VISUELLE,
  gabaritDuGain,
} from "@/lib/cas-concrets/gabarits";
import { SCENES, altScene, decorDeParticulier, sceneDuDecor } from "@/lib/cas-concrets/decors";
import { tournuresInterdites } from "@/lib/cas-concrets/mots-interdits";
import { prochesDuCas } from "@/lib/cas-concrets/proches";
import { aucunVoisinCoteACote, versCarte } from "@/lib/cas-concrets/liste";
import { planCasConcrets, xmlPlan } from "@/lib/cas-concrets/plan";
import {
  MENTION_EXEMPLE,
  cheminImageScene,
  descriptionMeta,
  jsonLdCas,
  jsonLdListe,
  titreMeta,
  urlCas,
} from "@/lib/cas-concrets/seo";
import { GAINS, type CasConcret } from "@/lib/cas-concrets/types";
import { casPublies } from "@/lib/cas-concrets/publication";
import { VAGUES } from "@/lib/cas-concrets/vagues-config";
import { PageCas } from "@/app/[locale]/cas-concrets/_v2027/PageCas";
import * as textes from "@/app/[locale]/cas-concrets/_v2027/textes";
import { SITE_URL } from "@/lib/site-url";

const RACINE = path.resolve(__dirname, "../../../../../..");
const catalogue = tousLesCas();
const parId = new Map(catalogue.map((c) => [c.id, c]));
// Les 40 cas choisis au départ, publiés (vague 1) ou seulement proposés (vague 2) : tous les gabarits y sont.
const vague = VAGUES.flatMap((v) => [...v.cas]).map((id) => parId.get(id)!);
const dates = { publication: "2027-01-05", modification: "2027-01-05" };
const unParGain = GAINS.map((g) => vague.find((c) => c.gain_principal === g)!);

const rendre = (cas: CasConcret) =>
  renderToStaticMarkup(
    <PageCas
      cas={cas}
      dates={dates}
      proches={prochesDuCas(cas, vague).map((c) => (c ? versCarte(c) : null))}
    />,
  );
const texteSeul = (html: string) =>
  html
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<style[\s\S]*?<\/style>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");
const graphes = (html: string): Array<Record<string, unknown>> =>
  [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].flatMap(
    (m) => {
      const d = JSON.parse(m[1]!) as { "@graph"?: Array<Record<string, unknown>> };
      return d["@graph"] ?? [d as Record<string, unknown>];
    },
  );

describe("gabarits", () => {
  it("un gabarit par gain, cinq gabarits distincts, une idée visuelle chacun", () => {
    expect(new Set(GAINS.map(gabaritDuGain)).size).toBe(5);
    expect(Object.keys(GABARIT_DU_GAIN).sort()).toEqual([...GAINS].sort());
    for (const g of GABARITS) expect(IDEE_VISUELLE[g].length).toBeGreaterThan(40);
  });

  it.each(unParGain.map((c) => [c.gain_principal, c] as const))(
    "gabarit du gain %s : un seul H1, la mention, l'ordre gain puis tâche puis moyen",
    (_gain, cas) => {
      const html = rendre(cas);
      const texte = texteSeul(html);
      expect(html).toContain(`data-gabarit="${gabaritDuGain(cas.gain_principal)}"`);
      expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
      expect(html).toMatch(/<h1[^>]*id="hero-heading"/);
      expect(texte).toContain(cas.titre);
      expect(texte).toContain(MENTION_EXEMPLE);
      expect(html).toContain("data-en-bref");
      // Les textes du cas sont affichés TELS QUELS.
      for (const t of [
        cas.resume_court,
        cas.ce_que_ca_change,
        cas.situation_depart,
        cas.tache,
        cas.moyen,
        cas.validation_humaine,
        ...cas.etapes,
        ...cas.questions.flatMap((q) => [q.question, q.reponse]),
      ])
        expect(texte, t.slice(0, 40)).toContain(t.replace(/\s+/g, " "));
      // Ordre du message : le gain, puis la tâche (dans sa situation), puis le moyen.
      const rang = (id: string) => html.indexOf(`id="${id}"`);
      expect(rang("gain")).toBeGreaterThan(0);
      expect(rang("gain")).toBeLessThan(rang("situation"));
      expect(rang("situation")).toBeLessThan(rang("moyen"));
      // Plan des titres : pas de saut de niveau, 4 à 9 H2.
      const niveaux = [...html.matchAll(/<h([1-6])[\s>]/g)].map((m) => Number(m[1]));
      niveaux.forEach((n, i) => {
        if (i > 0) expect(n - niveaux[i - 1]!).toBeLessThanOrEqual(1);
      });
      const h2 = niveaux.filter((n) => n === 2).length;
      expect(h2).toBeGreaterThanOrEqual(4);
      expect(h2).toBeLessThanOrEqual(9);
      // Maillage : l'appel, le hub, les offres liées, au moins un cas proche.
      expect(html).toContain('href="/fr/appel"');
      expect(html).not.toContain("/fr/appel?");
      expect(html).toContain('href="/fr/cas-concrets"');
      for (const o of cas.offres_liees) expect(html).toContain(`href="${textes.OFFRES[o].href}"`);
      expect(html).toMatch(/class="cc-carte-h"><a href="\/fr\/cas-concrets\/[a-z0-9-]+"/);
      // Aucun composant interactif : zéro gestionnaire, zéro script hors JSON-LD.
      expect(
        html.replace(/<script type="application\/ld\+json"[\s\S]*?<\/script>/g, ""),
      ).not.toMatch(/<script|onclick=/);
      // Tout dessin informatif est décrit, tout décor est caché des lecteurs d'écran.
      for (const svg of html.match(/<svg[^>]*>/g) ?? [])
        expect(svg).toMatch(/role="img" aria-label="|aria-hidden="true"/);
    },
  );

  it("deux pages de gains différents n'ont pas la même suite de blocs", () => {
    const suites = unParGain.map((c) =>
      [
        ...rendre(c).matchAll(
          /<section[^>]*id="([a-z-]+)"[^>]*class="([^"]*)"|class="([^"]*)"[^>]*id="([a-z-]+)"/g,
        ),
      ]
        .map((m) => m[0])
        .join("|"),
    );
    expect(new Set(suites).size).toBe(5);
  });

  it("les cas proches affichés ne posent jamais deux voisins côte à côte", () => {
    for (const cas of vague) {
      const proches = prochesDuCas(cas, vague);
      expect(aucunVoisinCoteACote(proches), cas.id).toBe(true);
      expect(proches.filter(Boolean).length, cas.id).toBeGreaterThan(0);
      expect(proches.map((c) => c?.id)).not.toContain(cas.id);
    }
    for (const cas of catalogue.slice(0, 120))
      expect(aucunVoisinCoteACote(prochesDuCas(cas, catalogue)), cas.id).toBe(true);
  });
});

describe("JSON-LD d'un cas", () => {
  const cas = unParGain[0]!;
  const noeuds = jsonLdCas(cas, dates);
  const types = noeuds.map((n) => n["@type"]);

  it("émet WebPage, Article, ImageObject et FAQPage ; jamais HowTo, Review, AggregateRating ni Organization", () => {
    expect(types).toEqual(["WebPage", "Article", "ImageObject", "FAQPage"]);
    for (const c of catalogue) {
      const t = JSON.stringify(jsonLdCas(c, dates));
      expect(t).not.toMatch(/"HowTo"|"Review"|"AggregateRating"|"@type":"Organization"|"WebSite"/);
    }
  });

  it("le FAQPage reprend, au caractère près, les questions affichées ; aucun FAQPage sans question", () => {
    const faq = noeuds.find((n) => n["@type"] === "FAQPage") as {
      mainEntity: Array<{ name: string; acceptedAnswer: { text: string } }>;
    };
    expect(faq.mainEntity.map((q) => [q.name, q.acceptedAnswer.text])).toEqual(
      cas.questions.map((q) => [q.question, q.reponse]),
    );
    const html = rendre(cas);
    for (const q of cas.questions) {
      expect(texteSeul(html)).toContain(q.question);
      expect(texteSeul(html)).toContain(q.reponse);
    }
    const sans = jsonLdCas({ ...cas, questions: [] }, dates).map((n) => n["@type"]);
    expect(sans).not.toContain("FAQPage");
  });

  it("identifiants stables, entités globales citées par @id, image 1 200 × 630", () => {
    const url = urlCas(cas.slug);
    const [page, article, image] = noeuds as Array<Record<string, { "@id"?: string } & unknown>>;
    expect(page!["@id"]).toBe(`${url}#webpage`);
    expect(page!["breadcrumb"]).toEqual({ "@id": `${url}#breadcrumb` });
    expect(page!["publisher"]).toEqual({ "@id": `${SITE_URL}/#organization` });
    expect(page!["isPartOf"]).toEqual({ "@id": `${SITE_URL}/#website` });
    expect(article!["mainEntityOfPage"]).toEqual({ "@id": `${url}#webpage` });
    expect(article!["headline"]).toBe(cas.titre);
    expect(article!["disambiguatingDescription"]).toBe(MENTION_EXEMPLE);
    expect(image!["width"]).toBe(1200);
    expect(image!["height"]).toBe(630);
  });

  it("la page rendue porte UN BreadcrumbList, dont la feuille est la page, et un seul FAQPage", () => {
    const g = graphes(rendre(cas));
    const fils = g.filter((n) => n["@type"] === "BreadcrumbList");
    expect(fils).toHaveLength(1);
    expect(fils[0]!["@id"]).toBe(`${urlCas(cas.slug)}#breadcrumb`);
    expect(g.filter((n) => n["@type"] === "FAQPage")).toHaveLength(1);
    expect(g.filter((n) => n["@type"] === "WebPage")).toHaveLength(1);
  });

  it("la liste : CollectionPage et ItemList des cas affichés, FAQPage seulement avec des questions", () => {
    const cartes = vague.slice(0, 3).map(versCarte);
    const g = jsonLdListe({
      url: "https://axion-ia.com/fr/cas-concrets",
      nom: "Cas concrets",
      description: "d",
      cartes,
      dateModification: "2027-01-05",
      estLeHub: true,
      questions: textes.FAQ_HUB,
    });
    expect(g.map((n) => n["@type"])).toEqual(["CollectionPage", "ItemList", "FAQPage"]);
    expect((g[1] as { itemListElement: unknown[] }).itemListElement).toHaveLength(3);
    const sans = jsonLdListe({
      url: "https://axion-ia.com/fr/cas-concrets/liste/gain-marges",
      nom: "n",
      description: "d",
      cartes,
      dateModification: "2027-01-05",
      estLeHub: false,
    });
    expect(sans.map((n) => n["@type"])).toEqual(["CollectionPage", "ItemList"]);
  });
});

describe("métadonnées tirées du cas", () => {
  it("titres et descriptions uniques sur tout le catalogue", () => {
    expect(new Set(catalogue.map((c) => titreMeta(c))).size).toBe(catalogue.length);
    expect(new Set(catalogue.map((c) => descriptionMeta(c))).size).toBe(catalogue.length);
  });

  it("le titre est celui du cas ; la marque suit seulement si l'ensemble tient en 60 caractères", () => {
    for (const c of catalogue) {
      const t = titreMeta(c);
      expect(t.startsWith(c.titre)).toBe(true);
      if (t !== c.titre) {
        expect(t).toBe(`${c.titre} · Axion-IA.com`);
        expect(t.length).toBeLessThanOrEqual(60);
      }
      expect(descriptionMeta(c)).toBe(c.resume_court);
    }
  });
});

describe("décors et images de partage", () => {
  it("chaque cas a une scène d'entreprise et chaque scène a son image 1 200 × 630", () => {
    for (const c of catalogue) expect(SCENES).toContain(sceneDuDecor(c.decor));
    for (const s of SCENES) {
      const octets = readFileSync(path.join(RACINE, "public", cheminImageScene(s)));
      expect(octets.readUInt32BE(16), s).toBe(1200);
      expect(octets.readUInt32BE(20), s).toBe(630);
      expect(octets.length, s).toBeLessThan(300_000);
    }
  });

  it("un décor de logement n'est jamais repris dans le texte alternatif", () => {
    const signales = catalogue.filter((c) => decorDeParticulier(c.decor));
    expect(signales.map((c) => c.id).sort()).toEqual(["SP-04", "SP-47"]);
    for (const c of signales) expect(altScene(c.decor)).not.toMatch(/maison|salon|jardin|cuisine/);
    expect(VAGUES.flatMap((v) => [...v.cas])).not.toEqual(expect.arrayContaining(["SP-04"]));
  });

  it("aucun dessin de scène ne porte de texte ni de couleur écrite en dur", () => {
    const code = readFileSync(
      path.join(RACINE, "src/app/[locale]/cas-concrets/_v2027/scenes.tsx"),
      "utf8",
    );
    expect(code).not.toMatch(/<text|fill="|stroke="|#[0-9a-fA-F]{3,6}\b/);
  });
});

describe("plan du site dédié", () => {
  it("état réel : le hub et les seuls cas publiés, aucun cas en attente", () => {
    expect(planCasConcrets().map((e) => e.loc)).toEqual([
      `${SITE_URL}/fr/cas-concrets`,
      ...casPublies().map((c) => urlCas(c.slug)),
    ]);
  });

  it("le XML liste exactement les entrées données", () => {
    const xml = xmlPlan([
      { loc: "https://axion-ia.com/fr/cas-concrets", lastmod: "2027-01-05" },
      { loc: urlCas("a-b"), lastmod: "2027-01-05", image: "https://axion-ia.com/i.png" },
    ]);
    expect(xml.match(/<url>/g)).toHaveLength(2);
    expect(xml).toContain(`<loc>${SITE_URL}/fr/cas-concrets/a-b</loc>`);
    expect(xml).toContain("<image:loc>https://axion-ia.com/i.png</image:loc>");
  });
});

describe("textes écrits pour les pages", () => {
  const ecrits = JSON.stringify(textes);

  it("aucune tournure interdite en public, aucun chiffre de gain", () => {
    expect(tournuresInterdites(ecrits)).toEqual([]);
    expect(ecrits).not.toMatch(/\d+\s?%|\d+\s?€|\d+\s?heures/);
    expect(ecrits).not.toMatch(/cas clients|nos clients ont|témoignage client/i);
  });

  it("la mention est mot pour mot celle du guide", () => {
    expect(MENTION_EXEMPLE).toBe("Exemple type, non tiré d'un client réel");
  });

  it("dit partout en France, jamais Grenoble (réservé aux mentions légales), « sur devis, après un échange »", () => {
    expect(ecrits).not.toMatch(/Grenoble/i);
    expect(textes.APPEL_FINAL.lieu).toMatch(/partout en France/);
    expect(textes.APPEL_FINAL.devis).toBe("Mise en place : sur devis, après un échange.");
  });

  it("H2 de 8 mots au plus ; réponse courte du hub de 30 à 45 mots", () => {
    for (const t of Object.values(textes.SECTIONS)) {
      const mots = `${t.avant}${t.accent}${t.apres}`.trim().split(/\s+/).length;
      expect(mots).toBeLessThanOrEqual(8);
    }
    const mots = textes.HUB.enBref.split(/\s+/).length;
    expect(mots).toBeGreaterThanOrEqual(30);
    expect(mots).toBeLessThanOrEqual(45);
    expect(textes.HUB.titreMeta.length).toBeLessThanOrEqual(60);
    expect(textes.HUB.descriptionMeta.length).toBeGreaterThanOrEqual(120);
    expect(textes.HUB.descriptionMeta.length).toBeLessThanOrEqual(155);
  });

  it("les feuilles de style n'écrivent aucune couleur en dur", () => {
    for (const f of ["cas-concret.css", "cas-concrets.css"]) {
      const css = readFileSync(path.join(RACINE, "public/refonte/pages", f), "utf8").replace(
        /\/\*[\s\S]*?\*\//g,
        "",
      );
      expect(css, f).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/);
      for (const regle of css.match(/^\s*\.[^{}]*\{/gm) ?? [])
        expect(regle.trim().startsWith(".p27"), `${f} : ${regle}`).toBe(true);
    }
  });
});
