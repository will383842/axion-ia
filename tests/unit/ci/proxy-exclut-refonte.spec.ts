import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Les feuilles statiques `/refonte/*.css` (refonte 2027) ne doivent JAMAIS traverser le proxy : la règle « 0bis »
 * les renverrait en 301 vers `/fr/refonte/...` (HTML, type MIME refusé : page sans CSS). Littéral lu comme dans
 * `proxy-exclut-carte-courte.spec.ts`.
 */
const RACINE = resolve(__dirname, "../../..");

function matcher(): RegExp {
  const source = readFileSync(join(RACINE, "src/proxy.ts"), "utf8");
  const bloc = /matcher:\s*\[([\s\S]*?)\]\s*,?\s*\}/.exec(source);
  const litteral = /("\/\(\(\?!(?:[^"\\]|\\.)*")/.exec(bloc?.[1] ?? "");
  expect(litteral, "le littéral du matcher est introuvable").not.toBeNull();
  return new RegExp(`^${JSON.parse(litteral?.[1] ?? '""') as string}$`);
}

describe("le matcher du proxy et /refonte/", () => {
  it("TÉMOIN — une page localisée passe par le proxy (sinon le test est creux)", () => {
    expect(matcher().test("/fr/tarifs")).toBe(true);
  });
  it.each(["/refonte/socle-2027.css", "/refonte/nav-2027.css", "/refonte/pages/tarifs.css"])(
    "%s ne passe PAS par le proxy",
    (chemin) => {
      expect(matcher().test(chemin)).toBe(false);
    },
  );
  it.each(["/refonte-x", "/fr/refonte/x.css", "/fr/tarifs"])(
    "%s est TOUJOURS vu par le proxy",
    (c) => {
      expect(matcher().test(c)).toBe(true);
    },
  );
});
