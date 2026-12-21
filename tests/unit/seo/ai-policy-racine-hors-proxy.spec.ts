import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { GET } from "@/app/ai-policy.json/route";

/**
 * `/ai-policy.json` est un fichier RACINE (alias de `/.well-known/ai-policy.json`) :
 * le proxy ne doit ni le rediriger vers `/fr/...` ni le réécrire. Le littéral du
 * matcher est lu et dé-échappé comme dans `tests/unit/ci/proxy-exclut-medias.spec.ts`.
 */
const RACINE = resolve(__dirname, "../../..");

function matcher(): RegExp {
  const source = readFileSync(join(RACINE, "src/proxy.ts"), "utf8");
  const bloc = /matcher:\s*\[([\s\S]*?)\]\s*,?\s*\}/.exec(source);
  const litteral = /("\/\(\(\?!(?:[^"\\]|\\.)*")/.exec(bloc?.[1] ?? "");
  expect(litteral, "le littéral du matcher est introuvable").not.toBeNull();
  return new RegExp(`^${JSON.parse(litteral?.[1] ?? '""') as string}$`);
}

describe("/ai-policy.json à la racine", () => {
  it("n'est pas intercepté par le proxy, comme robots.txt et ai.txt", () => {
    for (const chemin of ["/ai-policy.json", "/robots.txt", "/ai.txt"]) {
      expect(matcher().test(chemin), chemin).toBe(false);
    }
  });

  it("TÉMOIN — un chemin localisé passe toujours par le proxy", () => {
    expect(matcher().test("/fr/ai-policy.json")).toBe(true);
    expect(matcher().test("/fr/a-propos")).toBe(true);
  });

  it("la route répond 200 en application/json", async () => {
    const res = GET();
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toMatch(/^application\/json/);
    expect(JSON.parse(await res.text()).publisher).toBe("Axion-IA.com");
  });
});
