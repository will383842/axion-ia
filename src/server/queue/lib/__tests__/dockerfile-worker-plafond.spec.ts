/**
 * Garde — la CMD et le healthcheck de `Dockerfile.worker`.
 *
 * Le conteneur worker (limite 1 Go à l'époque du défaut, 2 Go depuis le 19/12/2026) redémarrait toutes les 2 à 3 minutes. Deux défauts textuels :
 * - aucun plafond de tas explicite, et deux processus (parent `tsx` + enfant) ;
 * - un healthcheck toujours vert : son motif se retrouvait aussi dans la ligne de commande de tini.
 * Seule la source du Dockerfile est vérifiable ici (comme `polices-worker.spec.ts`).
 */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

const source = fs.readFileSync(path.join(process.cwd(), "Dockerfile.worker"), "utf8");
const lignes = source.split("\n");

function cmdFinale(): string[] {
  const l = lignes.filter((x) => x.startsWith("CMD "));
  expect(l).toHaveLength(1);
  return JSON.parse(l[0]!.slice(4)) as string[];
}

function motifHealthcheck(): string {
  const m = source.match(/HEALTHCHECK[^\n]*\\\n\s*CMD pgrep -f "([^"]+)"/);
  expect(m, 'HEALTHCHECK … CMD pgrep -f "…"').not.toBeNull();
  return m![1]!;
}

describe("Dockerfile.worker — plafond mémoire et processus unique", () => {
  it("la CMD lance un seul node avec plafond de tas, tsx en import, et le point d'entrée", () => {
    const cmd = cmdFinale();
    expect(cmd[0]).toBe("node");
    expect(cmd).toContain("--max-old-space-size=1280");
    expect(cmd.join(" ")).toContain("--import tsx");
    expect(cmd[cmd.length - 1]).toBe("src/server/queue/worker.ts");
    expect(fs.existsSync(path.join(process.cwd(), "src/server/queue/worker.ts"))).toBe(true);
    // Pas de parent tsx.
    expect(cmd.join(" ")).not.toContain("bin/tsx");
  });

  it("le plafond est une option de la CMD, pas un ENV NODE_OPTIONS (écrasé par l'hébergeur)", () => {
    expect(source).not.toMatch(/^ENV\s+NODE_OPTIONS/m);
  });
});

describe("Dockerfile.worker — healthcheck", () => {
  const re = () => new RegExp(motifHealthcheck());

  it("garde interval, timeout, start-period et retries", () => {
    expect(source).toMatch(
      /HEALTHCHECK --interval=30s --timeout=10s --start-period=60s --retries=3/,
    );
  });

  it("le motif correspond au processus node du worker", () => {
    const ligne = cmdFinale().join(" ");
    expect(re().test(ligne)).toBe(true);
  });

  it("le motif ne correspond NI à la ligne de tini NI à la forme shell", () => {
    const cmd = cmdFinale().join(" ");
    expect(re().test(`/sbin/tini -- ${cmd}`)).toBe(false);
    expect(re().test(`/bin/sh -c ${cmd}`)).toBe(false);
    expect(re().test("/sbin/tini -- node_modules/.bin/tsx src/server/queue/worker.ts")).toBe(false);
  });
});
