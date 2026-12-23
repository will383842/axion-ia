/**
 * La suite Vitest tourne UNE fois par PR, dans « Gate A · couverture ».
 *
 * 🔴 2026-09-19 — Gate A frôlait son timeout de 25 min (24 min 32 s à
 * 24 min 40 s sur #1112, #1114, #1115). Premier essai : Vitest sans couverture
 * dans Gate A, couverture dans un job voisin. Mesuré sur #1116 : Gate A encore à
 * 20 min 51 s (Vitest nu 15 min 34 s), et la suite tournait DEUX fois par PR.
 * État retenu : Gate A ne lance plus Vitest, `gate-a-couverture` lance la suite
 * entière avec couverture, une seule fois.
 *
 * Ce que ce fichier empêche :
 *  - que la suite disparaisse de la CI (le job ou son étape retirés) ;
 *  - qu'elle revienne dans Gate A « par prudence » et rallonge le chemin
 *    critique, ou qu'elle tourne deux fois — sous N'IMPORTE QUELLE forme :
 *    `pnpm test`, `pnpm exec vitest`, `npx vitest`, et sur n'importe quelle
 *    ligne d'un bloc `run: |` multiligne (revue simplicité 5255101222 : la
 *    première version ne lisait que `run: pnpm test…` sur une seule ligne) ;
 *  - qu'elle ne lance qu'une partie de la suite (`pnpm test:coverage
 *    tests/unit/ci`, ou un script `test:coverage` restreint) ;
 *  - que l'étape ou le job qui la porte deviennent muets : `continue-on-error`,
 *    `if:` (dont `if: false`), `needs`, ou une commande qui avale l'échec
 *    (`|| true`, `|| :`, `; true`, `set +e`…) (revue sécurité, D2).
 *
 * 2026-10-10 — la suite est découpée en morceaux parallèles, 5 depuis le 2026-12-22
 * (`gate-a-couverture-morceau`, 3 avant le 13/12 ; depuis le 2026-12-18 répartis par DURÉE via
 * scripts/ci/couverture-morceaux.jsonc, plus de `--shard=N/4` qui découpait dans l'ordre : 919/828/783/1056 s), fusionnés par
 * « Gate A · couverture » (`vitest run --merge-reports --coverage`), qui
 * applique les seuils de vitest.config.ts à la couverture FUSIONNÉE. Ce fichier
 * verrouille en plus :
 *  - que la matrice couvre EXACTEMENT les morceaux 1 à 5, et que chaque fichier de test soit
 *    dans un seul morceau (un morceau ou un fichier oublié = une part de la suite qui ne tourne plus,
 *    en vert ; un doublon = du temps perdu) ;
 *  - que le job de fusion attende la matrice, tourne TOUJOURS (`always()`) et
 *    rougisse si elle n'est pas `success` (échec, annulation ou saut) ;
 *  - que les seuils ne soient surchargés QUE dans les morceaux, jamais à la
 *    fusion.
 *
 * ⚠️ Ce qu'il NE vérifie PAS : que « Gate A · couverture » soit un contexte
 * EXIGÉ de la protection de `main`. Cela se lit dans les réglages du dépôt, pas
 * dans ce fichier : `gh api repos/will383842/axion-ia/branches/main/protection/required_status_checks`.
 */
import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import {
  lireRepartition,
  TOTAL,
  fichiersDeTest,
  repartir,
} from "../../../scripts/ci/couverture-morceaux.mjs";

import { codeYaml, corpsDuJob } from "./lire-un-workflow";

const CI = ".github/workflows/ci.yml";

// `vitest list` complet : un seul appel pour tout le fichier (le timeout par défaut d'un `it` est de 5 s).
const EXISTANTS = fichiersDeTest();

/**
 * Une ligne de code qui lance Vitest, où qu'elle soit : après `run:`, dans un
 * bloc multiligne, après `&&`. `vitest` en minuscules est le binaire (le nom
 * d'étape « Vitest » porte une majuscule) ; `pnpm test` / `npm test` sont les
 * scripts qui l'appellent. `test:e2e` et `test:integration` (Playwright, suite
 * d'intégration) ne sont pas la suite unitaire.
 */
const LANCE_VITEST = /\bvitest\b|\b(?:pnpm|npm|yarn)\s+(?:run\s+)?test(?::coverage)?(?![\w:-])/;

/** Toute façon d'avaler l'échec de la commande. */
const AVALE_L_ECHEC = /\|\|\s*(?:true\b|:|exit\s+0\b)|;\s*(?:true|:)\s*$|\bset\s+\+e\b/m;

