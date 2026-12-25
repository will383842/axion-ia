/**
 * Défaut 537 : l'écoute de SIGTERM et SIGINT est posée APRÈS le lancement des workers et AVANT la pose
 * des tâches planifiées. Un arrêt reçu pendant le démarrage tuait sinon le processus net, tâches en vol.
 *
 * `worker.ts` démarre tout à l'import (Redis, files, base) : l'ordre se lit donc dans son arbre
 * syntaxique, où un commentaire ou une chaîne ne compte pas. Le vrai processus a été joué par la 545.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const source = ts.createSourceFile(
  "worker.ts",
  readFileSync(join(process.cwd(), "src/server/queue/worker.ts"), "utf8"),
  ts.ScriptTarget.Latest,
  true,
);

/** Positions des appels dont le texte commence ainsi, dans l'ordre du fichier. */
function appels(debut: string): number[] {
  const vus: number[] = [];
  const visiter = (n: ts.Node): void => {
    if (ts.isCallExpression(n) && n.getText(source).startsWith(debut)) vus.push(n.getStart(source));
    ts.forEachChild(n, visiter);
  };
  visiter(source);
  return vus;
}

describe("démarrage du worker", () => {
  const crons = appels("bootRepeatableJobs(");
  const observes = appels("trace.observerWorkers(");

  it("un seul lancement des tâches planifiées, attendu après celui des workers", () => {
    expect(crons).toHaveLength(1);
    expect(observes).toHaveLength(1);
    expect(observes[0]!).toBeLessThan(crons[0]!);
  });

  it.each(["SIGTERM", "SIGINT"])("%s est écouté avant la pose des tâches planifiées", (signal) => {
    const ecoutes = appels(`process.on("${signal}"`);
    expect(ecoutes).toHaveLength(1);
    expect(ecoutes[0]!).toBeGreaterThan(observes[0]!);
    expect(ecoutes[0]!).toBeLessThan(crons[0]!);
  });
});
