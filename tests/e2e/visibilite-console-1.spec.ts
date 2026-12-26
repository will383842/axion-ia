// Console « Visibilité », essai partie 1 : Santé (alertes, liens « Voir le détail », journal, pages
// témoins) et Exploration (heure par heure, plans du site), à l'ordinateur et à 390 px.
//
// Complète `visibilite-console.spec.ts`. Ne touche ni les tables de la Search Console ni l'inventaire
// (ce fichier-là les pose et les vide) : seulement des relevés que lui ne lit pas, retirés en partant.
import { execFileSync } from "node:child_process";

import { expect, test, type BrowserContext, type Page } from "@playwright/test";

import { ADMIN_PREFIX, baseSemeeAttendue, loginAsAdmin } from "./fixtures/admin-auth";
import { motifDeSautHorsCi } from "./fixtures/saut-ou-echec";
import { baseLocaleDeTest } from "./fixtures/visibilite-donnees";
import {
  PRINCIPAL_ALLUME,
  demarrerServeurAllume,
  type ServeurAllume,
} from "./fixtures/visibilite-serveur";

test.describe.configure({ timeout: 300_000 });

const PORT = 3102;
const BASE_URL = PRINCIPAL_ALLUME
  ? (process.env["E2E_BASE_URL"] ?? "http://localhost:3000")
  : `http://localhost:${PORT}`;
const BASE = `/fr/${ADMIN_PREFIX}/content-gen/pilotage`;
const CLES = [
  "seo:alertes:etats",
  "seo:plans-du-site",
  "seo:pages-temoins",
  "seo:pages-temoins-verif",
  "exploration_maison",
  "robots_ia_404",
];
const LISTE = CLES.map((c) => `'${c}'`).join(",");

function sql(requete: string): void {
  const brut = process.env["DATABASE_URL"];
  if (!baseLocaleDeTest(brut)) throw new Error("base non locale ou hors bac à sable : refus");
  const u = new URL(brut as string);
  u.search = "";
  execFileSync("psql", [u.toString(), "-v", "ON_ERROR_STOP=1", "-q", "-c", requete], {
    stdio: ["ignore", "ignore", "pipe"],
  });
}

function retirer(): void {
  sql(`DELETE FROM content_gen_config WHERE key IN (${LISTE});`);
}

function poser(): void {
  retirer();
  const maintenant = new Date().toISOString();
  const jour = maintenant.slice(0, 10);
  const alerte = { etat: "en_cours", premiereLe: maintenant, derniereLe: maintenant, renvois: 1 };
  const valeurs: Record<string, unknown> = {
    "seo:alertes:etats": {
      version: 1,
      fausses: 0,
      alertes: { "e2e-1": { ...alerte, titre: "E2E alerte d'essai" } },
    },
    "seo:plans-du-site": {
      leJour: jour,
      plans: { "/sitemaps/e2e.xml": { releves: [{ jour, part: 0.5 }] } },
    },
    exploration_maison: {
      mesureLe: maintenant,
      jours: [jour],
      joursIncomplets: 1,
      cloudflareDeclare: [200, 301, 304, 308, 403, 404, 410, 500].map((code) => ({
        date: jour,
        robot: "googlebot",
        code,
        nombre: 1234,
      })),
    },
    robots_ia_404: {
      mesureLe: maintenant,
      jours: [jour],
      joursIncomplets: 1,
      robots: [
        {
          robot: "meta-externalagent",
          total: 45,
          gabarits: [
            { gabarit: "/api/markdown/faq/*", nombre: 40 },
            { gabarit: "/_next/*/*/*", nombre: 5 },
          ],
        },
      ],
    },
    "seo:pages-temoins-verif": { verifieLe: maintenant, sha: "e2e", motif: "releve_fait" },
    "seo:pages-temoins": {
      sha: "e2e",
      releveLe: maintenant,
      pages: {},
      motifs: {},
      dernier: {
        precedentSha: "e2e0",
        illisibles: 0,
        alerte: false,
        comparaison: {
          comparees: 2,
          regressions: 1,
          exemples: [{ chemin: "/fr/e2e", genre: "jsonld" }],
        },
      },
    },
  };
  for (const [cle, v] of Object.entries(valeurs)) {
    sql(
      `INSERT INTO content_gen_config (id, key, value, "updatedAt") VALUES (gen_random_uuid()::text, '${cle}', '${JSON.stringify(v).replace(/'/g, "''")}'::jsonb, now());`,
    );
  }
}

const principal = (page: Page) => page.locator("main");

async function ouvrir(page: Page, onglet: string): Promise<void> {
  await page.goto(`${BASE}?onglet=${onglet}`, { waitUntil: "domcontentloaded" });
  await expect(page.locator("h1").first()).toHaveText("Visibilité");
}

