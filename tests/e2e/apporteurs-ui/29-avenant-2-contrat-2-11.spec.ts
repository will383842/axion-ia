// Parcours 29 — l'avenant n° 2 (contrat 2.11), PAR L'INTERFACE (bac à sable local) : la console le propose, la
// personne le lit à 360 px, coche les cases AU CLAVIER, accepte ; une autre le refuse. Le vrai moteur est branché.
//
// Prérequis du serveur (sinon la spec se SAUTE avec son motif, elle ne rougit pas) : `APPORTEURS_CONTRAT_2_11=true`
// ET une notice publique des personnes présentées qui annonce « trois ans à compter de » (la garde de
// `contrat2_11Actif`). Données fictives ; aucun e-mail réel. Aides : `outillage/monde-avenant.ts`.
import { execFileSync } from "node:child_process";

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { ADMIN_PREFIX, loginAsAdmin } from "../fixtures/admin-auth";
import { sauterSansBacASable } from "./outillage/bac-a-sable";
import { capture, refuserCookies, semer, type ApporteurSeme } from "./outillage/aides";

test.describe.configure({ timeout: 300_000 });
sauterSansBacASable();

interface LigneAvenant {
  numero: number;
  statut: string;
  versionDepart: string;
  versionCible: string;
  accepteAt: string | null;
  preuve: {
    cases: string[];
    casesDetail?: { cle: string; cochee: boolean; obligatoire: boolean }[];
    texteRempli: string;
  } | null;
}
function monde<T>(commande: string, arg: Record<string, unknown>): T {
  const sortie = execFileSync(
    "npx",
    ["tsx", "tests/e2e/apporteurs-ui/outillage/monde-avenant.ts", commande, JSON.stringify(arg)],
    { encoding: "utf8" },
  );
  return JSON.parse(sortie.trim().split("\n").pop()!) as T;
}
const lignes = (apporteurId: string) => monde<LigneAvenant[]>("lire", { apporteurId });

