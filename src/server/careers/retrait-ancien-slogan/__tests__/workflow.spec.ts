import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { SLUGS } from "../plan";

const texte = fs.readFileSync(
  path.join(process.cwd(), ".github/workflows/offres-retrait-ancien-slogan.yml"),
  "utf8",
);
const bloc = (debut: string, fin?: string) =>
  texte.slice(texte.indexOf(debut), fin ? texte.indexOf(fin) : texte.length);
const declencheurs = bloc("\non:\n", "\npermissions:");
const copie = bloc("\n  copie:\n", "\n  prod:\n");
const prod = bloc("\n  prod:\n");
/** Corps des étapes `run: |`, sans les clés de l'étape suivante. */
const runs = texte
  .split("run: |")
  .slice(1)
  .map((x) => x.split(/\n\s+- (?:name|uses):/)[0])
  .join("\n");

describe("workflow de retrait du slogan des offres : garde-fous", () => {
  it("lancement manuel seul, copie par défaut", () => {
    expect(declencheurs.match(/^ {2}\w+:/gm)).toEqual(["  workflow_dispatch:"]);
    expect(declencheurs).toContain('default: "copie"');
    expect(declencheurs).toContain('options: ["copie", "dry-run", "apply", "restore"]');
  });

  it("la production partage le groupe et la file de la mise en ligne, pas l'essai sur copie", () => {
    expect(texte).not.toMatch(/^concurrency:/m);
    expect(copie).not.toContain("concurrency:");
    expect(prod).toMatch(
      /concurrency:\n {6}group: deploy-coolify\n {6}cancel-in-progress: false\n {6}queue: max\n/,
    );
    expect(prod).toContain("timeout-minutes: 15");
  });

  it("plan_sha exigé et validé pour apply et restore", () => {
    expect(runs).toContain("MOTIF_SHA='^[0-9a-f]{64}$'");
    expect(runs).toMatch(/"\$MODE" = "apply" \] \|\| \[ "\$MODE" = "restore"/);
  });

  it("aucune entrée interpolée dans le shell", () => {
    expect(runs).not.toMatch(/\$\{\{\s*inputs\./);
  });

  it("ni IndexNow, ni Google Indexing, ni seed", () => {
    expect(texte).not.toMatch(/indexnow|indexing\.googleapis|seed-careers|careers-offres-seed/i);
  });

  it("apply précédé d'une sauvegarde de moins de 24 h ; purge des 10 pages exactement", () => {
    const sauvegarde = prod.indexOf("Vérifier une sauvegarde de moins de 24 h");
    expect(sauvegarde).toBeGreaterThan(-1);
    expect(sauvegarde).toBeLessThan(prod.indexOf("- name: Exécuter"));
    const purge = prod.slice(prod.indexOf("- name: Purger"));
    const liste = purge.slice(purge.indexOf("'/fr/carrieres/%s"), purge.indexOf("| jq"));
    expect(liste.match(/[a-z]+(-[a-z]+)+/g)).toEqual(SLUGS);
  });
});
