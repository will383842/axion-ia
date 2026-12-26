// Parcours 17 (refonte console, lot 10) — TOUTES les pages de la console des apporteurs.
//
// Ouvre les 7 premières pages statiques sur 14 (les 7 autres et la fiche d'un apporteur dans ses cinq états sont dans
// les deux fichiers voisins). Pour chacune :
//   - un `h1` visible ;
//   - aucune erreur dans la console du navigateur ni aucune exception de page ;
//   - la sous-navigation commune des apporteurs ;
//   - axe-core : 0 violation `serious` ou `critical` ;
//   - une capture dans `captures-campagne/`, pour que Will relise.
// Aucun bouton n'est cliqué : ce sont des ouvertures de pages. Données fictives, bac à sable :
// APPORTEUR_BAC_A_SABLE=1. Les pages à segment dynamique autres que la fiche (relevé d'une
// période, challenge, demande de changement de compte) demandent une donnée de seed dédiée.
//
// Le parcours 17 est coupé en trois fichiers pour ne plus imposer ~9 min d'un seul tenant à une tranche de Gate B
// (`scripts/ci/gate-b-matrice.json`) : les pages (`17-console-toutes-les-pages`, puis `17-console-pages-suite`) et la fiche
// d'un apporteur (`17-console-fiches`). Aucun état partagé : chaque test ouvre sa page et crée son apporteur.
// `describe.serial` est gardé pour ne pas charger le serveur de test.
import { test } from "@playwright/test";
import { sauterSansBacASable } from "./outillage/bac-a-sable";
import { ADMIN_PREFIX, loginAsAdmin } from "../fixtures/admin-auth";
import { verifier } from "./outillage/console-pages";

test.describe.configure({ timeout: 600_000 });
sauterSansBacASable();
test.use({ viewport: { width: 1280, height: 900 } });

const PAGES: ReadonlyArray<{ chemin: string; nom: string }> = [
  { chemin: "", nom: "liste" },
  { chemin: "/entreprises", nom: "entreprises" },
  { chemin: "/entreprises/file-attente", nom: "file-attente" },
  { chemin: "/entreprises/annulations", nom: "annulations" },
  { chemin: "/commissions", nom: "commissions" },
  { chemin: "/commissions/journal", nom: "journal" },
  { chemin: "/releves", nom: "releves" },
];

test.describe.serial("@apporteur 17 · console des apporteurs : toutes les pages", () => {
  test.beforeEach(async ({ page }) => {
    // `describe.configure` ne couvre pas les crochets : `loginAsAdmin` attend jusqu'à 180 s.
    test.setTimeout(600_000);
    await loginAsAdmin(page);
  });

  for (const p of PAGES) {
    test(`17.${p.nom} : h1, sous-navigation, console propre, axe, capture`, async ({ page }) => {
      await verifier(page, `/fr/${ADMIN_PREFIX}/apporteurs${p.chemin}`, p.nom);
    });
  }
});
