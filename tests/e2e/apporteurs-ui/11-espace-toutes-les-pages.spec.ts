// Parcours 11 — l'espace apporteur, TOUTES les pages du menu, en bureau et en téléphone, puis la
// déconnexion. Données 100 % fictives (apporteur semé par `monde.ts`).
//
// Pour chaque page : statut 200, titre (h1) visible, aucun « undefined » / « NaN » / « Error » à
// l'écran, aucune erreur console, le menu mène bien à la page (clic réel), capture pleine page
// `test-results/espace-<page>-<bureau|mobile>.png` (artefact de la CI).
//
// Exécution : bac à sable (`APPORTEUR_BAC_A_SABLE=1`) OU, en CI, base locale d'e2e (Gate B). Les gardes
// de `monde.ts` restent entières dans les deux cas : base locale ET nom de base `e2e`/`test`/`bac`.
// Les interrupteurs APPORTEUR_MES_COMMISSIONS_ENABLED et APPORTEUR_CHALLENGES_ESPACE_ENABLED doivent
// être à "true" (ils ouvrent commissions, stats, factures et challenge).
import { mkdirSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { refuserCookies } from "./outillage/aides";
import { apporteurMonde, type ApporteurMonde } from "./outillage/campagne";

const enCi = !!process.env["CI"];
const baseLocaleE2e = (() => {
  try {
    const u = new URL(process.env["DATABASE_URL"] ?? "");
    return ["localhost", "127.0.0.1"].includes(u.hostname) && /(e2e|test|bac)/i.test(u.pathname);
  } catch {
    return false;
  }
})();
// En CI sur la base d'e2e locale, le bac à sable est déclaré ici (les enfants `monde.ts` héritent de
// l'environnement) ; partout ailleurs il faut le poser à la main.
if (enCi && baseLocaleE2e && process.env["APPORTEUR_BAC_A_SABLE"] === undefined) {
  process.env["APPORTEUR_BAC_A_SABLE"] = "1";
}
test.skip(
  process.env["APPORTEUR_BAC_A_SABLE"] !== "1",
  "bac à sable seulement : poser APPORTEUR_BAC_A_SABLE=1 (ou CI sur la base d'e2e locale)",
);
test.describe.configure({ timeout: 180_000 });

const DOSSIER_CAPTURES = "test-results";

interface PageEspace {
  cle: string;
  menu: string; // libellé du lien dans le menu
  chemin: string; // suffixe sous l'espace
  entete?: boolean; // sur téléphone, le lien est dans la barre du haut (pas dans les onglets du bas)
}
const PAGES: PageEspace[] = [
  { cle: "accueil", menu: "Accueil", chemin: "" },
  { cle: "entreprises", menu: "Entreprises", chemin: "/entreprises" },
  { cle: "commissions", menu: "Commissions", chemin: "/mes-commissions" },
  { cle: "stats", menu: "Stats", chemin: "/stats" },
  { cle: "challenge", menu: "Challenge", chemin: "/challenge" },
  { cle: "documents", menu: "Documents", chemin: "/documents" },
  { cle: "factures", menu: "Factures", chemin: "/factures", entete: true },
  { cle: "aide", menu: "Aide", chemin: "/aide", entete: true },
];
const FORMATS = [
  { nom: "bureau", viewport: { width: 1280, height: 900 } },
  { nom: "mobile", viewport: { width: 390, height: 844 } },
] as const;

const INTERDITS = [/\bundefined\b/, /\bNaN\b/, /\bError\b/];

let ap: ApporteurMonde;
test.beforeAll(() => {
  mkdirSync(DOSSIER_CAPTURES, { recursive: true });
  ap = apporteurMonde("toutes-pages");
});

function surveiller(page: Page): string[] {
  const erreurs: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error") erreurs.push(`console: ${m.text()}`);
  });
  page.on("pageerror", (e) => erreurs.push(`pageerror: ${e.message}`));
  return erreurs;
}

