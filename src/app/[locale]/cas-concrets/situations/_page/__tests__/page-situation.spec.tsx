/**
 * Pages de SITUATION : rendu serveur (HTML statique, ce que reçoit un moteur sans JavaScript), JSON-LD identique au
 * visible, routes. Les cas publiés sont SIMULÉS : tout le catalogue, sauf un cas sur les situations qui le permettent.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ href, children, prefetch: _p, ...reste }: Record<string, unknown>) => (
    <a href={String(href)} {...reste}>
      {children as React.ReactNode}
    </a>
  ),
}));
const h = vi.hoisted(() => ({ situations: false, cas: false, publies: [] as unknown[] }));
vi.mock("@/lib/cas-concrets/situations-config", async (original) => ({
  ...(await original<object>()),
  get SITUATIONS_ALLUMEES() {
    return h.situations;
  },
}));
vi.mock("@/lib/cas-concrets/cle", () => ({ casConcretsAllumes: () => h.cas }));
vi.mock("@/lib/cas-concrets/etat-effectif", () => ({
  etatEffectif: async () => ({ allume: h.cas, vagues: [] }),
}));
vi.mock("@/lib/cas-concrets/publication", () => ({
  casPublies: () => (h.cas ? h.publies : []),
  datesDuCas: () => ({ publication: "2027-01-12", modification: "2027-01-12" }),
}));
vi.mock("next-intl/server", () => ({ setRequestLocale: () => {} }));
vi.mock("next/navigation", async (original) => ({
  ...(await original<object>()),
  notFound: () => {
    throw new Error("404");
  },
  permanentRedirect: (vers: string) => {
    throw new Error(`308 ${vers}`);
  },
}));

import PageSituations from "@/app/[locale]/cas-concrets/situations/page";
import Route, {
  dynamicParams,
  generateMetadata,
  generateStaticParams,
} from "@/app/[locale]/cas-concrets/situations/[slug]/page";
import { tousLesCas } from "@/lib/cas-concrets/chargeur";
import { paragraphes, tournuresInterditesTexte } from "@/lib/cas-concrets/situations";
import { toutesLesSituations } from "@/lib/cas-concrets/situations-chargeur";
import { donneesSituation, situationsOuvertes } from "@/lib/cas-concrets/situations-publication";
import { SITE_URL } from "@/lib/site-url";

import { PageSituation } from "../PageSituation";
import * as textes from "../textes";

const RACINE = path.resolve(__dirname, "../../../../../../..");
/** Un cas laissé NON publié : les pages qui le citent ne doivent en garder aucune trace. */
const CACHE = tousLesCas().find((c) => c.id === "MC-15")!;

const PUBLIES = tousLesCas().filter((c) => c.id !== CACHE.id);

const allumer = () => {
  h.situations = true;
  h.cas = true;
  h.publies = PUBLIES;
};
beforeEach(() => {
  h.situations = false;
  h.cas = false;
  h.publies = [];
});

const decoder = (s: string) =>
  s
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
const plat = (s: string) => s.replace(/\s+/g, " ").trim();
const texteSeul = (html: string) =>
  plat(
    decoder(
      html
        .replace(/<(script|style)[\s\S]*?<\/\1>/g, " ")
        .replace(/<\/?(em|span|b|a|time)\b[^>]*>/g, "")
        .replace(/<[^>]+>/g, " "),
    ),
  );
const dedans = (html: string, motif: RegExp) =>
  [...html.matchAll(motif)].map((m) => plat(decoder(m[1]!.replace(/<[^>]+>/g, ""))));
type Noeud = Record<string, unknown>;
const graphe = (html: string): Noeud[] =>
  [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].flatMap(
    (m) => {
      const d = JSON.parse(m[1]!) as { "@graph"?: Noeud[] };
      return d["@graph"] ?? [d as Noeud];
    },
  );

const props = (locale: string, slug: string) => ({ params: Promise.resolve({ locale, slug }) });

allumer();
const OUVERTES = situationsOuvertes().map((s) => s.slug);