test.describe.serial("Visibilité, essai 1 : Santé et Exploration @visibilite", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "Chromium suffit.");
  test.use({ baseURL: BASE_URL });

  let serveur: ServeurAllume | null = null;
  let contexte: BrowserContext | undefined;
  let page: Page;
  let motifDeSaut: string | null = null;

  test.beforeAll(async ({ browser }) => {
    // `describe.configure` ne vaut pas pour un crochet (30 s par défaut) : serveur (150 s) puis connexion (180 s).
    test.setTimeout(360_000);
    if (!baseLocaleDeTest()) {
      motifDeSaut = motifDeSautHorsCi("Base d'e2e locale requise pour poser les relevés d'essai.");
      return;
    }
    serveur = await demarrerServeurAllume(ADMIN_PREFIX, PORT);
    if (serveur === null) {
      motifDeSaut = motifDeSautHorsCi("Aucun build ni serveur allumé disponible.");
      return;
    }
    poser();
    contexte = await browser.newContext({ baseURL: BASE_URL });
    page = await contexte.newPage();
    try {
      // Session partagée : le nombre de connexions par compte est limité pour toute la tranche.
      await loginAsAdmin(page);
    } catch (e) {
      if (baseSemeeAttendue()) throw e;
      motifDeSaut = "Base non semée : connexion admin impossible.";
    }
  });

  test.beforeEach(() => {
    test.skip(motifDeSaut !== null, motifDeSaut ?? "");
  });

  test.afterAll(async () => {
    if (serveur !== null) retirer();
    await contexte?.close();
    await serveur?.arreter();
  });

  test("alertes : envoi en échec dit clairement, puis clavier et double clic", async () => {
    await ouvrir(page, "sante");
    const alerte = principal(page).locator("li", { hasText: "E2E alerte d'essai" });
    await expect(alerte).toContainText("détectée le ");

    // Erreur d'envoi : l'action n'atteint pas le serveur.
    await page.route("**/content-gen/pilotage**", (r) =>
      r.request().method() === "POST" ? r.abort() : r.continue(),
    );
    await alerte.getByRole("button", { name: "Vue", exact: true }).click();
    await expect(
      principal(page).getByRole("alert").filter({ hasText: "Rien n'a été enregistré" }),
    ).toBeVisible();
    await page.unroute("**/content-gen/pilotage**");

    // Double clic sur « Réglée » : la confirmation reste à donner.
    await ouvrir(page, "sante");
    await alerte.getByRole("button", { name: "Réglée", exact: true }).dblclick();
    const confirmer = alerte.getByRole("button", { name: "Confirmer : réglée" });
    await expect(confirmer).toBeEnabled();
    await expect(principal(page).getByText("c'est enregistré")).toHaveCount(0);

    // Au clavier : Entrée gardée enfoncée (répétition) demande la confirmation, sans la donner.
    await ouvrir(page, "sante");
    await alerte.getByRole("button", { name: "Réglée", exact: true }).focus();
    await page.keyboard.down("Enter");
    await expect(confirmer).toBeFocused();
    await page.keyboard.down("Enter");
    await page.keyboard.down("Enter");
    await page.keyboard.up("Enter");
    await expect(confirmer).toBeEnabled();
    await expect(principal(page).getByText("c'est enregistré")).toHaveCount(0);

    // Un nouvel appui sur Entrée confirme.
    await confirmer.focus();
    await page.keyboard.press("Enter");
    await expect(
      principal(page).getByRole("status").filter({ hasText: "marquée « réglée »" }),
    ).toBeVisible();
    await ouvrir(page, "sante");
    await expect(alerte).toContainText("Réglée");
  });

  test("pages témoins en français ; chaque « Voir le détail » ouvre un onglet existant", async () => {
    await ouvrir(page, "sante");
    await expect(principal(page)).toContainText("/fr/e2e : données structurées disparues");
    const liens = await principal(page)
      .getByRole("link", { name: "Voir le détail" })
      .evaluateAll((l) => l.map((a) => a.getAttribute("href") ?? ""));
    expect(liens.length).toBeGreaterThan(5);
    for (const href of new Set(liens)) {
      expect(href).toMatch(
        /\?onglet=(sante|prospects|google|exploration|ia-bing|equipe|depenses|indexation)/,
      );
      const r = await page.request.get(href);
      expect(r.status(), href).toBe(200);
      const ancre = href.split("#")[1] ?? "";
      expect(ancre, `${href} : pas de section`).not.toBe("");
      expect((await r.text()).split(` id="${ancre}"`).length - 1, href).toBe(1);
    }
  });

  test("« Voir le détail » : un clic amène la bonne section sous les yeux", async () => {
    await ouvrir(page, "sante");
    await expect(principal(page).locator("[data-domaine='equipe']")).toBeVisible();
    const cartes = await principal(page)
      .locator("[data-domaine]")
      .evaluateAll((l) => l.map((c) => c.getAttribute("data-domaine") ?? ""));
    expect(cartes.length).toBeGreaterThanOrEqual(10);
    for (const cle of cartes) {
      await ouvrir(page, "sante");
      const lien = principal(page)
        .locator(`[data-domaine='${cle}']`)
        .getByRole("link", { name: "Voir le détail" });
      const ancre = ((await lien.getAttribute("href")) ?? "").split("#")[1] ?? "";
      await lien.click();
      await expect(page).toHaveURL(new RegExp(`#${ancre}$`));
      // Le défilement est animé : la mesure attend que la section ne bouge plus.
      const [haut, barre] = await page.evaluate(async (id) => {
        const haut = () => document.getElementById(id)?.getBoundingClientRect().top ?? NaN;
        for (let avant = NaN, stable = 0; stable < 5;) {
          await new Promise((ok) => setTimeout(ok, 100));
          stable = haut() === avant ? stable + 1 : 0;
          avant = haut();
        }
        const barre = document.querySelector(".admin-topbar")?.getBoundingClientRect().bottom;
        return [haut(), barre ?? 0];
      }, ancre);
      await expect(page.locator(`#${ancre}`), cle).toBeInViewport();
      // Pas glissée sous la barre du haut, qui reste collée.
      expect(haut, `${cle} : sous la barre du haut`).toBeGreaterThanOrEqual((barre ?? 0) - 1);
    }
  });

  test("passage inconnu mais données du jour : la carte donne leur date, sans passer au vert", async () => {
    await ouvrir(page, "sante");
    const jour = new Intl.DateTimeFormat("fr-FR", {
      timeZone: "Europe/Paris",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    }).format(new Date());
    // Aucun worker ne tourne pendant l'essai : l'issue du passage est inconnue.
    const carte = principal(page).locator("[data-domaine='exploration']");
    await expect(carte).toContainText(`Dernières données : ${jour}`);
    await expect(carte).toContainText(/indisponible/i);
    await expect(carte).not.toContainText("Pas encore de relevé réussi");
  });

  test("interrupteurs : carte repliée, ouverte au clavier, sans bouton, « inconnu » sans relevé", async () => {
    await ouvrir(page, "sante");
    const carte = principal(page).locator("details", { hasText: "CONTENT_PILOTAGE_SEO" });
    const tableau = carte.getByRole("table");
    await expect(tableau).toBeHidden();
    await carte.locator("summary").press("Enter");
    await expect(tableau).toBeVisible();
    // Aucun worker ne tourne pendant l'essai : le site se connaît, le worker reste « inconnu ».
    const ligne = tableau.getByRole("row", { name: /CONTENT_PILOTAGE_SEO/ });
    await expect(ligne.getByRole("cell").nth(1)).toHaveText("allumé");
    await expect(ligne.getByRole("cell").nth(2)).toHaveText("inconnu");
    await expect(carte.locator("button, form, input, a")).toHaveCount(0);
  });

  test("390 px : Santé et Exploration ne débordent pas ; dates des plans en français", async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    try {
      for (const onglet of ["sante", "exploration"]) {
        await ouvrir(page, onglet);
        const debord = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(debord, onglet).toBeLessThanOrEqual(1);
      }
      await expect(principal(page)).toContainText(/Dernier relevé : \d\d\/\d\d\/\d{4}\./);
      await expect(principal(page)).toContainText("Contrôles automatiques et accessibilité");
      // Passages des robots : huit codes de réponse tiennent (le tableau défile, pas la page).
      const robots = principal(page).locator("section[aria-labelledby='expl-robots']");
      await expect(robots.getByRole("row", { name: /Googlebot/ })).toBeVisible();
      await expect(robots).toContainText("1 jour incomplet, non compté");
      await expect(robots).toContainText("non vérifié");
      // 404 par robot : les formes d'adresses les plus demandées, et leur nombre.
      const introuvables = principal(page).locator("section[aria-labelledby='expl-robots-404']");
      const meta = introuvables.getByRole("row", { name: /meta-externalagent/ });
      await expect(meta).toContainText("/api/markdown/faq/* : 40");
      await expect(meta).toContainText("/_next/*/*/* : 5");
      await expect(introuvables).toContainText("Jours incomplets, non comptés : 1");
    } finally {
      await page.setViewportSize({ width: 1280, height: 720 });
    }
  });
});
