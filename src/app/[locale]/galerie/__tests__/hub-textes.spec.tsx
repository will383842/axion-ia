// @vitest-environment node
/**
 * G9-11, PR-4 — les textes du hub passent les contrôles de la PR-1, et la page
 * les rend avec un seul H1, une FAQ identique à son `FAQPage` et ses liens.
 */
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    imageAsset: {
      findMany: vi.fn().mockResolvedValue([]),
      count: vi.fn().mockResolvedValue(0),
      groupBy: vi.fn().mockResolvedValue([]),
    },
  },
}));

vi.mock("next/navigation", () => ({
  permanentRedirect: () => {
    throw new Error("NEXT_REDIRECT");
  },
  notFound: () => {
    throw new Error("NEXT_HTTP_ERROR_FALLBACK;404");
  },
}));

vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children?: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

vi.mock("@/components/galerie/GalleryGrid", () => ({ GalleryGrid: () => null }));

import { controlerFiche, type FicheReecrite } from "@/server/image-bank/reecriture/controles-fiche";
import {
  LIENS,
  LIENS_SERVICE_PAR_MODULE,
  estLienAutorise,
} from "@/server/image-bank/reecriture/faits-autorises";
import { controlerUnicite } from "@/server/image-bank/reecriture/unicite";
import { MODULE_LABELS_FR, type Module } from "@/server/image-bank/taxonomy";

import GalleryIndexPage from "../page";
import { HUB_PAR_THEME_FR, contenuRegion } from "../hub-contenu-vues";
import { INTROS_SECTIONS_FR } from "../hub-contenu";
import { THEMES } from "@/content/galerie/classement";
import { REGIONS_AVEC_VILLES } from "@/lib/galerie/villes-par-region";
import {
  CONTEXTE_MODULE_FR,
  HUB_GENERAL_FR,
  HUB_PAR_MODULE_FR,
  LIBELLES_PUBLICS_FR,
  LIEN_VILLES,
  OFFRES_HUB,
  TITRES_SECTIONS,
  type ContenuHub,
} from "../hub-contenu";

vi.mock("@/lib/refonte/choix", () => ({
  pageNouvelle: async () => false,
  avecApercu: (_: string, meta: unknown) => meta,
}));

const VUES: Array<[string, ContenuHub]> = [
  ["general", HUB_GENERAL_FR],
  ...Object.entries(HUB_PAR_MODULE_FR),
];

/** Textes communs : contrôlés au régime le plus strict (aucun jargon toléré). */
const TEXTES_COMMUNS = [
  ...Object.values(TITRES_SECTIONS),
  ...Object.values(LIBELLES_PUBLICS_FR),
  ...OFFRES_HUB.flatMap((o) => [o.nom, o.texte]),
  LIEN_VILLES.nom,
  ...Object.values(CONTEXTE_MODULE_FR).flatMap((c) => [c.label, c.blurb, c.cta]),
];

/** Une vue du hub sous la forme d'une fiche ; `alt` et légende n'existent pas ici. */
function enFiche(vue: ContenuHub): FicheReecrite {
  return {
    title: vue.h1,
    alt: `Rubrique de la galerie : ${vue.h1}`,
    caption: vue.h1,
    description: vue.intro,
    aiSummary: vue.intro.slice(0, vue.intro.indexOf("?") + 1),
    metaTitle: vue.titre,
    metaDescription: vue.meta,
    ogTitle: vue.titre,
    ogDescription: vue.meta,
    embedTitle: vue.h1,
    keywordsPrimary: vue.h1,
    keywordsSecondary: TEXTES_COMMUNS,
    faq: vue.faq.map((q) => ({ question: q.question, reponse: q.answer })),
    // « partout en France » exige le lien des implantations dans une fiche.
    liens: [...OFFRES_HUB.map((o) => o.href), LIEN_VILLES.href],
    angle: {
      profil: "TPE",
      situation: "dirigeant qui découvre l'IA",
      secteur: "commerce",
      processus: ["devis-relances"],
      offre: "journeeIa",
    },
  };
}

const contexte = (nom: string) => ({
  slug: `hub-${nom}`,
  module: (nom === "general" ? "graphique" : nom) as Module,
  villeSlug: null,
  // Le hub n'est pas une fiche : la limite de 20 mots par phrase ne le vise pas.
  phrasesLibres: true,
});

describe("textes du hub — contrôles de la PR-1", () => {
  it("chaque rubrique a ses textes", () => {
    expect(Object.keys(HUB_PAR_MODULE_FR).sort()).toEqual(Object.keys(MODULE_LABELS_FR).sort());
  });

  it.each(VUES)("%s : aucun manquement", (nom, vue) => {
    expect(controlerFiche(enFiche(vue), contexte(nom))).toEqual([]);
  });

  it.each(VUES)("%s : introduction de 80 à 120 mots, 3 questions", (_nom, vue) => {
    const mots = vue.intro.split(/\s+/).length;
    expect(mots).toBeGreaterThanOrEqual(80);
    expect(mots).toBeLessThanOrEqual(120);
    expect(vue.faq).toHaveLength(3);
  });

  it.each(VUES)("%s : textes propres à la vue (unicité)", (nom, vue) => {
    const toutes = VUES.map(([n, v]) => ({ ...enFiche(v), slug: n }));
    expect(controlerUnicite({ ...enFiche(vue), slug: nom }, toutes)).toEqual([]);
  });

  it("liens en liste blanche, page service de chaque rubrique présente", () => {
    const liens = OFFRES_HUB.map((o) => o.href);
    for (const lien of [...liens, LIEN_VILLES.href]) expect(estLienAutorise(lien)).toBe(true);
    for (const services of Object.values(LIENS_SERVICE_PAR_MODULE)) {
      expect(liens).toEqual(expect.arrayContaining([...services]));
    }
    expect(liens).toContain(LIENS.journeeIa);
  });
});

