/**
 * Anciens slogans retirés le 22/12/2026 (décision de Will) : ce test rougit si l'un d'eux réapparaît
 * dans le code du générateur (prompts, rôles, chaîne éditoriale, consignes) ou dans les sujets donnés
 * au modèle. On lit les SOURCES : un prompt neuf est donc couvert sans être déclaré ici.
 */

import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import {
  POSITION_COURTE,
  POSITION_LONGUE,
  SLOGAN_COURT,
  SLOGAN_LONG,
} from "../slogans-generateurs";

const RACINE = process.cwd();
const CONTENT_GEN = join(RACINE, "src/server/content-gen");

/** Sans accents, apostrophe droite, espaces repliés (un slogan coupé par un retour à la ligne compte). */
function normaliser(texte: string): string {
  return texte
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/’/g, "'")
    .replace(/\s+/g, " ")
    .toLowerCase();
}

const ANCIENS_SLOGANS: ReadonlyArray<RegExp> = [
  /l'(?:ia|outil) prepare ?[,:;.] ?(?:et )?(?:vous|la|le|l'|votre|un humain)[^.;]{0,40}/,
  /partenaire ia (?:de bout en bout|unique)/,
  /cabinet (?:de conseil )?(?:en )?(?:ia )?operationnel/,
  /consulting ia operationnel/,
  /de l'idee a l'impact/,
  /un seul partenaire/,
];

function anciensSlogans(texte: string): string[] {
  const n = normaliser(texte);
  return ANCIENS_SLOGANS.flatMap((re) => n.match(re)?.[0] ?? []);
}

/** Sources du générateur ; `seo/` et les tests n'en font pas partie. */
function sources(dossier: string): string[] {
  return readdirSync(dossier, { withFileTypes: true }).flatMap((e) => {
    const chemin = join(dossier, e.name);
    if (e.isDirectory()) {
      if (e.name === "__tests__" || chemin === join(CONTENT_GEN, "seo")) return [];
      return sources(chemin);
    }
    return /\.tsx?$/.test(e.name) && !/\.(?:test|spec)\.tsx?$/.test(e.name) ? [chemin] : [];
  });
}

describe("slogans des générateurs", () => {
  it("les deux slogans permis sont ceux de la décision, mot pour mot", () => {
    expect(SLOGAN_COURT).toBe("Nous transformons votre entreprise. L'IA est le moyen.");
    expect(SLOGAN_LONG).toBe(
      "Des résultats dans vos comptes, pas des promesses d'IA. Nous transformons votre entreprise. L'IA est le moyen.",
    );
    expect(POSITION_COURTE).toContain(SLOGAN_COURT);
    expect(POSITION_LONGUE).toContain(SLOGAN_LONG);
  });

  it("le détecteur attrape chaque ancien slogan et laisse passer les textes sains", () => {
    for (const ancien of [
      "L'IA prépare, vous validez.",
      "L’IA PRÉPARE, VOUS VALIDEZ",
      "L'outil prépare, la personne valide.",
      "L'outil prépare, l'agent décide et signe",
      "Le partenaire IA de bout en\nbout des PME",
      "Cabinet IA opérationnel français",
      "cabinet de conseil IA opérationnel",
      "Axion-IA = cabinet operationnel",
      "De l'idée à l'impact. Un seul partenaire IA",
    ])
      expect(anciensSlogans(ancien), ancien).not.toEqual([]);
    for (const sain of [SLOGAN_COURT, SLOGAN_LONG, "Un planning que vous validez."])
      expect(anciensSlogans(sain), sain).toEqual([]);
  });

  it("aucune source du générateur ne porte un ancien slogan", () => {
    const fichiers = sources(CONTENT_GEN);
    // Un parcours vide rendrait un vert qui ne regarde rien.
    const noms = fichiers.map((f) => relative(CONTENT_GEN, f));
    expect(noms).toEqual(
      expect.arrayContaining([
        join("generators", "blog-article.ts"),
        join("reviewer", "llm-judge.ts"),
        join("plan-365", "titres-2027-donnees.ts"),
      ]),
    );
    expect(noms.some((n) => n.startsWith(join("chaine", "roles")))).toBe(true);

    const fautes = fichiers.flatMap((f) =>
      anciensSlogans(readFileSync(f, "utf8")).map((s) => `${relative(RACINE, f)} : ${s}`),
    );
    expect(fautes).toEqual([]);
  });

  it("les CSV des sujets (sources des données générées) n'en portent pas non plus", () => {
    for (const f of ["titres-2027-priorite.csv", "plan-editorial-365.csv"])
      expect(anciensSlogans(readFileSync(join(RACINE, "docs/contenu", f), "utf8")), f).toEqual([]);
  });
});
