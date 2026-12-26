/** P-bing-5 : seule l'API JSON de Bing Webmaster est permise (ni `/pox/` ni SOAP). */
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = path.resolve(__dirname, "../../../..");

function fichiers(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = path.join(dir, n);
    if (statSync(p).isDirectory()) {
      return n === "node_modules" || n === "__tests__" ? [] : fichiers(p);
    }
    return /\.(ts|tsx|mjs|js)$/.test(n) && !/\.spec\./.test(n) ? [p] : [];
  });
}

describe("API Bing Webmaster", () => {
  it("aucun appel `/pox/` ni SOAP dans src et scripts", () => {
    const fautifs = [
      ...fichiers(path.join(RACINE, "src")),
      ...fichiers(path.join(RACINE, "scripts")),
    ].filter((f) =>
      /api\.svc\/(pox|soap)|webmaster[^"'`\s]*\/pox\//i.test(readFileSync(f, "utf8")),
    );
    expect(fautifs).toEqual([]);
  });
});