async function sansDebordement(page: Page): Promise<void> {
  const ecart = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(ecart).toBeLessThanOrEqual(0);
}
async function axe(page: Page): Promise<void> {
  // Défaut connu, hors de ce parcours : les tableaux du contrat lu défilent sans pouvoir recevoir le focus clavier
  // (`scrollable-region-focusable`, conteneur `.overflow-x-auto` de `ContratLisible`). Signalé dans le verdict ;
  // tout autre défaut axe fait rougir.
  const r = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa"])
    .disableRules(["scrollable-region-focusable"])
    .analyze();
  expect(
    r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`),
  ).toEqual([]);
}

/** La console propose l'avenant n° 2 : aperçu, puis confirmation (rien ne part sans ce second clic). */
async function proposerParLaConsole(page: Page, ap: ApporteurSeme): Promise<boolean> {
  await loginAsAdmin(page);
  await page.goto(`/fr/${ADMIN_PREFIX}/apporteurs/${ap.id}?onglet=contrat`, {
    waitUntil: "domcontentloaded",
  });
  // Le bloc doit être rendu avant de savoir si le n° 2 y est proposé.
  await expect(page.locator("#avenant")).toBeVisible();
  const proposer = page.getByRole("button", { name: "Proposer l'avenant n° 2 (version 2.11)" });
  if ((await proposer.count()) === 0) return false;
  await proposer.click();
  await page.getByRole("button", { name: /^Confirmer : proposer l'avenant n° 2/ }).click();
  await expect(page.getByRole("status").filter({ hasText: /avenant/i })).toBeVisible();
  return true;
}

let lire: ApporteurSeme;
let refuse: ApporteurSeme;
let allume = true;

test.describe.serial("@apporteur parcours 29 — avenant n° 2 (contrat 2.11)", () => {
  test.beforeAll(() => {
    lire = semer("avenant2-accepte");
    refuse = semer("avenant2-refuse");
    // Signés en 2.9 : éligibles au n° 2 sans passer par le n° 1.
    monde("version", { apporteurId: lire.id, version: "2.9" });
    monde("version", { apporteurId: refuse.id, version: "2.9" });
  });

  test("29.1 la console propose le n° 2 (aperçu puis confirmation)", async ({ page }) => {
    allume = await proposerParLaConsole(page, lire);
    test.skip(
      !allume,
      "Contrat 2.11 éteint sur ce serveur (APPORTEURS_CONTRAT_2_11 ou notice « trois ans »)",
    );
    const l = lignes(lire.id);
    expect(l).toHaveLength(1);
    expect(l[0]).toMatchObject({ numero: 1, statut: "propose", versionCible: "2.11" });
    expect(l[0]?.versionDepart).toBe("2.9");
    await capture(page, "p29-01-console-propose");
  });

  test.describe("lecture et acceptation à 360 px, au clavier", () => {
    test.use({ viewport: { width: 360, height: 740 } });

    test("29.2 la page se lit : résumé, avenant rempli, contrat, cases ; rien d'accepté sans les trois cases", async ({
      page,
    }) => {
      test.skip(!allume, "Contrat 2.11 éteint sur ce serveur");
      await page.goto(`${lire.lien}/avenant`, { waitUntil: "domcontentloaded" });
      await refuserCookies(page);
      await expect(page.getByText("Ce qui change").first()).toBeVisible();
      const corps = await page.locator("main").innerText();
      expect(corps).not.toMatch(/\{\{[A-Z_0-9]+\}\}|undefined|NaN|\[object Object\]|SHA-256/);
      // La date d'acceptation n'est pas encore connue : jamais celle du jour de lecture.
      expect(corps).toContain("date de votre acceptation");
      await expect(page.getByRole("group", { name: /./ }).first()).toBeVisible();
      await expect(page.getByRole("checkbox")).toHaveCount(4);
      await expect(page.getByRole("button", { name: "Accepter" })).toBeDisabled();
      await sansDebordement(page);
      await axe(page);
      await capture(page, "p29-02-lecture-360");
    });

    test("29.3 au clavier : trois cases obligatoires cochées, la quatrième laissée libre, puis Accepter", async ({
      page,
    }) => {
      test.skip(!allume, "Contrat 2.11 éteint sur ce serveur");
      await page.goto(`${lire.lien}/avenant`, { waitUntil: "domcontentloaded" });
      await refuserCookies(page);
      // Les cases sont contrôlées par React : cochées avant l'hydratation, elles seraient remises à zéro.
      await page.waitForLoadState("networkidle");
      const cases = page.getByRole("checkbox");
      await cases.first().focus();
      for (let i = 0; i < 3; i++) {
        await expect(cases.nth(i)).toBeFocused();
        await page.keyboard.press("Space");
        await expect(cases.nth(i)).toBeChecked();
        await page.keyboard.press("Tab");
      }
      await expect(cases.nth(3)).not.toBeChecked();
      const accepter = page.getByRole("button", { name: "Accepter" });
      await expect(accepter).toBeEnabled();
      await accepter.focus();
      await page.keyboard.press("Enter");
      await expect(page.getByText("Votre acceptation est bien reçue")).toBeVisible();
      await sansDebordement(page);

      const l = lignes(lire.id)[0];
      expect(l?.statut).toBe("accepte");
      expect(l?.preuve?.cases).toEqual(["resume_lu", "avenant_accepte", "article_14_accepte"]);
      expect(l?.preuve?.casesDetail?.map((c) => c.cochee)).toEqual([true, true, true, false]);
      // Le texte figé dans la preuve porte la VRAIE date, jamais la formule de lecture.
      expect(l?.preuve?.texteRempli).not.toContain("date de votre acceptation");
      await capture(page, "p29-03-acceptation-360");
    });

    test("29.4 rouvrir la page après l'acceptation : « bien reçue », aucune case", async ({
      page,
    }) => {
      test.skip(!allume, "Contrat 2.11 éteint sur ce serveur");
      await page.goto(`${lire.lien}/avenant`, { waitUntil: "domcontentloaded" });
      await refuserCookies(page);
      await expect(page.getByText("Votre acceptation est bien reçue")).toBeVisible();
      await expect(page.getByRole("checkbox")).toHaveCount(0);
    });

    test("29.5 le refus : confirmation, puis « Vous gardez votre version actuelle », sans conséquence", async ({
      page,
    }) => {
      test.skip(!allume, "Contrat 2.11 éteint sur ce serveur");
      await loginAsAdmin(page);
      await page.goto(`/fr/${ADMIN_PREFIX}/apporteurs/${refuse.id}?onglet=contrat`, {
        waitUntil: "domcontentloaded",
      });
      await page.getByRole("button", { name: "Proposer l'avenant n° 2 (version 2.11)" }).click();
      await page.getByRole("button", { name: /^Confirmer : proposer l'avenant n° 2/ }).click();
      await expect(page.getByRole("status").filter({ hasText: /avenant/i })).toBeVisible();

      await page.goto(`${refuse.lien}/avenant`, { waitUntil: "domcontentloaded" });
      await refuserCookies(page);
      await page.getByRole("button", { name: "Je préfère garder ma version actuelle" }).focus();
      await page.keyboard.press("Enter");
      await expect(page.getByText(/Confirmez-vous votre refus/)).toBeVisible();
      await page.getByRole("button", { name: "Oui, je refuse" }).focus();
      await page.keyboard.press("Enter");
      await expect(page.getByText("Vous gardez votre version actuelle")).toBeVisible();
      await sansDebordement(page);
      expect(lignes(refuse.id)[0]?.statut).toBe("decline");
      await capture(page, "p29-05-refus-360");
    });
  });
});
