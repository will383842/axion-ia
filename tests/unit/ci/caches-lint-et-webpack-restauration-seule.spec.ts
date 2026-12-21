/**
 * CI-LOT C2 (2026-12-17) — les caches ESLint, Prettier et webpack sont en RESTAURATION SEULE
 * dans tout job de PR ; seule la sauvegarde `actions/cache/save@v4`, gardée sur push (main) ou
 * schedule, peut les écrire. Une PR qui écrit sature le quota de 10 Go.
 *
 * Cache webpack : `next.config.ts` coupe `config.cache` en build de prod (OOM juin 2026), donc
 * `.next/cache/webpack` n'existe pas et aucun cache n'est posé aujourd'hui. Si quelqu'un en pose
 * un sans lever cette coupure, il doit respecter la même règle : c'est ce que garde ce test.
 */

import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { jobsDe } from "./_workflow-jobs";

const yaml = readFileSync(path.join(process.cwd(), ".github", "workflows", "ci.yml"), "utf8");
const jobs = jobsDe(yaml);

const CHEMINS = /node_modules\/\.cache\/(eslint|prettier)|\.next\/cache\/webpack/;

/** Étapes (`      - …`) d'un job dont le bloc cite un chemin de cache lint/format/webpack. */
export function etapesDeCacheLint(job: string): string[] {
  return job
    .split(/^ {6}- /m)
    .filter((e) => /uses:\s*actions\/cache(\/(restore|save))?@[\w.-]+/.test(e))
    .filter((e) => CHEMINS.test(e));
}

/** Une étape qui écrit : `actions/cache@v4` (restaure ET sauvegarde) ou `cache/save@v4`. */
export function ecritLeCache(etape: string): boolean {
  return /uses:\s*actions\/cache(\/save)?@[\w.-]+/.test(etape);
}

/**
 * La garde d'étape `if:` est exactement `github.event_name == 'push'|'schedule'` suivi seulement
 * de `&& success()` : ni `!=`, ni `||`, ni `pull_request`.
 */
export function gardeePushOuSchedule(etape: string): boolean {
  const m = etape.match(/^ {8}if:\s*([^\n]*)/m);
  if (!m) return false;
  const c = m[1]!.trim().replace(/^\$\{\{\s*|\s*\}\}$/g, "");
  return /^github\.event_name\s*==\s*'(push|schedule)'\s*&&\s*success\(\)$/.test(c);
}

describe("caches lint / format / webpack : restauration seule sur PR", () => {
  it("Gate A pose bien un cache ESLint + Prettier", () => {
    expect(etapesDeCacheLint(jobs.get("gate-a")!).length).toBeGreaterThanOrEqual(2);
  });

  it("toute étape qui ÉCRIT ces caches est gardée sur push ou schedule", () => {
    const fautifs: string[] = [];
    for (const [nom, corps] of jobs) {
      for (const e of etapesDeCacheLint(corps)) {
        if (ecritLeCache(e) && !gardeePushOuSchedule(e))
          fautifs.push(`${nom} : ${e.split("\n")[0]}`);
      }
    }
    expect(fautifs).toEqual([]);
  });

  it("la sauvegarde ne se fait qu'après succès", () => {
    for (const [nom, corps] of jobs) {
      for (const e of etapesDeCacheLint(corps)) {
        if (/uses:\s*actions\/cache\/save@[\w.-]+/.test(e)) {
          expect(e, nom).toMatch(/^ {8}if:[^\n]*success\(\)/m);
        }
      }
    }
  });

  it("la clé des caches lint porte le lockfile", () => {
    for (const e of etapesDeCacheLint(jobs.get("gate-a")!)) {
      expect(e).toContain("pnpm-lock.yaml");
    }
  });

  it("webpack : tant que next.config coupe le cache, aucun cache webpack n'est posé", () => {
    const cfg = readFileSync(path.join(process.cwd(), "next.config.ts"), "utf8");
    const coupe = /config\.cache\s*=\s*false/.test(cfg);
    const poses = [...jobs]
      .flatMap(([, c]) => etapesDeCacheLint(c))
      .filter((e) => /\.next\/cache\/webpack/.test(e));
    if (coupe) expect(poses, "cache webpack sans effet : lever d'abord la coupure").toEqual([]);
  });

  it("à l'épreuve : un cache ESLint écrit depuis une PR ferait rougir la garde", () => {
    const fautif = `uses: actions/cache@v4\n        with:\n          path: node_modules/.cache/eslint\n`;
    expect(ecritLeCache(fautif)).toBe(true);
    expect(gardeePushOuSchedule(fautif)).toBe(false);
  });

  it("à l'épreuve : != , || et pull_request rougissent la garde", () => {
    const avec = (c: string) => `uses: actions/cache/save@v4\n        if: ${c}\n`;
    expect(gardeePushOuSchedule(avec("github.event_name == 'push' && success()"))).toBe(true);
    expect(gardeePushOuSchedule(avec("github.event_name == 'schedule' && success()"))).toBe(true);
    expect(
      gardeePushOuSchedule(avec("github.event_name == 'push' || github.event_name != 'schedule'")),
    ).toBe(false);
    expect(gardeePushOuSchedule(avec("github.event_name != 'push' && success()"))).toBe(false);
    expect(gardeePushOuSchedule(avec("github.event_name == 'push' || success()"))).toBe(false);
    expect(gardeePushOuSchedule(avec("github.event_name == 'pull_request' && success()"))).toBe(
      false,
    );
  });
});
