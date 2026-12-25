import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const yml = fs.readFileSync(
  path.join(process.cwd(), ".github/workflows/retrait-mentions-financement.yml"),
  "utf8",
);
const etape = (nom: string, suivante: string) => {
  const debut = yml.indexOf(`- name: ${nom}`);
  expect(debut).toBeGreaterThan(-1);
  return yml.slice(debut, yml.indexOf(`- name: ${suivante}`, debut));
};

describe("workflow retrait-mentions-financement : annuler un seul passage", () => {
  it("propose le mode restore-dernier", () => {
    expect(yml).toMatch(/options: \[.*"restore-dernier"\]/);
  });
  it("exige l'empreinte du passage, et la transmet au script", () => {
    const entrees = etape("Valider les entrées", "Setup SSH");
    expect(entrees).toContain('[ "$MODE" = "restore-dernier" ]; } && [[ ! "$PLAN_SHA"');
    expect(etape("Exécuter", '"Vérifier après apply')).toContain(
      '[ "$MODE" = "restore-dernier" ]; then FLAGS="$FLAGS --plan-sha=$PLAN_SHA"',
    );
  });
  it("refuse toute écriture en production sans liste de contenus", () => {
    expect(etape("Valider les entrées", "Setup SSH")).toContain(
      'if [ "$MODE" != "dry-run" ] && [ -z "$ONLY" ]; then',
    );
  });
  it("purge le cache et prévient les moteurs après l'annulation", () => {
    expect(yml.split("inputs.mode == 'restore-dernier') && !cancelled()").length - 1).toBe(2);
  });
  it("récupère les URL à purger même si le script échoue, puis fait échouer l'étape", () => {
    const executer = etape("Exécuter", '"Vérifier après apply');
    const garde = executer.indexOf("| tee run.log || code=$?");
    const urls = executer.indexOf("> out/urls.txt");
    const echec = executer.indexOf('exit "$code"');
    expect(garde).toBeGreaterThan(-1);
    expect(urls).toBeGreaterThan(garde);
    expect(echec).toBeGreaterThan(urls);
  });
});
