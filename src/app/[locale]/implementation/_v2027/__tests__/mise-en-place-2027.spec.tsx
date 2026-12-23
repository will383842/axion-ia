/**
 * « Mise en place de l'IA » v2027 (hub + gabarit par fonction) :
 * valeurs interdites, aucun prix tapé, liens sur disque, un seul H1, FAQ visible = JSON-LD, titres et méta dans les
 * limites, catalogue partagé respecté (adresses, ordre, nombre d'automatisations), interrupteur câblé dans les 2 pages.
 */
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import { AUTOMATISATIONS } from "@/content/automatisations";
import {
  sansCommentaires,
  textesDe,
  trouverInterdits,
} from "../../../../../../tests/unit/refonte/outils/garde-valeurs";
import { lienResolu } from "../../../../../../tests/unit/refonte/outils/liens";
import {
  BRIQUES,
  FONCTIONS,
  HUB,
  deductionHub,
  descriptionFonction,
  faqHub,
} from "../contenu-2027";
import { CorpsHub2027 } from "../CorpsHub";
import { CorpsFonction2027 } from "../CorpsFonction";

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

const RACINE = resolve(__dirname, "../../../../../..");
const lire = (rel: string) => readFileSync(resolve(RACINE, rel), "utf8");
const DOSSIER = "src/app/[locale]/implementation/_v2027";
/** Le prix est LU dans `pricing.ts` : il apparaît au rendu, jamais dans les sources de la famille. */
const SANS_PRIX_RENDU = (liste: string[]) => liste.filter((x) => !x.startsWith("prix en chiffres"));

