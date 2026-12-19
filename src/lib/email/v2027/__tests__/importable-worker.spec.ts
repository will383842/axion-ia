// @vitest-environment node
/**
 * Le code 2027 s'exécute dans le WORKER (lot E0, plan § 3) : aucun import de `next`, `@/env`, Prisma ni
 * `server-only`, ni dans `v2027/**`, ni dans ce qu'il importe (parcours transitif des imports d'exécution).
 * Même méthode que `markdown-leger-reste-importable-cote-client.spec.ts`.
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = path.resolve(__dirname, "../../../../..");
const SRC = path.join(RACINE, "src");
const V2027 = path.join(SRC, "lib/email/v2027");

const INTERDITS: ReadonlyArray<[string, RegExp]> = [
  ["next", /^next(\/|$)/],
  ["next-intl", /^next-intl(\/|$)/],
  ["@/env", /^@\/env(\/|$)/],
  ["env", /(^|\/)env$/],
  ["server-only", /^server-only$/],
  ["Prisma", /prisma/i],
  ["@/auth", /^@\/auth(\/|$)/],
];

function fichiersDe(dossier: string): string[] {
  return readdirSync(dossier).flatMap((nom) => {
    const p = path.join(dossier, nom);
    if (nom === "__tests__") return [];
    return statSync(p).isDirectory() ? fichiersDe(p) : /\.(ts|tsx)$/.test(nom) ? [p] : [];
  });
}

/** Imports d'EXÉCUTION d'un fichier : tout sauf `import type … from` et `export type … from`. */
function importsExecution(fichier: string): string[] {
  const source = readFileSync(fichier, "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:])\/\/.*$/gm, "$1");
  const out: string[] = [];
  for (const m of source.matchAll(
    /(?:^|\n)\s*(import|export)\s+(type\s+)?([^;]*?)\s+from\s+["']([^"']+)["']/g,
  )) {
    if (m[2] === undefined) out.push(m[4] ?? "");
  }
  for (const m of source.matchAll(/(?:^|\n)\s*import\s+["']([^"']+)["']/g)) out.push(m[1] ?? "");
  for (const m of source.matchAll(/\bimport\(\s*["']([^"']+)["']\s*\)/g)) out.push(m[1] ?? "");
  return out;
}

function resoudre(depuis: string, spec: string): string | null {
  let base: string;
  if (spec.startsWith("@/")) base = path.join(SRC, spec.slice(2));
  else if (spec.startsWith(".")) base = path.resolve(path.dirname(depuis), spec);
  else return null;
  for (const c of [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    path.join(base, "index.ts"),
    path.join(base, "index.tsx"),
  ]) {
    if (existsSync(c) && statSync(c).isFile()) return c;
  }
  return null;
}

function parcourir(departs: string[]): { fautes: string[]; vus: Set<string> } {
  const vus = new Set<string>();
  const fautes: string[] = [];
  const pile = [...departs];
  while (pile.length > 0) {
    const f = pile.pop() as string;
    if (vus.has(f)) continue;
    vus.add(f);
    for (const spec of importsExecution(f)) {
      for (const [nom, re] of INTERDITS) {
        if (re.test(spec)) fautes.push(`${path.relative(RACINE, f)} importe ${spec} (${nom})`);
      }
      const cible = resoudre(f, spec);
      if (cible !== null) pile.push(cible);
    }
  }
  return { fautes, vus };
}

describe("v2027 reste importable dans le worker", () => {
  it("aucun import de next, @/env, Prisma ou server-only, même transitif", () => {
    const { fautes, vus } = parcourir(fichiersDe(V2027));
    expect(fautes).toEqual([]);
    // Le parcours traverse bien le châssis actuel et les mentions légales : sinon il ne prouve rien.
    expect([...vus].some((f) => f.endsWith("templates/_layout.tsx"))).toBe(true);
    expect([...vus].some((f) => f.endsWith("email/legal-footer.ts"))).toBe(true);
  });

  it("le détecteur rougit pour de bon (test du test)", () => {
    const faux = path.join(SRC, "lib/email/v2027/__tests__/importable-worker.spec.ts");
    expect(importsExecution(faux)).not.toContain("vitest-fictif");
    expect(INTERDITS.some(([, re]) => re.test("next/headers"))).toBe(true);
    expect(INTERDITS.some(([, re]) => re.test("@/env"))).toBe(true);
    expect(INTERDITS.some(([, re]) => re.test("../../../prisma/generated/client"))).toBe(true);
  });

  it("les modules d'entrée se chargent en environnement node, sans DOM", async () => {
    expect(typeof (globalThis as { window?: unknown }).window).toBe("undefined");
    const [choix, familles, brancher, interrupteur, registre] = await Promise.all([
      import("../choix"),
      import("../familles"),
      import("../brancher"),
      import("../interrupteur"),
      import("../familles/index"),
    ]);
    expect(choix.chassisPour("contact-confirmed", { apercu: false })).toBe("ancienne");
    expect(familles.famille2027("contact-confirmed")).toBe("transactionnel");
    expect(typeof brancher.chassisAlternatifPour).toBe("function");
    expect(Object.keys(registre.HABILLAGES).sort()).toEqual(
      [...interrupteur.FAMILLES_EMAIL_2027].sort(),
    );
  });
});
