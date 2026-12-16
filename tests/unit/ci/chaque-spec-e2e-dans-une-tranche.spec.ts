/**
 * Gate B découpe la suite E2E par chemin (matrice `gate-b.strategy.include`). Un filtre mal écrit
 * ferait disparaître un spec sans aucun rouge : il ne serait simplement plus joué. Cette garde
 * applique les filtres du workflow à chaque fichier de `tests/e2e/` et exige UNE tranche, ni zéro
 * ni deux. Elle vérifie aussi que le verdict exigé attend la preuve de chacune des tranches.
 */
import { readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { codeYaml, corpsDuJob } from "./lire-un-workflow";

const CI = codeYaml(".github/workflows/ci.yml").replace(/\r/g, "");
const GATE_B = corpsDuJob(CI, "gate-b") ?? "";
const VERDICT = corpsDuJob(CI, "gate-b-verdict") ?? "";

// Prettier garde les apostrophes aux filtres à `\.`, et met des guillemets aux autres.
const TRANCHES = [...GATE_B.matchAll(/^ {10}- \{ tranche: (\d+), filtre: (["'])(.+)\2 \}$/gm)].map(
  (m) => ({ tranche: Number(m[1]), filtre: m[3]! }),
);
const NUMEROS = TRANCHES.map((t) => t.tranche);

/** Chemins tels que Playwright les voit sur le runner : absolus, avec des `/`. */
const SPECS = (
  readdirSync(path.join(process.cwd(), "tests", "e2e"), { recursive: true }) as string[]
)
  .map((f) => f.split(path.sep).join("/"))
  .filter((f) => /\.(spec|test)\.[cm]?[jt]sx?$/.test(f))
  .map((f) => `/home/runner/work/axion-ia/axion-ia/tests/e2e/${f}`);

// Playwright compile un argument de fichier en expression régulière insensible à la casse.
const tranchesDe = (spec: string) =>
  TRANCHES.filter((t) => new RegExp(t.filtre, "i").test(spec)).map((t) => t.tranche);

/** Hors CI : `testIgnore` de la configuration, et le tag `@formateurs` (son propre banc). */
const jouesEnGateB = (spec: string) => !/\/(pages-collaborateurs|e2e\/formateurs)\//.test(spec);

describe("Gate B : la suite E2E est partagée entre les tranches sans trou ni doublon", () => {
  it("lit six tranches numérotées de 1 à 6, sans autre entrée dans la matrice", () => {
    expect(NUMEROS).toEqual([1, 2, 3, 4, 5, 6]);
    expect(GATE_B.match(/^ {10}- \{/gm)).toHaveLength(TRANCHES.length);
    expect(GATE_B).not.toMatch(/^ {8}(exclude|tranche|shard):/m);
    expect(GATE_B).toMatch(/^ {4}name: Gate B · tranche \$\{\{ matrix\.tranche \}\}\/6$/m);
  });

  it("chaque spec appartient à EXACTEMENT une tranche", () => {
    expect(SPECS.length).toBeGreaterThan(100);
    const fautifs = SPECS.map((s) => ({ spec: s, tranches: tranchesDe(s) })).filter(
      (x) => x.tranches.length !== 1,
    );
    expect(fautifs).toEqual([]);
  });

  it("aucune tranche n'est vide de specs joués", () => {
    for (const n of NUMEROS) {
      expect(
        SPECS.filter((s) => jouesEnGateB(s) && tranchesDe(s).includes(n)),
        `tranche ${n}`,
      ).not.toEqual([]);
    }
  });

  it("`qualiopi/public-routes` a sa tranche à lui seul", () => {
    const [n] = tranchesDe(SPECS.find((s) => s.endsWith("qualiopi/public-routes.spec.ts"))!);
    expect(SPECS.filter((s) => tranchesDe(s).includes(n!))).toHaveLength(1);
  });

  it("chaque tranche passe son filtre à Playwright, sans `--shard`", () => {
    expect(GATE_B).toMatch(/^ {10}FILTRE_TRANCHE: \$\{\{ matrix\.filtre \}\}$/m);
    expect(GATE_B).toMatch(/--grep-invert "@baseline\|@formateurs" "\$FILTRE_TRANCHE"$/m);
    expect(GATE_B).not.toContain("--shard");
  });

  it("les étapes propres à une seule tranche visent une tranche qui existe", () => {
    const visees = [...GATE_B.matchAll(/matrix\.tranche == (\d+)/g)].map((m) => Number(m[1]));
    expect(visees).not.toEqual([]);
    for (const n of visees) expect(NUMEROS).toContain(n);
  });

  it("une tranche ne laisse sa preuve que si sa suite a réussi", () => {
    expect(GATE_B).toMatch(/- name: Playwright suite\n {8}id: suite\n/);
    expect(GATE_B).toMatch(/RESULTAT_SUITE: \$\{\{ steps\.suite\.outcome \}\}/);
    expect(GATE_B).toContain('if [ "${RESULTAT_SUITE}" = "success" ]; then');
  });

  it("« Gate B · per-PR » exige la preuve de toutes les tranches", () => {
    const liste = /for t in ([\d ]+); do/.exec(VERDICT)?.[1]?.split(" ").map(Number);
    expect(liste).toEqual(NUMEROS);
    expect(VERDICT).toContain("pattern: preuve-gate-b-${{ github.run_id }}-*");
    expect(VERDICT).toContain('if [ ! -s "preuves/tranche-${t}" ]; then');
    expect(VERDICT).not.toContain("continue-on-error");
  });
});
