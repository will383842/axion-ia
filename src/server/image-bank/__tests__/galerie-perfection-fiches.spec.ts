// @vitest-environment node
//
// Perfection de la galerie (21/12/2026) : toutes les fiches versionnées, anciennes et nouvelles,
// passent ensemble le même contrôle. Échoue si deux pages portent le même title, la même
// description, le même H1 (= le titre de la fiche) ou le même texte alternatif, si un champ
// manque, ou si deux fiches se ressemblent trop (fragments de 5 mots, Jaccard : `unicite.ts`).

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { controlerUnicite, type FicheComparee } from "../reecriture/unicite";

const RACINE = process.cwd();
const DOSSIER = join(RACINE, "docs", "image-bank");

interface Qr {
  question: string;
  reponse: string;
}
interface Fiche {
  slug: string;
  source: string;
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
  faq: Qr[];
  liens: string[];
}

const SOURCES = [
  "banque-2026-12/fiches.json",
  "banque-archi-2026-12/fiches.json",
  "banque-services-2026-12/fiches.json",
  "banque-transfo-2026-12/fiches.json",
  "williams/fiches.json",
  "propositions-essai/fiches-validees.json",
];

function charger(): Fiche[] {
  const sortie: Fiche[] = [];
  for (const source of SOURCES) {
    const chemin = join(DOSSIER, source);
    if (!existsSync(chemin)) continue;
    const brut = JSON.parse(readFileSync(chemin, "utf8")) as unknown;
    const liste = (Array.isArray(brut) ? brut : (brut as { fiches: unknown[] }).fiches) as Array<{
      slug: string;
      fiche: Omit<Fiche, "slug" | "source" | "faq" | "liens"> & { faq?: Qr[]; liens?: string[] };
    }>;
    for (const e of liste) {
      sortie.push({
        ...e.fiche,
        faq: e.fiche.faq ?? [],
        liens: e.fiche.liens ?? [],
        slug: e.slug,
        source,
      });
    }
  }
  return sortie;
}

const FICHES = charger();
const norm = (t: string): string =>
  t
    .normalize("NFC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

const CHAMPS_TEXTE = [
  "title",
  "alt",
  "caption",
  "description",
  "aiSummary",
  "metaTitle",
  "metaDescription",
  "ogTitle",
  "ogDescription",
  "embedTitle",
  "keywordsPrimary",
] as const;

describe("galerie : corpus des fiches", () => {
  it("rassemble toutes les fiches versionnées, sans slug en double", () => {
    expect(FICHES.length).toBeGreaterThanOrEqual(300);
    const vus = new Map<string, string>();
    const doubles: string[] = [];
    for (const f of FICHES) {
      if (vus.has(f.slug)) doubles.push(`${f.slug} (${vus.get(f.slug)} / ${f.source})`);
      vus.set(f.slug, f.source);
    }
    expect(doubles).toEqual([]);
  });

  it("aucun champ ne manque, 2 à 4 questions-réponses propres (+ la question de réutilisation = 3 à 5 visibles), au moins un lien", () => {
    const manques: string[] = [];
    for (const f of FICHES) {
      for (const c of CHAMPS_TEXTE) {
        if (typeof f[c] !== "string" || f[c].trim().length === 0) manques.push(`${f.slug} : ${c}`);
      }
      if (f.faq.length < 2 || f.faq.length > 4) manques.push(`${f.slug} : faq ${f.faq.length}`);
      for (const q of f.faq) {
        if (!q.question?.trim() || !q.reponse?.trim()) manques.push(`${f.slug} : faq vide`);
      }
      if (f.liens.length === 0) manques.push(`${f.slug} : liens`);
    }
    expect(manques).toEqual([]);
  });

  it("limites de longueur des balises", () => {
    const hors: string[] = [];
    for (const f of FICHES) {
      if (f.metaTitle.length > 70) hors.push(`${f.slug} : metaTitle ${f.metaTitle.length}`);
      if (f.metaDescription.length < 70 || f.metaDescription.length > 170) {
        hors.push(`${f.slug} : metaDescription ${f.metaDescription.length}`);
      }
      if (f.alt.length > 300) hors.push(`${f.slug} : alt ${f.alt.length}`);
    }
    expect(hors).toEqual([]);
  });

  it.each([
    "title",
    "metaTitle",
    "metaDescription",
    "description",
    "alt",
    "ogTitle",
    "embedTitle",
  ] as const)("deux pages n'ont jamais le même %s", (champ) => {
    const vus = new Map<string, string>();
    const doubles: string[] = [];
    for (const f of FICHES) {
      const cle = norm(f[champ]);
      const autre = vus.get(cle);
      if (autre) doubles.push(`${autre} = ${f.slug}`);
      else vus.set(cle, f.slug);
    }
    expect(doubles).toEqual([]);
  });

  it("aucune question-réponse identique d'une page à l'autre", () => {
    const vus = new Map<string, string>();
    const doubles: string[] = [];
    for (const f of FICHES) {
      for (const q of f.faq) {
        const cle = norm(q.question);
        const autre = vus.get(cle);
        if (autre && autre !== f.slug) doubles.push(`${autre} = ${f.slug} : ${q.question}`);
        else vus.set(cle, f.slug);
      }
    }
    expect(doubles).toEqual([]);
  });

  it("aucune paire de fiches trop proche (similarité de fragments)", () => {
    const comparees: FicheComparee[] = FICHES.map((f) => ({
      slug: f.slug,
      title: f.title,
      alt: f.alt,
      caption: f.caption,
      description: f.description,
      aiSummary: f.aiSummary,
      metaDescription: f.metaDescription,
      faq: f.faq,
    }));
    const proches: string[] = [];
    for (const f of comparees) {
      for (const m of controlerUnicite(f, comparees)) {
        proches.push(`${f.slug} [${m.champ}] ${m.message} → ${m.proche} (${m.score.toFixed(2)})`);
      }
    }
    expect(proches).toEqual([]);
  });
});
