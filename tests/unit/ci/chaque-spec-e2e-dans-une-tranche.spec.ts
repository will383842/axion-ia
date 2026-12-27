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

// La matrice vit dans `scripts/ci/gate-b-matrice.json` (lue par le job `portee`). `complet` = les six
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
  it("lit six tranches numérotées de 1 à 6, sans autre entrée dans la matrice", () => {
    expect(NUMEROS).toEqual([1, 2, 3, 4, 5, 6]);
    expect(TRANCHES.every((t) => t.total === 6)).toBe(true);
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

  it("le mode « pages » joue 4 tranches (2, 7, 8, 9) : la 2 = public-routes, a11y, smoke, i18n ; la 7, la 8 et la 9 = refonte", () => {
    expect(MATRICE.pages.map((t) => t.tranche)).toEqual([2, 7, 8, 9]);
    for (const t of MATRICE.pages) expect(t.total).toBe(MATRICE.pages.length);
    const joues = (n: number) => {
      const t = MATRICE.pages.find((x) => x.tranche === n)!;
      return SPECS.filter((s) => new RegExp(t.filtre, "i").test(s));
    };
    // La 2 : seulement public-routes, a11y, smoke, i18n (jamais du serveur/DB métier).
    const deux = joues(2);
    expect(deux.length).toBeGreaterThan(0);
    expect(deux).toContain(
      "/home/runner/work/axion-ia/axion-ia/tests/e2e/qualiopi/public-routes.spec.ts",
    );
    for (const s of deux)
      expect(s).toMatch(
        /\/tests\/e2e\/(qualiopi\/public-routes\.spec|a11y\.spec|smoke\.spec|i18n\.spec)/,
      );
    // La 7, la 8 et la 9 : seulement des specs refonte, et sans recouvrement.
    const sept = joues(7);
    const huit = joues(8);
    const neuf = joues(9);
    expect(neuf.length).toBeGreaterThan(0);
    for (const s of neuf) expect(s).toMatch(/\/tests\/e2e\/refonte\//);
    expect(neuf.filter((s) => sept.includes(s) || huit.includes(s) || deux.includes(s))).toEqual(
      [],
    );
    expect(sept.length).toBeGreaterThan(0);
    expect(huit.length).toBeGreaterThan(0);
    for (const s of [...sept, ...huit]) expect(s).toMatch(/\/tests\/e2e\/refonte\//);
    expect(sept.filter((s) => huit.includes(s))).toEqual([]);
    expect(sept.filter((s) => deux.includes(s))).toEqual([]);
    expect(huit.filter((s) => deux.includes(s))).toEqual([]);
  });

  it("le mode « pages » joue exactement les mêmes fichiers qu'avec l'ancien couple de filtres (CI-PAGES-8)", () => {
    const ANCIENS = [
      "tests/e2e/qualiopi/public-routes\\.spec",
      "tests/e2e/(refonte/|a11y\\.spec|smoke\\.spec|i18n\\.spec)",
    ];
    const jouesPar = (filtres: string[]) =>
      SPECS.filter((s) => filtres.some((f) => new RegExp(f, "i").test(s))).sort();
    const nouveaux = jouesPar(MATRICE.pages.map((t) => t.filtre));
    expect(nouveaux).toEqual(jouesPar(ANCIENS));
    expect(nouveaux.length).toBeGreaterThan(0);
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
    for (const n of visees) expect([...NUMEROS, 7, 8, 9]).toContain(n);
  });

  it("une tranche ne laisse sa preuve que si sa suite a réussi", () => {
    expect(GATE_B).toMatch(/- name: Playwright suite\n {8}id: suite\n/);
    expect(GATE_B).toMatch(/RESULTAT_SUITE: \$\{\{ steps\.suite\.outcome \}\}/);
    expect(GATE_B).toContain('if [ "${RESULTAT_SUITE}" = "success" ]; then');
  });

  it("« Gate B · per-PR » exige la preuve de toutes les tranches", () => {
    // Liste lue dans `portee.outputs.tranches` ; par défaut (sortie vide) : les six.
    expect(VERDICT).toContain("TRANCHES: ${{ needs.portee.outputs.tranches }}");
    expect(VERDICT).toContain("for t in ${attendu}; do");
    expect(VERDICT).toContain('attendu="1 2 3 4 5 6"');
    expect(VERDICT).toContain('attendu="2 7 8 9"');
    expect(VERDICT).toContain("pattern: preuve-gate-b-${{ github.run_id }}-*");
    expect(VERDICT).toContain('if [ ! -s "preuves/tranche-${t}" ]; then');
    expect(VERDICT).not.toContain("continue-on-error");
  });
});
