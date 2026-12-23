/**
 * Lot C3 (2026-12-17), recalé le 2026-12-18 : les tranches de Gate B doivent rester de durée proche.
 *
 * Le chemin critique d'une PR est la tranche la plus lente. Avant C3, six tranches dont une
 * (« le reste », 455 tests) durait 1337-1580 s, les autres 338-673 s : la tranche lente imposait
 * la durée, les cinq autres attendaient. Cette garde applique les filtres de
 * `scripts/ci/gate-b-matrice.json` à des groupes de specs dont la durée a été RELEVÉE (pas
 * devinée), et refuse un découpage dont la charge estimée s'écarte trop d'une tranche à l'autre.
 *
 * RECALAGE (2026-12-18, Gate B passe à quatre tranches) sur le run GitHub 50247810055 (CI de #4024,
 * trois tranches) : tranche 1 = 1022 s, tranche 2 = 1731 s dont refonte ≈ 1575 s, tranche 3 = 1196 s.
 * Net = durée − ~120 s. La refonte (321 tests, `playwright test --list`) est répartie au prorata du
 * nombre de tests : refonte/[a-g] 193 tests ≈ 947 s, le reste 128 tests ≈ 628 s ; les autres groupes
 * sont remis à l'échelle sur la durée nette de leur tranche.
 *
 * RECALAGE (2026-12-22, cinq tranches) sur les runs 51157527351, 51166087822 et 51174393470. Net = durée de
 * l'étape « Playwright suite » (« Running N tests » → fin), moyenne des trois : T1 957 s, T2 1058 s, T3 895 s,
 * T4 886 s, T5 884 s. À l'intérieur d'une tranche : points horodatés du reporter (80 tests par ligne) pour la
 * refonte (~5 s par test) et public-routes ; ailleurs, anciennes proportions remises à l'échelle du total mesuré.
 * refonte/glossaire (20 tests, ~99 s) passe de la tranche 2 à la tranche 4,
 * refonte/guide-ia (8 tests, ~40 s) à la tranche 5.
 *
 * Sources PLUS ANCIENNES des durées (net = durée du job − ~150 s de mise en place, soit services, checkout,
 * install, Playwright, build restauré) :
 *  - durée des anciens jobs « Gate B · tranche N (6 en tout) » : `gh run view` / API jobs, runs de
 *    PR 50064058270, 50063164039, 50063143744, 50061111157, 50059821092, 50055713732, 50049085003
 *    (médianes en secondes : T1 457, T2 419, T3 1437, T4 630, T5 533, T6 509) ;
 *  - le « reste » (ancienne tranche 3, 540 tests, 21,6 min de suite) est coupé d'après la
 *    chronologie des points du reporter dans le journal du run 50064058270 (80 tests par ligne
 *    horodatée) rapprochée du nombre de tests par fichier (`playwright test --list`).
 * Une durée qui change vraiment se corrige ici, avec son run, pas en desserrant la tolérance.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const MATRICE = JSON.parse(
  readFileSync(path.join(process.cwd(), "scripts/ci/gate-b-matrice.json"), "utf8"),
) as { complet: { tranche: number; total: number; filtre: string }[] };

const RACINE = "/home/runner/work/axion-ia/axion-ia/tests/e2e/";

/**
 * Un fichier représentatif par groupe, et sa durée nette (secondes). Limite assumée : un seul
 * fichier par groupe ne détecte PAS un gros spec ajouté plus tard au « reste » (tranche 1) ; la
 * garde vérifie le filtre et la charge estimée du groupe, pas chaque spec. Durées ESTIMÉES.
 */
