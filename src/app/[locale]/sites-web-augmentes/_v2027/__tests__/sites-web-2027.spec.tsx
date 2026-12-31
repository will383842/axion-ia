/**
 * Sites web IA v2027 (hub + gabarit des 13 pages) : garde des valeurs interdites, liens sur disque, un seul H1,
 * FAQ visible = FAQPage, titles et descriptions des 13 pages inchangés, interrupteur, feuille sans hex, aucun JS client.
 */
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import { lienResolu } from "../../../../../../tests/unit/refonte/outils/liens";
import {
  sansCommentaires,
  textesDe,
  trouverInterdits,
} from "../../../../../../tests/unit/refonte/outils/garde-valeurs";
import { horsCarte, sansLibelleSiege } from "../../../../../../tests/unit/refonte/outils/carte";
import { JOURNEE_IA_TIER, formatTierPrice } from "@/content/pricing";

vi.mock("@/lib/equipe/carte-source", () => ({
  lireCarteCollaborateurs: async () => ({ fiches: [] }),
}));

import * as contenu from "../contenu-2027";
import { META_PAGES, PAGES, SLUGS_GABARIT, faqHub } from "../contenu-2027";
import { jsonLdHub2027, jsonLdPage2027 } from "../jsonld-2027";

const DOSSIER = resolve(__dirname, "..");
const RACINE = resolve(__dirname, "../../../../../..");
const lire = (f: string) => readFileSync(resolve(DOSSIER, f), "utf8");
const mots = (t: string) => t.trim().split(/\s+/).length;
const texteDe = (html: string) =>
  html
    .replace(/<style[\s\S]*?<\/style>/g, " ")
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<svg[\s\S]*?<\/svg>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&#39;/g, "’")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");
/** Le prix de la Journée IA est LU de pricing.ts : l'interdit « prix en dur » ne vise que les sources. */
const sansPrix = (l: string[]) => l.filter((n) => !n.includes("1 490"));

async function rendreHub() {
  const { CorpsHub2027 } = await import("../Corps");
  const { carteHubSites } = await import("../CarteHubSites");
  return renderToStaticMarkup(<CorpsHub2027 carte={await carteHubSites()} />);
}
async function rendrePage(slug: (typeof SLUGS_GABARIT)[number]) {
  const { CorpsGabarit2027 } = await import("../Corps");
  return renderToStaticMarkup(<CorpsGabarit2027 slug={slug} />);
}

describe("source du texte", () => {
  it("aucune valeur interdite dans les chaînes de contenu-2027.ts (une à une)", () => {
    const chaines = textesDe(
      Object.fromEntries(Object.entries(contenu).filter(([, v]) => typeof v !== "function")),
    );
    expect(chaines.length).toBeGreaterThan(300);
    for (const c of chaines) expect(sansPrix(trouverInterdits(c)), c).toEqual([]);
    for (const c of textesDe(faqHub())) expect(sansPrix(trouverInterdits(c)), c).toEqual([]);
  });

  it("aucun prix tapé, aucun jargon, aucun délai, aucun chiffre de gain dans les sources du nouveau corps", () => {
    for (const f of ["contenu-2027.ts", "Corps.tsx", "jsonld-2027.ts", "meta-2027.ts"]) {
      // Hors META_PAGES (titres indexés gardés tels quels) et hors l'adresse « creer-saas-ia ».
      const src = sansCommentaires(lire(f))
        .split("export const META_PAGES")[0]!
        .replace(/creer-saas-ia|chatbot-rag/g, "");
      expect(src, f).not.toMatch(/1[\s\u00a0\u202f]?[46]90/);
      expect(src, f).not.toMatch(/\bRAG\b|\bSaaS\b|24[-\s]48|forfait|devis ferme|prix ferme/i);
    }
    // Le texte rendu seulement (le slug « creer-saas-ia » et le titre indexé de « plateforme-native » sont des adresses/titres gardés).
  });

  it("phrase citable ≤ 20 mots, titres de bénéfices ≤ 5 mots, 4 étapes, 5 questions, aucune durée", () => {
    expect(mots(contenu.HUB_BREF)).toBeLessThanOrEqual(20);
    for (const slug of SLUGS_GABARIT) {
      const p = PAGES[slug];
      expect(mots(p.bref), slug).toBeLessThanOrEqual(20);
      expect(p.ben, slug).toHaveLength(2);
      for (const b of p.ben) expect(mots(b.titre), `${slug} ${b.titre}`).toBeLessThanOrEqual(5);
      expect(p.etapes, slug).toHaveLength(4);
      expect(p.faq, slug).toHaveLength(5);
      for (const e of p.etapes)
        expect(e.titre + e.texte).not.toMatch(/\d+\s?(min|heure|jour|semaine|mois)/i);
      for (const q of p.faq) {
        expect(mots(q.r), q.q).toBeGreaterThanOrEqual(20);
        expect(mots(q.r), q.q).toBeLessThanOrEqual(70);
        if (q.lien) expect(q.r, q.q).toContain(q.lien.texte);
      }
    }
  });
});