describe("routes", () => {
  it("éteint : aucune page construite, tout répond 404", async () => {
    // Les adresses hors construction sont rendues à la demande (vague ouverte en base) : fermée = 404 quand même.
    expect(dynamicParams).toBe(true);
    expect(generateStaticParams()).toEqual([]);
    for (const s of toutesLesSituations())
      await expect(Route(props("fr", s.slug)), s.slug).rejects.toThrow("404");
    await expect(PageSituations({ params: Promise.resolve({ locale: "fr" }) })).rejects.toThrow(
      "404",
    );
    expect(await generateMetadata(props("fr", OUVERTES[0]!))).toEqual({
      robots: { index: false, follow: false },
    });
  });

  it("allumé : seules les situations ouvertes, en français ; le reste et l'anglais en 404", async () => {
    allumer();
    expect(OUVERTES.length).toBeGreaterThan(30);
    expect(generateStaticParams()).toEqual(OUVERTES.map((slug) => ({ locale: "fr", slug })));
    await expect(Route(props("fr", OUVERTES[0]!))).resolves.toBeTruthy();
    await expect(Route(props("en", OUVERTES[0]!))).rejects.toThrow("404");
    await expect(Route(props("fr", "inconnue"))).rejects.toThrow("404");
    // Trop peu de cas publiés : la même page se referme.
    h.publies = PUBLIES.slice(0, 1);
    await expect(Route(props("fr", OUVERTES[0]!))).rejects.toThrow("404");
  });

  it("l'adresse seule mène au hub par une redirection permanente ; anglais : 404", async () => {
    allumer();
    const aller = (locale: string) => PageSituations({ params: Promise.resolve({ locale }) });
    await expect(aller("fr")).rejects.toThrow("308 /fr/cas-concrets");
    await expect(aller("en")).rejects.toThrow("404");
  });

  it("métadonnées : titre, description entière, canonique, image de partage", async () => {
    allumer();
    for (const slug of OUVERTES) {
      const s = donneesSituation(slug)!.situation;
      const m = await generateMetadata(props("fr", slug));
      const url = `/fr/cas-concrets/situations/${slug}`;
      expect((m.title as { absolute: string }).absolute.startsWith(s.titre_question)).toBe(true);
      expect(m.description).toBe(s.meta_description);
      expect(m.openGraph?.description).toBe(s.meta_description);
      expect(String(m.alternates?.canonical)).toBe(url);
      expect(JSON.stringify(m.openGraph?.images)).toContain(
        `/images/cas-concrets/situations/${slug}.png`,
      );
      expect(JSON.stringify(m.alternates)).not.toContain("/en/");
    }
  });
});

