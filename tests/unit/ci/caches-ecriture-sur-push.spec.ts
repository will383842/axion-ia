/**
 * CI-LOT C1 (2026-12-17) — un job qui ne tourne pas sur `push` ne doit jamais ÉCRIRE dans le cache.
 * `actions/cache@v4` restaure ET sauvegarde : depuis une PR, il crée une entrée par clé nouvelle et
 * sature le quota de 10 Go. Dans ces jobs, seul `actions/cache/restore@v4` est permis.
 */

import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { cachesEnEcriture, jobsDe, tourneSurPush } from "./_workflow-jobs";

const yaml = readFileSync(path.join(process.cwd(), ".github", "workflows", "ci.yml"), "utf8");
const jobs = jobsDe(yaml);

describe("caches : aucune écriture hors push", () => {
  it("le découpage voit les jobs attendus", () => {
    expect(jobs.has("gate-a")).toBe(true);
    expect(jobs.has("gate-b")).toBe(true);
  });

  it("gate-b ne tourne pas sur push, donc ne peut pas écrire de cache", () => {
    expect(tourneSurPush(jobs.get("gate-b")!)).toBe(false);
  });

  it("aucun `actions/cache@v4` (écriture) dans un job qui ne tourne pas sur push", () => {
    const fautifs: string[] = [];
    for (const [nom, corps] of jobs) {
      if (!tourneSurPush(corps) && cachesEnEcriture(corps).length > 0) fautifs.push(nom);
    }
    expect(fautifs, "utiliser actions/cache/restore@v4 dans ces jobs").toEqual([]);
  });

  it("le cache Playwright de gate-b est en restauration seule", () => {
    const b = jobs.get("gate-b")!;
    expect(b).toMatch(/uses: actions\/cache\/restore@v4\s+with:\s+path: ~\/\.cache\/ms-playwright/);
  });

  it("à l'épreuve : remettre actions/cache@v4 dans gate-b ferait rougir la garde", () => {
    const b = jobs.get("gate-b")!;
    const fautif = b.replace(
      /uses: actions\/cache\/restore@v4(\s+with:\s+path: ~\/\.cache\/ms-playwright)/,
      "uses: actions/cache@v4$1",
    );
    expect(fautif).not.toBe(b);
    expect(cachesEnEcriture(fautif).length).toBeGreaterThan(0);
    expect(!tourneSurPush(fautif) && cachesEnEcriture(fautif).length > 0).toBe(true);
  });
  it("le cache Playwright est écrit par un seul job, hors pull_request, et seulement si la clé manque", () => {
    const c = jobs.get("cache-playwright")!;
    expect(c, "job cache-playwright absent").toBeDefined();
    expect(c).toMatch(/if: github\.event_name == 'push' \|\| github\.event_name == 'schedule'/);
    expect(c).not.toMatch(/pull_request/);
    expect(c).toMatch(/uses: actions\/cache\/save@v4/);
    expect(c).toMatch(
      /if: steps\.pw-cache\.outputs\.cache-hit != 'true'\s+uses: actions\/cache\/save@v4/,
    );
    const cle =
      /key: (playwright-\$\{\{ runner\.os \}\}-\$\{\{ steps\.pw-version\.outputs\.version \}\})/;
    expect(c.match(cle)?.[1]).toBe(jobs.get("gate-b")!.match(cle)?.[1]);
  });

  it("le passage quotidien joue le build et les tranches de Gate B, mais pas les verdicts exigés", () => {
    expect(jobs.get("gate-b-build")!).toMatch(/github\.event_name == 'schedule'/);
    expect(jobs.get("gate-b")!).toMatch(/github\.event_name == 'schedule'/);
    expect(jobs.get("gate-b-verdict")!).not.toMatch(/schedule/);
  });
});
