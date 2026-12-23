/**
 * Descriptions méta du glossaire et des outils IA (audit GEO du 22/12/2026, § 4.5) : plus de gabarit.
 * Chaque fiche a une description propre, tirée de son contenu, de 120 à 155 caractères, et deux fiches sœurs ne se
 * ressemblent pas (norme N3 c : ressemblance de Jaccard sur les mots, seuil 0,8 ; ici on exige beaucoup mieux).
 */
import { describe, expect, it } from "vitest";

import { descriptionFiche2027 } from "@/app/[locale]/glossaire/[slug]/_v2027/meta-2027";
import {
  DESCRIPTIONS_OUTILS_2027,
  descriptionOutil2027,
} from "@/app/[locale]/stack-ia/[tool]/_v2027/contenu-2027";
import { METAS_FICHES_2027 } from "@/content/contenu-2027/glossaire-ressources";
import {
  getGlossaryTermBySlug,
  isGlossaryTermIndexable,
  listGlossaryTermSlugs,
} from "@/content/glossary-extension";
import { getAllStackToolSlugs, getStackToolByDetailSlug } from "@/content/stack-ia-details";

const GABARIT_GLOSSAIRE = /définition simple, exemple en entreprise et limites à connaître/;
const GABARIT_OUTIL =
  /fait concrètement en entreprise, ses limites, les outils comparables et le verdict/;

const mots = (t: string) =>
  new Set(
    t
      .toLowerCase()
      .replace(/[.,;:()«»]/g, " ")
      .split(/\s+/)
      .filter(Boolean),
  );
function jaccard(a: string, b: string): number {
  const A = mots(a);
  const B = mots(b);
  const communs = [...A].filter((m) => B.has(m)).length;
  return communs / (A.size + B.size - communs);
}
function ressemblanceMax(descriptions: ReadonlyArray<readonly [string, string]>) {
  let max = { valeur: 0, paire: "" };
  descriptions.forEach(([s1, d1], i) => {
    for (const [s2, d2] of descriptions.slice(i + 1)) {
      const valeur = jaccard(d1, d2);
      if (valeur > max.valeur) max = { valeur, paire: `${s1} / ${s2}` };
    }
  });
  return max;
}
function conforme(description: string, slug: string) {
  expect(description.length, `${slug} : ${description}`).toBeGreaterThanOrEqual(120);
  expect(description.length, `${slug} : ${description}`).toBeLessThanOrEqual(155);
  expect(description, slug).not.toMatch(/…$|\.\.\.$/);
  expect(description, slug).not.toContain("'");
  expect(description, slug).not.toMatch(/Axion-IA(?!\.com)/);
}

/** Description réellement servie par une fiche du glossaire (même ordre de repli que `metaFiche2027`). */
function descriptionGlossaire(slug: string): string {
  const terme = getGlossaryTermBySlug(slug);
  if (!terme) throw new Error(`terme introuvable : ${slug}`);
  return METAS_FICHES_2027[slug] ?? descriptionFiche2027(terme);
}

describe("glossaire : une description par fiche, tirée de sa définition", () => {
  const slugs = listGlossaryTermSlugs().filter(isGlossaryTermIndexable);
  const descriptions = slugs.map((s) => [s, descriptionGlossaire(s)] as const);

  it("aucune fiche indexable ne sert plus la forme de repli", () => {
    expect(slugs.length).toBeGreaterThan(80);
    const enGabarit = descriptions.filter(([, d]) => GABARIT_GLOSSAIRE.test(d)).map(([s]) => s);
    expect(enGabarit).toEqual([]);
  });

  it("chaque description : 120 à 155 caractères, phrase entière, unique", () => {
    for (const [s, d] of descriptions) conforme(d, s);
    expect(new Set(descriptions.map(([, d]) => d)).size).toBe(descriptions.length);
  });

  it("chaque description écrite à la main reprend des mots de la définition de SA fiche", () => {
    for (const [slug, description] of Object.entries(METAS_FICHES_2027)) {
      const terme = getGlossaryTermBySlug(slug);
      expect(terme, slug).toBeDefined();
      const definition = mots(terme!.definition.replace(/'/g, "’"));
      const longs = [...mots(description)].filter((m) => m.length >= 6);
      const repris = longs.filter((m) => definition.has(m));
      expect(repris.length / longs.length, `${slug} : ${description}`).toBeGreaterThanOrEqual(0.5);
    }
  });

  it("deux fiches sœurs ne se ressemblent pas (Jaccard < 0,6 ; norme : 0,8)", () => {
    const max = ressemblanceMax(descriptions);
    expect(max.valeur, max.paire).toBeLessThan(0.6);
  });
});

describe("outils IA : une description par fiche, tirée de son usage", () => {
  const slugs = getAllStackToolSlugs();
  const descriptions = slugs.map((s) => {
    const fiche = getStackToolByDetailSlug(s);
    if (!fiche) throw new Error(`outil introuvable : ${s}`);
    return [s, descriptionOutil2027(fiche.tool), fiche.tool.name] as const;
  });

  it("chaque outil publié a sa description écrite, et aucune clé ne vise un outil absent", () => {
    expect(slugs.length).toBeGreaterThanOrEqual(11);
    expect(Object.keys(DESCRIPTIONS_OUTILS_2027).sort()).toEqual([...slugs].sort());
  });

  it("plus de gabarit ; 120 à 155 caractères ; le nom de l'outil en tête ; unique", () => {
    for (const [s, d, nom] of descriptions) {
      expect(d, s).not.toMatch(GABARIT_OUTIL);
      conforme(d, s);
      expect(d.startsWith(`${nom} en entreprise : `), `${s} : ${d}`).toBe(true);
    }
    expect(new Set(descriptions.map(([, d]) => d)).size).toBe(descriptions.length);
  });

  it("deux fiches sœurs ne se ressemblent pas (Jaccard < 0,6 ; avant : 0,92)", () => {
    const max = ressemblanceMax(descriptions.map(([s, d]) => [s, d] as const));
    expect(max.valeur, max.paire).toBeLessThan(0.6);
  });
});
