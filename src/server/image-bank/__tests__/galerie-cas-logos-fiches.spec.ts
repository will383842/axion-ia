// @vitest-environment node
//
// Lot « banque-cas-logos-2026-12 » : 4 visuels de cas concrets et 4 logos d'Axion-IA.com.
// Contrôle les longueurs, l'absence de doublon avec les autres lots, le volume de texte utile,
// la graphie du nom, les promesses interdites et la présence des fichiers sources dans le dépôt.

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { controlerUnicite, type FicheComparee } from "../reecriture/unicite";
import { trouverJargon } from "../reecriture/jargon";
import { forbiddenClaimsFor } from "../utils/forbidden-claims";

const DOSSIER = join(process.cwd(), "docs", "image-bank");
const LOT = "banque-cas-logos-2026-12/fiches.json";
const AUTRES = [
  "banque-2026-12/fiches.json",
  "banque-archi-2026-12/fiches.json",
  "banque-services-2026-12/fiches.json",
  "banque-transfo-2026-12/fiches.json",
  "williams/fiches.json",
  "propositions-essai/fiches-validees.json",
];

/** Fichier du dépôt que chaque fiche décrit. */
const SOURCES: Record<string, string> = {
  "axion-ia-ce-que-l-ia-fait-pour-vous-ia-prepare-vous-validez-banniere":
    "public/images/cas/ce-que-l-ia-fait-1200x630.jpg",
  "axion-ia-cas-concret-trier-les-e-mails-trois-piles-banniere":
    "public/images/cas/trier-les-e-mails-1200x630.png",
  "axion-ia-cas-concret-tableaux-de-bord-sans-excel-feuilles-reunies-banniere":
    "public/images/cas/tableaux-de-bord-sans-excel-1200x630.png",
  "axion-ia-cas-concret-veille-appels-d-offres-avis-notes-a-regarder-banniere":
    "public/images/cas/veille-appels-d-offres-1200x630.jpg",
  "axion-ia-logo-officiel-cercle-orange-fond-blanc-avatar-profil": "public/logo-axion-ia.png",
  "axion-ia-logo-officiel-pilule-fond-clair-bandeau-documents-ecrans":
    "public/logo-axion-ia-rectangle-clair.png",
  "axion-ia-logo-officiel-pilule-carre-marges-blanches-vignette-partage":
    "public/logo-axion-ia-rectangle-clair-marges.png",
  "axion-ia-logo-officiel-pilule-fond-noir-presentations-ecrans-sombres":
    "public/logo-axion-ia-rectangle-sombre.png",
};

interface Qr {
  question: string;
  reponse: string;
}
interface Fiche {
  title: string;
  alt: string;
  caption: string;
  description: string;
  aiSummary: string;
  metaTitle: string;
  metaDescription: string;
  ogTitle: string;
  ogDescription: string;
  embedTitle: string;
  keywordsPrimary: string;
  keywordsSecondary: string[];
  faq: Qr[];
  liens: string[];
}
interface Entree {
  slug: string;
  lot: string;
  module: string;
  fiche: Fiche;
}

const lire = (chemin: string): Entree[] => {
  const brut = JSON.parse(readFileSync(join(DOSSIER, chemin), "utf8")) as unknown;
  return (Array.isArray(brut) ? brut : (brut as { fiches: Entree[] }).fiches) as Entree[];
};

