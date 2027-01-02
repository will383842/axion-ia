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
import { cleanImageTitle } from "../utils/title";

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

/** Les 4 lots de décembre 2026 (68 fiches) : créés en base le 22/12, corrigés par `maj-textes-lots`. */
const LOTS = [
  "banque-2026-12/fiches.json",
  "banque-archi-2026-12/fiches.json",
  "banque-services-2026-12/fiches.json",
  "banque-transfo-2026-12/fiches.json",
];

const SOURCES = [
  "banque-2026-12/fiches.json",
  "banque-2027-01/fiches.json",
  "banque-archi-2026-12/fiches.json",
  "banque-services-2026-12/fiches.json",
  "banque-transfo-2026-12/fiches.json",
  "williams/fiches.json",
  "williams/portraits.json",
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
      // Portraits du fondateur : `maj-textes-lots` ne porte que des textes, donc aucun lien ici.
      if (f.liens.length === 0 && f.source !== "williams/portraits.json")
        manques.push(`${f.slug} : liens`);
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
      if (f.alt.length > 255) hors.push(`${f.slug} : alt ${f.alt.length}`);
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

describe("galerie : les 4 lots de décembre 2026", () => {
  const DES_LOTS = FICHES.filter((f) => LOTS.includes(f.source));
  const DU_LOT_BANQUE = FICHES.filter((f) => f.source === "banque-2026-12/fiches.json");
  const mots = (t: string): number => t.split(/\s+/).filter(Boolean).length;

  it("rassemble les 68 fiches des 4 lots", () => {
    expect(DES_LOTS).toHaveLength(68);
    expect(DU_LOT_BANQUE).toHaveLength(28);
  });

  it("aucun title ni metaTitle n'est coupé : cleanImageTitle(x) === x, 60 signes au plus", () => {
    const coupes: string[] = [];
    for (const f of DES_LOTS) {
      for (const champ of ["title", "metaTitle"] as const) {
        const x = f[champ];
        if (cleanImageTitle(x) !== x || x.length > 60) coupes.push(`${f.slug} [${champ}] ${x}`);
      }
    }
    expect(coupes).toEqual([]);
  });

  it("aucun titre ni titre méta ne parle du format (« visuel carré », « bannière »)", () => {
    const formats = /visuel\s+carr|banni[èe]re|\bcarr[ée]e?\b/i;
    const fautes = DES_LOTS.flatMap((f) =>
      (["title", "metaTitle"] as const)
        .filter((c) => formats.test(f[c]))
        .map((c) => `${f.slug} [${c}] ${f[c]}`),
    );
    expect(fautes).toEqual([]);
  });

  it("les 28 fiches de banque-2026-12 : alt de 30 à 125 signes, description méta de 140 à 160", () => {
    const hors: string[] = [];
    for (const f of DU_LOT_BANQUE) {
      if (f.alt.length < 30 || f.alt.length > 125) hors.push(`${f.slug} : alt ${f.alt.length}`);
      if (f.metaDescription.length < 140 || f.metaDescription.length > 160) {
        hors.push(`${f.slug} : metaDescription ${f.metaDescription.length}`);
      }
    }
    expect(hors).toEqual([]);
  });

  it("les 28 fiches de banque-2026-12 : 300 mots de texte propre au moins, 4 questions", () => {
    const faibles: string[] = [];
    for (const f of DU_LOT_BANQUE) {
      const total =
        [f.title, f.aiSummary, f.caption, f.alt, f.description].reduce((n, t) => n + mots(t), 0) +
        f.faq.reduce((n, q) => n + mots(q.question) + mots(q.reponse), 0);
      if (total < 300) faibles.push(`${f.slug} : ${total} mots`);
      if (f.faq.length !== 4) faibles.push(`${f.slug} : ${f.faq.length} questions`);
    }
    expect(faibles).toEqual([]);
  });

  it("ni « zéro erreur », ni chiffre, ni « Axion-IA » seul dans les 28 fiches", () => {
    const fautes: string[] = [];
    for (const f of DU_LOT_BANQUE) {
      const tout = [
        ...CHAMPS_TEXTE.map((c) => f[c]),
        ...f.faq.flatMap((q) => [q.question, q.reponse]),
      ].join(" | ");
      if (/z[ée]ro\s+erreur/i.test(tout)) fautes.push(`${f.slug} : zéro erreur`);
      if (/\d/.test(tout)) fautes.push(`${f.slug} : chiffre`);
      if (/Axion-IA(?!\.com)/.test(tout)) fautes.push(`${f.slug} : Axion-IA sans .com`);
    }
    expect(fautes).toEqual([]);
  });

  it("les 6 paires bannière/carré traitent un angle différent : mots-clés, titres et questions distincts", () => {
    const paires = [
      "associations-benevoles-ia",
      "batiment-devis-chantier-ia",
      "bras-droit-ia-assistant",
      "conseil-ia-taches-avant-logiciels",
      "devenir-apporteur-affaires",
      "salaries-heures-rendues-ia",
    ];
    const fautes: string[] = [];
    for (const p of paires) {
      const b = DU_LOT_BANQUE.find((f) => f.slug === `axion-ia-${p}-banniere`);
      const c = DU_LOT_BANQUE.find((f) => f.slug === `axion-ia-${p}-carre`);
      if (!b || !c) {
        fautes.push(`${p} : paire incomplète`);
        continue;
      }
      if (norm(b.keywordsPrimary) === norm(c.keywordsPrimary)) fautes.push(`${p} : même mot-clé`);
      if (norm(b.title) === norm(c.title)) fautes.push(`${p} : même titre`);
      const qb = new Set(b.faq.map((q) => norm(q.question)));
      if (c.faq.some((q) => qb.has(norm(q.question)))) fautes.push(`${p} : question commune`);
    }
    expect(fautes).toEqual([]);
  });

  it("garde de ressemblance verte pour les 68 fiches des lots (contre tout le corpus)", () => {
    const toutes: FicheComparee[] = FICHES.map((f) => ({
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
    for (const f of toutes.filter((x) => DES_LOTS.some((l) => l.slug === x.slug))) {
      for (const m of controlerUnicite(f, toutes))
        proches.push(`${f.slug} [${m.champ}] ${m.message}`);
    }
    expect(proches).toEqual([]);
  });
});
