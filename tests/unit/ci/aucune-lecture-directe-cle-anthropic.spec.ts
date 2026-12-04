/**
 * Garde-fou : personne ne lit la clé Anthropic EN DIRECT (la rotation 1 -> 2 -> 3 de
 * `src/server/content-gen/providers/anthropic-keys.ts` serait contournée, et un compte
 * vide ferait échouer l'appel alors qu'une autre clé fonctionne).
 *
 * Interdit dans src/** (hors tests) : process.env.ANTHROPIC_API_KEY, process.env["ANTHROPIC_API_KEY"]
 * et env.ANTHROPIC_API_KEY (idem _2 et _3). À la place : `appelerAnthropicAvecCles`
 * (providers/anthropic-rotation-partagee.ts) ou le fournisseur `anthropic.ts`.
 * Une mention dans un commentaire ou dans une chaîne n'est pas une lecture.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = process.cwd();
const SRC = join(RACINE, "src");

/** Fichiers autorisés à lire la clé (chemins relatifs, séparateur « / »). */
const AUTORISES_FICHIERS = new Set<string>([
  "src/server/content-gen/providers/anthropic-keys.ts",
  "src/server/content-gen/providers/anthropic.ts",
  "src/env.ts",
]);
const AUTORISES_PREFIXES = ["src/scripts/"];

/**
 * EXCEPTIONS TEMPORAIRES DATÉES. Cette liste ne doit que DÉCROÎTRE : ne jamais y ajouter un
 * fichier. Le test échoue si un fichier listé ne lit plus la clé en direct : il faut alors
 * le retirer d'ici.
 */
const EXCEPTIONS_TEMPORAIRES: Record<string, string> = {
  "src/server/content-gen/clients/claude-search.ts":
    "04/12, PR fix/factcheck-rotation-cles de 1c, à retirer à sa fusion",
};

const LECTURES = [
  /\bprocess\.env\s*\.\s*ANTHROPIC_API_KEY(?:_[23])?\b/,
  /\bprocess\.env\s*\[\s*(["'`])ANTHROPIC_API_KEY(?:_[23])?\1\s*\]/,
  /(?<![\w.])env\s*\.\s*ANTHROPIC_API_KEY(?:_[23])?\b/,
  /(?<![\w.])env\s*\[\s*(["'`])ANTHROPIC_API_KEY(?:_[23])?\1\s*\]/,
];

/**
 * Passe sur le source : renvoie `sansCommentaires` (chaînes gardées) et `masque` (chaînes
 * et commentaires remplacés par des espaces, même longueur). Une lecture n'en est une que
 * si son premier caractère est du CODE dans `masque`.
 */
export function analyser(source: string): { sansCommentaires: string; masque: string } {
  const n = source.length;
  const sc = source.split("");
  const mq = source.split("");
  const blanchir = (tab: string[], de: number, a: number) => {
    for (let k = de; k < a; k++) if (tab[k] !== "\n") tab[k] = " ";
  };
  let i = 0;
  while (i < n) {
    const c = source[i]!;
    const suivant = source[i + 1];
    if (c === "/" && suivant === "/") {
      let j = i;
      while (j < n && source[j] !== "\n") j++;
      blanchir(sc, i, j);
      blanchir(mq, i, j);
      i = j;
    } else if (c === "/" && suivant === "*") {
      let j = source.indexOf("*/", i + 2);
      j = j === -1 ? n : j + 2;
      blanchir(sc, i, j);
      blanchir(mq, i, j);
      i = j;
    } else if (c === '"' || c === "'" || c === "`") {
      let j = i + 1;
      while (j < n && source[j] !== c) {
        if (source[j] === "\\") j++;
        else if (c !== "`" && source[j] === "\n") break;
        j++;
      }
      blanchir(mq, i + 1, Math.min(j, n));
      i = j + 1;
    } else {
      i++;
    }
  }
  return { sansCommentaires: sc.join(""), masque: mq.join("") };
}

export function litLaCleEnDirect(source: string): boolean {
  const { sansCommentaires, masque } = analyser(source);
  return LECTURES.some((re) => {
    const global = new RegExp(re.source, "g");
    for (const m of sansCommentaires.matchAll(global)) {
      if (masque[m.index!] !== " " && masque[m.index!] === sansCommentaires[m.index!]) return true;
    }
    return false;
  });
}

function fichiersSource(dossier: string, sortie: string[] = []): string[] {
  for (const nom of readdirSync(dossier)) {
    if (nom === "node_modules" || nom === "__tests__") continue;
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) {
      fichiersSource(chemin, sortie);
    } else if (/\.tsx?$/.test(nom) && !/\.(spec|test)\.tsx?$/.test(nom) && !nom.endsWith(".d.ts")) {
      sortie.push(chemin);
    }
  }
  return sortie;
}

const rel = (p: string) => relative(RACINE, p).split(sep).join("/");
const autorise = (f: string) =>
  AUTORISES_FICHIERS.has(f) || AUTORISES_PREFIXES.some((p) => f.startsWith(p));

describe("clé Anthropic : aucune lecture directe hors rotation", () => {
  const fichiers = fichiersSource(SRC).map((p) => ({ chemin: rel(p), p }));
  const lecteurs = fichiers
    .filter(({ chemin }) => !autorise(chemin))
    .filter(({ p }) => litLaCleEnDirect(readFileSync(p, "utf8")))
    .map(({ chemin }) => chemin);

  it("aucun fichier non autorisé ne lit la clé en direct", () => {
    const interdits = lecteurs.filter((f) => !(f in EXCEPTIONS_TEMPORAIRES));
    expect(
      interdits,
      "Passer par appelerAnthropicAvecCles (providers/anthropic-rotation-partagee.ts)",
    ).toEqual([]);
  });

  it("chaque exception temporaire lit encore la clé (sinon : la retirer de la liste)", () => {
    const perimees = Object.keys(EXCEPTIONS_TEMPORAIRES).filter((f) => !lecteurs.includes(f));
    expect(perimees, "Exception périmée : retirer ces fichiers de EXCEPTIONS_TEMPORAIRES").toEqual(
      [],
    );
  });

  it("le détecteur ignore commentaires et chaînes, repère les vraies lectures", () => {
    expect(litLaCleEnDirect("const k = process.env.ANTHROPIC_API_KEY;")).toBe(true);
    expect(litLaCleEnDirect('const k = process.env["ANTHROPIC_API_KEY_2"];')).toBe(true);
    expect(litLaCleEnDirect("const k = env.ANTHROPIC_API_KEY_3;")).toBe(true);
    expect(litLaCleEnDirect("// process.env.ANTHROPIC_API_KEY\nconst a = 1;")).toBe(false);
    expect(litLaCleEnDirect("/* env.ANTHROPIC_API_KEY */ const a = 1;")).toBe(false);
    expect(litLaCleEnDirect('console.warn("process.env.ANTHROPIC_API_KEY absent");')).toBe(false);
    expect(litLaCleEnDirect("const t = `env.ANTHROPIC_API_KEY manquante`;")).toBe(false);
  });
});
