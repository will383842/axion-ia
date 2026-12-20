/**
 * Gate B découpe la suite E2E par chemin (matrice `gate-b.strategy.include`). Un filtre mal écrit
 * ferait disparaître un spec sans aucun rouge : il ne serait simplement plus joué. Cette garde
 * applique les filtres du workflow à chaque fichier de `tests/e2e/` et exige UNE tranche, ni zéro
 * ni deux. Elle vérifie aussi que le verdict exigé attend la preuve de chacune des tranches.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { codeYaml, corpsDuJob } from "./lire-un-workflow";

const CI = codeYaml(".github/workflows/ci.yml").replace(/\r/g, "");
const GATE_B = corpsDuJob(CI, "gate-b") ?? "";
const VERDICT = corpsDuJob(CI, "gate-b-verdict") ?? "";

// La matrice vit dans `scripts/ci/gate-b-matrice.json` (lue par le job `portee`). `complet` = les quatre
// tranches, partition des specs ; `pages` = sous-ensemble joué sur une PR « pages seulement ».
const MATRICE = JSON.parse(
  readFileSync(path.join(process.cwd(), "scripts/ci/gate-b-matrice.json"), "utf8"),
) as {
  complet: { tranche: number; total: number; filtre: string }[];
  pages: { tranche: number; total: number; filtre: string }[];
};
const TRANCHES = MATRICE.complet;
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
  it("lit quatre tranches numérotées de 1 à 4, sans autre entrée dans la matrice", () => {
    expect(NUMEROS).toEqual([1, 2, 3, 4]);
    expect(TRANCHES.every((t) => t.total === 4)).toBe(true);
    expect(GATE_B).toContain("include: ${{ fromJSON(needs.portee.outputs.matrice) }}");
    expect(GATE_B).not.toMatch(/^ {8}(exclude|tranche|shard):/m);
    expect(GATE_B).toMatch(
      /^ {4}name: Gate B · tranche \$\{\{ matrix\.tranche \}\} \(\$\{\{ matrix\.total \}\} en tout\)$/m,
    );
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

  it("le mode « pages » ne joue QUE des tranches du jeu complet (ou la tranche 7 : refonte, a11y, smoke, i18n)", () => {
    expect(MATRICE.pages.map((t) => t.tranche)).toEqual([2, 7]);
    for (const t of MATRICE.pages) {
      expect(t.total).toBe(MATRICE.pages.length);
      if (t.tranche !== 7) {
        // Lot C3 : le filtre du mode « pages » n'est plus celui du jeu complet (la tranche 2 du
        // jeu complet est `refonte/`). Il ne doit viser que des specs que le jeu complet joue aussi.
        // Garde figée : le filtre ne vise que `qualiopi/public-routes.spec.ts`, et chaque spec visé
        // est dans cette liste attendue (un filtre élargi ou déplacé la fait rougir).
        const ATTENDUS = [
          "/home/runner/work/axion-ia/axion-ia/tests/e2e/qualiopi/public-routes.spec.ts",
        ];
        const joues = SPECS.filter((s) => new RegExp(t.filtre, "i").test(s));
        expect(joues).toContain(ATTENDUS[0]);
        for (const s of joues) expect(ATTENDUS).toContain(s);
        for (const s of ATTENDUS) expect(tranchesDe(s).length).toBeGreaterThan(0);
      }
    }
    // Le tranche 7 ne prend que des specs de la liste blanche des pages, jamais du serveur/DB métier.
    const sept = MATRICE.pages.find((t) => t.tranche === 7)!;
    const joues = SPECS.filter((s) => new RegExp(sept.filtre, "i").test(s));
    expect(joues.length).toBeGreaterThan(0);
    for (const s of joues) {
      expect(s).toMatch(/\/tests\/e2e\/(refonte\/|a11y\.spec|smoke\.spec|i18n\.spec)/);
    }
  });

  it("la tranche 1 est le RESTE : un spec neuf, hors de tout dossier connu, y tombe", () => {
    const neuf = "/home/runner/work/axion-ia/axion-ia/tests/e2e/un-spec-neuf-sans-prefixe.spec.ts";
    expect(tranchesDe(neuf)).toEqual([1]);
  });

  it("un spec refonte neuf, quelle que soit son initiale, tombe dans UNE seule tranche", () => {
    for (const nom of ["a", "g", "h", "m", "z", "0", "_", "é"]) {
      const neuf = `/home/runner/work/axion-ia/axion-ia/tests/e2e/refonte/${nom}-neuf.spec.ts`;
      expect(tranchesDe(neuf), nom).toHaveLength(1);
    }
  });

  it("chaque tranche passe son filtre à Playwright, sans `--shard`", () => {
    expect(GATE_B).toMatch(/^ {10}FILTRE_TRANCHE: \$\{\{ matrix\.filtre \}\}$/m);
    expect(GATE_B).toMatch(/--grep-invert "@baseline\|@formateurs" "\$FILTRE_TRANCHE"$/m);
    expect(GATE_B).not.toContain("--shard");
  });

  it("les étapes propres à une seule tranche visent une tranche qui existe", () => {
    const visees = [...GATE_B.matchAll(/matrix\.tranche == (\d+)/g)].map((m) => Number(m[1]));
    expect(visees).not.toEqual([]);
    for (const n of visees) expect([...NUMEROS, 7]).toContain(n);
  });

  it("une tranche ne laisse sa preuve que si sa suite a réussi", () => {
    expect(GATE_B).toMatch(/- name: Playwright suite\n {8}id: suite\n/);
    expect(GATE_B).toMatch(/RESULTAT_SUITE: \$\{\{ steps\.suite\.outcome \}\}/);
    expect(GATE_B).toContain('if [ "${RESULTAT_SUITE}" = "success" ]; then');
  });

  it("« Gate B · per-PR » exige la preuve de toutes les tranches", () => {
    // Liste lue dans `portee.outputs.tranches` ; par défaut (sortie vide) : les quatre.
    expect(VERDICT).toContain("TRANCHES: ${{ needs.portee.outputs.tranches }}");
    expect(VERDICT).toContain("for t in ${attendu}; do");
    expect(VERDICT).toContain('attendu="1 2 3 4"');
    expect(VERDICT).toContain('attendu="2 7"');
    expect(VERDICT).toContain("pattern: preuve-gate-b-${{ github.run_id }}-*");
    expect(VERDICT).toContain('if [ ! -s "preuves/tranche-${t}" ]; then');
    expect(VERDICT).not.toContain("continue-on-error");
  });
});
