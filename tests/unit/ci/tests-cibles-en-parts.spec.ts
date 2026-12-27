/**
 * « Tests unitaires ciblés » (PR pages) est joué en 3 parts. Ce fichier empêche qu'un test disparaisse
 * entre deux parts, ou qu'une part absente, vide ou rouge passe pour un succès.
 */
import { describe, expect, it } from "vitest";

import { defauts, listeAJouer, partager } from "../../../scripts/ci/tests-cibles-parts.mjs";
import { codeYaml, corpsDuJob } from "./lire-un-workflow";

const CI = codeYaml(".github/workflows/ci.yml").replace(/\r/g, "");
const PARTS = corpsDuJob(CI, "tests-cibles") ?? "";
const VERDICT = corpsDuJob(CI, "gate-a-couverture") ?? "";

const LISTE = Array.from(
  { length: 50 },
  (_, i) => `tests/unit/ci/t${String(i).padStart(2, "0")}.spec.ts`,
);
const DUREES = new Map(LISTE.slice(0, 30).map((f, i) => [f, i + 1]));

/** Les preuves que publieraient les 3 parts. */
function preuves(parts: string[][]) {
  const fichiers = new Map<string, string>();
  parts.forEach((p, i) => {
    fichiers.set(`partie-${i + 1}.txt`, p.join("\n"));
    fichiers.set(`complete-${i + 1}.txt`, LISTE.join("\n"));
  });
  return fichiers;
}
const juger = (fichiers: Map<string, string>) =>
  defauts(3, (nom: string) => {
    const contenu = fichiers.get(nom);
    if (contenu === undefined) throw new Error("absent");
    return contenu;
  });

describe("tests ciblés en parts", () => {
  const parts = partager(LISTE, 3, DUREES);

  it("union des parts = liste entière, sans doublon, déterministe", () => {
    expect(parts).toHaveLength(3);
    for (const p of parts) expect(p.length).toBeGreaterThan(0);
    expect(parts.flat().sort()).toEqual(LISTE);
    expect(partager([...LISTE].reverse(), 3, DUREES)).toEqual(parts);
    expect(juger(preuves(parts))).toEqual([]);
  });

  it("rougit si on retire un fichier, ou s'il est joué deux fois", () => {
    const [a, b, c] = parts as [string[], string[], string[]];
    expect(juger(preuves([a.slice(1), b, c]))).not.toEqual([]);
    expect(juger(preuves([a, b, [...c, a[0]!]]))).not.toEqual([]);
  });

  it("rougit sur une part absente, vide, ou calculée sur une autre liste", () => {
    for (const casse of [
      (f: Map<string, string>) => f.delete("partie-2.txt"),
      (f: Map<string, string>) => f.set("partie-2.txt", ""),
      (f: Map<string, string>) => f.set("complete-3.txt", LISTE.slice(1).join("\n")),
    ]) {
      const fichiers = preuves(parts);
      casse(fichiers);
      expect(juger(fichiers)).not.toEqual([]);
    }
  });

  it("liste vide ou décision « tout » : la suite entière, jamais rien", () => {
    const toutes = () => LISTE;
    expect(listeAJouer({ decision: "ciblés", liste: [] }, toutes)).toEqual(LISTE);
    expect(listeAJouer({ decision: "tout", liste: [LISTE[0]] }, toutes)).toEqual(LISTE);
    expect(listeAJouer({ decision: "ciblés", liste: [LISTE[0]] }, toutes)).toEqual([LISTE[0]]);
  });

  it("le workflow joue les parts 1 à 3 et le verdict les contrôle toutes", () => {
    expect(PARTS).toMatch(/^ {8}part: \[1, 2, 3\]$/m);
    expect(PARTS).toMatch(/^ {6}fail-fast: false$/m);
    expect(PARTS).toContain('tests-cibles-parts.mjs decouper "${PART}" 3');
    expect(PARTS).not.toContain("continue-on-error");
    expect(PARTS).not.toMatch(/if: .*(always|cancelled|failure)\(/);
    expect(VERDICT).toContain("RESULTAT: ${{ needs.tests-cibles.result }}");
    expect(VERDICT).toContain("pattern: tests-cibles-partie-${{ github.run_id }}-*");
    expect(VERDICT).toContain("tests-cibles-parts.mjs verifier 3");
  });
});
