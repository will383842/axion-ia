import type { Metadata } from "next";
import { buildProductMetadata } from "@/lib/seo";
import { METAS_FICHES_2027 } from "@/content/contenu-2027/glossaire-ressources";
import {
  getGlossaryTermBySlug,
  glossaryMetaDescription,
  glossaryMetaTitle,
  isGlossaryTermIndexable,
} from "@/content/glossary-extension";

const propre = (t: string): string => t.replace(/'/g, "’");
const phrases = (t: string): string[] =>
  propre(t)
    .trim()
    .split(/(?<=[.!?])\s+(?=[A-ZÀ-ÝÉÈ«“"(])/)
    .filter(Boolean);
const MOTS_OUTILS = new Set(
  "de du des la le les un une et ou que qui à au aux en par pour sur dans avec comme ses son sa leur plus ne pas est d l sans entre".split(
    " ",
  ),
);

function repli(libelle: string): string {
  const lab = libelle.length > 40 ? libelle.replace(/\s*\(.*\)\s*$/, "") : libelle;
  for (const fin of [
    " Le glossaire de l’IA en entreprise d’Axion-IA.com.",
    " Le glossaire IA d’Axion-IA.com.",
    "",
  ]) {
    const r = `${lab} : définition simple, exemple en entreprise et limites à connaître.${fin}`;
    if (r.length >= 120 && r.length <= 155) return r;
  }
  return `${lab} : définition simple, exemple en entreprise et limites à connaître, sans jargon.`;
}

/**
 * Méta d'une fiche (maquette 29, `FICHE-SEO.md` N6) : des phrases ENTIÈRES du texte (120 à 155 caractères), jamais de
 * coupe par « … » ; à défaut, la forme de repli. Retourne `undefined` si le terme est introuvable.
 */
export function descriptionFiche2027(term: {
  term: string;
  definition: string;
  fonctionnement: string;
}): string {
  const pool = [...phrases(term.definition), ...phrases(term.fonctionnement)];
  let r = "";
  for (const p of pool) {
    const cand = `${r} ${p}`.trim();
    if (cand.length > 155) {
      if (r && r.length >= 120) break;
      if (!r) break;
      continue;
    }
    r = cand;
    if (r.length >= 120) break;
  }
  if (r.length >= 120 && r.length <= 155) return r;
  const p = phrases(term.definition)[0] ?? "";
  for (const sep of [" : ", " ; ", " — "]) {
    const k = p.indexOf(sep);
    if (k >= 70) {
      let cand = `${p.slice(0, k).replace(/[ ,;:—]+$/, "")}.`;
      for (const add of [
        " Définition simple et exemple.",
        " Définition simple.",
        " Exemple et limites.",
      ]) {
        if (cand.length >= 120) break;
        if (cand.length + add.length <= 155) cand += add;
      }
      if (cand.length >= 120 && cand.length <= 155) return cand;
    }
  }
  const fen = p.slice(0, 155);
  for (const m of [...fen.matchAll(/, /g)].reverse()) {
    const pre = fen.slice(0, m.index);
    const dernier = (pre.split(/[\s’']+/).pop() ?? "").toLowerCase();
    if (
      pre.length >= 118 &&
      !MOTS_OUTILS.has(dernier) &&
      !/\b(comme|par exemple|notamment)\s+\S+(\s+\S+)?$/.test(pre)
    ) {
      return `${pre.replace(/[ ,;:—]+$/, "")}.`;
    }
  }
  return repli(propre(term.term));
}

/** Métadonnées d'une fiche : title identique à l'ancien ; méta écrite à la main (surcouche) sinon méta actuelle. */
export async function metaFiche2027(slug: string): Promise<Metadata> {
  const term = getGlossaryTermBySlug(slug);
  if (!term) return {};
  const meta = await buildProductMetadata({
    locale: "fr",
    path: `/glossaire/${slug}`,
    title: glossaryMetaTitle(term.term),
    description:
      METAS_FICHES_2027[slug] ??
      descriptionFiche2027(term) ??
      glossaryMetaDescription(slug, term.definition),
    alternates: { fr: `/glossaire/${slug}`, en: `/glossary/${slug}` },
  });
  if (!isGlossaryTermIndexable(slug)) {
    return {
      ...meta,
      robots: { index: false, follow: true, googleBot: { index: false, follow: true } },
    };
  }
  return meta;
}
