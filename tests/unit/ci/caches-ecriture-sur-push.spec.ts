/**
 * CI-LOT C1 (2026-12-17) — un job qui ne tourne pas sur `push` ne doit jamais ÉCRIRE dans le cache.
 * `actions/cache@v4` restaure ET sauvegarde : depuis une PR, il crée une entrée par clé nouvelle et
 * sature le quota de 10 Go. Dans ces jobs, seul `actions/cache/restore@v4` est permis.
 */

import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

/** Découpe un workflow en jobs (clé à 2 espaces sous `jobs:`). */
export function jobsDe(yaml: string): Map<string, string> {
  const debut = yaml.search(/^jobs:\s*$/m);
  const corps = yaml.slice(debut).split("\n").slice(1).join("\n");
  const parts = corps.split(/^ {2}([A-Za-z0-9_-]+):\s*$/m);
  const jobs = new Map<string, string>();
  for (let i = 1; i < parts.length; i += 2) jobs.set(parts[i]!, parts[i + 1] ?? "");
  return jobs;
}

/** Vrai si la condition `if:` du job le fait tourner sur un push. */
export function tourneSurPush(job: string): boolean {
  const m = job.match(/^ {4}if:\s*([\s\S]*?)(?=^ {4}[a-z-]+:)/m);
  if (!m) return true; // pas de condition : tourne partout, push compris
  const cond = m[1]!;
  if (/github\.event_name\s*==\s*'push'/.test(cond)) return true;
  if (/github\.event_name\s*!=\s*'push'/.test(cond)) return false;
  // Condition positive sans `push` : une liste d'événements explicites (pull_request, merge_group…).
  return !/github\.event_name\s*==/.test(cond);
}

/**
 * Les étapes `uses: actions/cache@v4` (écriture) d'un job SANS garde d'étape `if: … == 'push'`.
 * Une étape gardée sur push (ex. « Cache pnpm (écriture sur push main) ») n'écrit que sur main.
 */
export function cachesEnEcriture(job: string): string[] {
  return job
    .split(/^ {6}- /m)
    .filter((etape) => /uses:\s*actions\/cache@v4\b/.test(etape))
    .filter((etape) => !/^ {8}if:[^\n]*github\.event_name\s*==\s*'push'/m.test(etape))
    .map((etape) => etape.split("\n")[0]!);
}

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
});
