/**
 * Garde — verifie-plafonds-apporteur.mjs doit ROUGIR (exit 1) :
 *   1. quand une page plafonnée n'est plus mesurée (pas de vert par saut) ;
 *   2. quand un chunk listé par un manifeste est absent du disque (au lieu de 0 octet).
 * Et rester vert quand tout est conforme. Exécute les vrais scripts sur un faux `.next`.
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

const RACINE = process.cwd();
const VERIF = join(RACINE, "scripts/ci/verifie-plafonds-apporteur.mjs");
const MESURE = join(RACINE, "scripts/ci/mesure-poids-routes.mjs");
const plafonds = JSON.parse(
  readFileSync(join(RACINE, "scripts/ci/plafonds-poids-apporteur.json"), "utf8"),
).routes as Record<string, unknown>;

const dossiers: string[] = [];
afterEach(() => {
  while (dossiers.length) rmSync(dossiers.pop()!, { recursive: true, force: true });
});

function faux(opts: { sauf?: string; chunkAbsent?: boolean; en_plus?: string[] } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "faux-build-"));
  dossiers.push(dir);
  const next = join(dir, ".next");
  mkdirSync(join(next, "static/chunks"), { recursive: true });
  writeFileSync(join(next, "build-manifest.json"), JSON.stringify({ rootMainFiles: [] }));
  writeFileSync(join(next, "static/chunks/a.js"), "console.log(1);");
  [...Object.keys(plafonds), ...(opts.en_plus ?? [])].forEach((route, i) => {
    if (route === opts.sauf) return;
    const d = join(next, "server/app", route.replace(/\[|\]/g, "_"));
    mkdirSync(d, { recursive: true });
    const liste = ["static/chunks/a.js"];
    if (opts.chunkAbsent && i === 0) liste.push("static/chunks/disparu.js");
    writeFileSync(
      join(d, "page_client-reference-manifest.js"),
      `globalThis.__RSC_MANIFEST = globalThis.__RSC_MANIFEST || {};\nglobalThis.__RSC_MANIFEST[${JSON.stringify(route + "/page")}] = { entryJSFiles: { x: ${JSON.stringify(liste)} } };`,
    );
  });
  return dir;
}
const lance = (script: string, ...a: string[]) =>
  spawnSync(process.execPath, [script, ...a], { encoding: "utf8" });

describe("plafonds de poids apporteur : les deux rouges", () => {
  it("vert : toutes les pages mesurées, chunks présents", () => {
    expect(lance(VERIF, faux()).status).toBe(0);
  });

  it("rouge : une page plafonnée n'est plus mesurée", () => {
    const route = Object.keys(plafonds)[3]!;
    const r = lance(VERIF, faux({ sauf: route }));
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("plafond sans page mesurée");
    expect(r.stderr).toContain(route);
  });

  it("rouge : un chunk listé mais absent du disque", () => {
    const r = lance(VERIF, faux({ chunkAbsent: true }));
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("disparu.js");
  });

  it("mesure-poids-routes sans --strict garde son comportement (0 octet, exit 0)", () => {
    const sortie = join(mkdtempSync(join(tmpdir(), "m-")), "m.json");
    dossiers.push(join(sortie, ".."));
    const r = lance(MESURE, faux({ chunkAbsent: true }), sortie);
    expect(r.status).toBe(0);
  });

  // ADR 0082 : le même contrôle couvre les pages publiques d'équipe (L1 du plan F1·F2·F3).
  it("le JSON couvre /equipe/[slug] et /devenir-commercial-ia, mesure + 5 Ko", () => {
    const tout = JSON.parse(
      readFileSync(join(RACINE, "scripts/ci/plafonds-poids-apporteur.json"), "utf8"),
    ).routes as Record<string, { mesure_ko: number; plafond_ko: number }>;
    for (const r of [
      "/[locale]/equipe",
      "/[locale]/equipe/[slug]",
      "/[locale]/devenir-commercial-ia",
    ]) {
      expect(tout[r], r).toBeDefined();
      expect(tout[r]!.plafond_ko).toBeCloseTo(tout[r]!.mesure_ko + 5, 1);
    }
  });

  it("rouge : une nouvelle page sous /equipe/[slug] sans plafond", () => {
    const r = lance(VERIF, faux({ en_plus: ["/[locale]/equipe/[slug]/nouvelle-page"] }));
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("AUCUN plafond");
    expect(r.stderr).toContain("/[locale]/equipe/[slug]/nouvelle-page");
  });

  it("rouge : un plafond d'équipe dont la page n'est plus mesurée", () => {
    const r = lance(VERIF, faux({ sauf: "/[locale]/devenir-commercial-ia" }));
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("plafond sans page mesurée");
  });

  // ZA-W2 : le hub est contrôlé en correspondance exacte (pas ses sous-routes hors préfixes).
  it("rouge : le hub /equipe n'est plus mesuré", () => {
    const r = lance(VERIF, faux({ sauf: "/[locale]/equipe" }));
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("/[locale]/equipe");
  });

  it("vert : /equipe/retrait/… reste hors périmètre (exact, pas préfixe)", () => {
    const r = lance(VERIF, faux({ en_plus: ["/[locale]/equipe/retrait/[jeton]"] }));
    expect(r.status).toBe(0); // hors périmètre : /equipe/retrait n'est ni exact ni sous un préfixe
  });

  it("vert : une page hors des trois préfixes n'a pas à avoir de plafond", () => {
    expect(lance(VERIF, faux({ en_plus: ["/[locale]/blog/[slug]"] })).status).toBe(0);
  });
});
