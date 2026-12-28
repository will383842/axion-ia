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
 * RECALAGE (2026-12-23) sur les runs 51414463851, 51412786328, 51412135236 et 51410996781 : étape
 * « Playwright suite » (« Running N tests » → « N passed »), moyenne : T1 622 s, T2 295 s, T3 645 s,
 * T4 414 s, T5 865 s. La T5 était tenue par trois parcours qui se suivent sous le même verrou Redis ;
 * 27 et 31 passent en T2, `17-console-` en T4, `visite-ui` (un seul long test, joué en dernier) en T5.
 * Les charges des groupes DÉPLACÉS sont ESTIMÉES (le détail par fichier n'est pas dans les journaux),
 * à confirmer au premier run.
 *
 * RECALAGE (2026-12-26) sur les runs 51931058447 et 51932214742 (étape « Playwright suite », moyenne) :
 * T1 536 s, T2 584 s, T3 547 s, T4 554 s, T5 543 s ; les groupes de chaque tranche sont remis à l'échelle
 * sur ce total. L'étape des parcours V10 s'ajoute à la T3 : `visibilite*` passe en T1 pour lui faire place.
 * Sa part (~106 s sur ~139 s avec score-ia-pme, smoke, sprint-a) vient d'une mesure locale par fichier.
 *
 * RECALAGE (2026-12-27) sur les runs 52099091242, 52090615796 et 52087203804 : la T5 était en file indienne
 * (`29-parcours-appel-gestes`, `35` et `29-parcours-appel-offre` sous le même verrou Redis) et la T1 la plus
 * chargée. `visibilite*` passe de T1 en T3, `17-console-` de T4 en T5, `29-parcours-appel-gestes` de T5 en T4,
 * `refonte/glossaire` de T4 en T5, `refonte/faq-aiact` de T2 en T5. Les valeurs ci-dessous viennent de ces trois
 * runs et d'un simulateur (T3 réelle connue sur un seul run), à confirmer sur les premières CI.
 *
 * RECALAGE (2026-12-27, SIX tranches) sur les runs 52159805233, 52158054981 et 52158049803 : étape « Playwright
 * suite » (« N passed »), moyenne : T1 578 s, T2 540 s, T3 590 s, T4 600 s, T5 484 s ; les groupes de chaque tranche
 * sont remis à l'échelle sur ce total (le détail par fichier n'est pas dans les journaux). Charges prévues de T1 à T6 :
 * 494, 485, 508, 496, 485 et 492 s, à confirmer sur les premières CI.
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
  { nom: "le reste (a11y-admin, gabarits, i18n…)", fichier: "a11y-admin.spec.ts", secondes: 349 },
  {
    nom: "apporteurs-ui/12-, 15-, 16-, 17- hors console, 18-",
    fichier: "apporteurs-ui/15-console-commissions.spec.ts",
    secondes: 229,
  },
  {
    nom: "refonte/[a-g] hors faq-aiact, glossaire et guide-ia",
    fichier: "refonte/audit.spec.ts",
    secondes: 391,
  },
  {
    nom: "apporteurs-ui/27- et 31- (même verrou)",
    fichier: "apporteurs-ui/27-demandes-depuis-page.spec.ts",
    secondes: 149,
  },
  {
    nom: "flows/, equipe-*, qualiopi/ sauf public-routes",
    fichier: "flows/admin-auth.spec.ts",
    secondes: 213,
  },
  {
    nom: "apporteurs-ui/ 00 à 14 (hors 12) et 19",
    fichier: "apporteurs-ui/03-rdv-validation.spec.ts",
    secondes: 145,
  },
  { nom: "score-ia-pme, smoke, sprint-a", fichier: "smoke.spec.ts", secondes: 27 },
  { nom: "visibilite*", fichier: "visibilite-console.spec.ts", secondes: 205 },
  { nom: "refonte/ hors [a-g]", fichier: "refonte/presse.spec.ts", secondes: 259 },
  { nom: "qualiopi/public-routes", fichier: "qualiopi/public-routes.spec.ts", secondes: 240 },
  {
    nom: "apporteurs-ui/29-parcours-appel-gestes",
    fichier: "apporteurs-ui/29-parcours-appel-gestes.spec.ts",
    secondes: 101,
  },
  {
    nom: "apporteurs-ui/17-console-*",
    fichier: "apporteurs-ui/17-console-toutes-les-pages.spec.ts",
    secondes: 124,
  },
  {
    nom: "apporteurs-ui/20- à 39- sauf 27, 31 et 29-gestes",
    fichier: "apporteurs-ui/29-parcours-appel-offre.spec.ts",
    secondes: 167,
  },
  { nom: "refonte/glossaire", fichier: "refonte/glossaire-ressources.spec.ts", secondes: 63 },
  { nom: "refonte/faq-aiact", fichier: "refonte/faq-aiact.spec.ts", secondes: 45 },
  { nom: "refonte/guide-ia", fichier: "refonte/guide-ia.spec.ts", secondes: 13 },
  {
    nom: "visite-ui (en parallèle des parcours sous verrou)",
    fichier: "visite-ui-console-apporteurs.spec.ts",
    secondes: 73,
  },
];

/** Étapes réservées à une tranche (`matrix.tranche == N`) : parcours 19, second serveur (~2 à 4 min). */
// 2 : parcours 19 (60 et 75 s) + garde JSON-LD (8 et 10 s), runs 51931058447 et 51932214742. 3 : parcours V10
// (second serveur), relevé à 1,5 min (2026-12-27).
const ETAPES_PROPRES: Record<number, number> = { 2: 77, 3: 90 };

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

describe("Gate B : les six tranches ont une charge estimée proche", () => {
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
