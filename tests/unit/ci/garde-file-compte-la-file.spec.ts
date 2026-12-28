/**
 * CI-LOT1 (2026-12-20) — le garde de file ne compte que les jobs EN FILE D'ATTENTE.
 * Un job `in_progress` occupe une machine : il ne fait pas la queue. Seuil : 8 jobs `queued`.
 * Ne touche ni à la concurrence ni au retour en brouillon (`--undo`).
 */
import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const yaml = readFileSync(
  path.join(process.cwd(), ".github", "workflows", "garde-file-pret.yml"),
  "utf8",
);

describe("garde-file-pret.yml — file d'attente seulement", () => {
  it("compte les jobs `queued`, pas « non terminés »", () => {
    expect(yaml).toContain('select(.status == "queued")');
    expect(yaml).not.toContain('select(.status != "completed")] | length');
  });

  it("seuil de 8 et message « jobs en file d'attente GitHub »", () => {
    expect(yaml).toMatch(/^ {10}SEUIL: ["']8["']\s*$/m);
    expect(yaml).toContain("jobs en file d'attente GitHub (seuil $SEUIL)");
  });

  it("plafond de 8 CI lourdes, et une reprise par place libre", () => {
    expect(yaml.match(/^ {10}MAX_CI_LOURDES: ["']8["']\s*$/gm)).toHaveLength(2);
    expect(yaml).toContain("places=$((MAX_CI_LOURDES - lourdes))");
    expect(yaml).toContain('[ "$relances" -lt "$places" ] || break');
  });

  it("garde la concurrence et le retour en brouillon", () => {
    expect(yaml).toContain("cancel-in-progress: false");
    expect(yaml).toContain('gh pr ready "$PR" --undo');
  });
});
