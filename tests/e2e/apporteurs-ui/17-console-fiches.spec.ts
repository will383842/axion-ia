// Parcours 17 (refonte console, lot 10) — la FICHE d'un apporteur, dans chacun des cinq états, onglet par onglet.
//
// Mêmes vérifications que `17-console-toutes-les-pages.spec.ts` (h1, sous-navigation, console du navigateur propre,
// axe-core, capture) sur les six onglets. Aucun bouton n'est cliqué. Données fictives, bac à sable : APPORTEUR_BAC_A_SABLE=1.
//
// Le parcours 17 est coupé en trois fichiers pour ne plus imposer ~9 min d'un seul tenant à une tranche de Gate B
// (`scripts/ci/gate-b-matrice.json`) : les pages (`17-console-toutes-les-pages`, puis `17-console-pages-suite`) et la fiche
// d'un apporteur (`17-console-fiches`). Aucun état partagé : chaque test ouvre sa page et crée son apporteur.
// `describe.serial` est gardé pour ne pas charger le serveur de test.
import { test } from "@playwright/test";
import { sauterSansBacASable } from "./outillage/bac-a-sable";
import { loginAsAdmin } from "../fixtures/admin-auth";
import { apporteurMonde, type ApporteurMonde } from "./outillage/campagne";
import { changerStatut, verifierFiche } from "./outillage/console-pages";

test.describe.configure({ timeout: 600_000 });
sauterSansBacASable();
test.use({ viewport: { width: 1280, height: 900 } });

const FICHES: ReadonlyArray<{ etat: string; creer: () => ApporteurMonde }> = [
  {
    etat: "dossier-en-cours",
    creer: () => apporteurMonde("p17-encours", { statut: "dossier_en_cours" }),
  },
  {
    etat: "a-verifier",
    creer: () => {
      const a = apporteurMonde("p17-averifier");
      changerStatut(a.id, "a_verifier");
      return a;
    },
  },
  { etat: "signe", creer: () => apporteurMonde("p17-signe") },
  {
    etat: "termine",
    creer: () => {
      const a = apporteurMonde("p17-termine");
      changerStatut(a.id, "resilie");
      return a;
    },
  },
  {
    etat: "retire",
    creer: () => {
      const a = apporteurMonde("p17-retire");
      changerStatut(a.id, "retire");
      return a;
    },
  },
];

test.describe.serial("@apporteur 17 · console des apporteurs : la fiche", () => {
  test.beforeEach(async ({ page }) => {
    // `describe.configure` ne couvre pas les crochets : `loginAsAdmin` attend jusqu'à 180 s.
    test.setTimeout(600_000);
    await loginAsAdmin(page);
  });

  for (const f of FICHES) {
    test(`17.fiche-${f.etat} : les six onglets, console propre, axe, capture`, async ({ page }) => {
      const a = f.creer();
      await verifierFiche(page, a.id, f.etat);
    });
  }
});
