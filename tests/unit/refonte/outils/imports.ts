import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

/**
 * Graphe d'imports du dépôt (statiques ET dynamiques), pour le test de socle :
 * « tout module "use client" importé par `_v2027/` doit déjà l'être par l'ancienne page de la même route ».
 */
const EXT = [".ts", ".tsx", ".js", ".jsx", ".mjs"];
const IMPORT =
  /(?:import|export)\s[^'"`;]*?from\s*["']([^"']+)["']|import\s*["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)/g;

export function resoudre(racine: string, depuis: string, spec: string): string | null {
  let base: string;
  if (spec.startsWith("@/")) base = resolve(racine, "src", spec.slice(2));
  else if (spec.startsWith(".")) base = resolve(dirname(depuis), spec);
  else return null; // paquet npm
  const candidats = [base, ...EXT.map((e) => base + e), ...EXT.map((e) => join(base, "index" + e))];
  return candidats.find((c) => existsSync(c) && statSync(c).isFile()) ?? null;
}

export function estClient(fichier: string): boolean {
  const debut = readFileSync(fichier, "utf8").slice(0, 400);
  return /^\s*(?:\/\*[\s\S]*?\*\/\s*|\/\/.*\n\s*)*["']use client["']/.test(debut);
}

/** Tous les fichiers atteints depuis `entrees` (les entrées comprises). `exclure` : préfixes de chemin non suivis. */
export function atteints(
  racine: string,
  entrees: string[],
  exclure: (f: string) => boolean = () => false,
): Set<string> {
  const vus = new Set<string>();
  const pile = [...entrees];
  while (pile.length) {
    const f = pile.pop() as string;
    if (vus.has(f) || exclure(f)) continue;
    vus.add(f);
    const src = readFileSync(f, "utf8");
    for (const m of src.matchAll(IMPORT)) {
      const spec = m[1] ?? m[2] ?? m[3];
      const cible = spec ? resoudre(racine, f, spec) : null;
      if (cible) pile.push(cible);
    }
  }
  return vus;
}

export function fichiersSous(dir: string, filtre: (f: string) => boolean): string[] {
  if (!existsSync(dir)) return [];
  const sortie: string[] = [];
  for (const nom of readdirSync(dir)) {
    const p = join(dir, nom);
    if (statSync(p).isDirectory()) sortie.push(...fichiersSous(p, filtre));
    else if (filtre(p)) sortie.push(p);
  }
  return sortie;
}

export const rel = (racine: string, f: string): string => relative(racine, f);