function lignesQuiLancentVitest(corps: string): string[] {
  return corps
    .split("\n")
    .filter((l) => LANCE_VITEST.test(l))
    .map((l) => l.trim());
}

/** L'étape (bloc qui commence par `      - `) contenant la ligne `ligne`. */
function etapeAutour(corps: string, ligne: string): string {
  const lignes = corps.split("\n");
  const i = lignes.findIndex((l) => l.trim() === ligne);
  let debut = i;
  while (debut > 0 && !/^ {6}- /.test(lignes[debut]!)) debut--;
  let fin = i + 1;
  while (fin < lignes.length && !/^ {6}- /.test(lignes[fin]!)) fin++;
  return lignes.slice(debut, fin).join("\n");
}

describe("la suite Vitest tourne une fois, en 5 morceaux fusionnés par « Gate A · couverture »", () => {
  const ci = codeYaml(CI);
  const morceaux = corpsDuJob(ci, "gate-a-couverture-morceau");
  const couverture = corpsDuJob(ci, "gate-a-couverture");
  const gateA = corpsDuJob(ci, "gate-a");

  // 2026-12-18 : la liste des fichiers de chaque morceau vient de scripts/ci/couverture-morceaux.jsonc
  // (équilibrage par durée), lue par scripts/ci/couverture-morceaux.mjs ; plus de `--shard`.
  const LANCE_UN_MORCEAU =
    'pnpm exec vitest run --coverage "${FICHIERS[@]}" --reporter=default --reporter=blob --outputFile.blob=rapports-blob/blob-${{ matrix.shard }}-5.json --coverage.thresholds.statements=0 --coverage.thresholds.branches=0 --coverage.thresholds.functions=0 --coverage.thresholds.lines=0 --coverage.reporter=text-summary';
  const LISTE_DU_MORCEAU =
    "mapfile -t FICHIERS < <(node scripts/ci/couverture-morceaux.mjs ${{ matrix.shard }})";
  const FUSIONNE = "pnpm exec vitest run --merge-reports=rapports-blob --coverage";
  // CONTRÔLE ALLÉGÉ (2026-12-17) : job `tests-cibles`, PR « pages seulement » seulement. Sans
  // couverture : le verdict exige son succès, et la couverture globale reste celle du quotidien.
  const LANCES_CIBLES = [
    "xargs -a /tmp/liste-tests.txt pnpm exec vitest run --reporter=default",
    "pnpm exec vitest run --reporter=default",
  ];

  it("le job gate-a-couverture existe, sous le nom exact attendu par la protection de main", () => {
    expect(couverture, `🔴 job « gate-a-couverture » introuvable dans ${CI}`).not.toBeNull();
    expect(couverture).toMatch(/^\s+name:\s+Gate A · couverture\s*$/m);
  });

  it("la matrice lance `vitest run --coverage` sur la liste de fichiers des morceaux 1 à 5, et c'est le seul lancement de la suite", () => {
    expect(morceaux, `🔴 job « gate-a-couverture-morceau » introuvable dans ${CI}`).not.toBeNull();
    expect(morceaux).toMatch(/^ {8}shard: \[1, 2, 3, 4, 5\]\s*$/m);
    expect(morceaux).toMatch(/^ {6}fail-fast: false\s*$/m);
    expect(
      lignesQuiLancentVitest(morceaux!).map((l) => l.replace(/^(?:-\s+)?run:\s*/, "")),
    ).toEqual([LANCE_UN_MORCEAU]);
    expect(morceaux).not.toMatch(/--shard/);
    expect(morceaux).toContain(LISTE_DU_MORCEAU);
    // Une liste vide ne doit pas lancer `vitest run` SANS filtre : ce serait la suite entière, ×5.
    expect(morceaux).toContain('test "${#FICHIERS[@]}" -gt 0');
    expect(
      lignesQuiLancentVitest(ci)
        .map((l) => l.replace(/^(?:-\s+)?run:\s*/, ""))
        .sort(),
      "🔴 La suite Vitest est lancée ailleurs que dans la matrice et sa fusion.",
    ).toEqual([...LANCES_CIBLES, FUSIONNE, LANCE_UN_MORCEAU].sort());
  });

  it("la fusion ne relance aucun test et applique les seuils de vitest.config.ts, non surchargés", () => {
    expect(
      lignesQuiLancentVitest(couverture!).map((l) => l.replace(/^(?:-\s+)?run:\s*/, "")),
    ).toEqual([FUSIONNE]);
    expect(couverture).not.toMatch(/thresholds/);
  });

  it("la ligne de commande de chaque morceau reste sous la limite d'un argument (131072 octets)", () => {
    // `pnpm run` (pas `pnpm exec`) recolle tous les arguments en UN seul : au-delà de 131072 octets, E2BIG.
    // Seuil 120 000, soit une marge d'environ 8 % (relevé de 110 000 le 20/12/2026 : les quatre morceaux
    // étaient à 109-110 ko, la SOMME des chemins atteignait le plafond ; régénérer le découpage n'y change rien).
    // Cinq morceaux depuis le 2026-12-22 (115,6 ko à quatre). Au-delà : passer la liste par fichier, ou six morceaux.
    const repartition = lireRepartition() as unknown;
    const liste = repartir(EXISTANTS, repartition as Parameters<typeof repartir>[1]);
    for (const [i, fichiers] of liste.entries()) {
      const taille = fichiers.reduce((somme, f) => somme + f.length + 3, 0);
      expect(taille, `morceau ${i + 1}`).toBeLessThan(120000);
    }
  });

  it("pnpm test:coverage lance la suite ENTIÈRE, sans chemin ni filtre", () => {
    // L'égalité stricte du test précédent refuse déjà `pnpm test:coverage
    // tests/unit/ci` dans le workflow ; le script lui-même ne doit pas non plus
    // se restreindre (revue exactitude 5255141619).
    const scripts = (
      JSON.parse(readFileSync(path.join(process.cwd(), "package.json"), "utf8")) as {
        scripts: Record<string, string>;
      }
    ).scripts;
    expect(scripts["test:coverage"]).toBe("vitest run --coverage");
  });

  it("Gate A ne lance plus Vitest, sous aucune forme", () => {
    expect(gateA, `🔴 job « gate-a » introuvable dans ${CI}`).not.toBeNull();
    expect(lignesQuiLancentVitest(gateA!)).toEqual([]);
  });

  it("la matrice n'est ni muette ni conditionnelle ; seule la couverture attend Gate A (CI-LOT1, 2026-12-20)", () => {
    expect(morceaux).not.toMatch(/continue-on-error/);
    // Clés de niveau JOB (4 espaces) : le `if:` de l'étape d'upload est légitime.
    // Dépendances admises : `portee` (audit débit C2) et Gate A (CI-LOT1, 2026-12-20 : une PR dont
    // Gate A est rouge n'allume plus les quatre morceaux pour rien).
    expect(morceaux!.match(/^ {4}needs:.*$/gm)).toEqual(["    needs: [portee, gate-a]"]);
    // Seules conditions admises : pas sur un push vers main (la PR l'a déjà passé ; passage quotidien
    // planifié), pas sur une PR en BROUILLON (CI-LOT1, 2026-11-08 — relancé par `ready_for_review`),
    // et pas sur une PR de documents de suivi seulement (`portee.lourd == 'false'`, C2).
    const lignes = morceaux!.split("\n");
    const i = lignes.findIndex((l) => /^ {4}if:/.test(l));
    expect(i).toBeGreaterThan(-1);
    const condition = [lignes[i]!.replace(/^ {4}if:\s*/, "")]
      .concat(
        lignes.slice(i + 1).filter((l, k, a) => a.slice(0, k + 1).every((x) => /^ {6}/.test(x))),
      )
      .join(" ")
      .replace(/>-\s*/, "")
      .replace(/\s+/g, " ")
      .trim();
    expect(condition).toBe(
      "${{ !cancelled() && needs.portee.result == 'success' && (github.event_name != 'pull_request' || needs.gate-a.result == 'success') && github.event_name != 'push' && needs.portee.outputs.lourd != 'false' && needs.portee.outputs.pages_seulement != 'true' && (github.event_name != 'pull_request' || github.event.pull_request.draft == false) }}",
    );
  });

  it("la fusion attend la matrice, tourne toujours, et rougit si elle n'est pas success", () => {
    expect(couverture).not.toMatch(/continue-on-error/);
    expect(couverture).toMatch(
      /^ {4}needs: \[portee, gate-a-couverture-morceau, tests-cibles\]\s*$/m,
    );
    expect(couverture).toMatch(
      /^ {4}if: \$\{\{ !cancelled\(\) && github\.event_name != 'push' \}\}\s*$/m,
    );
    expect(couverture).toContain("RESULTAT: ${{ needs.gate-a-couverture-morceau.result }}");
    expect(couverture).toMatch(/if \[ "\$\{RESULTAT\}" != "success" \]; then[\s\S]*?exit 1/);
  });

  it("les étapes qui lancent la suite ne peuvent pas être neutralisées", () => {
    for (const corps of [morceaux!, couverture!]) {
      const [ligne] = lignesQuiLancentVitest(corps);
      expect(ligne, "aucune ligne ne lance Vitest").toBeDefined();
      const etape = etapeAutour(corps, ligne!);
      // Seule condition admise sur l'étape de FUSION : la portée (C2). Un `lourd` vide
      // (job `portee` en échec) n'est pas 'false' : l'étape tourne.
      const conditions = etape.match(/^\s+if:.*$/gm) ?? [];
      expect(conditions.map((c) => c.trim())).toEqual(
        corps === couverture
          ? [
              "if: needs.portee.outputs.lourd != 'false' && needs.portee.outputs.pages_seulement != 'true'",
            ]
          : [],
      );
      expect(etape).not.toMatch(/continue-on-error/);
      expect(etape).not.toMatch(AVALE_L_ECHEC);
    }
  });

  it.each([
    ["run: pnpm exec vitest run", 1],
    ["run: npx vitest run", 1],
    ["run: pnpm vitest --coverage", 1],
    ["run: pnpm run test", 1],
    ["run: pnpm test:coverage tests/unit/ci", 1],
    ["  pnpm test", 1],
    ["run: pnpm test:e2e --project=chromium", 0],
    ["run: pnpm test:integration", 0],
    ["- name: Vitest (with coverage)", 0],
  ] as const)("LANCE_VITEST : « %s » → %i lancement", (ligne, attendu) => {
    expect(lignesQuiLancentVitest(ligne)).toHaveLength(attendu);
  });

  it.each([
    "run: pnpm test:coverage || true",
    "run: pnpm test:coverage || :",
    "run: pnpm test:coverage || exit 0",
    "run: pnpm test:coverage; true",
    "run: |\n  set +e\n  pnpm test:coverage",
  ])("AVALE_L_ECHEC reconnaît « %s »", (etape) => {
    expect(etape).toMatch(AVALE_L_ECHEC);
  });

  it("AVALE_L_ECHEC laisse passer la commande nue", () => {
    expect("run: pnpm test:coverage").not.toMatch(AVALE_L_ECHEC);
  });
});

