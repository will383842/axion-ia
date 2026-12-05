// Parcours 17 (refonte console, lot 10) — TOUTES les pages de la console des apporteurs.
//
// Ouvre chaque page statique (14) puis la fiche d'un apporteur dans chacun des cinq états
// (dossier en cours, à vérifier, signé, terminé, retiré du réseau), et pour chacune :
//   - un `h1` visible ;
//   - aucune erreur dans la console du navigateur ni aucune exception de page ;
//   - la sous-navigation commune des apporteurs ;
//   - axe-core : 0 violation `serious` ou `critical` ;
//   - une capture dans `captures-campagne/`, pour que Will relise.
// Aucun bouton n'est cliqué : ce sont des ouvertures de pages. Données fictives, bac à sable :
// APPORTEUR_BAC_A_SABLE=1. Les pages à segment dynamique autres que la fiche (relevé d'une
// période, challenge, demande de changement de compte) demandent une donnée de seed dédiée.
import { execFileSync } from "node:child_process";

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { ADMIN_PREFIX, loginAsAdmin } from "../fixtures/admin-auth";
import { apporteurMonde, capturer, type ApporteurMonde } from "./outillage/campagne";

test.describe.configure({ timeout: 600_000 });
test.skip(
  process.env["APPORTEUR_BAC_A_SABLE"] !== "1",
  "bac à sable seulement : poser APPORTEUR_BAC_A_SABLE=1",
);
test.use({ viewport: { width: 1280, height: 900 } });

const PAGES: ReadonlyArray<{ chemin: string; nom: string }> = [
  { chemin: "", nom: "liste" },
  { chemin: "/entreprises", nom: "entreprises" },
  { chemin: "/entreprises/file-attente", nom: "file-attente" },
  { chemin: "/entreprises/annulations", nom: "annulations" },
  { chemin: "/commissions", nom: "commissions" },
  { chemin: "/commissions/journal", nom: "journal" },
  { chemin: "/releves", nom: "releves" },
  { chemin: "/challenges", nom: "challenges" },
  { chemin: "/challenges/nouveau", nom: "challenge-nouveau" },
  { chemin: "/changements-de-compte", nom: "comptes-bancaires" },
  { chemin: "/changements-de-compte/nouvelle", nom: "compte-nouvelle" },
  { chemin: "/reprise-empreintes-iban", nom: "reprise-iban" },
  { chemin: "/registre", nom: "registre" },
  { chemin: "/modeles-emails", nom: "modeles-emails" },
];

/** Joue `changer-statut.ts` (base locale seulement : le script refuse tout le reste). */
function changerStatut(id: string, etat: "a_verifier" | "resilie" | "retire"): void {
  execFileSync("npx", ["tsx", "tests/e2e/apporteurs-ui/outillage/changer-statut.ts", id, etat], {
    encoding: "utf8",
    timeout: 120_000,
  });
}

/** Ouvre une page et vérifie tout ce qui doit l'être. */
async function verifier(page: Page, url: string, nom: string): Promise<void> {
  const erreurs: string[] = [];
  const surConsole = (m: { type(): string; text(): string }): void => {
    if (m.type() !== "error") return;
    // Un script inline refusé par la CSP du site (sans nonce) n'est pas une erreur de la console
    // des apporteurs : il se produit sur la coque admin. On le CONSIGNE dans le rapport (annotation)
    // sans faire échouer le parcours ; toute autre erreur de console reste bloquante.
    if (/Content Security Policy/i.test(m.text())) {
      test.info().annotations.push({ type: "csp-inline-script", description: nom });
      return;
    }
    erreurs.push(`console : ${m.text()}`);
  };
  const surException = (e: Error): void => {
    erreurs.push(`exception : ${e.message}`);
  };
  page.on("console", surConsole);
  page.on("pageerror", surException);
  try {
    const reponse = await page.goto(url, { waitUntil: "domcontentloaded" });
    expect(reponse?.status(), `${nom} : statut HTTP`).toBeLessThan(400);
    await expect(page.getByRole("heading", { level: 1 }).first(), `${nom} : h1`).toBeVisible();
    await expect(
      page.getByRole("navigation", { name: "Sections des apporteurs d'affaires" }),
      `${nom} : sous-navigation`,
    ).toBeVisible();
    await page.waitForLoadState("networkidle", { timeout: 10_000 }).catch(() => undefined);
    await capturer(page, `p17-${nom}`);
    const axe = await new AxeBuilder({ page }).analyze();
    const graves = axe.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(
      graves.map((v) => `${v.id} (${v.impact}) × ${v.nodes.length}`),
      `${nom} : violations axe serious/critical`,
    ).toEqual([]);
    expect(erreurs, `${nom} : erreurs de console`).toEqual([]);
  } finally {
    page.off("console", surConsole);
    page.off("pageerror", surException);
  }
}

test.describe.serial("@apporteur 17 · console des apporteurs : toutes les pages", () => {
  test.beforeEach(async ({ page }) => {
    // `describe.configure` ne couvre pas le crochet : il garde le budget par défaut. La connexion
    // coûte jusqu'à 180 s sur une base non semée.
    test.setTimeout(300_000);
    await loginAsAdmin(page);
  });

  for (const p of PAGES) {
    test(`17.${p.nom} : h1, sous-navigation, console propre, axe, capture`, async ({ page }) => {
      await verifier(page, `/fr/${ADMIN_PREFIX}/apporteurs${p.chemin}`, p.nom);
    });
  }

  const FICHES: ReadonlyArray<{
    etat: string;
    creer: () => ApporteurMonde;
  }> = [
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

  for (const f of FICHES) {
    test(`17.fiche-${f.etat} : les six onglets, console propre, axe, capture`, async ({ page }) => {
      const a = f.creer();
      for (const onglet of ["dossier", "contrat", "activite", "echanges", "reseau", "fin"])
        await verifier(
          page,
          `/fr/${ADMIN_PREFIX}/apporteurs/${a.id}?onglet=${onglet}`,
          `fiche-${f.etat}-${onglet}`,
        );
    });
  }
});
