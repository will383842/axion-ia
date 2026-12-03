/**
 * Job `warm` de `deploy-coolify.yml` — le préchauffage des épingles sur pages (lot S-5,
 * plan § 2.5). Les pages sont construites avec la base bouchon : sans cet appel, les images
 * épinglées manqueraient jusqu'à une heure après chaque mise en ligne.
 *
 * Ancré sur la SYNTAXE des étapes, pas sur une chaîne nue qu'un commentaire pourrait porter.
 */
import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const WORKFLOW = readFileSync(
  path.join(process.cwd(), ".github", "workflows", "deploy-coolify.yml"),
  "utf8",
);
const JOB_WARM = WORKFLOW.slice(WORKFLOW.indexOf("\n  warm:"));
const NOM = "- name: Préchauffer les épingles sur pages";

/** Le texte de l'étape, du `- name:` jusqu'à l'étape suivante (indentation de 6 espaces). */
function etape(): string {
  const debut = JOB_WARM.indexOf(NOM);
  expect(debut, `étape « ${NOM} » absente du job warm`).toBeGreaterThan(-1);
  const reste = JOB_WARM.slice(debut + NOM.length);
  const fin = reste.search(/\n {6}(- name:|# ──)/);
  return reste.slice(0, fin === -1 ? undefined : fin);
}

describe("deploy-coolify.yml — job warm : préchauffage des épingles (S-5)", () => {
  it("appelle POST /api/internal/revalidate/epingles avec le secret de revalidation", () => {
    const e = etape();
    expect(e).toContain("-X POST");
    expect(e).toContain('"X-Revalidate-Secret: ${REVALIDATE_SECRET}"');
    expect(e).toContain("${SITE}/api/internal/revalidate/epingles");
  });

  it("vient juste après l'appel existant, avant la purge ciblée", () => {
    const existant = JOB_WARM.indexOf("Revalidate DB-dependent index pages");
    const nouveau = JOB_WARM.indexOf(NOM);
    const purge = JOB_WARM.indexOf("Purge CF des pages revalidées");
    expect(existant).toBeGreaterThan(-1);
    expect(nouveau).toBeGreaterThan(existant);
    expect(nouveau).toBeLessThan(purge);
  });

  it("ne peut JAMAIS faire échouer la mise en ligne", () => {
    const e = etape();
    expect(e).toMatch(/continue-on-error:\s*true/);
    expect(e).toContain("set -uo pipefail");
    expect(e).not.toMatch(/set -[a-z]*e/);
    // Un délai ou un code non 200 est un avertissement, jamais un `exit` non nul.
    expect(e).toContain('|| echo "000"');
    expect(e).toContain("::warning::");
    expect(e).not.toMatch(/exit [1-9]/);
  });

  it("sans secret : avertissement et sortie 0", () => {
    const e = etape();
    expect(e).toMatch(/-z "\$\{REVALIDATE_SECRET:-\}"/);
    expect(e).toContain("exit 0");
  });

  it("borne l'appel dans le temps", () => {
    expect(etape()).toMatch(/-m \d+/);
  });

  it("ne touche pas aux listes fixes ni à la purge globale", () => {
    expect(etape()).not.toContain("PATHS=");
    expect(etape()).not.toContain("FILES=");
    expect(etape()).not.toContain("purge_everything");
  });
});