async function lienDuMenu(page: Page, p: PageEspace, mobile: boolean) {
  if (mobile && p.entete)
    return page.locator("header").getByRole("link", { name: p.menu, exact: true });
  return page
    .getByRole("navigation", { name: "Navigation de l'espace" })
    .getByRole("link", { name: p.menu, exact: true });
}

for (const f of FORMATS) {
  test.describe(`@apporteur parcours 11 — espace, ${f.nom}`, () => {
    test.use({ viewport: f.viewport });

    for (const p of PAGES) {
      test(`${f.nom} : « ${p.menu} » (clic dans le menu)`, async ({ page }) => {
        const erreurs = surveiller(page);
        await page.goto(ap.lien, { waitUntil: "domcontentloaded" });
        await refuserCookies(page);
        let statut = 200;
        if (p.chemin !== "") {
          const lien = await lienDuMenu(page, p, f.nom === "mobile");
          await expect(lien).toBeVisible();
          const [reponse] = await Promise.all([
            page.waitForResponse(
              (r) =>
                r.request().resourceType() === "document" &&
                r.url().endsWith(`${ap.lien}${p.chemin}`),
            ),
            lien.click(),
          ]);
          statut = reponse.status();
          await page.waitForURL(new RegExp(`${p.chemin}$`));
        } else {
          const r = await page.goto(ap.lien, { waitUntil: "domcontentloaded" });
          statut = r?.status() ?? 0;
        }
        expect(statut, `${p.cle} ${f.nom}`).toBe(200);
        const titre = page.locator("main h1").first();
        await expect(titre).toBeVisible();
        expect((await titre.innerText()).trim().length).toBeGreaterThan(0);
        if (p.chemin !== "") {
          const courant = await lienDuMenu(page, p, f.nom === "mobile");
          // Les icônes de l'en-tête (téléphone) n'ont pas d'état « page courante » : l'adresse fait foi.
          if (f.nom === "mobile" && p.entete)
            await expect(page).toHaveURL(new RegExp(`${p.chemin}$`));
          else
            await expect(courant, "entrée du menu = page courante").toHaveAttribute(
              "aria-current",
              "page",
            );
        }
        await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => undefined);
        const corps = await page.locator("body").innerText();
        for (const motif of INTERDITS)
          expect(corps, `${p.cle} ${f.nom} : ${motif}`).not.toMatch(motif);
        await page.screenshot({
          path: `${DOSSIER_CAPTURES}/espace-${p.cle}-${f.nom}.png`,
          fullPage: true,
        });
        expect(erreurs, `erreurs console sur ${p.cle} (${f.nom})`).toEqual([]);
      });
    }
  });
}

test.describe("@apporteur parcours 11 — déconnexion", () => {
  for (const f of FORMATS) {
    test(`${f.nom} : Quitter → « Retrouver mon espace », l'ancien lien ne donne plus accès`, async ({
      browser,
    }) => {
      const a = apporteurMonde(`quitter-${f.nom}`);
      const ctx = await browser.newContext({ viewport: f.viewport });
      const page = await ctx.newPage();
      await page.goto(a.lien, { waitUntil: "domcontentloaded" });
      await refuserCookies(page);
      const bouton = page.getByRole("button", {
        name: f.nom === "mobile" ? "Quitter" : "Se déconnecter",
        exact: true,
      });
      await expect(bouton).toBeVisible();
      await bouton.click();
      await page.waitForURL(/\/apporteur\/dossier\/retrouver\?deconnecte=1/);
      await expect(
        page.getByRole("heading", { name: /Retrouver mon espace|Recevoir mon lien/ }),
      ).toBeVisible();
      await expect(page).toHaveTitle(/Retrouver mon espace/);
      await page.screenshot({
        path: `${DOSSIER_CAPTURES}/espace-deconnexion-${f.nom}.png`,
        fullPage: true,
      });
      const ancien = await page.goto(a.lien, { waitUntil: "domcontentloaded" });
      expect(ancien?.status(), "l'ancien lien est refusé").not.toBe(200);
      await ctx.close();
    });
  }
});
