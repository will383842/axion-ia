/**
 * 🔴 Toute Server Action définie EN LIGNE doit appeler un contrôle d'accès.
 *
 * `surface-server-actions.spec.ts` garde les modules `"use server"` entiers.
 * Il ne voit pas une action déclarée DANS le corps d'une fonction (page ou
 * composant serveur) :
 *
 *     async function submitFeedback(fd: FormData) { "use server"; … }
 *
 * Next.js en fait pourtant un point d'entrée HTTP, appelable sans passer par la
 * page. Cas réel : `submitFeedback` (console content-gen) ne vérifiait que la
 * PRÉSENCE d'une session, alors que la route API équivalente exige
 * super_admin / admin / editor.
 *
 * Règle : le corps d'une action en ligne appelle, directement, un contrôle
 * d'accès ; OU délègue à une action importée d'un module `"use server"` qui,
 * elle, appelle un contrôle d'accès (réutilise le recensement de la garde
 * voisine : même lecture de la directive, mêmes commentaires ôtés).
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

const RACINE = process.cwd();

function sansCommentaires(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (bloc) => bloc.replace(/[^\n]/g, ""))
    .replace(/^[ \t]*\/\/.*$/gm, "");
}

/** Appel reconnu comme contrôle d'accès. */
const CONTROLE =
  /\b(?:require[A-Z]\w*|assert[A-Z]\w*(?:Admin|Role|Auth|Access|Habilitation)\w*|garde\w*|peut(?:Ecrire|Engager)|acteur|verifie\w*(?:Acc[eè]s|Role|Session)\w*|auth)\s*\(/;
/** Pour `auth()` seul, il faut AUSSI un test de rôle : une session ne suffit pas. */
const TEST_ROLE = /\b(?:role|roles|ROLES_\w+|peut[A-Z]\w*|rolePeut\w*)\b/;

/**
 * Exceptions NOMMÉES : actions qui n'ont, par nature, aucun rôle à vérifier.
 * La déconnexion ne touche que la session de l'appelant ; l'exiger admin
 * empêcherait un compte non admin de se déconnecter.
 */
const SANS_CONTROLE_ASSUME = new Set([
  "src/app/[locale]/(admin)/[adminPrefix]/_v2/DashboardV2Wrapper.tsx :: logoutAction",
  "src/app/[locale]/(admin)/[adminPrefix]/layout.tsx :: logoutAction",
]);

function aControleDirect(corps: string): boolean {
  const m = corps.match(CONTROLE);
  if (!m) return false;
  if (/^auth\s*\(/.test(m[0])) {
    // `auth()` ne vaut contrôle que s'il est suivi d'un test de rôle.
    return TEST_ROLE.test(corps) && !/^\s*$/.test(corps);
  }
  return true;
}

function fichiersSrcApp(): string[] {
  return execFileSync("git", ["ls-files", "src/app"], {
    cwd: RACINE,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  })
    .trim()
    .split(/\r?\n/)
    .filter((f) => /\.tsx?$/.test(f) && !/\.(spec|test)\.tsx?$/.test(f));
}

interface ActionEnLigne {
  fichier: string;
  nom: string;
  corps: string;
}

/** Corps `{ … }` à partir de l'accolade ouvrante située à `debut` (équilibrage naïf, chaînes ignorées). */
function corpsEquilibre(src: string, debut: number): string {
  let profondeur = 0;
  let guillemet: string | null = null;
  for (let i = debut; i < src.length; i++) {
    const c = src[i]!;
    if (guillemet) {
      if (c === "\\") i++;
      else if (c === guillemet) guillemet = null;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") guillemet = c;
    else if (c === "{") profondeur++;
    else if (c === "}" && --profondeur === 0) return src.slice(debut, i + 1);
  }
  return src.slice(debut);
}

export function actionsEnLigne(fichier: string, brut: string): ActionEnLigne[] {
  // Un module « use server » entier relève de la garde voisine : on ne cherche
  // que la directive à l'INTÉRIEUR d'un corps (indentée).
  const src = sansCommentaires(brut);
  const sortie: ActionEnLigne[] = [];
  const re =
    /(?:async\s+function\s+(\w+)\s*\([^)]*\)[^{]*|(?:const|let)\s+(\w+)\s*=\s*async\s*\([^)]*\)\s*(?::[^={]+)?=>\s*)\{(\s*)(["'])use server\4/g;
  for (const m of src.matchAll(re)) {
    const debut = m.index! + m[0].indexOf("{", m[0].search(/\)/));
    // Reprend l'accolade du corps : dernière « { » avant la directive.
    const ouvrante = m.index! + m[0].lastIndexOf("{");
    sortie.push({
      fichier,
      nom: m[1] ?? m[2] ?? "(anonyme)",
      corps: corpsEquilibre(src, ouvrante || debut),
    });
  }
  return sortie;
}

/** Résout un spécificateur `@/…` ou relatif vers un fichier du dépôt. */
function resoudre(depuis: string, spec: string): string | null {
  let base: string;
  if (spec.startsWith("@/")) base = path.join(RACINE, "src", spec.slice(2));
  else if (spec.startsWith(".")) base = path.join(RACINE, path.dirname(depuis), spec);
  else return null;
  for (const c of [`${base}.ts`, `${base}.tsx`, path.join(base, "index.ts")]) {
    if (existsSync(c)) return c;
  }
  return null;
}

/** Corps de la fonction exportée `nom` d'un module (déclaration ou const fléchée). */
function corpsExporte(source: string, nom: string): string | null {
  const re = new RegExp(
    `export\\s+(?:async\\s+function\\s+${nom}\\s*\\(|const\\s+${nom}\\s*=\\s*async\\s*\\()`,
  );
  const m = re.exec(source);
  if (!m) return null;
  // Saute la liste de paramètres (parenthèses équilibrées), puis prend le premier corps.
  let i = m.index + m[0].length;
  let p = 1;
  for (; i < source.length && p > 0; i++) {
    if (source[i] === "(") p++;
    else if (source[i] === ")") p--;
  }
  // Le type de retour peut contenir des accolades (`Promise<{ … }>`) : le corps
  // est la première `{` rencontrée hors de tout chevron.
  let chevrons = 0;
  for (; i < source.length; i++) {
    const c = source[i];
    if (c === "<") chevrons++;
    else if (c === ">" && source[i - 1] !== "=") chevrons--;
    else if (c === "{" && chevrons <= 0) return corpsEquilibre(source, i);
  }
  return null;
}

/** Importés nommés d'un fichier : nom local → spécificateur. */
function importsNommes(source: string): Map<string, { spec: string; nom: string }> {
  const out = new Map<string, { spec: string; nom: string }>();
  for (const m of source.matchAll(/import\s*\{([^}]*)\}\s*from\s*["']([^"']+)["']/g)) {
    for (const part of m[1]!.split(",")) {
      const t = part.trim().replace(/^type\s+/, "");
      if (!t) continue;
      const [nom, local] = t.split(/\s+as\s+/);
      out.set((local ?? nom)!.trim(), { spec: m[2]!, nom: nom!.trim() });
    }
  }
  return out;
}

function aControle(a: ActionEnLigne, sourceFichier: string): boolean {
  if (SANS_CONTROLE_ASSUME.has(`${a.fichier} :: ${a.nom}`)) return true;
  if (aControleDirect(a.corps)) return true;
  // Délégation : un appel à une action importée d'un module « use server » qui contrôle l'accès.
  const imports = importsNommes(sourceFichier);
  for (const [local, { spec, nom }] of imports) {
    if (!new RegExp(`\\b${local}\\s*\\(`).test(a.corps)) continue;
    const cible = resoudre(a.fichier, spec);
    if (!cible) continue;
    const brut = readFileSync(cible, "utf8");
    if (!/^\s*["']use server["'];/m.test(brut)) continue;
    const corps = corpsExporte(sansCommentaires(brut), nom);
    if (corps && aControleDirect(corps)) return true;
  }
  return false;
}

describe("🔴 Server Actions en ligne : contrôle d'accès obligatoire", () => {
  const toutes: ActionEnLigne[] = [];
  const sources = new Map<string, string>();
  for (const f of fichiersSrcApp()) {
    const brut = readFileSync(path.join(RACINE, f), "utf8");
    if (!/["']use server["']/.test(brut)) continue;
    sources.set(f, sansCommentaires(brut));
    toutes.push(...actionsEnLigne(f, brut));
  }

  it("le recensement trouve des actions en ligne — sinon la garde ne garde rien", () => {
    expect(toutes.length).toBeGreaterThanOrEqual(50);
  });

  it("submitFeedback est recensée (témoin du cas réel)", () => {
    expect(toutes.some((a) => a.nom === "submitFeedback")).toBe(true);
  });

  it("rougit sur la forme d'avant correctif (session seule)", () => {
    const avant = `async function f(fd: FormData) {
      "use server";
      const session = await auth();
      if (!session?.user?.email) return;
      await prisma.x.create({});
    }`;
    const [a] = actionsEnLigne("x.tsx", avant);
    expect(a).toBeDefined();
    expect(aControleDirect(a!.corps)).toBe(false);
  });

  it("chaque action en ligne appelle un contrôle d'accès", () => {
    const nus = toutes.filter((a) => !aControle(a, sources.get(a.fichier)!));
    expect(nus.map((a) => `${a.fichier} :: ${a.nom}`)).toEqual([]);
  });
});
