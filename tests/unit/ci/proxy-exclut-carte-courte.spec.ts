import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * `/c/<code>` (lien stable du QR des cartes de visite) ne doit JAMAIS traverser le proxy : sinon la règle « 0bis »
 * le renverrait en 301 vers `/fr/c/...` (404, et un 301 fige la cible). À l'inverse, tout chemin qui commence
 * seulement par « c » (`/contact`, `/carrieres`, `/cgv`) reste filtré. Littéral lu comme dans
 * `proxy-exclut-medias.spec.ts`.
 */
const RACINE = resolve(__dirname, "../../..");

function matcher(): RegExp {
  const source = readFileSync(join(RACINE, "src/proxy.ts"), "utf8");
  const bloc = /matcher:\s*\[([\s\S]*?)\]\s*,?\s*\}/.exec(source);
  const litteral = /("\/\(\(\?!(?:[^"\\]|\\.)*")/.exec(bloc?.[1] ?? "");
  expect(litteral, "le littéral du matcher est introuvable").not.toBeNull();
  return new RegExp(`^${JSON.parse(litteral?.[1] ?? '""') as string}$`);
}

describe("le matcher du proxy et /c/", () => {
  it("TÉMOIN — une page localisée passe par le proxy (sinon le test est creux)", () => {
    expect(matcher().test("/fr/a-propos")).toBe(true);
  });
  it.each(["/c", "/c/abc", "/c/abcdefghjk", "/c/a/b"])("%s ne passe PAS par le proxy", (chemin) => {
    expect(matcher().test(chemin)).toBe(false);
  });
  it.each([
    "/fr/a-propos",
    "/fr/contact",
    "/fr/admin-dev-x7k2n9/x",
    "/contact",
    "/carrieres",
    "/cgv",
    "/fr/c/x",
  ])("%s est TOUJOURS vu par le proxy", (chemin) => {
    expect(matcher().test(chemin)).toBe(true);
  });
});