describe.each(OUVERTES)("page %s", (slug) => {
  allumer();
  const d = donneesSituation(slug)!;
  const s = d.situation;
  const html = renderToStaticMarkup(<PageSituation {...d} />);
  const texte = texteSeul(html);
  // Le flyer de la situation porte son propre `ImageObject` (essai `affiches-2027.spec.tsx`).
  const g = graphe(html).filter(
    (n) => !String((n as { contentUrl?: string }).contentUrl ?? "").includes("/images/affiches/"),
  );
  const de = (type: string) => g.filter((n) => n["@type"] === type);
  const cas = d.parties.flatMap((p) => p.cas);

  it("un seul H1, la question ; aucun saut de niveau ; chaque bande nommée existe", () => {
    expect(dedans(html, /<h1[^>]*>([\s\S]*?)<\/h1>/g)).toEqual([s.titre_question]);
    const niveaux = [...html.matchAll(/<h([1-6])[\s>]/g)].map((m) => Number(m[1]));
    niveaux.forEach((n, i) => {
      if (i > 0) expect(n - niveaux[i - 1]!).toBeLessThanOrEqual(1);
    });
    const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]!);
    expect(new Set(ids).size).toBe(ids.length);
    for (const m of html.matchAll(/aria-labelledby="([^"]+)"/g)) expect(ids).toContain(m[1]);
    for (const m of html.matchAll(/href="#([^"]+)"/g)) expect(ids).toContain(m[1]);
  });

  it("tout le contenu est affiché tel quel, dans l'ordre demandé", () => {
    const suite = [
      s.titre_question,
      s.reponse_directe,
      s.mention,
      s.definition,
      ...paragraphes(s.intro),
      ...s.signaux,
      ...d.parties.flatMap((p) => [
        ...paragraphes(p.texte),
        ...p.cas.flatMap((c) => [c.cas.titre, c.phrase]),
      ]),
      s.exemple.intertitre,
      s.exemple.entree,
      s.image.legende,
      s.exemple.tableau.titre,
      s.exemple.lecture,
      ...paragraphes(s.premier_pas),
      ...s.limites,
      ...s.chiffres_publics.flatMap((c) => [c.phrase, c.document]),
      ...s.questions.flatMap((q) => [q.question, q.reponse]),
      ...d.voisines.map((v) => v.titre_question),
      "Par Williams Jullin",
      "Parlons de votre situation",
    ];
    let depuis = 0;
    for (const t of suite) {
      const i = texte.indexOf(plat(t), depuis);
      expect(i, t.slice(0, 60)).toBeGreaterThanOrEqual(0);
      depuis = i + plat(t).length;
    }
    for (const c of s.chiffres_publics) expect(texte).not.toContain(plat(c.extrait));
  });

  it("aucun signe de ponctuation ne peut commencer une ligne", () => {
    const corps = html.replace(/<(script|style)[\s\S]*?<\/\1>/g, "").replace(/<[^>]+>/g, "|");
    expect(corps).not.toMatch(/ [:;?!»€%]|« |\d \d{3}(?!\d)/);
  });

  it("le tableau : un vrai <table> avec sa légende, entier", () => {
    const t = s.exemple.tableau;
    expect(html.match(/<table[\s>]/g)).toHaveLength(1);
    expect(dedans(html, /<caption[^>]*>([\s\S]*?)<\/caption>/g)).toEqual([plat(t.titre)]);
    expect(dedans(html, /<th scope="col"[^>]*>([\s\S]*?)<\/th>/g)).toEqual(t.colonnes.map(plat));
    const corps = html.slice(html.indexOf("<tbody"), html.indexOf("</tbody>"));
    expect(
      corps
        .split("</tr>")
        .filter((l) => l.includes("<tr"))
        .map((l) => dedans(l, /<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)),
    ).toEqual(t.lignes.map((l) => l.map(plat)));
  });

  it("sur téléphone, chaque ligne est une fiche : le nom de la colonne devant chaque valeur, rôles gardés", () => {
    const t = s.exemple.tableau;
    expect(html).toMatch(/<table [^>]*class="cc-tab cs-tab" role="table"/);
    const corps = html.slice(html.indexOf("<tbody"), html.indexOf("</tbody>"));
    expect(
      [...corps.matchAll(/<td role="cell" data-col="([^"]*)"/g)].map((x) => plat(decoder(x[1]!))),
    ).toEqual(t.lignes.flatMap(() => t.colonnes.slice(1).map(plat)));
    expect(corps.match(/<th scope="row" role="rowheader"/g)).toHaveLength(t.lignes.length);
  });

  it("aucun lien vers un cas non publié ni vers une situation fermée", () => {
    const publies = new Set(PUBLIES.map((c) => c.slug));
    const liens = [...html.matchAll(/href="\/fr\/cas-concrets\/([^"]+)"/g)].map((m) => m[1]!);
    const versCas = liens.filter((l) => !l.startsWith("situations/"));
    expect(versCas).toEqual(cas.map((c) => c.cas.slug));
    for (const l of versCas) expect(publies.has(l), l).toBe(true);
    for (const l of liens.filter((x) => x.startsWith("situations/")))
      expect(OUVERTES).toContain(l.replace("situations/", ""));
    expect(html).not.toContain(CACHE.slug);
    // Une seule situation partage un cas avec « recruter… » ; toutes les autres pages en ont au moins deux.
    expect(d.voisines.length).toBeGreaterThanOrEqual(
      slug === "recruter-et-garder-ses-salaries" ? 1 : 2,
    );
  });

  it("JSON-LD : les types attendus une fois chacun, et chaque texte balisé est affiché au mot près", () => {
    expect(g.map((n) => n["@type"]).sort()).toEqual([
      "BreadcrumbList",
      "CollectionPage",
      "FAQPage",
      "ImageObject",
      "ItemList",
    ]);
    const page = de("CollectionPage")[0]!;
    const about = page["about"] as { name: string; description: string };
    const image = de("ImageObject")[0]!;
    for (const t of [
      page["name"],
      page["description"],
      page["disambiguatingDescription"],
      about.description,
      (page["hasPart"] as { name: string }).name,
      image["caption"],
    ])
      expect(texte).toContain(plat(String(t)));
    expect(texte.toLowerCase()).toContain(about.name.toLowerCase());
    expect(plat(decoder(html))).toContain(`alt="${plat(String(image["description"]))}"`);
    expect(page["author"]).toMatchObject({ "@type": "Person", name: "Williams Jullin" });
    expect(html).toContain(`<time dateTime="${String(page["dateModified"])}">`);

    // La liste : les cas affichés, dans le même ordre, sous le même nom.
    const liste = de("ItemList")[0] as {
      numberOfItems: number;
      itemListElement: Array<{ name: string; url: string; position: number }>;
    };
    const cartes = dedans(html, /<h3 class="cc-carte-h">([\s\S]*?)<\/h3>/g);
    expect(liste.itemListElement.map((x) => plat(x.name))).toEqual(cartes);
    expect(liste.itemListElement.map((x) => x.url)).toEqual(
      cas.map((c) => `${SITE_URL}/fr/cas-concrets/${c.cas.slug}`),
    );
    expect(liste.numberOfItems).toBe(cartes.length);

    const faq = de("FAQPage")[0] as {
      mainEntity: Array<{ name: string; acceptedAnswer: { text: string } }>;
    };
    expect(faq.mainEntity.map((q) => plat(q.name))).toEqual(
      dedans(html, /<summary data-faq-q[^>]*>([\s\S]*?)<\/summary>/g),
    );
    expect(faq.mainEntity.map((q) => plat(q.acceptedAnswer.text))).toEqual(
      dedans(html, /<p class="p27-rep"[^>]*>([\s\S]*?)<\/p>/g),
    );

    const citations = (page["citation"] ?? []) as Array<{ url: string }>;
    expect("citation" in page).toBe(s.chiffres_publics.length > 0);
    expect(citations.map((c) => c.url)).toEqual(s.chiffres_publics.map((c) => c.url));
    for (const c of citations) expect(html).toContain(`href="${c.url.replace(/&/g, "&amp;")}"`);
    expect(JSON.stringify(g)).not.toMatch(/"(HowTo|Review|AggregateRating|Organization)"/);
  });

  it("aucun mot interdit, aucune ligne « Relu par », aucun script", () => {
    // Les cas simulés portent leur titre brut du catalogue : en ligne, c'est le titre réécrit, contrôlé avec la vague.
    const sansTitres = (t: string) => cas.reduce((x, c) => x.replaceAll(plat(c.cas.titre), ""), t);
    expect(tournuresInterditesTexte(sansTitres(texte))).toEqual([]);
    expect(
      tournuresInterditesTexte(sansTitres(JSON.stringify(g).replace(/https?:[^"]+/g, ""))),
    ).toEqual([]);
    expect(texte).not.toMatch(/Relu par|undefined|NaN/);
    expect(html.replace(/<script type="application\/ld\+json"[\s\S]*?<\/script>/g, "")).not.toMatch(
      /<script|onclick=/,
    );
  });
});

describe("libellés et feuille", () => {
  it("les libellés d'interface ne portent aucun mot interdit", () => {
    expect(tournuresInterditesTexte(JSON.stringify(textes))).toEqual([]);
  });

  it("la feuille n'emploie que des jetons qui existent, et vit sous .p27", () => {
    const css = readFileSync(
      path.join(RACINE, "public/refonte/pages/cas-situation.css"),
      "utf8",
    ).replace(/\/\*[\s\S]*?\*\//g, "");
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/i);
    const connus =
      readFileSync(path.join(RACINE, "src/app/globals.css"), "utf8") +
      ["socle-2027", "pages/cas-concret"]
        .map((f) => readFileSync(path.join(RACINE, `public/refonte/${f}.css`), "utf8"))
        .join("");
    for (const [, jeton] of css.matchAll(/var\((--[\w-]+)/g))
      expect(connus.includes(`${jeton}:`), jeton).toBe(true);
    for (const m of css.matchAll(/(?:^|[{}])\s*([^@{}\s][^{}]*)\{/g))
      for (const sel of m[1]!
        .replace(":where(.p27.cs)", ".p27.cs")
        .replace(/\([^)]*\)/g, "")
        .split(","))
        expect(sel.trim(), sel).toMatch(/^\.p27/);
  });
});

describe("feuille des situations : le tableau tient dans l'écran", () => {
  const css = readFileSync(path.join(RACINE, "public/refonte/pages/cas-situation.css"), "utf8");

  it("aucune largeur imposée ni défilement horizontal qui mettrait des colonnes hors écran", () => {
    expect(css).not.toMatch(/min-width:\s*\d{3,}px;/);
    expect(css).not.toMatch(/overflow-x:\s*(auto|scroll)/);
  });
});
