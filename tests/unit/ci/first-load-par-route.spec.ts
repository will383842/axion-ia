import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { afterAll, describe, expect, it } from "vitest";
import { formater, mesurer, plafondDeRoute } from "../../../scripts/ci/first-load-par-route.mjs";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "first-load-"));
afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

const ecrire = (rel: string, contenu: string) => {
  const f = path.join(dir, ".next", rel);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, contenu);
};
const gzKo = (s: string) => +(zlib.gzipSync(s, { level: 9 }).length / 1024).toFixed(1);

const manifeste = (cle: string, js: string[]) =>
  `globalThis.__RSC_MANIFEST = globalThis.__RSC_MANIFEST || {}; globalThis.__RSC_MANIFEST[${JSON.stringify(cle)}] = ${JSON.stringify({ entryJSFiles: { x: js } })};`;

describe("first-load-par-route (manifeste factice)", () => {
  const racine = "a".repeat(5000);
  const page = "b".repeat(3000);
  ecrire("build-manifest.json", JSON.stringify({ rootMainFiles: ["static/chunks/main.js"] }));
  ecrire("static/chunks/main.js", racine);
  ecrire("static/chunks/page.js", page);
  ecrire(
    "server/app/apporteur/dossier/[id]/[jeton]/page_client-reference-manifest.js",
    manifeste("/apporteur/dossier/[id]/[jeton]/page", [
      "static/chunks/page.js",
      "static/chunks/main.js",
    ]),
  );
  ecrire(
    "server/app/hors/page_client-reference-manifest.js",
    manifeste("/blog/page", ["static/chunks/page.js"]),
  );

  it("mesure la route apporteur, dédupliquée, et ignore le reste", () => {
    const lignes = mesurer(dir);
    expect(lignes).toHaveLength(1);
    expect(lignes[0].route).toBe("/apporteur/dossier/[id]/[jeton]");
    expect(lignes[0].chunks).toBe(2);
    expect(lignes[0].ko).toBeCloseTo(gzKo(racine) + gzKo(page), 0);
    expect(lignes[0].plafond).toBe(75);
  });

  it("affiche un tableau route / Ko gz / plafond", () => {
    expect(formater(mesurer(dir))).toContain("/apporteur/dossier/[id]/[jeton] |");
  });

  it("plafonds : espace 75, /appel 110, public hors périmètre", () => {
    expect(plafondDeRoute("/apporteur")).toBe(75);
    expect(plafondDeRoute("/appel")).toBe(110);
    expect(plafondDeRoute("/blog")).toBeNull();
  });

  it("signale un chunk listé mais absent du disque (mesure sous-estimée)", () => {
    ecrire(
      "server/app/apporteur/absent/page_client-reference-manifest.js",
      manifeste("/apporteur/absent/page", ["static/chunks/fantome.js"]),
    );
    const ligne = mesurer(dir).find((r: { route: string }) => r.route === "/apporteur/absent");
    expect(ligne.absents).toBe(1);
    expect(formater([ligne])).toContain("mesure sous-estimée");
  });

  it("build absent : aucune ligne, pas d'exception", () => {
    expect(mesurer(path.join(dir, "inexistant"))).toEqual([]);
  });
});
