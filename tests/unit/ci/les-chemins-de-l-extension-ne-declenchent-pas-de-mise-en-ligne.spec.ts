/**
 * ⛔ LES CHEMINS DE L'EXTENSION NE DÉCLENCHENT PAS DE MISE EN LIGNE (PR 5).
 *
 * L'extension Meet est chargée à la main sur le poste de Will ; une retouche
 * de `extensions/**` ne doit pas coûter un déploiement (≈ 80 min, file
 * partagée). Le workflow `deploy-coolify.yml` doit donc :
 *   · porter `extensions/**` dans `paths-ignore` ;
 *   · garder sa concurrence SCINDÉE intacte (build annulable, deploy
 *     sérialisé et jamais annulé : correctif P0-01) ;
 * et l'image Docker n'embarque pas le dossier (`.dockerignore`).
 *
 * Mutation qui rougit : retirer la ligne `- "extensions/**"` → 1er cas.
 * Contre-témoin : `src/**` n'est PAS ignoré (le site se déploie toujours).
 * Angle mort avoué : GitHub applique `paths-ignore` ; qu'une PR ne touchant
 * QUE `extensions/**` ne déclenche rien sera CONSTATÉ à la première retouche.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const RACINE = process.cwd();
const WORKFLOW = readFileSync(join(RACINE, ".github", "workflows", "deploy-coolify.yml"), "utf8");

const GROUPE_BUILD =
  "build-${{ github.workflow }}-${{ github.ref }}${{ (github.event_name == 'workflow_dispatch' && inputs.relance != true) && '-manuel' || '' }}";

// 2026-12-13 : la mise en ligne repart sur `push` (main), avec un filet `schedule` et le
// lancement manuel — cf. `deploiement-a-heures-fixes.spec.ts`. Les fusions sont groupées par
// `precheck` (un seul déploiement à la fois), donc une retouche de `extensions/**` ne coûte pas
// un déploiement à elle seule : il n'y a toujours pas de `paths-ignore` à tenir (et il ne doit
// pas y en avoir : un code ignoré ne partirait pas en ligne).
function bloqueOn(): string {
  return /\non:\s*\n((?:[ \t]+[^\n]*\n|\s*\n)+)/.exec(WORKFLOW)?.[1] ?? "";
}

describe("⛔ les chemins de l'extension ne déclenchent pas de mise en ligne", () => {
  it("push sur main sans filtre de chemins (les fusions sont groupées par precheck)", () => {
    expect(bloqueOn()).toMatch(/^\s{2}push:/m);
    expect(bloqueOn()).not.toMatch(/paths(-ignore)?:/);
  });

  it("contre-témoin : le site se déploie toujours (filet planifié et lancement manuel)", () => {
    expect(bloqueOn()).toMatch(/^\s{2}schedule:/m);
    expect(bloqueOn()).toMatch(/^\s{2}workflow_dispatch:/m);
  });

  it("la concurrence scindée du déploiement est inchangée", () => {
    // Build : un seul à la fois par groupe, JAMAIS tué en cours (2026-12-22 : un push ne saute
    // plus dans `precheck`, c'est donc le groupe qui protège le build en vol).
    // Deploy : sérialisé, jamais annulé (correctif P0-01). Inchangé.
    const blocs = [
      ...WORKFLOW.matchAll(
        /\n\s+concurrency:\s*\n\s+group:\s*([^\n]+)\n\s+cancel-in-progress:\s*(\w+)/g,
      ),
    ].map((m) => [m[1]?.trim(), m[2]]);
    expect(blocs).toContainEqual([GROUPE_BUILD, "false"]);
    expect(blocs.filter(([g, c]) => g?.startsWith("build-") && c === "true")).toEqual([]);
    expect(blocs).toContainEqual(["deploy-coolify", "false"]);
    // Aucun groupe `deploy-coolify` annulable nulle part.
    expect(blocs.filter(([g, c]) => g === "deploy-coolify" && c === "true")).toEqual([]);
  });

  it("un lancement manuel a son groupe de build : une fusion ne l'évince pas", () => {
    // GitHub ne garde qu'UN job en attente par groupe : partagé avec les fusions, le manuel
    // (le seul qui passe prod muette) serait annulé en silence par la fusion suivante.
    const suffixe = /\$\{\{ \(([^}]+)\) && '-manuel' \|\| '' \}\}$/.exec(GROUPE_BUILD)?.[1] ?? "";
    expect(suffixe).not.toBe("");
    const manuel = new Function("github", "inputs", `return ${suffixe};`) as (
      g: { event_name: string },
      i: { relance?: boolean },
    ) => boolean;
    expect(manuel({ event_name: "workflow_dispatch" }, { relance: false })).toBe(true);
    // La relance automatique reste dans la file des fusions.
    expect(manuel({ event_name: "workflow_dispatch" }, { relance: true })).toBe(false);
    expect(manuel({ event_name: "push" }, {})).toBe(false);
    expect(manuel({ event_name: "schedule" }, {})).toBe(false);
    expect(WORKFLOW).toContain(`group: ${GROUPE_BUILD}\n`);
  });

  it("l'image Docker n'embarque pas l'extension", () => {
    const ignore = readFileSync(join(RACINE, ".dockerignore"), "utf8");
    const lignes = ignore.split(/\r?\n/);
    expect(lignes).toContain("extensions");
    // Ses tests importent `extensions/…` : présents sans elle dans l'image, ils
    // cassent la vérification de types de `next build` (Gate C, et le déploiement).
    expect(lignes).toContain("tests/unit/extension-enregistreur");
  });
});
