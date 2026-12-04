/**
 * CLIQUET — aucun module ATTEIGNABLE depuis `src/server/queue/workers/**` n'appelle
 * `Sentry.captureException` / `Sentry.captureMessage` à nu.
 *
 * Sous tsx (hors bundler Next), `import * as Sentry from "@sentry/nextjs"` n'expose pas ces
 * fonctions : l'appel lève un `TypeError` qui masque l'erreur d'origine. Le cliquet voisin
 * (`queue/lib/__tests__/aucun-worker-nappelle-sentry-a-nu.spec.ts`) ne balaie que les fichiers des
 * workers ; celui-ci suit les imports (relatifs et `@/`, statiques ou dynamiques) et dérive donc
 * tout seul vers un module atteint demain. Remède : `@/lib/observability/sentry-capture`
 * (`capturerException`, `capturerMessage`) ou `captureWorkerError`.
 */
import { describe, it, expect } from "vitest";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, resolve, relative } from "node:path";

const RACINE = process.cwd();
const SRC = join(RACINE, "src");
const WORKERS = join(SRC, "server", "queue", "workers");

/** Périmètre volontairement hors de ce correctif (traité à part). */
const EXEMPTES = ["src/features/apporteurs-reseau/"];

const APPEL_DIRECT = /\bSentry\s*\.\s*capture(?:Exception|Message)\s*\(/;
const EXTENSIONS = ["", ".ts", ".tsx", ".mts", "/index.ts", "/index.tsx"];

function codeSeul(texte: string): string {
  return texte
    .replace(/\/\*[\s\S]*?\*\//g, (b) => b.replace(/[^\n]/g, " "))
    .split(/\r?\n/)
    .map((l) => (l.trim().startsWith("//") ? "" : l))
    .join("\n");
}

function resoudre(spec: string, depuis: string): string | null {
  let base: string;
  if (spec.startsWith("@/")) base = join(SRC, spec.slice(2));
  else if (spec.startsWith(".")) base = resolve(dirname(depuis), spec);
  else return null;
  for (const e of EXTENSIONS) {
    const p = base + e;
    if (existsSync(p) && statSync(p).isFile()) return p;
  }
  return null;
}

function atteignables(): Map<string, string> {
  const vus = new Map<string, string>();
  const pile = readdirSync(WORKERS, { recursive: true })
    .map(String)
    .filter((f) => /\.tsx?$/.test(f) && !/\.(spec|test)\./.test(f) && !f.includes("__tests__"))
    .map((f) => join(WORKERS, f));
  pile.push(join(SRC, "server", "queue", "worker.ts"));
  while (pile.length > 0) {
    const f = pile.pop() as string;
    if (vus.has(f)) continue;
    const code = codeSeul(readFileSync(f, "utf-8"));
    vus.set(f, code);
    for (const m of code.matchAll(/(?:from|import)\s*\(?\s*["']([^"']+)["']/g)) {
      const r = resoudre(m[1] as string, f);
      if (r && !vus.has(r)) pile.push(r);
    }
  }
  return vus;
}

describe("aucun module atteint par le worker n'appelle Sentry à nu", () => {
  it("🔑 CONTRE-TÉMOIN : le motif reconnaît l'appel nu et ignore l'aide commune", () => {
    expect(APPEL_DIRECT.test("Sentry.captureException(e)")).toBe(true);
    expect(APPEL_DIRECT.test("Sentry . captureMessage ('x')")).toBe(true);
    expect(APPEL_DIRECT.test("capturerException(e)")).toBe(false);
  });

  it("🔑 CONTRE-TÉMOIN : le parcours atteint des modules hors du répertoire des workers", () => {
    const vus = atteignables();
    const rel = [...vus.keys()].map((f) => relative(RACINE, f));
    expect(vus.size).toBeGreaterThan(100);
    expect(rel).toContain("src/server/observatoire/analysis.ts");
  });

  it("aucun module atteignable ne porte d'appel nu", () => {
    const fautifs = [...atteignables().entries()]
      .filter(([f, code]) => {
        const r = relative(RACINE, f).split("\\").join("/");
        return !EXEMPTES.some((e) => r.startsWith(e)) && APPEL_DIRECT.test(code);
      })
      .map(([f]) => relative(RACINE, f))
      .sort();
    expect(
      fautifs,
      "appel nu à Sentry dans un module atteint par le worker : sous tsx `captureException` est " +
        "absent et l'appel lève un TypeError qui masque l'erreur d'origine. Utiliser " +
        "`capturerException` / `capturerMessage` de `@/lib/observability/sentry-capture`.",
    ).toEqual([]);
  });
});
