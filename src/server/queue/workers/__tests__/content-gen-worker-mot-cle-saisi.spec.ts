import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Câblage de l'arrêt « mot-clé saisi déjà visé » dans le worker (le worker entier n'est pas
 * montable en test : on verrouille le texte). Rougit si l'arrêt ou l'un de ses garde-fous disparaît.
 */
const source = readFileSync(join(__dirname, "../content-gen-worker.ts"), "utf8");
const bloc = source.slice(source.indexOf("motCleSaisiDejaVise({") - 400);

describe("content-gen-worker — mot-clé saisi déjà visé", () => {
  it("appelle le contrôle avec le job courant exclu, avant l'appel IA", () => {
    expect(source).toContain("chargerMotsClesDejaVises(contentGenJobId)");
    expect(source.indexOf("motCleSaisiDejaVise({")).toBeLessThan(source.indexOf("Phase A BUG-5"));
  });
  it("exclut reprises de brouillon et régénérations qualité", () => {
    expect(bloc).toMatch(
      /reprise:\s*contexteRepris !== null \|\| improvementFeedback !== undefined/,
    );
  });
  it("annule sans dépense, avec le message attendu, et lit en tolérant l'échec", () => {
    expect(source).toContain("est déjà visé par un autre contenu — arrêt avant génération");
    expect(bloc).toMatch(/status: "cancelled"/);
    expect(bloc).toMatch(/catch \{\s*motCleVise = null;/);
  });
});
