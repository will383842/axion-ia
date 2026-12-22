// Aides communes aux trois fichiers du parcours 17 (console des apporteurs), bac à sable local :
// `17-console-toutes-les-pages`, `17-console-fiches-ouvertes` et `17-console-fiches-fermees`. Aucun test ici.
import { execFileSync } from "node:child_process";

import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

import { ADMIN_PREFIX } from "../../fixtures/admin-auth";
import { capturer } from "./campagne";

/** Joue `changer-statut.ts` (base locale seulement : le script refuse tout le reste). */
export function changerStatut(id: string, etat: "a_verifier" | "resilie" | "retire"): void {
  execFileSync("npx", ["tsx", "tests/e2e/apporteurs-ui/outillage/changer-statut.ts", id, etat], {
    encoding: "utf8",
    timeout: 120_000,
  });
}

/** Ouvre une page et vérifie tout ce qui doit l'être. */
export async function verifier(page: Page, url: string, nom: string): Promise<void> {
  const erreurs: string[] = [];
  const surConsole = (m: { type(): string; text(): string }): void => {
    if (m.type() !== "error") return;
    // Toute erreur de console est bloquante, violation de CSP comprise : aucun filtre.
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
    // Les aperçus d'e-mails sont isolés (`sandbox=""`, aucun script) : axe ne peut pas s'y injecter et Chromium
    // journalise chaque essai. Leur contenu est le HTML de l'e-mail, pas l'interface de la console.
    const axe = await new AxeBuilder({ page }).exclude("iframe[sandbox]").analyze();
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

/** Les six onglets de la fiche d'un apporteur, chacun vérifié comme une page. */
export async function verifierFiche(page: Page, id: string, etat: string): Promise<void> {
  for (const onglet of ["dossier", "contrat", "activite", "echanges", "reseau", "fin"])
    await verifier(
      page,
      `/fr/${ADMIN_PREFIX}/apporteurs/${id}?onglet=${onglet}`,
      `fiche-${etat}-${onglet}`,
    );
}