const texteRendu = (html: string) =>
  html
    .replace(/<script[\s\S]*?<\/script>/g, "\n")
    .replace(/<style[\s\S]*?<\/style>/g, "\n")
    .replace(/<[^>]+>/g, "\n")
    .replace(/&#x27;|&#39;/g, "’")
    .replace(/&amp;/g, "&");

const pages: Array<[string, string]> = [
  ["hub", renderToStaticMarkup(await CorpsHub2027())],
  ...FONCTIONS.map((f): [string, string] => [
    f.slug,
    renderToStaticMarkup(<CorpsFonction2027 slug={f.slug} />),
  ]),
];

describe("sources de la famille (sans commentaires)", () => {
  const fichiers = [
    "contenu-2027.ts",
    "CorpsHub.tsx",
    "CorpsFonction.tsx",
    "jsonld-2027.ts",
    "meta-2027.ts",
  ];
  for (const f of fichiers) {
    it(`${f} : aucune forme interdite, aucun prix tapé`, () => {
      expect(trouverInterdits(sansCommentaires(lire(`${DOSSIER}/${f}`)))).toEqual([]);
    });
  }

  it("aucun « use client » dans _v2027", () => {
    for (const f of [...fichiers, "pictos.tsx"]) {
      expect(lire(`${DOSSIER}/${f}`)).not.toMatch(/["']use client["']/);
    }
  });

  it("interdits propres : délai chiffré, « vous payez une fois », « pas d'abonnement »", () => {
    const tout = [
      ...textesDe(HUB),
      ...textesDe(faqHub()),
      ...textesDe(FONCTIONS),
      ...textesDe(BRIQUES),
      ...textesDe(deductionHub()),
    ].join("\n");
    expect(tout).not.toMatch(
      /\d+\s*(?:à|-)\s*\d+\s*semaines|\b48\s?h|vous payez une fois|c['’]est à vous/i,
    );
    expect(tout).not.toMatch(/pas d['’]abonnement|sans abonnement|forfait|abonnement seul/i);
    expect(tout).not.toMatch(/\btrès\s+vite\b/i);
  });
});

describe("rendu", () => {
  for (const [nom, html] of pages) {
    it(`${nom} : un seul H1, aucune forme interdite, marqueur 2027`, () => {
      expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
      expect(html).toContain('data-refonte="2027"');
      expect(html).not.toContain("<main");
      expect(SANS_PRIX_RENDU(trouverInterdits(texteRendu(html)))).toEqual([]);
    });

    it(`${nom} : FAQ visible = FAQPage, même ordre`, () => {
      const visibles = [...html.matchAll(/<summary data-faq-q[^>]*>(.*?)<\/summary>/g)].map(
        (m) => m[1] ?? "",
      );
      const blocs = [
        ...html.matchAll(/<script type="application\/ld\+json"[^>]*>(.*?)<\/script>/g),
      ].map(
        (m) =>
          JSON.parse(m[1] ?? "{}") as { "@graph"?: Array<Record<string, unknown>> } & Record<
            string,
            unknown
          >,
      );
      const noeuds = blocs.flatMap((b) => b["@graph"] ?? [b]);
      const faq = noeuds.filter((n) => n["@type"] === "FAQPage");
      expect(faq).toHaveLength(1);
      const questions = (faq[0] as { mainEntity: Array<{ name: string }> }).mainEntity;
      const decode = (x: string) => x.replace(/&#x27;|&#39;/g, "’").replace(/&amp;/g, "&");
      expect(questions.map((q) => q.name)).toEqual(visibles.map(decode));
      expect(visibles.length).toBeGreaterThanOrEqual(4);
    });

    it(`${nom} : chaque lien interne est une page sur disque ou une redirection`, () => {
      const hrefs = [...html.matchAll(/<a [^>]*href="(\/[^"]*)"/g)].map((m) => m[1] ?? "");
      expect(hrefs.length).toBeGreaterThan(8);
      for (const h of new Set(hrefs)) {
        const sans = h.replace(/^\/fr(?=\/|$)/, "") || "/";
        expect(lienResolu(sans), h).toBe(true);
      }
    });

    it(`${nom} : une seule adresse d'appel préchargée, texte d'appel du registre`, () => {
      expect(html).toContain('href="/fr/appel"');
      expect(html).toContain("plausible-event-depuis=mise-en-place");
      expect(html).not.toMatch(/\/appel\?depuis=/);
      expect(html).not.toMatch(/Diagnostic IA/i);
    });
  }

  it("hub : 8 fonctions et 9 briques liées, prix et déduction lus dans les sources", () => {
    const html = pages[0]?.[1] ?? "";
    for (const f of FONCTIONS) expect(html).toContain(`/fr/implementation/par-fonction/${f.slug}"`);
    for (const b of BRIQUES) expect(html).toContain(`/fr/implementation/${b.slug}"`);
    expect(html).toMatch(/1\s490\s€\sHT|1&nbsp;490/);
    expect(html).toContain("conditions-generales#article-47");
  });

  it("hub : ordre de la maquette, H1/H2, 36 pictos de briques, Exemple fictif, Exclusions, fin illustrée", () => {
    const html = pages[0]?.[1] ?? "";
    const ids = [...html.matchAll(/<section[^>]*\sid="([^"]+)"/g)].map((m) => m[1]);
    expect(ids).toEqual([
      "chemin",
      "deduction",
      "fonctions",
      "briques",
      "main",
      "questions",
      "appel-final",
      // Refonte GEO lot 3 : questions de l'ancienne page, en bas, dans un bloc replié.
      "autres-questions",
    ]);
    expect(texteRendu(html)).toContain("la même équipe produit");
    expect(texteRendu(html)).toContain("Du constat aux");
    expect(texteRendu(html)).toContain("Vos questions sur la mise en");
    expect(texteRendu(html)).toContain("Exclusions");
    expect(texteRendu(html)).toContain("Exemple fictif");
    expect(texteRendu(html)).toContain("Une question\u00a0? Nous écrire");
    expect(texteRendu(html)).toContain("avec l’aide d’une IA");
    expect(html).toContain("19 décembre 2026");
    const briques = html.match(/<nav class="tel-c tel-c2 mp-briques"[\s\S]*?<\/nav>/)?.[0] ?? "";
    expect(briques.match(/<svg/g)).toHaveLength(36);
    expect(html).toContain("/refonte/pages/mise-en-place/carte-mise-en-place.svg");
    expect(html).toContain("/refonte/pages/mise-en-place/nuit-d.svg");
    expect(html).toContain("/refonte/pages/mise-en-place/nuit-m.svg");
    expect(html).toContain("gratuit et sans engagement");
    expect(html.match(/Réserver un appel/g)).toHaveLength(2);
  });

  it("fonction : héros illustré, Exemple fictif, fin illustrée, un seul bouton d’appel en bas", () => {
    for (const [nom, html] of pages.slice(1)) {
      expect(html, nom).toContain("Exemple fictif");
      expect(html, nom).toContain("/refonte/pages/mise-en-place/nuit-d.svg");
      expect(html, nom).toContain("Une question\u00a0? Nous écrire");
      expect(html, nom).toContain("avec l’aide d’une IA");
      expect(html, nom).toContain("/fr/demande-devis");
      expect(html.match(/Réserver un appel/g), nom).toHaveLength(2);
    }
    const sc = pages.find(([n]) => n === "service-client")?.[1] ?? "";
    expect(texteRendu(sc)).toContain("la même équipe répond");
    expect(texteRendu(sc)).toContain("L’IA dans vos autres");
    expect(texteRendu(sc)).toContain("Accueil des appels");
  });

  it("images de la famille présentes sur disque", () => {
    for (const f of ["carte-mise-en-place", "nuit-d", "nuit-m"])
      expect(() => lire(`public/refonte/pages/mise-en-place/${f}.svg`)).not.toThrow();
  });

  it("fonction inconnue : 404", () => {
    expect(() => renderToStaticMarkup(<CorpsFonction2027 slug="inconnue" />)).toThrow(
      "NEXT_NOT_FOUND",
    );
  });
});

describe("SEO", () => {
  it("hub : title ≤ 60, description 80-160, H1 porte l'intention", () => {
    expect(HUB.title.length).toBeLessThanOrEqual(60);
    expect(HUB.description.length).toBeGreaterThanOrEqual(80);
    expect(HUB.description.length).toBeLessThanOrEqual(160);
    const h1 =
      typeof HUB.h1 === "string" ? HUB.h1 : `${HUB.h1.avant}${HUB.h1.accent}${HUB.h1.apres ?? ""}`;
    expect(h1).toMatch(/Mise en place de l’IA/);
  });

  it("fonctions : title ≤ 60, méta ≤ 155, H1 « … et IA : la même équipe … », En bref ≤ 45 mots, 4 questions propres", () => {
    const questions = new Set<string>();
    for (const f of FONCTIONS) {
      expect(f.title.length, f.slug).toBeLessThanOrEqual(60);
      expect(descriptionFonction(f).length, f.slug).toBeLessThanOrEqual(155);
      expect(descriptionFonction(f).length, f.slug).toBeGreaterThanOrEqual(80);
      expect(`${f.h1.avant}${f.h1.accent}${f.h1.apres}`, f.slug).toMatch(
        /^.+ et IA\s:\sla même équipe .+\.$/,
      );
      expect(f.enBref.split(/\s+/).length, f.slug).toBeLessThanOrEqual(45);
      expect(f.faq, f.slug).toHaveLength(4);
      for (const q of f.faq) {
        expect(questions.has(q.q), `${f.slug} : ${q.q}`).toBe(false);
        questions.add(q.q);
        const mots = q.r.split(/\s+/).length;
        expect(mots, `${f.slug} : ${q.q}`).toBeGreaterThanOrEqual(40);
        expect(mots, `${f.slug} : ${q.q}`).toBeLessThanOrEqual(60);
      }
    }
  });

  it("une seule description et un seul title par page (aucun doublon)", () => {
    const titres = FONCTIONS.map((f) => f.title);
    expect(new Set(titres).size).toBe(titres.length);
    const descriptions = FONCTIONS.map(descriptionFonction);
    expect(new Set(descriptions).size).toBe(descriptions.length);
  });
});

describe("catalogue partagé (adresses, ordre, nombre)", () => {
  it("mêmes fonctions, même ordre, même nombre d'automatisations que `automatisations.ts`", () => {
    expect(FONCTIONS.map((f) => f.slug)).toEqual(AUTOMATISATIONS.map((a) => a.slug));
    for (const a of AUTOMATISATIONS) {
      const f = FONCTIONS.find((x) => x.slug === a.slug);
      expect(f?.tuiles.length, a.slug).toBe(a.fr.items.length);
      expect(a.pathFr).toBe(`/implementation/par-fonction/${a.slug}`);
    }
  });
});

describe("interrupteur câblé dans les deux pages", () => {
  const cas: Array<[string, string, string]> = [
    ["src/app/[locale]/implementation/page.tsx", "mise-en-place", "./_v2027/CorpsHub"],
    [
      "src/app/[locale]/implementation/par-fonction/[slug]/page.tsx",
      "mise-en-place-fonction",
      "./_v2027/Corps",
    ],
  ];
  for (const [fichier, cle, corps] of cas) {
    it(`${fichier} : pageNouvelle("${cle}") et import dynamique seulement`, () => {
      const src = sansCommentaires(lire(fichier));
      expect(src).toContain(`pageNouvelle("${cle}"`);
      expect(src).toContain(`await import("${corps}")`);
      expect(src).not.toMatch(/^import .*_v2027/m);
    });
  }
});

describe("feuille de page", () => {
  const css = lire("public/refonte/pages/mise-en-place.css");
  it("aucun hex, aucun rgba, toutes les règles sous .p27, ≤ 12 Ko gzip", () => {
    const sans = css.replace(/\/\*[\s\S]*?\*\//g, "");
    expect(sans).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(/);
    expect(sans).not.toMatch(/menthe/i);
    expect(gzipSync(css).length).toBeLessThanOrEqual(12 * 1024);
    // chaque sélecteur (hors @media / @keyframes) commence par .p27
    const sel = [...sans.matchAll(/(?:^|[}\n{])\s*([^@{}\n][^{}]*)\{/g)].map((m) => m[1] ?? "");
    for (const liste of sel)
      for (const x of liste.split(",").filter((y) => !/^\s*(?:from|to|\d+%)\s*$/.test(y)))
        expect(x.trim().startsWith(".p27"), x).toBe(true);
  });
  it("aucun texte sous 16 px (font-size / font en rem fixes)", () => {
    for (const m of css.matchAll(/font(?:-size)?:\s*(?:\d+\s+)?(\.?\d*\.?\d+)rem/g))
      expect(Number(m[1])).toBeGreaterThanOrEqual(1);
  });
});
