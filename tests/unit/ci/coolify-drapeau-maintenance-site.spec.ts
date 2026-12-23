// MAINTENANCE_SITE (R16) : posable par `coolify-drapeau.yml` sur « site » seulement (le worker ne la lit
// pas), en true | false ; lisible par `coolify-lire-drapeaux.yml`.
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

const poser = readFileSync(".github/workflows/coolify-drapeau.yml", "utf8");
const lire = readFileSync(".github/workflows/coolify-lire-drapeaux.yml", "utf8");

function valider(valeur: string, cible: string): number | null {
  const script = poser
    .split("      - name: Valider la valeur\n")[1]!
    .split("        run: |\n")[1]!
    .split("\n\n      - name:")[0]!
    .replace(/^ {10}/gm, "");
  const dossier = mkdtempSync(path.join(tmpdir(), "drapeau-"));
  const evenement = path.join(dossier, "evenement.json");
  writeFileSync(evenement, JSON.stringify({ inputs: { valeur } }));
  const r = spawnSync("bash", ["-c", script], {
    encoding: "utf8",
    env: {
      NODE_ENV: "test",
      PATH: process.env["PATH"],
      GITHUB_EVENT_PATH: evenement,
      CLE: "MAINTENANCE_SITE",
      CIBLE: cible,
      CONFIRMER_EXTINCTION: "false",
    },
  });
  rmSync(dossier, { recursive: true, force: true });
  return r.status;
}

describe("MAINTENANCE_SITE dans les workflows Coolify", () => {
  it("est dans les deux listes fermées", () => {
    expect(poser).toMatch(/^\s+- "MAINTENANCE_SITE"$/m);
    expect(JSON.parse(/cles='(\[[^\n]*\])'/.exec(lire)![1]!)).toContain("MAINTENANCE_SITE");
  });

  it("s'allume et s'éteint sur « site » ; tout le reste est refusé", () => {
    expect(valider("true", "site")).toBe(0);
    expect(valider("false", "site")).toBe(0);
    expect(valider("true", "les-deux")).toBe(1);
    expect(valider("true", "worker")).toBe(1);
    expect(valider("1", "site")).toBe(1);
  });
});
