/**
 * `coolify-reglages-generateur.yml` pose une liste FERMÉE de trois réglages non secrets sur le site
 * ET le worker : simulation par défaut, aucun redémarrage forcé, aucune autre variable lue ou affichée.
 *
 * Mutation qui rougit : retirer le test `OUI`, ajouter un POST /deploy, élargir la liste de clés.
 */
import { describe, expect, it } from "vitest";

import { codeYaml } from "./lire-un-workflow";

const code = codeYaml(".github/workflows/coolify-reglages-generateur.yml");

describe("coolify-reglages-generateur.yml", () => {
  it("ne se lance qu'à la main", () => {
    expect(code).toMatch(/on:\s*\n\s+workflow_dispatch:/);
    expect(code).not.toMatch(/\n\s+(push|pull_request|schedule):/);
  });

  it("n'écrit que si confirmer vaut exactement OUI", () => {
    expect(code).toMatch(/\[ "\$CONFIRMER" = "OUI" \]/);
    expect(code).toMatch(/default: "NON"/);
  });

  it("pose exactement les trois clés, sur le site et le worker", () => {
    expect(code).toMatch(
      /CLES=\(CONTENT_QUALITY_GATE_ENABLED CONTENT_PORTE_QUALITE MAX_PUBLISH_PER_DAY\)/,
    );
    expect(code).toMatch(/\[CONTENT_QUALITY_GATE_ENABLED\]="true"/);
    expect(code).toMatch(/\[CONTENT_PORTE_QUALITE\]="true"/);
    expect(code).toMatch(/COOLIFY_APP_UUID/);
    expect(code).toMatch(/COOLIFY_WORKER_APP_UUID/);
  });

  it("borne le plafond à 1–200", () => {
    expect(code).toContain("^([1-9][0-9]?|1[0-9]{2}|200)$");
  });

  it("ne redéploie ni ne redémarre rien", () => {
    expect(code).not.toMatch(/\/api\/v1\/deploy/);
    expect(code).not.toMatch(/\/restart/);
    expect(code).not.toMatch(/force=true/);
  });

  it("masque les identifiants et n'imprime aucun corps brut", () => {
    expect(code).toMatch(/::add-mask::\$\{COOLIFY_APP_UUID\}/);
    expect(code).toMatch(/::add-mask::\$\{COOLIFY_WORKER_APP_UUID\}/);
    expect(code).toMatch(/::add-mask::\$\{COOLIFY_URL\}/);
    expect(code).not.toMatch(/head\s+-c/);
    expect(code).not.toMatch(/-o \/tmp\/resp/);
  });
});
