/**
 * Garde-fou : personne ne lit la clé Anthropic EN DIRECT (la rotation 1 -> 2 -> 3 de
 * `src/server/content-gen/providers/anthropic-keys.ts` serait contournée, et un compte
 * vide ferait échouer l'appel alors qu'une autre clé fonctionne).
 *
 * Interdit dans src/** (hors tests) : process.env.ANTHROPIC_API_KEY, process.env["ANTHROPIC_API_KEY"],
 * env.ANTHROPIC_API_KEY (idem _2 et _3), la déstructuration `{ ANTHROPIC_API_KEY } = process.env`
 * et `new Anthropic(` sans `apiKey` (le SDK lirait lui-même la variable). À la place :
 * `appelerAnthropicAvecCles` (providers/anthropic-rotation-partagee.ts) ou le fournisseur `anthropic.ts`.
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

/** Déstructuration : `const { ANTHROPIC_API_KEY } = process.env`. */
const DESTRUCTURATION = /\{[^}]*\bANTHROPIC_API_KEY(?:_[23])?\b[^}]*\}\s*=\s*process\.env\b/;

/**
 * Passe sur le source : renvoie `sansCommentaires` (chaînes gardées) et `masque` (chaînes
 * et commentaires remplacés par des espaces, même longueur). Une lecture n'en est une que
 * si son premier caractère est du CODE dans `masque`.
 * Dans un gabarit `...`, le texte est masqué MAIS le code entre `${` et l'accolade fermante
 * correspondante (accolades comptées) reste du code, donc visible.
 */
export function analyser(source: string): { sansCommentaires: string; masque: string } {
  const n = source.length;
  const sc = source.split("");
  const mq = source.split("");
  const blanchir = (tab: string[], de: number, a: number) => {
    for (let k = de; k < a; k++) if (tab[k] !== "\n") tab[k] = " ";
  };

  /** Parcourt du code ; s'arrête sur l'accolade fermante de niveau 0 si `dansInterpolation`. */
  const code = (debut: number, dansInterpolation: boolean): number => {
    let i = debut;
    let profondeur = 0;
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
      } else if (c === "`") {
        i = gabarit(i);
      } else if (c === '"' || c === "'") {
        let j = i + 1;
        while (j < n && source[j] !== c) {
          if (source[j] === "\\") j++;
          else if (source[j] === "\n") break;
          j++;
        }
        blanchir(mq, i + 1, Math.min(j, n));
        i = j + 1;
      } else if (c === "{") {
        profondeur++;
        i++;
      } else if (c === "}") {
        if (dansInterpolation && profondeur === 0) return i + 1;
        profondeur--;
        i++;
      } else {
        i++;
      }
    }
    return i;
  };

  /** Lit un gabarit dont l'ouvrant ` est en `debut` ; renvoie l'indice APRÈS le ` fermant. */
  const gabarit = (debut: number): number => {
    let j = debut + 1;
    let texteDe = j;
    while (j < n && source[j] !== "`") {
      if (source[j] === "\\") {
        j += 2;
      } else if (source[j] === "$" && source[j + 1] === "{") {
        blanchir(mq, texteDe, j + 2);
        j = code(j + 2, true);
        texteDe = j;
      } else {
        j++;
      }
    }
    blanchir(mq, texteDe, Math.min(j, n));
    return j + 1;
  };

  code(0, false);
  return { sansCommentaires: sc.join(""), masque: mq.join("") };
}

/** `new Anthropic(` dont l'argument ne contient pas `apiKey` (le SDK lirait la variable d'environnement). */
function clientSansCleExplicite(sansCommentaires: string, masque: string): boolean {
  for (const m of masque.matchAll(/\bnew\s+Anthropic\s*\(/g)) {
    let profondeur = 1;
    let k = m.index! + m[0].length;
    const debut = k;
    while (k < masque.length && profondeur > 0) {
      const c = masque[k];
      if (c === "(") profondeur++;
      else if (c === ")") profondeur--;
      k++;
    }
    if (!/\bapiKey\b/.test(sansCommentaires.slice(debut, k))) return true;
  }
  return false;
}

export function litLaCleEnDirect(source: string): boolean {
  const { sansCommentaires, masque } = analyser(source);
  const lecture = LECTURES.some((re) => {
    const global = new RegExp(re.source, "g");
    for (const m of sansCommentaires.matchAll(global)) {
      if (masque[m.index!] !== " " && masque[m.index!] === sansCommentaires[m.index!]) return true;
    }
    return false;
  });
  return (
    lecture || DESTRUCTURATION.test(masque) || clientSansCleExplicite(sansCommentaires, masque)
  );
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

  it("a. gabarit : le code entre ${ et l'accolade fermante correspondante reste visible", () => {
    expect(litLaCleEnDirect("const t = `cle: ${process.env.ANTHROPIC_API_KEY}`;")).toBe(true);
    expect(litLaCleEnDirect("const t = `x ${ f({ a: 1 }) + env.ANTHROPIC_API_KEY_2 } y`;")).toBe(
      true,
    );
    expect(litLaCleEnDirect("const t = `x ${ f({ a: 1 }) } env.ANTHROPIC_API_KEY y`;")).toBe(false);
  });

  it("b. déstructuration de process.env", () => {
    expect(litLaCleEnDirect("const { ANTHROPIC_API_KEY } = process.env;")).toBe(true);
    expect(litLaCleEnDirect("const { A, ANTHROPIC_API_KEY_3: k } = process.env;")).toBe(true);
    expect(litLaCleEnDirect("const { AUTRE } = process.env;")).toBe(false);
  });

  it("c. new Anthropic( sans apiKey explicite", () => {
    expect(litLaCleEnDirect("const c = new Anthropic();")).toBe(true);
    expect(litLaCleEnDirect("const c = new Anthropic({ timeout: 5 });")).toBe(true);
    expect(litLaCleEnDirect("const c = new Anthropic({ apiKey });")).toBe(false);
  });
});
