/**
 * GARDE-FOU — la console des apporteurs n'a jamais de bleu (refonte, lot 10).
 *
 * La couleur d'Axion est le terracotta. Le modèle `qualiopi/clients` contient du bleu (`#1a4dd9` :
 * anneau de focus, cartes de chiffres, jeton `--color-admin-info`) ; le lot 0 l'éteint chez les
 * apporteurs par la surcouche `.admin-ton-apporteurs`. Ce test empêche qu'un lot ou une PR
 * ultérieure le ramène par une classe, un ton ou une couleur écrite en dur.
 *
 * Périmètre : les sources (hors tests) de
 *   - `src/app/[locale]/(admin)/[adminPrefix]/apporteurs/**`
 *   - `src/components/admin/apporteurs/**`
 *
 * 🔑 Un garde-fou qui ne trouve rien ne prouve rien : `le détecteur voit bien un bleu` joue le
 * motif sur des exemples qui DOIVENT être refusés, pour qu'une regex cassée ne rende pas vert.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = process.cwd();
const DOSSIERS = [
  "src/app/[locale]/(admin)/[adminPrefix]/apporteurs",
  "src/components/admin/apporteurs",
];

/** Chaque règle : un nom, un motif, et ce qu'il faut écrire à la place. */
const REGLES: ReadonlyArray<{ nom: string; motif: RegExp; remede: string }> = [
  { nom: "classe blue-*", motif: /\bblue-\d{2,3}/, remede: "jeton --color-admin-*" },
  { nom: "classe sky-*", motif: /\bsky-\d{2,3}/, remede: "jeton --color-admin-*" },
  { nom: "classe indigo-*", motif: /\bindigo-\d{2,3}/, remede: "jeton --color-admin-*" },
  { nom: "#1a4dd9", motif: /#1a4dd9/i, remede: "terracotta (--color-admin-accent)" },
  { nom: 'tone="info"', motif: /tone\s*=\s*["']info["']/, remede: 'tone="neutral" ou "warning"' },
  { nom: 'tone: "info"', motif: /tone\s*:\s*["']info["']/, remede: 'tone: "neutral"' },
  { nom: 'ton: "info"', motif: /\bton\s*:\s*["']info["']/, remede: 'ton: "neutre"' },
  { nom: 'teinte="bleu"', motif: /teinte\s*=\s*["']bleu["']/, remede: 'teinte="terracotta"' },
  {
    nom: "opacity sur du texte",
    // Une chaîne de classes qui porte à la fois `text-…` et `opacity-<n>` : le texte devient
    // illisible. Un état désactivé passe par l'attribut `disabled`, pas par `opacity-50`.
    motif:
      /["'`][^"'`\n]*\btext-[^"'`\n]*\bopacity-\d+[^"'`\n]*["'`]|["'`][^"'`\n]*\bopacity-\d+[^"'`\n]*\btext-[^"'`\n]*["'`]/,
    remede: "attribut disabled du bouton, ou un jeton de texte atténué",
  },
];

function sources(dossier: string): string[] {
  const sortie: string[] = [];
  const parcourir = (d: string): void => {
    for (const nom of readdirSync(d)) {
      if (nom === "__tests__" || nom === "node_modules") continue;
      const chemin = join(d, nom);
      if (statSync(chemin).isDirectory()) parcourir(chemin);
      else if (/\.(tsx?|css)$/.test(nom) && !/\.(spec|test)\.tsx?$/.test(nom)) sortie.push(chemin);
    }
  };
  parcourir(join(RACINE, dossier));
  return sortie;
}

describe("console apporteurs : aucun bleu", () => {
  const fichiers = DOSSIERS.flatMap(sources);

  it("le périmètre est lu (un répertoire déplacé ne doit pas rendre le test vide)", () => {
    expect(fichiers.length).toBeGreaterThan(40);
    expect(fichiers.some((f) => f.endsWith("apporteurs/page.tsx"))).toBe(true);
    expect(fichiers.some((f) => f.includes("components/admin/apporteurs/fiche/"))).toBe(true);
  });

  it("le détecteur voit bien un bleu (témoin positif)", () => {
    const exemples: Record<string, string> = {
      "classe blue-*": '<p className="bg-blue-500">',
      "classe sky-*": '<p className="text-sky-600">',
      "classe indigo-*": '<p className="border-indigo-400">',
      "#1a4dd9": "color: #1A4DD9;",
      'tone="info"': '<AdminBadge tone="info">',
      'tone: "info"': 'const o = { tone: "info" }',
      'ton: "info"': 'const o = { ton: "info" }',
      'teinte="bleu"': '<Carte teinte="bleu" />',
      "opacity sur du texte": '<span className="text-sm opacity-50">',
    };
    for (const r of REGLES) {
      const exemple = exemples[r.nom];
      expect(exemple, `exemple manquant pour ${r.nom}`).toBeDefined();
      expect(r.motif.test(exemple as string), `${r.nom} ne détecte pas son exemple`).toBe(true);
    }
  });

  it("le détecteur laisse passer ce qui n'est pas un bleu (témoin négatif)", () => {
    for (const ok of [
      '<p className="bg-[color:var(--color-admin-accent)]">',
      '<AdminBadge tone="warning">',
      '<span className="text-sm">',
      "const bleuDuCiel = 1; // ne contient aucune classe",
      '<Carte teinte="terracotta" />',
    ])
      for (const r of REGLES) expect(r.motif.test(ok), `${r.nom} refuse ${ok}`).toBe(false);
  });

  for (const r of REGLES) {
    it(`aucune occurrence de : ${r.nom}`, () => {
      const trouvees: string[] = [];
      for (const f of fichiers) {
        const lignes = readFileSync(f, "utf8").split("\n");
        lignes.forEach((l, i) => {
          const t = l.trimStart();
          // Un commentaire qui NOMME l'interdit pour l'expliquer n'est pas une occurrence.
          if (t.startsWith("//") || t.startsWith("*") || t.startsWith("/*")) return;
          if (r.motif.test(l)) trouvees.push(`${relative(RACINE, f)}:${i + 1}  ${l.trim()}`);
        });
      }
      expect(
        trouvees,
        `${r.nom} est interdit dans la console des apporteurs (écrire : ${r.remede}) :\n${trouvees.join("\n")}`,
      ).toEqual([]);
    });
  }
});
