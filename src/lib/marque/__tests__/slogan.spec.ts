import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";
import {
  LIGNE_INFO_AXION,
  LIGNE_INFO_AXION_AMORCE,
  LIGNE_INFO_AXION_EN,
  LIGNE_INFO_AXION_EN_AMORCE,
  LIGNE_INFO_AXION_EN_LIEN,
  LIGNE_INFO_AXION_LIEN,
  SLOGAN_AXION,
  SLOGAN_AXION_EN,
} from "../slogan";

const RACINE = process.cwd();
const SOURCE = "src/lib/marque/slogan.ts";

/** Apostrophes droites et minuscules : une copie à la main tapée avec « ' » est prise aussi. */
const normaliser = (texte: string): string => texte.replace(/[’‘]/g, "'").toLowerCase();

/** Ce qui ne doit plus être écrit en dur dans `src/` : l'ancien slogan (FR, EN) et le slogan actuel. */
const INTERDITS: readonly string[] = [
  "prépare, vous validez",
  "AI prepares, you approve",
  "AI prepares, you validate",
  SLOGAN_AXION,
  SLOGAN_AXION_EN,
].map(normaliser);

/**
 * Liste blanche : phrases d'ARGUMENTAIRE gardées (elles expliquent, dans une phrase plus longue, que
 * l'IA prépare et que le dirigeant valide ; ce ne sont pas des signatures de marque). Le nombre est
 * exact : une occurrence de plus dans un de ces fichiers fait échouer le test, une de moins aussi
 * (la ligne est alors à retirer d'ici).
 */
const ARGUMENTAIRE_GARDE: Readonly<Record<string, number>> = {
  // FAQ « l'IA décide-t-elle à ma place ? » : « elle prépare, vous validez », dans la réponse.
  "src/app/[locale]/ce-que-l-ia-fait/_v2027/contenu-2027.ts": 1,
  // Méta-description TPE : « … : l'IA les prépare, vous validez. »
  "src/app/[locale]/pour/[public]/_v2027/contenu-2027.ts": 1,
  // Secteurs : 3 méta-descriptions (hôtels-restaurants, commerce, artisans), 1 réponse courte
  // (artisans) et 2 commentaires de code qui nomment la tournure.
  "src/app/[locale]/secteurs/_v2027/contenu-2027.ts": 6,
  // Méta-description hôtels-restaurants : « L'IA les prépare, vous validez d'un clic. »
  "src/content/sectors-seo.ts": 1,
  // Générateurs de contenu : consignes de rédaction données au modèle, pas du texte de marque.
  // Dossier tenu par un autre chantier (non modifié ici).
  "src/server/content-gen/brand/guide-conviction.ts": 1,
  "src/server/content-gen/generators/landing-ville-cas-usage.ts": 1,
  "src/server/content-gen/plan-365/titres-2027-donnees.ts": 2,
};

const EXTENSIONS = /\.(?:ts|tsx|js|jsx|mjs|cjs|json|css|md|mdx|html|txt)$/;
const EST_UN_TEST = /(?:^|\/)(?:__tests__|__mocks__|__snapshots__)\/|\.(?:spec|test)\.[a-z]+$/;

function fichiersDeSrc(): string[] {
  return readdirSync(join(RACINE, "src"), { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && EXTENSIONS.test(e.name))
    .map((e) => relative(RACINE, join(e.parentPath, e.name)).split(sep).join("/"))
    .filter((chemin) => chemin !== SOURCE && !EST_UN_TEST.test(chemin));
}

function compter(texte: string, motif: string): number {
  let n = 0;
  for (let i = texte.indexOf(motif); i !== -1; i = texte.indexOf(motif, i + motif.length)) n += 1;
  return n;
}

describe("slogan unique d'Axion-IA.com", () => {
  it("les lignes d'information se composent de leur amorce et de leur lien", () => {
    expect(`${LIGNE_INFO_AXION_AMORCE}${LIGNE_INFO_AXION_LIEN}`).toBe(LIGNE_INFO_AXION);
    expect(`${LIGNE_INFO_AXION_EN_AMORCE}${LIGNE_INFO_AXION_EN_LIEN}`).toBe(LIGNE_INFO_AXION_EN);
    expect(SLOGAN_AXION.split(". ")).toHaveLength(3);
    expect(SLOGAN_AXION_EN.split(". ")).toHaveLength(3);
  });

  it("le fichier source reste du texte seul, sans dépendance", () => {
    const source = readFileSync(join(RACINE, SOURCE), "utf8");
    expect(source).not.toMatch(/^\s*import\s/m);
    expect(source).not.toMatch(/require\(/);
  });

  it("le pied de page, son registre et la charte reprennent la source", () => {
    const pied = readFileSync(join(RACINE, "src/components/nav/v2027/FooterV2027.tsx"), "utf8");
    for (const nom of [
      "SLOGAN_AXION",
      "SLOGAN_AXION_EN",
      "LIGNE_INFO_AXION_AMORCE",
      "LIGNE_INFO_AXION_EN_AMORCE",
    ]) {
      expect(pied, nom).toMatch(new RegExp(`\\b${nom}\\b`));
    }
    const registre = readFileSync(join(RACINE, "src/components/nav/v2027/nav-registre.ts"), "utf8");
    expect(registre).toContain("fr: LIGNE_INFO_AXION_LIEN,");
    expect(registre).toContain("en: LIGNE_INFO_AXION_EN_LIEN,");
    const charte = readFileSync(join(RACINE, "docs/charte/CHARTE-AXION-IA-COM.md"), "utf8");
    expect(charte).toContain(SLOGAN_AXION);
    expect(charte).toContain(LIGNE_INFO_AXION);
  });

  it("aucun slogan écrit en dur dans src/ ailleurs que dans slogan.ts (hors argumentaire listé)", () => {
    const fichiers = fichiersDeSrc();
    // Garde contre un parcours vide, qui rendrait le test vert sans rien regarder.
    expect(fichiers.length).toBeGreaterThan(1000);

    const trouves: Record<string, number> = {};
    for (const chemin of fichiers) {
      const texte = normaliser(readFileSync(join(RACINE, chemin), "utf8"));
      const n = INTERDITS.reduce((somme, motif) => somme + compter(texte, motif), 0);
      if (n > 0) trouves[chemin] = n;
    }
    expect(trouves).toEqual(ARGUMENTAIRE_GARDE);
  }, 120_000);
});