describe("hub rendu", () => {
  it("un seul H1 (inchangé), marqueur data-refonte, aucun « main » imbriqué, feuille de la famille", async () => {
    const html = await rendreHub();
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    const h1 = texteDe(html.match(/<h1[\s\S]*?<\/h1>/)![0]);
    expect(h1.trim()).toBe(
      "Sites web IA : votre site répond à vos clients, même le soir et le week-end",
    );
    expect(html).toContain('data-refonte="2027"');
    expect(html).toContain('data-page="sites-web"');
    expect(html).not.toContain("<main");
    expect(html).toContain("/refonte/pages/sites-web.css");
    expect(html).toContain("data-en-bref");
  });

  it("le texte rendu ne porte aucune valeur interdite ; le prix de la Journée IA est celui de pricing.ts", async () => {
    const html = await rendreHub();
    expect(sansPrix(trouverInterdits(texteDe(sansLibelleSiege(html))))).toEqual([]);
    const t = texteDe(horsCarte(html));
    expect(t).not.toMatch(/Grenoble/);
    expect(t).toContain(formatTierPrice(JOURNEE_IA_TIER, "fr").replace(/\s+/g, " "));
    expect(t).not.toMatch(/outre-mer|étranger|garanti|satisfait ou remboursé|offert|cadeau/i);
    expect(t).not.toMatch(/\b\d+\s?%/);
  });

  it("le fichier partagé avec les pages filles n'importe pas la carte (poids JavaScript de 14 pages)", () => {
    const src = readFileSync(resolve(__dirname, "../Corps.tsx"), "utf8");
    expect(src).not.toMatch(/from "@\/components\/carte-france/);
  });

  it("13 liens vers les pages filles, les villes, et les liens du corps de l'ancienne page gardés", async () => {
    const html = await rendreHub();
    const hrefs = new Set([...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]!));
    for (const slug of SLUGS_GABARIT)
      expect(hrefs, slug).toContain(`/fr/sites-web-augmentes/${slug}`);
    for (const v of [
      "paris",
      "lyon",
      "marseille",
      "toulouse",
      "bordeaux",
      "nantes",
      "lille",
      "strasbourg",
      "rennes",
      "saint-etienne",
    ])
      expect(hrefs).toContain(`/fr/sites-web-augmentes/par-ville/${v}`);
    for (const h of [
      "/fr/formations",
      "/fr/un-a-un",
      "/fr/visibilite-entreprise",
      "/fr/implantations",
      "/fr/journee-ia",
      "/fr/implementation",
      "/fr/audit",
      "/fr/equipe/williams",
    ])
      expect(hrefs, h).toContain(h);
    expect([...html.matchAll(/href="\/fr\/appel[^"]*"/g)].length).toBeGreaterThanOrEqual(2);
  });

  it("FAQ visible = FAQPage, HowTo = étapes visibles", async () => {
    const html = await rendreHub();
    const t = texteDe(html);
    for (const q of faqHub()) {
      expect(t).toContain(q.q);
      expect(t).toContain(q.r.slice(0, 60));
    }
    const ld = jsonLdHub2027();
    const faq = ld.find((n) => (n as { "@type"?: string })["@type"] === "FAQPage") as {
      mainEntity: { name: string; acceptedAnswer: { text: string } }[];
    };
    expect(faq.mainEntity.map((m) => m.name)).toEqual(faqHub().map((q) => q.q));
    expect(faq.mainEntity.map((m) => m.acceptedAnswer.text)).toEqual(faqHub().map((q) => q.r));
    const types = ld.map((n) => (n as { "@type": unknown })["@type"]);
    expect(types).toEqual(["CollectionPage", "Service", "ItemList", "HowTo", "FAQPage"]);
    expect(JSON.stringify(ld)).not.toMatch(/"Offer"|AggregateRating|"price"/);
  });
});

describe.each(SLUGS_GABARIT)("gabarit : %s", (slug) => {
  it("un H1, 5 questions = FAQPage, aucune valeur interdite, liens sur disque", async () => {
    const html = await rendrePage(slug);
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    expect(html).toContain('data-page="sites-web-gabarit"');
    expect(html).not.toContain("<main");
    const t = texteDe(html);
    expect(sansPrix(trouverInterdits(t))).toEqual([]);
    expect(t).not.toMatch(/\bRAG\b|\bSaaS\b|garanti|\b\d+\s?%/i);
    const p = PAGES[slug];
    for (const q of p.faq) expect(t).toContain(q.q);
    // 5 questions + le repli « Toutes les questions » (maquette)
    expect((html.match(/<details/g) ?? []).length).toBe(6);
    const ld = jsonLdPage2027(p);
    const faq = ld.find((n) => (n as { "@type"?: string })["@type"] === "FAQPage") as {
      mainEntity: { name: string; acceptedAnswer: { text: string } }[];
    };
    expect(faq.mainEntity.map((m) => m.acceptedAnswer.text)).toEqual(p.faq.map((q) => q.r));
    expect((ld[0] as { name: string }).name).toBe(
      META_PAGES[slug].titre.replace(/ · Axion-IA\.com$/, ""),
    );
    for (const m of html.matchAll(/href="(\/fr[^"#?]*)/g)) {
      const h = m[1]!.replace(/^\/fr/, "") || "/";
      expect(lienResolu(h), m[1]).toBe(true);
    }
    expect(html).toContain(`/fr/contact?type=sites-web&amp;subType=${slug}`);
    // Régression de la relecture : la liste des voisines porte deux classes séparées.
    if (/sw-plat/.test(html)) expect(html).not.toContain("sw-platsw-plat-s");
  });
});

describe("page « sans refonte » : titres", () => {
  it("garde la virgule collée au mot d'accent, sans changer le texte du h1", async () => {
    const html = await rendrePage("sans-refonte");
    expect(html).toMatch(/<em class="acc">sans refonte<\/em>,<svg/);
    const h1 = /<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html)?.[1]?.replace(/<[^>]+>/g, "");
    expect(h1).toBe("Ajouter l’IA à son site sans refonte, quel qu’il soit");
  });
  it("ne titre pas les questions « pour Autre site »", async () => {
    const html = await rendrePage("sans-refonte");
    const h2 = /<h2[^>]*id="t-faq"[^>]*>([\s\S]*?)<\/h2>/.exec(html)?.[1]?.replace(/<[^>]+>/g, "");
    expect(h2).toBe("Questions sur l’assistant pour tout autre site");
  });
});

describe("titles et descriptions des 13 pages : inchangés", () => {
  it("META_PAGES = ce que dit chaque page.tsx", () => {
    for (const slug of SLUGS_GABARIT) {
      const src = readFileSync(resolve(DOSSIER, "..", slug, "page.tsx"), "utf8");
      expect(src, slug).toContain(`"${META_PAGES[slug].titre}"`);
      expect(src, slug).toContain(`"${META_PAGES[slug].description}"`);
    }
  });
});

describe("interrupteur et poids", () => {
  it("le hub et les 13 pages n'importent _v2027 que par await import, derrière pageNouvelle", () => {
    const pages = [
      resolve(DOSSIER, "../page.tsx"),
      ...SLUGS_GABARIT.map((s) => resolve(DOSSIER, "..", s, "page.tsx")),
    ];
    for (const f of pages) {
      const src = readFileSync(f, "utf8");
      expect(src, f).toMatch(/pageNouvelle\("sites-web(-gabarit)?", locale\)/);
      expect(src, f).toMatch(/await import\("(\.\.\/|\.\/)_v2027\//);
      expect(src, f).not.toMatch(/^\s*import\s[^;]*_v2027/m);
    }
  });

  it("aucun « use client » dans _v2027", () => {
    for (const f of ["Corps.tsx", "contenu-2027.ts", "jsonld-2027.ts", "meta-2027.ts"])
      expect(lire(f), f).not.toMatch(/["']use client["']/);
  });

  it("feuille de la famille : aucun hex, aucun rgba, toutes les règles sous .p27, aucune « menthe »", () => {
    const css = readFileSync(resolve(RACINE, "public/refonte/pages/sites-web.css"), "utf8").replace(
      /\/\*[\s\S]*?\*\//g,
      "",
    );
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|%23|rgba?\(|menthe/i);
    const selecteurs = [...css.matchAll(/([^{}@;]+)\{/g)]
      .map((m) => (m[1] ?? "").trim())
      .filter(Boolean)
      .filter((s) => !/^(?:from|to|\d+%|media\b.*|keyframes p27-[a-z-]+)$/.test(s))
      .flatMap((s) => s.split(","))
      .map((s) => s.trim())
      .filter((s) => s && !s.startsWith(".p27"));
    expect(selecteurs).toEqual([]);
  });

  it("chaque pictogramme et chaque figure utilisés existent dans public/", () => {
    const base = resolve(RACINE, "public/refonte/pages/sites-web");
    const sprite = readFileSync(resolve(base, "sprite.svg"), "utf8");
    const pics = new Set<string>([
      "t-chat",
      "i-arrow",
      ...contenu.HUB_TRIO.map((x) => x.pic),
      ...contenu.HUB_GARDE_FOUS.map((x) => x.pic),
      ...contenu.HUB_PAGE_BLANCHE.map((x) => x.pic),
      ...SLUGS_GABARIT.flatMap((s) => PAGES[s].ben.map((b) => b.pic)),
    ]);
    for (const id of pics) expect(sprite, id).toContain(`id="${id}"`);
    for (const f of [
      "site-et-assistant",
      "refaire",
      "ajouter",
      ...contenu.HUB_BRIQUES.map((b) => `brique-${b.slug}`),
    ])
      expect(existsSync(resolve(base, `${f}.svg`)), f).toBe(true);
  });
});
