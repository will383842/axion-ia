import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const source = readFileSync(join(process.cwd(), "tests/e2e/equipe-examen.spec.ts"), "utf8");

describe("equipe-examen.spec.ts : garde de base et état initial hors mémoire", () => {
  it("refuse une base non locale AVANT toute écriture, sans jamais échouer au chargement du module", () => {
    // Un échec au chargement ferait tomber toute la suite Playwright (Gate B) : la garde vit dans `beforeAll`.
    expect(source).not.toMatch(/pages-collaborateurs\/outils/);
    expect(source).not.toMatch(/^verifierBaseLocale\(\);/m);
    const garde = source.indexOf("    verifierBaseLocale();");
    const restitution = source.indexOf("await restaurerEtatInterrompu();");
    expect(garde).toBeGreaterThan(-1);
    expect(restitution).toBeGreaterThan(garde);
  });

  it("persiste l'état initial dans un fichier et le restitue au démarrage suivant", () => {
    expect(source).toContain(".reviews-media");
    expect(source).toMatch(/writeFile\(FICHIER_ETAT_INITIAL/);
    const restitution = source.indexOf("await restaurerEtatInterrompu();");
    const nettoyage = source.indexOf("await nettoyer();", restitution);
    expect(restitution).toBeGreaterThan(-1);
    expect(nettoyage).toBeGreaterThan(restitution);
  });

  it("restitue aussi sur SIGINT et SIGTERM", () => {
    expect(source).toMatch(/process\.on\("SIGINT"/);
    expect(source).toMatch(/process\.on\("SIGTERM"/);
  });
});