const GROUPES: { nom: string; fichier: string; secondes: number }[] = [
  { nom: "le reste (a11y-admin, gabarits, i18n…)", fichier: "a11y-admin.spec.ts", secondes: 207 },
  {
    nom: "apporteurs-ui/17-",
    fichier: "apporteurs-ui/17-console-toutes-les-pages.spec.ts",
    secondes: 413,
  },
  {
    nom: "apporteurs-ui/12-, 15-, 16-, 18-",
    fichier: "apporteurs-ui/15-console-commissions.spec.ts",
    secondes: 337,
  },
  {
    nom: "refonte/[a-g] hors glossaire et guide-ia (189 tests)",
    fichier: "refonte/audit.spec.ts",
    secondes: 919,
  },
  {
    nom: "refonte/guide-ia (8 tests)",
    fichier: "refonte/guide-ia.spec.ts",
    secondes: 40,
  },
  {
    nom: "refonte/glossaire (20 tests)",
    fichier: "refonte/glossaire-ressources.spec.ts",
    secondes: 99,
  },
  { nom: "refonte/ hors [a-g] (146 tests)", fichier: "refonte/presse.spec.ts", secondes: 590 },
  {
    nom: "flows/, equipe-*, qualiopi/ sauf public-routes",
    fichier: "flows/admin-auth.spec.ts",
    secondes: 353,
  },
  { nom: "qualiopi/public-routes", fichier: "qualiopi/public-routes.spec.ts", secondes: 296 },
  {
    nom: "apporteurs-ui/ sauf 12/15/16/17/18 et 20 à 39",
    fichier: "apporteurs-ui/03-rdv-validation.spec.ts",
    secondes: 205,
  },
  {
    // MESURÉ (2026-12-22) : toute la tranche 5. Trois parcours s'y suivent sous le même verrou Redis.
    nom: "apporteurs-ui/20- à 39- (tranche 5)",
    fichier: "apporteurs-ui/27-demandes-depuis-page.spec.ts",
    secondes: 884,
  },
  {
    nom: "score-ia-pme, smoke, sprint-a, visibilite, visite-ui",
    fichier: "smoke.spec.ts",
    secondes: 337,
  },
];

/** Étapes réservées à une tranche (`matrix.tranche == N`) : parcours 19, second serveur (~2 à 4 min). */
const ETAPES_PROPRES: Record<number, number> = { 2: 46 }; // parcours 19 (39 s) + garde JSON-LD (7 s), mesurés au run 51157527351

const tranchesDe = (fichier: string) =>
  MATRICE.complet
    .filter((t) => new RegExp(t.filtre, "i").test(`${RACINE}${fichier}`))
    .map((t) => t.tranche);

function charges() {
  const c = new Map<number, number>(
    MATRICE.complet.map((t) => [t.tranche, ETAPES_PROPRES[t.tranche] ?? 0]),
  );
  for (const g of GROUPES) {
    const [n] = tranchesDe(g.fichier);
    c.set(n!, (c.get(n!) ?? 0) + g.secondes);
  }
  return c;
}

describe("Gate B : les cinq tranches ont une charge estimée proche", () => {
  it("chaque groupe mesuré tombe dans UNE tranche", () => {
    for (const g of GROUPES) expect(tranchesDe(g.fichier), g.nom).toHaveLength(1);
  });

  it("la tranche la plus chargée ne dépasse pas la plus légère de plus de 25 %", () => {
    const valeurs = [...charges().values()];
    expect(valeurs).toHaveLength(MATRICE.complet.length);
    // Tolérance 55 % -> 25 % (2026-12-22) : les cinq tranches sont mesurées, la 5 compte comme les autres.
    expect(Math.max(...valeurs) / Math.min(...valeurs)).toBeLessThanOrEqual(1.25);
  });

  it("aucune tranche n'estime plus de 80 % du plafond de l'étape Playwright lu dans ci.yml", () => {
    const CI = readFileSync(path.join(process.cwd(), ".github/workflows/ci.yml"), "utf8");
    const m = /- name: Playwright suite\n[\s\S]*?timeout-minutes: (\d+)/.exec(CI);
    expect(m, "plafond de « Playwright suite » introuvable").not.toBeNull();
    const plafond = Number(m![1]);
    expect(plafond).toBeGreaterThanOrEqual(28);
    for (const [n, s] of charges())
      expect(s, `tranche ${n}`).toBeLessThanOrEqual(0.8 * 60 * plafond);
  });

  it("l'étape propre à une tranche (parcours 19) est comptée sur la tranche qui la porte", () => {
    const CI = readFileSync(path.join(process.cwd(), ".github/workflows/ci.yml"), "utf8");
    const visees = [...CI.matchAll(/matrix\.tranche == (\d+)/g)].map((m) => Number(m[1]));
    for (const n of visees)
      if (n !== 7 && n !== 8) expect(Object.keys(ETAPES_PROPRES).map(Number)).toContain(n);
  });
});
