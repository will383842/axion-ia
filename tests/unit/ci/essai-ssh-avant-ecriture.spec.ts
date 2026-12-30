import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Surveillance : un accès SSH refusé doit arrêter la rotation avant d'avoir rien changé.

const texte = readFileSync(
  join(process.cwd(), ".github", "workflows", "rotation-redis.yml"),
  "utf8",
);

describe("rotation Redis : l'accès au serveur est vérifié avant toute écriture", () => {
  const essai = texte.indexOf("'echo SSH_OK'");

  it("contient un essai de connexion", () => {
    expect(essai).toBeGreaterThan(-1);
  });

  it.each([
    "- name: Fabriquer le nouveau mot de passe",
    "- name: Écrire le mot de passe dans la VARIABLE",
    '-d "$payload"',
    "/restart",
    "/api/v1/deploy",
  ])("l'essai précède « %s »", (repere) => {
    const position = texte.indexOf(repere, texte.indexOf("steps:"));
    expect(position).toBeGreaterThan(-1);
    expect(essai).toBeLessThan(position);
  });
});
