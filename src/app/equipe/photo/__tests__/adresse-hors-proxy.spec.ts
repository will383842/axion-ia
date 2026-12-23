/**
 * L'ADRESSE DE LA PHOTO D'UN COLLABORATEUR RESTE HORS DU PROXY (C1b).
 *
 * `/equipe/photo/<nom>.webp|avif` est servie par une route racine : si le proxy la captait, la règle
 * « chemin non localisé » la redirigerait vers `/fr/equipe/photo/…` qui n'existe pas. Le test extrait le
 * motif réel du `matcher` et le fait tourner (même méthode que le lien du questionnaire).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

function matcherRegex(): RegExp {
  const source = readFileSync(join(process.cwd(), "src/proxy.ts"), "utf8");
  const ligne = source.split("\n").find((l) => l.trim().startsWith('"/((?!'));
  if (!ligne) throw new Error("Motif du matcher introuvable dans src/proxy.ts");
  const pattern = ligne.trim().replace(/^"/, "").replace(/",?$/, "").replace(/\\\\/g, "\\");
  return new RegExp(`^${pattern}$`);
}

describe("l'adresse de la photo reste hors du proxy", () => {
  const matcher = matcherRegex();
  it("le matcher ne capte pas l'adresse WebP ni AVIF", () => {
    expect(
      matcher.test("/equipe/photo/camille-lyon-collaboratrice-axion-ia-1a2b3c4d-l2-1024.webp"),
    ).toBe(false);
    expect(
      matcher.test("/equipe/photo/camille-lyon-collaboratrice-axion-ia-1a2b3c4d-l2-640.avif"),
    ).toBe(false);
  });
  it("il capte toujours la version localisée", () => {
    expect(matcher.test("/fr/equipe/photo/x.webp")).toBe(true);
  });
  it("et la page de la fiche", () => {
    expect(matcher.test("/equipe/camille-lyon")).toBe(true);
  });
});
