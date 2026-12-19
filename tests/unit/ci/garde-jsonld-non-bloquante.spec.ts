/**
 * Garde O3 (JSON-LD et liens) dans Gate B : non bloquante pendant 7 jours. Rien de ce qu'elle
 * ajoute ne doit pouvoir rougir la tranche ni laisser un serveur vivant pendant Playwright.
 */
import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const CI = readFileSync(path.join(process.cwd(), ".github", "workflows", "ci.yml"), "utf8");

function etape(nom: string): string {
  const debut = CI.indexOf(`- name: ${nom}`);
  expect(debut, `étape « ${nom} » absente`).toBeGreaterThan(-1);
  const reste = CI.slice(debut + 8 + nom.length);
  const fin = reste.search(/\n {6}(- name:|# )/);
  return reste.slice(0, fin === -1 ? undefined : fin);
}

describe("ci.yml — garde JSON-LD O3", () => {
  it("la mesure et l'envoi de l'artefact portent continue-on-error", () => {
    expect(etape("Garde JSON-LD et liens (O3, non bloquante 7 jours)")).toMatch(
      /\n {8}continue-on-error: true/,
    );
    expect(etape("Mesure JSON-LD (artefact d'amorçage)")).toMatch(/\n {8}continue-on-error: true/);
  });

  it("le serveur de mesure est tué avec tout son groupe (pas seulement `pnpm`)", () => {
    const e = etape("Garde JSON-LD et liens (O3, non bloquante 7 jours)");
    expect(e).toMatch(/setsid pnpm start/);
    expect(e).toMatch(/kill -- -\$SERVEUR/);
  });
});
