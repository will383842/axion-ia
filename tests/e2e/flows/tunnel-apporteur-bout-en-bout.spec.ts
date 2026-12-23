// Le tunnel apporteurs, DE BOUT EN BOUT — de la landing à la réservation de la visio (fiche L5 :
// le formulaire court et sa ligne en base ne sont plus rendus).
//
// Ce que ce fichier prouve :
//   · la page publique s'affiche, sans formulaire, avec le bouton de réservation de la visio ;
//   · les anciennes URL (`/facebook`, `/apporteur-affaires/merci`) redirigent au lieu de rendre
//     une page.
//
// Pré-requis : serveur de dev sur une base réelle SEMÉE, `E2E_BASE_URL` posé.

import { expect, test } from "@playwright/test";

import {
  PALIERS_DU_MOIS,
  PREMIERS_PAS,
} from "../../../src/app/[locale]/devenir-commercial-ia/_v2027/primes-2027";

test.describe("@tunnel-apporteur parcours public", () => {
  // Sous `next dev`, chaque route se compile au premier appel.
  test.setTimeout(240_000);

  test("l'ancienne URL redirige, elle ne rend plus de page", async ({ page }) => {
    // Une publicité déjà diffusée pointe encore `/fr/facebook`. Si cette URL
    // rendait une page, on aurait DEUX pages concurrentes pour le même tunnel —
    // et le gating du pixel Meta ne couvrirait que l'une des deux.
    await page.goto("/fr/facebook");
    await expect(page).toHaveURL(/\/fr\/apporteur-affaires$/);
  });

  test("l'ancienne page merci redirige vers la réservation de la visio", async ({ page }) => {
    await page.goto("/fr/apporteur-affaires/merci");
    await expect(page).toHaveURL(/\/fr\/appel\/apporteur/);
  });

  test("la page annonce la commission, réserve la visio sans formulaire, et ne nomme aucun statut de mandataire", async ({
    page,
  }) => {
    await page.goto("/fr/apporteur-affaires");

    // Williams (11/11/2026) : la commission s'affiche, « à titre indicatif » (interrupteur
    // `COMMISSIONS_PUBLIQUES_AFFICHEES` allumé).
    await expect(page.getByText("500", { exact: false }).first()).toBeVisible();
    // La page 2027 porte le texte en deux variantes (mobile `.lap-m`, PC `.lap-d`) : on vise celle
    // qui est AFFICHÉE à cette taille d’écran, pas la première du HTML.
    await expect(
      page.getByText("à titre indicatif", { exact: false }).locator("visible=true").first(),
    ).toBeVisible();
    // Seule la Journée IA (1 490 € HT) peut porter un montant au public. On lit le contenu
    // PROPRE à la page (`<main>`) : l'en-tête, le pied et les messages globaux sont communs à
    // tout le site et verrouillés par la garde de bout en bout `tests/e2e/prix-publics.spec.ts`.
    const servi = (await page.locator("main").first().innerHTML())
      .replace(/&nbsp;|&#160;|\u00a0|\u202f/g, " ")
      .replace(/1 ?490 ?€/g, "")
      .replace(/500 ?€/g, "");
    // Les primes d'apporteur (plan des challenges, source unique `primes-2027.ts`) sont des montants
    // versés à l'apporteur, pas des prix d'offre : la page v2027 les affiche, eux seuls en plus.
    const primes = [
      PREMIERS_PAS.parJourneeEur,
      PREMIERS_PAS.maxEur,
      ...PALIERS_DU_MOIS.map((p) => p.montantEur),
    ];
    const sansPrimes = primes.reduce(
      (texte, n) =>
        texte.replace(
          new RegExp(
            `(?<!\\d ?)${n.toLocaleString("fr-FR").replace(/[\u202f\u00a0\s]/g, " ?")} ?€`,
            "g",
          ),
          "",
        ),
      servi,
    );
    expect(sansPrimes.match(/\d[\d.,]*(?: \d{3})* ?€/g) ?? [], "montant affiché").toEqual([]);

    // ⛔ « agent commercial » est un statut de MANDATAIRE. L'article 1.2 du
    // contrat repose sur « aucun mandat », et le registre des risques du contrat
    // dit qu'une telle mention « détruirait la portée des articles 1 et 2 ».
    //
    // 🔴 ON LIT LE HTML SERVI, PAS LE TEXTE VISIBLE. Ma première version lisait
    // `body.innerText()` — et la FAQ vit dans des `<details>` REPLIÉS, dont
    // `innerText` ne rend rien. Les deux assertions négatives étaient donc
    // VIDES : elles auraient passé même avec « agent commercial » écrit dans la
    // réponse, puisqu'elles ne le voyaient pas. C'est l'assertion positive qui
    // a trahi le défaut, en échouant sur un texte pourtant bien présent.
    //
    // La leçon vaut au-delà de ce fichier : une garde qui lit le texte VISIBLE
    // ne garde rien de ce qui est replié, masqué ou hors écran — et elle est
    // verte en le taisant.
    const html = (await page.content()).toLowerCase();
    expect(html, "statut de mandataire nommé dans la page").not.toContain("agent commercial");
    expect(html).toContain("micro-entreprise ou soci");

    // Les quatre champs annoncés — « 4 champs, 30 secondes ».
    // Ciblés par leur `name` : c'est le contrat que la Server Action lit, donc
    // le seul repère qui casse si le formulaire change vraiment. Un libellé se
    // reformule sans rien casser côté serveur.
    // 🔑 TROIS champs, pas quatre. On n'affirme rien sur `ville` : elle sort de
    // la capture dans une PR parallèle (#987), et un test qui l'EXIGERAIT
    // casserait à la rencontre des deux — chacune étant pourtant verte contre
    // `main`. Une assertion qui dépend d'une PR sœur est une bombe à retardement
    // qu'aucune CI ne voit.
    // ⛔ Fiche L5 : plus AUCUN formulaire court sur la landing. Le seul geste est la
    // réservation de l'échange en visio.
    await expect(page.locator("form")).toHaveCount(0);
    await expect(page.locator('[name="consent"]')).toHaveCount(0);
    await expect(
      page.locator('a[href^="/fr/appel/apporteur"]').first(),
      "bouton de réservation en visio",
    ).toBeVisible();
  });
});
