// BullMQ refuse un jobId qui contient « : » sauf s'il a exactement 3 segments. Les tests des alertes
// remplacent `alerteInterne` par un faux : sans ce garde-fou, un jobId refusé ne se verrait jamais.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const DOSSIER = join(__dirname, "..");

function accepteParBullMQ(id: string): boolean {
  return !id.includes(":") || id.split(":").length === 3;
}

/** Remplace chaque `${…}` par une valeur type. */
const valeurType = (modele: string): string =>
  modele.replace(/\$\{([^}]*)\}/g, (_t, e: string) =>
    /ISOString/.test(e) ? "2026-12-01T10:00:00.000Z" : "x",
  );

/**
 * Les identifiants écrits en clair dans les sources, sous trois formes :
 *  - `jobId: \`…\`` (propriété d'objet) ;
 *  - `const jobId = \`…\`` (variable, aussi `jobIdAlerte`, `jobIdX`…) ;
 *  - une fonction `jobId*` : `function jobIdX(…) { … \`…\` }` ou `const jobIdX = (…) => \`…\``
 *    (le premier gabarit du corps).
 * Chaque `${…}` est remplacé par une valeur type.
 */
export function jobIdsDuTexte(src: string): string[] {
  const ids: string[] = [];
  for (const m of src.matchAll(/\bjobId\w*\s*[:=]\s*`([^`]*)`/g)) ids.push(valeurType(m[1]!));
  // Fonction `jobId*` : le gabarit rendu tout de suite (`return \`…\`` ou corps fléché).
  for (const m of src.matchAll(/function\s+jobId\w*\s*\([^)]*\)[^{`]*\{\s*return\s*`([^`]*)`/g))
    ids.push(valeurType(m[1]!));
  for (const m of src.matchAll(/const\s+jobId\w*\s*=\s*\([^)]*\)[^=`]*=>\s*`([^`]*)`/g))
    ids.push(valeurType(m[1]!));
  return [...new Set(ids)];
}

function jobIdsDesSources(): Array<{ fichier: string; id: string }> {
  const trouves: Array<{ fichier: string; id: string }> = [];
  for (const f of readdirSync(DOSSIER).filter((n) => n.endsWith(".ts") || n.endsWith(".tsx"))) {
    for (const id of jobIdsDuTexte(readFileSync(join(DOSSIER, f), "utf8")))
      trouves.push({ fichier: f, id });
  }
  return trouves;
}

describe("jobId des alertes du réseau d'apporteurs", () => {
  it("la règle elle-même : 2 segments refusés, 3 acceptés, aucun « : » accepté", () => {
    expect(accepteParBullMQ("a:b")).toBe(false);
    expect(accepteParBullMQ("a:b:c")).toBe(true);
    expect(accepteParBullMQ("a-b")).toBe(true);
    expect(accepteParBullMQ("a:2026-12-01T10:00:00.000Z")).toBe(false);
  });

  it("le garde voit les trois formes : propriété, const jobId =, fonction jobId*", () => {
    expect(jobIdsDuTexte("x({ jobId: `a:b:${id}` })")).toEqual(["a:b:x"]);
    expect(jobIdsDuTexte("const jobId = `alerte:${id}`;")).toEqual(["alerte:x"]);
    expect(jobIdsDuTexte("const jobIdAlerte = `a-${id}`;")).toEqual(["a-x"]);
    expect(
      jobIdsDuTexte("export function jobIdPiece(id: string): string {\n  return `p:${id}`;\n}"),
    ).toEqual(["p:x"]);
    expect(jobIdsDuTexte("const jobIdDe = (id: string) => `q:${id}`;")).toEqual(["q:x"]);
    // Un id à deux segments, écrit par l'une des formes, est refusé par la règle.
    expect(jobIdsDuTexte("const jobId = `a:${d.toISOString()}`;").every(accepteParBullMQ)).toBe(
      false,
    );
  });

  it("aucun jobId écrit dans le dossier n'est refusé par BullMQ", () => {
    const tous = jobIdsDesSources();
    expect(tous.length).toBeGreaterThan(10);
    expect(tous.filter((j) => !accepteParBullMQ(j.id))).toEqual([]);
  });
});
