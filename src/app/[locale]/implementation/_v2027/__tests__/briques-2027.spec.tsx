/**
 * Fiches « brique », index `par-fonction` / `par-techno` et tunnel `/simulateur` (v2027) :
 * valeurs interdites, liens sur disque, un seul H1, FAQ visible = JSON-LD, limites SEO, interrupteurs câblés, 0 JS client.
 */
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import {
  sansCommentaires,
  textesDe,
  trouverInterdits,
} from "../../../../../../tests/unit/refonte/outils/garde-valeurs";
import { lienResolu } from "../../../../../../tests/unit/refonte/outils/liens";
import { REFONTE } from "@/lib/refonte/pages";
import { BRIQUES } from "../contenu-2027";
import {
  FICHES_BRIQUES,
  INDEX_FONCTIONS,
  INDEX_TECHNO,
  descriptionBrique,
} from "../contenu-briques-2027";
import { CorpsBrique2027 } from "../CorpsBrique";
import { CorpsIndex2027 } from "../CorpsIndex";

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

const RACINE = resolve(__dirname, "../../../../../..");
const lire = (rel: string) => readFileSync(resolve(RACINE, rel), "utf8");
const DOSSIER = "src/app/[locale]/implementation/_v2027";

const texteRendu = (html: string) =>
  html
    .replace(/<script[\s\S]*?<\/script>/g, "\n")
    .replace(/<style[\s\S]*?<\/style>/g, "\n")
    .replace(/<[^>]+>/g, "\n")
    .replace(/&#x27;|&#39;/g, "’")
    .replace(/&amp;/g, "&");

/** Interdits propres à la commande : en plus du garde commun. */
const INTERDITS_C2 = /qualiopi|certifi[ée]|garanti|offert|grenoble|diagnostic\sia/i;
const AXION_SANS_COM = /Axion-IA(?!\.com)/;
const DELAI_RAPPORT = /jours?\s+ouvr|sous\s+\d+\s*jours|délai\s+de\s+rapport/i;

const pages: Array<[string, string]> = [
  ...FICHES_BRIQUES.map((f): [string, string] => [
    f.slug,
    renderToStaticMarkup(<CorpsBrique2027 slug={f.slug} />),
  ]),
  ["par-fonction", renderToStaticMarkup(<CorpsIndex2027 quel="fonction" />)],
  ["par-techno", renderToStaticMarkup(<CorpsIndex2027 quel="techno" />)],
];

describe("sources", () => {
  const fichiers = [
    "contenu-briques-2027.ts",
    "CorpsBrique.tsx",
    "CorpsIndex.tsx",
    "jsonld-briques-2027.ts",
    "meta-briques-2027.ts",
  ];
  for (const f of fichiers) {
    it(`${f} : aucune forme interdite, aucun « use client »`, () => {
      const src = lire(`${DOSSIER}/${f}`);
      expect(trouverInterdits(sansCommentaires(src))).toEqual([]);
      expect(src).not.toMatch(/["']use client["']/);
    });
  }
  it("tunnel : aucun « use client », aucune forme interdite", () => {
    const src = lire("src/app/[locale]/simulateur/_v2027/CorpsTunnel.tsx");
    expect(src).not.toMatch(/["']use client["']/);
    expect(trouverInterdits(sansCommentaires(src))).toEqual([]);
  });
});

describe("textes publics", () => {
  const tout = [
    ...textesDe(FICHES_BRIQUES),
    ...textesDe(INDEX_FONCTIONS),
    ...textesDe(INDEX_TECHNO),
  ].join("\n");
  it("aucun interdit de la commande, aucun délai chiffré, aucun prix", () => {
    expect(tout).not.toMatch(INTERDITS_C2);
    expect(tout).not.toMatch(AXION_SANS_COM);
    expect(tout).not.toMatch(DELAI_RAPPORT);
    expect(tout).not.toMatch(
      /\d+\s*(?:à|-)\s*\d+\s*semaines|\b48\s?h|vous payez une fois|abonnement|forfait|sans migration|€/i,
    );
  });
});

describe("rendu", () => {
  for (const [nom, html] of pages) {
    it(`${nom} : un seul H1, aucune forme interdite, marqueur 2027, aucun interdit de la commande`, () => {
      expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
      expect(html).toContain('data-refonte="2027"');
      expect(html).not.toContain("<main");
      const t = texteRendu(html);
      expect(trouverInterdits(t)).toEqual([]);
      expect(t).not.toMatch(INTERDITS_C2);
      expect(t).not.toMatch(AXION_SANS_COM);
      expect(t).not.toMatch(DELAI_RAPPORT);
    });

    it(`${nom} : chaque lien interne est une page sur disque ou une redirection`, () => {
      const hrefs = [...html.matchAll(/<a [^>]*href="(\/[^"]*)"/g)].map((m) => m[1] ?? "");
      expect(hrefs.length).toBeGreaterThan(8);
      for (const h of new Set(hrefs)) {
        expect(lienResolu(h.replace(/^\/fr(?=\/|$)/, "") || "/"), h).toBe(true);
      }
    });

    it(`${nom} : appel préchargé, fin illustrée, mention de rédaction`, () => {
      expect(html).toContain('href="/fr/appel"');
      expect(html).toContain("plausible-event-depuis=mise-en-place-");
      expect(html).not.toMatch(/\/appel\?depuis=/);
      expect(html).toContain("/refonte/pages/mise-en-place/nuit-d.svg");
      expect(html).toContain("avec l’aide d’une IA");
    });
  }

  for (const f of FICHES_BRIQUES) {
    const html = pages.find(([n]) => n === f.slug)?.[1] ?? "";
    it(`${f.slug} : FAQ visible = FAQPage, 4 étapes, 3 bénéfices, exemple fictif`, () => {
      const visibles = [...html.matchAll(/<summary data-faq-q[^>]*>(.*?)<\/summary>/g)].map(
        (m) => m[1] ?? "",
      );
      const blocs = [
        ...html.matchAll(/<script type="application\/ld\+json"[^>]*>(.*?)<\/script>/g),
      ].map((m) => JSON.parse(m[1] ?? "{}") as Record<string, unknown>);
      const noeuds = blocs.flatMap((b) => (b["@graph"] as Array<Record<string, unknown>>) ?? [b]);
      const faq = noeuds.filter((n) => n["@type"] === "FAQPage");
      expect(faq).toHaveLength(1);
      const questions = (faq[0] as unknown as { mainEntity: Array<{ name: string }> }).mainEntity;
      const decode = (x: string) => x.replace(/&#x27;|&#39;/g, "’").replace(/&amp;/g, "&");
      expect(questions.map((q) => q.name)).toEqual(visibles.map(decode));
      expect(visibles).toHaveLength(4);
      expect(html.match(/<details class="mp-card"/g)).toHaveLength(3);
      expect(html.match(/<ol class="mp-etapes4">[\s\S]*?<\/ol>/)?.[0].match(/<li>/g)).toHaveLength(
        4,
      );
      expect(html).toContain("Exemple fictif");
      expect(html).toContain('id="etapes"');
    });
  }

  it("index : 8 fonctions, 9 briques liées", () => {
    const fo = pages.find(([n]) => n === "par-fonction")?.[1] ?? "";
    expect(fo.match(/href="\/fr\/implementation\/par-fonction\/[a-z-]+"/g)).toHaveLength(8);
    const te = pages.find(([n]) => n === "par-techno")?.[1] ?? "";
    for (const b of BRIQUES) expect(te).toContain(`/fr/implementation/${b.slug}"`);
  });

  it("brique inconnue : 404", () => {
    expect(() => renderToStaticMarkup(<CorpsBrique2027 slug="inconnue" />)).toThrow(
      "NEXT_NOT_FOUND",
    );
  });
});

describe("SEO", () => {
  it("couvre les neuf briques du hub, dans l'ordre d'écriture libre", () => {
    expect(FICHES_BRIQUES.map((f) => f.slug).sort()).toEqual(BRIQUES.map((b) => b.slug).sort());
  });

  it("title ≤ 60, méta 80-155, En bref ≤ 50 mots avec « Axion-IA.com », 4 questions propres de 35 à 65 mots", () => {
    const questions = new Set<string>();
    for (const f of FICHES_BRIQUES) {
      expect(f.title.length, f.slug).toBeLessThanOrEqual(60);
      expect(f.title.endsWith(" · Axion-IA.com"), f.slug).toBe(true);
      expect(descriptionBrique(f).length, f.slug).toBeGreaterThanOrEqual(80);
      expect(descriptionBrique(f).length, f.slug).toBeLessThanOrEqual(155);
      expect(f.enBref, f.slug).toContain("Axion-IA.com");
      expect(f.enBref.split(/\s+/).length, f.slug).toBeLessThanOrEqual(50);
      expect(f.faq, f.slug).toHaveLength(4);
      for (const q of f.faq) {
        expect(questions.has(q.q), `${f.slug} : ${q.q}`).toBe(false);
        questions.add(q.q);
        const mots = q.r.split(/\s+/).length;
        expect(mots, `${f.slug} : ${q.q}`).toBeGreaterThanOrEqual(35);
        expect(mots, `${f.slug} : ${q.q}`).toBeLessThanOrEqual(65);
      }
    }
    const titres = FICHES_BRIQUES.map((f) => f.title);
    expect(new Set(titres).size).toBe(titres.length);
  });

  it("index : title ≤ 60, méta 80-170 (V3b : celles de l’ancienne page)", () => {
    for (const m of [INDEX_FONCTIONS, INDEX_TECHNO]) {
      expect(m.title.length).toBeLessThanOrEqual(60);
      expect(m.description.length).toBeGreaterThanOrEqual(80);
      expect(m.description.length).toBeLessThanOrEqual(170);
    }
  });
});

describe("interrupteurs", () => {
  const cas: Array<[string, string, string]> = [
    ...FICHES_BRIQUES.map((f): [string, string, string] => [
      `src/app/[locale]/implementation/${f.slug}/page.tsx`,
      "mise-en-place-brique",
      "./_v2027/Corps",
    ]),
    // Grille qualité du 22/12 : chaque page a son corps (`<route>/_v2027/Corps.tsx`), cf. famille/__tests__.
    [
      "src/app/[locale]/implementation/par-fonction/page.tsx",
      "mise-en-place-index",
      "./_v2027/Corps",
    ],
    [
      "src/app/[locale]/implementation/par-techno/page.tsx",
      "mise-en-place-index",
      "./_v2027/Corps",
    ],
    ["src/app/[locale]/simulateur/page.tsx", "simulateur-tunnel", "./_v2027/CorpsTunnel"],
  ];
  for (const [fichier, cle, corps] of cas) {
    it(`${fichier} : pageNouvelle("${cle}") et import dynamique seulement`, () => {
      const src = sansCommentaires(lire(fichier));
      expect(src).toContain(`pageNouvelle("${cle}"`);
      expect(src).toContain(`await import("${corps}")`);
      expect(src).not.toMatch(/^import .*_v2027/m);
    });
  }
  it("clés de pages.ts : briques, index et tunnel « nouvelle » (allumés)", () => {
    const pages_ = REFONTE.pages as Record<string, string>;
    for (const k of ["mise-en-place-brique", "mise-en-place-index", "simulateur-tunnel"])
      expect(pages_[k], k).toBe("nouvelle");
  });
  it("feuille du tunnel : fond mocha posé, et chaque classe `sm-` du corps y a sa règle", () => {
    const css = lire("public/refonte/pages/simulateur-tunnel.css");
    expect(css).toMatch(/\.p27 \.sm-tun \{[^}]*background: var\(--color-mocha\)/);
    const corps = lire("src/app/[locale]/simulateur/_v2027/CorpsTunnel.tsx");
    const classes = [...corps.matchAll(/className="([^"]+)"/g)].flatMap((m) => m[1]!.split(" "));
    // `sm-hero` et `sm-maj` accompagnent toujours une classe du tunnel, qui porte la règle.
    for (const c of classes.filter(
      (k) => k.startsWith("sm-") && !["sm-hero", "sm-maj"].includes(k),
    ))
      expect(css, c).toMatch(new RegExp(`\\.${c}\\b(?!-)`));
  });
  it("le tunnel reste noindex (layout et métadonnées inchangés)", () => {
    expect(lire("src/app/[locale]/simulateur/layout.tsx")).toContain("index: false");
    expect(lire("src/app/[locale]/simulateur/page.tsx")).toContain("index: false");
  });
});

describe("feuille du tunnel", () => {
  const css = lire("public/refonte/pages/simulateur-tunnel.css");
  it("aucun hex, aucun rgba, toutes les règles sous .p27, petite", () => {
    const sans = css.replace(/\/\*[\s\S]*?\*\//g, "");
    expect(sans).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(/);
    expect(gzipSync(css).length).toBeLessThanOrEqual(2 * 1024);
    const sel = [...sans.matchAll(/(?:^|[}\n{])\s*([^@{}\n][^{}]*)\{/g)].map((m) => m[1] ?? "");
    for (const liste of sel)
      for (const x of liste.split(",")) expect(x.trim().startsWith(".p27"), x).toBe(true);
  });
});
