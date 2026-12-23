/**
 * La comparaison « ombre » n'est complète qu'avec un rapport par morceau de couverture : le nombre
 * vient de `couverture-morceaux.mjs`, jamais d'un chiffre recopié (il est resté à 4 après le passage à 5).
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { TOTAL } from "../../../scripts/ci/couverture-morceaux.mjs";

const script = path.resolve("scripts/ci/tests-cibles-ombre.mjs");
// Rapport blob minimal au format `flatted` : aucun fichier, aucune erreur.
const BLOB_VIDE = JSON.stringify([["0", "1", "2"], [], []]);

function comparer(nombre: number): { etat: string; raisons: string[] } {
  const dossier = mkdtempSync(path.join(tmpdir(), "ombre-"));
  try {
    mkdirSync(path.join(dossier, "ombre"));
    mkdirSync(path.join(dossier, "blobs"));
    writeFileSync(
      path.join(dossier, "ombre", "liste.json"),
      JSON.stringify({ decision: "ciblés", liste: [] }),
    );
    for (let i = 1; i <= nombre; i++) {
      writeFileSync(path.join(dossier, "blobs", `${i}.json`), BLOB_VIDE);
    }
    const env = { ...process.env, GITHUB_STEP_SUMMARY: "" };
    execFileSync("node", [script, "comparer", "blobs"], { cwd: dossier, env, stdio: "pipe" });
    return JSON.parse(readFileSync(path.join(dossier, "ombre", "comparaison.json"), "utf8"));
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

describe("tests ciblés (ombre) — comparer", () => {
  it("est complète avec un rapport par morceau", () => {
    expect(comparer(TOTAL)).toMatchObject({ etat: "complet", raisons: [] });
  });

  it("est incomplète quand il manque un rapport", () => {
    expect(comparer(TOTAL - 1)).toMatchObject({
      etat: "incomplet",
      raisons: [`${TOTAL - 1} rapport(s) sur ${TOTAL}`],
    });
  });
});
