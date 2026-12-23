/**
 * Les parcours qui ne jouent qu'interrupteur allumé (19, 20, 24, 29) sont joués par le second serveur de
 * Gate B, et un essai sauté y rougit. Sans cette garde, ils redeviennent « sautés » en vert : le 29 ne
 * s'était jamais joué en CI (`APPORTEURS_CONTRAT_2_11` posé nulle part).
 */
import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { codeYaml, corpsDuJob } from "./lire-un-workflow";

const job = corpsDuJob(codeYaml(".github/workflows/ci.yml"), "gate-b")!;
const debut = job.indexOf("- name: Parcours 19");
const etape = job.slice(debut, job.indexOf("\n      - ", debut + 10));
// La ligne entière : rien après la liste des fichiers (ni `|| true`, ni `;`, ni `\`).
const ligne = etape.match(
  /^\s*pnpm test:e2e --project=chromium((?: tests\/e2e\/[\w./-]+\.spec\.ts)+)[ \t]*$/m,
);
const fichiers = ligne?.[1]?.trim().split(" ") ?? [];

describe("Gate B — second serveur : aucun parcours sauté", () => {
  it.each(["19-espace", "20-kit-reseaux", "24-ma-page-web-menu", "29-avenant-2-contrat-2-11"])(
    "joue le parcours %s",
    (nom) => {
      expect(etape).toMatch(
        new RegExp(`pnpm test:e2e .*tests/e2e/apporteurs-ui/${nom}[\\w-]*\\.spec\\.ts`),
      );
    },
  );

  it("lance Playwright sans rien qui avale son échec", () => {
    expect(ligne).not.toBeNull();
  });

  it("ne demande que des fichiers qui existent", () => {
    expect(fichiers.length).toBeGreaterThanOrEqual(4);
    expect(fichiers.filter((f) => !existsSync(f))).toEqual([]);
  });

  it("vérifie dans le rapport que chacun de ces fichiers a joué", () => {
    const boucle = etape.match(/for fichier in ([^;\n]+); do/)?.[1]?.split(" ") ?? [];
    expect(boucle.map((f) => `tests/e2e/apporteurs-ui/${f}.spec.ts`)).toEqual(fichiers);
    expect(etape).toMatch(
      /if ! jq -e --arg f "apporteurs-ui\/\$\{fichier\}\.spec\.ts" [^\n]*"expected"[^\n]*length > 0[^\n]*\n[^\n]*\n\s*exit 1/,
    );
  });

  it("garde sa condition exacte : tranche 2, même après un échec", () => {
    expect([...etape.matchAll(/^\s*if: (.*)$/gm)].map((m) => m[1]?.trim())).toEqual([
      "${{ !cancelled() && matrix.tranche == 2 }}",
    ]);
  });

  it.each([
    "APPORTEUR_SUPPORTS_FICHES_ENABLED",
    "APPORTEUR_KIT_RESEAUX_ENABLED",
    "APPORTEURS_CONTRAT_2_11",
  ])("allume %s sur ce serveur", (nom) => {
    expect(etape).toContain(`${nom}: "true"`);
  });

  it("relit le rapport JSON et échoue au premier essai sauté, sans avaler l'échec", () => {
    expect(etape).toMatch(
      /if ! jq -e '\.stats\.skipped == 0 and \.stats\.unexpected == 0 and \.stats\.expected > 0' "\$PLAYWRIGHT_JSON_OUTPUT_FILE"[\s\S]*?exit 1/,
    );
    expect(etape).not.toMatch(/continue-on-error|set \+e/);
  });

  it("tire REVALIDATE_SECRET au hasard à chaque passage, jamais en dur", () => {
    expect(etape).toContain('REVALIDATE_SECRET="$(openssl rand -hex 32)"');
    expect(etape).not.toMatch(/REVALIDATE_SECRET: /);
  });

  it("donne au parcours 29 un faux R2 local, jamais un compte réel", () => {
    expect(etape).toContain('R2_ACCOUNT_ID: "localtest-axion"');
    expect(etape).toContain('R2_SECRET_ACCESS_KEY: "fictif"');
    expect(etape).toContain("apporteur-parcours-complet/outillage/faux-services.mjs");
    expect(etape).toContain('echo "127.0.0.1 ${hote}" | sudo tee -a /etc/hosts');
    expect(etape).not.toMatch(/secrets\./);
  });
});