const LOT_FICHES = lire(LOT);
const AUTRES_FICHES = AUTRES.flatMap((c) => (existsSync(join(DOSSIER, c)) ? lire(c) : []));
const norm = (t: string): string =>
  t
    .normalize("NFC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
const mots = (t: string): number => t.split(/\s+/).filter(Boolean).length;
const texteUtile = (f: Fiche): string =>
  [f.description, f.aiSummary, ...f.faq.flatMap((q) => [q.question, q.reponse])].join(" ");
const tousTextes = (f: Fiche): string[] => [
  f.title,
  f.alt,
  f.caption,
  f.description,
  f.aiSummary,
  f.metaTitle,
  f.metaDescription,
  f.ogTitle,
  f.ogDescription,
  f.embedTitle,
  f.keywordsPrimary,
  ...f.keywordsSecondary,
  ...f.faq.flatMap((q) => [q.question, q.reponse]),
];

describe("lot banque-cas-logos-2026-12", () => {
  it("contient les 8 fiches attendues, dans le bon lot, sans slug en double", () => {
    expect(LOT_FICHES.map((e) => e.slug).sort()).toEqual(Object.keys(SOURCES).sort());
    expect(LOT_FICHES.every((e) => e.lot === "banque-cas-logos-2026-12")).toBe(true);
    const autres = new Set(AUTRES_FICHES.map((e) => e.slug));
    expect(LOT_FICHES.filter((e) => autres.has(e.slug))).toEqual([]);
  });

  it("chaque fiche décrit un fichier présent dans le dépôt", () => {
    const absents = Object.values(SOURCES).filter((c) => !existsSync(join(process.cwd(), c)));
    expect(absents).toEqual([]);
  });

  it("les 3 fichiers du semis existent pour chaque slug, aux dimensions de la fiche", async () => {
    const sharp = (await import("sharp")).default;
    for (const e of LOT_FICHES as unknown as { slug: string; width: number; height: number }[]) {
      const base = join(process.cwd(), "public", "images", e.slug);
      for (const suffixe of [".webp", ".avif", "-thumb.webp"]) {
        expect(existsSync(base + suffixe), e.slug + suffixe).toBe(true);
      }
      for (const suffixe of [".webp", ".avif"]) {
        const m = await sharp(base + suffixe).metadata();
        expect([m.width, m.height], e.slug + suffixe).toEqual([e.width, e.height]);
      }
      const v = await sharp(base + "-thumb.webp").metadata();
      expect(v.width).toBeLessThanOrEqual(480);
    }
  });

  it("title et metaTitle : 60 signes au plus, sans coupe au milieu d'un mot", () => {
    const hors: string[] = [];
    for (const { slug, fiche: f } of LOT_FICHES) {
      for (const c of ["title", "metaTitle"] as const) {
        const t = f[c];
        if (t.length === 0 || t.length > 60) hors.push(`${slug} : ${c} ${t.length}`);
        if (/[\s\-–—…,;:(]$/.test(t) || /\.\.\.$/.test(t)) hors.push(`${slug} : ${c} coupé`);
      }
    }
    expect(hors).toEqual([]);
  });

  it("alt : 30 à 125 signes ; metaDescription : 140 à 160 signes", () => {
    const hors: string[] = [];
    for (const { slug, fiche: f } of LOT_FICHES) {
      if (f.alt.length < 30 || f.alt.length > 125) hors.push(`${slug} : alt ${f.alt.length}`);
      const m = f.metaDescription.length;
      if (m < 140 || m > 160) hors.push(`${slug} : metaDescription ${m}`);
    }
    expect(hors).toEqual([]);
  });

  it("au moins 300 mots de texte utile (description, résumé, FAQ), 2 à 4 questions", () => {
    const hors: string[] = [];
    for (const { slug, fiche: f } of LOT_FICHES) {
      const n = mots(texteUtile(f));
      if (n < 300) hors.push(`${slug} : ${n} mots`);
      if (f.faq.length < 2 || f.faq.length > 4) hors.push(`${slug} : faq ${f.faq.length}`);
      if (f.liens.length === 0) hors.push(`${slug} : liens`);
    }
    expect(hors).toEqual([]);
  });

  it.each(["title", "alt", "description", "metaTitle", "metaDescription"] as const)(
    "aucun doublon de %s dans le lot ni avec les autres lots",
    (champ) => {
      const vus = new Map<string, string>();
      for (const e of AUTRES_FICHES) vus.set(norm(e.fiche[champ]), e.slug);
      const doubles: string[] = [];
      for (const e of LOT_FICHES) {
        const cle = norm(e.fiche[champ]);
        const autre = vus.get(cle);
        if (autre) doubles.push(`${autre} = ${e.slug}`);
        else vus.set(cle, e.slug);
      }
      expect(doubles).toEqual([]);
    },
  );

  it("aucune fiche du lot trop proche d'une autre fiche (fragments de 5 mots)", () => {
    const toutes: FicheComparee[] = [...AUTRES_FICHES, ...LOT_FICHES].map((e) => ({
      slug: e.slug,
      title: e.fiche.title,
      alt: e.fiche.alt,
      caption: e.fiche.caption,
      description: e.fiche.description,
      aiSummary: e.fiche.aiSummary,
      metaDescription: e.fiche.metaDescription,
      faq: e.fiche.faq ?? [],
    }));
    const slugs = new Set(LOT_FICHES.map((e) => e.slug));
    const proches: string[] = [];
    for (const f of toutes.filter((x) => slugs.has(x.slug))) {
      for (const m of controlerUnicite(f, toutes)) {
        proches.push(`${f.slug} [${m.champ}] ${m.message} → ${m.proche} (${m.score.toFixed(2)})`);
      }
    }
    expect(proches).toEqual([]);
  });

  it("les 4 logos ont des angles différents (usage, fond, format)", () => {
    const logos = LOT_FICHES.filter((e) => e.module === "logo");
    expect(logos).toHaveLength(4);
    expect(new Set(logos.map((e) => norm(e.fiche.keywordsPrimary))).size).toBe(4);
    expect(new Set(logos.map((e) => norm(e.fiche.caption))).size).toBe(4);
    expect(new Set(logos.map((e) => norm(e.fiche.faq[0]?.question ?? ""))).size).toBe(4);
  });

  it("graphie, apostrophes, promesses et jargon", () => {
    const fautes: string[] = [];
    for (const { slug, fiche: f } of LOT_FICHES) {
      const regle = forbiddenClaimsFor("fiche", { slug });
      for (const t of tousTextes(f)) {
        if (/Axion-IA(?!\.com)/.test(t)) fautes.push(`${slug} : « Axion-IA » seul`);
        if (/[’‘]/.test(t)) fautes.push(`${slug} : apostrophe courbe`);
        if (/aucun gain garanti/i.test(t)) fautes.push(`${slug} : « Aucun gain garanti »`);
        if (regle.test(t)) fautes.push(`${slug} : promesse interdite « ${t.slice(0, 40)} »`);
      }
      for (const t of [f.title, f.alt, f.caption, f.aiSummary, f.metaTitle, f.metaDescription]) {
        for (const o of trouverJargon(t)) fautes.push(`${slug} : jargon « ${o.extrait} »`);
      }
      for (const o of trouverJargon(f.description)) {
        if (!o.traduit) fautes.push(`${slug} : jargon non traduit « ${o.extrait} »`);
      }
    }
    expect(fautes).toEqual([]);
  });
});