// L6 — textes des vues « voir tout » par thème et par région.
const VUES_L6: Array<[string, ContenuHub]> = [
  ...Object.entries(HUB_PAR_THEME_FR).map(([k, v]) => [`theme ${k}`, v] as [string, ContenuHub]),
  ...REGIONS_AVEC_VILLES.map(
    (r) => [`région ${r}`, contenuRegion(r) as ContenuHub] as [string, ContenuHub],
  ),
];

describe("textes des vues par thème et par région (L6)", () => {
  it("un texte par tâche de la mise en place, et par région avec des villes", () => {
    const taches = THEMES.filter((t) => t.module === "implementations").map((t) => t.theme);
    expect(Object.keys(HUB_PAR_THEME_FR).sort()).toEqual([...(taches as string[])].sort());
    for (const [, v] of VUES_L6) expect(v).toBeTruthy();
  });

  it.each(VUES_L6)("%s : aucun manquement aux contrôles de la PR-1", (nom, vue) => {
    expect(
      controlerFiche(enFiche(vue), contexte(nom.startsWith("theme") ? "implementations" : "ville")),
    ).toEqual([]);
  });

  it.each(VUES_L6)("%s : introduction de 80 à 120 mots, 3 questions", (_nom, vue) => {
    const mots = vue.intro.split(/\s+/).length;
    expect(mots).toBeGreaterThanOrEqual(80);
    expect(mots).toBeLessThanOrEqual(120);
    expect(vue.faq.length).toBeGreaterThanOrEqual(2);
    expect(vue.faq.length).toBeLessThanOrEqual(3);
  });

  it.each(VUES_L6)("%s : ni chiffre, ni Grenoble, ni IA qui « génère »", (_nom, vue) => {
    const tout = [
      vue.h1,
      vue.titre,
      vue.meta,
      vue.intro,
      ...vue.faq.flatMap((q) => [q.question, q.answer]),
    ].join(" ");
    expect(tout).not.toMatch(/\d/);
    expect(tout).not.toMatch(/grenobl/i);
    expect(tout).not.toMatch(/g[ée]n[èe]re|g[ée]n[ée]r[ée]e? par/i);
    expect(tout).not.toMatch(/€|euros?|gratuit|garanti/i);
  });

  it("les textes de thème sont propres à chaque thème (unicité)", () => {
    const fiches = Object.entries(HUB_PAR_THEME_FR).map(([n, v]) => ({ ...enFiche(v), slug: n }));
    for (const f of fiches) expect(controlerUnicite(f, fiches)).toEqual([]);
  });

  it("les phrases d'introduction des sections du hub sont sans chiffre ni Grenoble", () => {
    for (const phrase of Object.values(INTROS_SECTIONS_FR)) {
      expect(phrase).not.toMatch(/\d|grenobl/i);
    }
    for (const t of THEMES) expect(INTROS_SECTIONS_FR[t.cle], t.cle).toBeTruthy();
  });
});

const decoder = (html: string): string => html.replace(/&#x27;/g, "'").replace(/&amp;/g, "&");

async function rendre(recherche: { module?: string }): Promise<string> {
  return renderToStaticMarkup(
    (await GalleryIndexPage({
      params: Promise.resolve({ locale: "fr" as const }),
      searchParams: Promise.resolve(recherche),
    })) as ReactNode,
  );
}

type Noeud = Record<string, unknown> & { "@type": string };

function graphe(html: string): Noeud[] {
  const brut = /<script type="application\/ld\+json">(.*?)<\/script>/s.exec(html)?.[1] ?? "{}";
  return (JSON.parse(brut) as { "@graph": Noeud[] })["@graph"];
}

describe("page du hub", () => {
  it.each([{ rubrique: undefined }, { rubrique: "audits" }])(
    "%o : un H1, H2 puis H3, FAQ identique au JSON-LD",
    async ({ rubrique }) => {
      const html = await rendre(rubrique ? { module: rubrique } : {});
      const vue = rubrique ? HUB_PAR_MODULE_FR.audits : HUB_GENERAL_FR;
      const niveaux = [...html.matchAll(/<h([1-6])[\s>]/g)].map((m) => Number(m[1]));
      // Le hub nu est un sommaire par thème : sa structure est contrôlée par `hub-sections.spec.tsx`.
      if (rubrique) expect(niveaux).toEqual([1, 2, 2, 2, 3, 3, 3]);

      const noeuds = graphe(html);
      const types = noeuds.flatMap((n) => [n["@type"]].flat());
      // Le hub nu n'a d'`ItemList` que pour les sections qui ont des images (base vide ici).
      expect(types).toEqual(
        expect.arrayContaining(
          rubrique ? ["CollectionPage", "ItemList", "FAQPage"] : ["CollectionPage", "FAQPage"],
        ),
      );
      const faq = noeuds.find((n) => n["@type"] === "FAQPage")?.["mainEntity"] as Array<{
        name: string;
        acceptedAnswer: { text: string };
      }>;
      expect(faq.map((q) => ({ question: q.name, answer: q.acceptedAnswer.text }))).toEqual(
        vue.faq,
      );
      const visible = decoder(html);
      for (const q of vue.faq) {
        expect(visible).toContain(`>${q.question}</h3>`);
        expect(visible).toContain(`>${q.answer}</p>`);
      }
      for (const o of OFFRES_HUB) expect(html).toContain(`href="${o.href}"`);
    },
  );
});
