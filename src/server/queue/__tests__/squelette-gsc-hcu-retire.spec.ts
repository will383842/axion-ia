/**
 * C9b (L2, partiel) : le squelette `gsc-hcu-monitor` est retiré (aucun producteur, aucune répétition
 * Redis, résultat lu par personne), et aucun `start*Worker` n'est oublié au démarrage.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = join(__dirname, "..");

describe("squelette gsc-hcu-monitor retiré", () => {
  it("plus de fichier, plus de démarrage, plus de file", () => {
    expect(existsSync(join(RACINE, "workers", "gsc-hcu-monitor-worker.ts"))).toBe(false);
    for (const f of ["worker.ts", "queues.ts", "lib/sentry-worker.ts"]) {
      expect(readFileSync(join(RACINE, f), "utf8")).not.toMatch(/gsc-hcu|GscHcu|GSC_HCU/);
    }
  });
});

describe("inventaire : tout start*Worker exporté par workers/*.ts est démarré", () => {
  it("aucun squelette oublié", () => {
    const dir = join(RACINE, "workers");
    const worker = readFileSync(join(RACINE, "worker.ts"), "utf8");
    const oublies: string[] = [];
    for (const f of readdirSync(dir).filter((x) => x.endsWith(".ts"))) {
      const src = readFileSync(join(dir, f), "utf8");
      for (const m of src.matchAll(/export (?:async )?function (start\w+Worker)\b/g)) {
        const nom = m[1]!;
        if (!new RegExp(`\\b${nom}\\(`).test(worker)) oublies.push(`${f}:${nom}`);
      }
    }
    expect(oublies).toEqual([]);
  });
});