describe("la répartition des fichiers de test entre les 5 morceaux (scripts/ci/couverture-morceaux.jsonc)", () => {
  const existants = EXISTANTS;
  const repartition = lireRepartition() as {
    total: number;
    morceaux: { fichiers: Record<string, number> }[];
  };
  const morceaux = repartir(existants, repartition);

  it("compte EXACTEMENT 5 morceaux", () => {
    expect(TOTAL).toBe(5);
    expect(repartition.total).toBe(5);
    expect(repartition.morceaux).toHaveLength(5);
    expect(morceaux).toHaveLength(5);
    for (const m of morceaux) expect(m.length).toBeGreaterThan(0);
  });

  it("chaque fichier de test est dans UN seul morceau : ni oubli, ni doublon", () => {
    expect(existants.length).toBeGreaterThan(1000);
    const tous = morceaux.flat();
    expect(new Set(tous).size, "🔴 un fichier est dans deux morceaux").toBe(tous.length);
    expect([...tous].sort()).toEqual([...existants].sort());
  });

  it("un fichier absent de la liste est attribué automatiquement, de façon déterministe", () => {
    const nouveau = "tests/unit/ci/zz-nouveau-test-fictif.spec.ts";
    const avec = repartir([...existants, nouveau], repartition);
    expect(avec.flat().filter((f) => f === nouveau)).toHaveLength(1);
    expect(avec.flat()).toHaveLength(existants.length + 1);
    expect(repartir([...existants, nouveau], repartition)).toEqual(avec);
  });

  it("un fichier supprimé du dépôt mais resté dans le JSON est ignoré", () => {
    const sans = repartir(existants.slice(1), repartition);
    expect(sans.flat()).toHaveLength(existants.length - 1);
  });

  it("aucun chemin n'est un fragment d'un autre (Vitest filtre par sous-chaîne)", () => {
    const fautifs = existants.filter((f) =>
      existants.some((g) => g !== f && g.toLowerCase().includes(f.toLowerCase())),
    );
    expect(fautifs).toEqual([]);
  });

  it("les durées sont équilibrées : le plus lourd ne dépasse pas le plus léger de plus de 5 %", () => {
    const charges = repartition.morceaux.map((m) =>
      Object.values(m.fichiers).reduce((a, b) => a + b, 0),
    );
    expect(Math.max(...charges) / Math.min(...charges)).toBeLessThan(1.05);
  });
});
