// @vitest-environment node
/**
 * Audit pages 2026-12 (M11) — le ping post-déploiement envoie aussi à l'API Bing directe et
 * rougit le job quand aucune porte n'a pris les URLs (avant : `|| true` et `exit 0`).
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const lire = (f: string) => readFileSync(join(process.cwd(), f), "utf8");

describe("ping IndexNow post-déploiement", () => {
  it("IndexNow part pour toutes les pages ; Bing direct est traité à part, pages modifiées seulement", () => {
    const s = lire("scripts/indexnow-ping.ts");
    expect(s).toContain("signalerAuxMoteurs(");
    expect(s).toMatch(/bing:\s*"jamais"/);
    expect(s).toContain("passageBing(");
    expect(s).not.toMatch(/submitToIndexNow\(/);
  });
  it("sort en code 1 quand aucune porte n'a accepté", () => {
    expect(lire("scripts/indexnow-ping.ts")).toMatch(/process\.exitCode\s*=\s*1/);
  });
  it("termine par une sortie explicite : l'alerte ouvre un client Redis qui garderait le processus vivant", () => {
    const s = lire("scripts/indexnow-ping.ts");
    expect(s).toMatch(/main\(\)\.then\(/);
    expect(s).toMatch(/process\.exit\(process\.exitCode \?\? 0\)/);
    expect(s).not.toMatch(/^\s*void main\(\);/m);
  });
  it("le workflow ne masque plus l'échec par `|| true`", () => {
    const w = lire(".github/workflows/deploy-coolify.yml");
    expect(w).toMatch(/pnpm exec tsx scripts\/indexnow-ping\.ts\s*$/m);
    expect(w).not.toMatch(/indexnow-ping\.ts\s*\|\|\s*true/);
  });
});
