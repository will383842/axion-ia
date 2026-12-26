// Console « Visibilité » (`/content-gen/pilotage`, 7 onglets) — parcours de bout en bout, fiche C-UI.
//
// Ce que la suite parcourt, dans l'ordre où une personne le ferait :
//   1. le menu de gauche → « Visibilité » ; chaque onglet s'ouvre (titre, fil d'Ariane, onglet courant,
//      aucune erreur console, aucune réponse 5xx, accessibilité de base sous axe) ;
//   2. l'écran dans ses TROIS états de données : interrupteur éteint, allumé SANS donnée (aucun chiffre
//      reçu → « indisponible », jamais 0), allumé AVEC données (cartes de chiffres, liste « À faire
//      maintenant ») ;
//   3. les droits : un rôle sans droit « argent » (éditeur) ne voit pas les coûts (`voitLArgent`) ; un
//      lecteur est refusé ; les anciennes valeurs de `?onglet=` ouvrent le bon onglet.
//
// 🔑 DEUX ÉTATS DU SERVEUR, UN SEUL JEU DE TESTS. L'interrupteur `CONTENT_PILOTAGE_SEO` est lu par le serveur.
// Gate B lance `pnpm start` sans lui (état « éteint ») : les parcours « éteint » y tournent sur le serveur
// de la suite. Les parcours « allumé » tournent sur un SECOND serveur démarré par la spec
// (`fixtures/visibilite-serveur.ts`, port 3101, même base) — ou sur le principal quand il est déjà allumé.
// Sans build ni serveur allumé, ils se sautent avec leur motif écrit en local, et ÉCHOUENT en CI (`fixtures/saut-ou-echec.ts`).
//
// Ce que cette spec NE fait pas : l'onglet Exploration (K6) n'est vérifié que dans son état vide
// (« Inventaire indisponible ») ; ses chiffres sont couverts par les tests unitaires. Prospects (C7c) a son contenu :
// la spec vérifie ses titres, pas ses chiffres.
//
// Pré-requis : serveur sur une base SEMÉE (`pnpm db:seed`), `ADMIN_SEED_*` ; comptes de rôle (éditeur,
// lecteur) créés par `apporteurs-ui/outillage/monde.ts`, donc bac à sable armé (CI sur la base d'e2e locale).
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";

import { armerBacASable } from "./apporteurs-ui/outillage/bac-a-sable";
import { compteAdmin, type RoleAdmin } from "./apporteurs-ui/outillage/campagne";
import { ADMIN_PREFIX, baseSemeeAttendue, loginAsAdmin } from "./fixtures/admin-auth";
import {
  baseLocaleDeTest,
  poserChiffresGoogle,
  poserEssaiExplorees,
  poserImportEnEchec,
  poserRapportEquipe,
  poserReleves,
  retirerChiffresGoogle,
  retirerRapportEquipe,
  retirerReleves,
} from "./fixtures/visibilite-donnees";
import { motifDeSautHorsCi } from "./fixtures/saut-ou-echec";
import {
  BASE_ALLUME,
  PRINCIPAL_ALLUME,
  demarrerServeurAllume,
  type ServeurAllume,
} from "./fixtures/visibilite-serveur";

test.describe.configure({ timeout: 300_000 });

const BASE = `/fr/${ADMIN_PREFIX}/content-gen/pilotage`;

const ONGLETS = [
  { cle: "sante", libelle: "Santé" },
  { cle: "prospects", libelle: "Prospects" },
  { cle: "google", libelle: "Google" },
  { cle: "exploration", libelle: "Exploration" },
  { cle: "ia-bing", libelle: "IA et Bing" },
  { cle: "equipe", libelle: "Équipe" },
  { cle: "depenses", libelle: "Dépenses" },
] as const;

/** Ce que chaque onglet doit montrer, serveur ÉTEINT (état de Gate B). */
const CONTENU_ETEINT: Readonly<Record<(typeof ONGLETS)[number]["cle"], RegExp>> = {
  sante: /Fiabilité des chiffres[\s\S]*Suivi éteint/,
  prospects:
    /Audience du site[\s\S]*Pages d'arrivée[\s\S]*Rendez-vous reliés[\s\S]*Demandes de contact/,
  google: /Suivi éteint/,
  exploration: /Inventaire indisponible[\s\S]*rien n'est perdu/,
  "ia-bing": /Note de citabilité[\s\S]*Robots d'IA[\s\S]*Bing[\s\S]*IndexNow/,
  equipe: /Suivi éteint/,
  depenses: /Mis à jour le[\s\S]*Appels facturés par poste[\s\S]*Équipe d'agents/,
};

/** Erreurs console, exceptions de page et réponses 5xx de la page, jusqu'à l'appel de `verifier()`. */
function surveiller(page: Page): { verifier(contexte: string): void } {
  const erreurs: string[] = [];
  page.on("console", (m) => {
    if (m.type() !== "error") return;
    // Seule exception : l'avertissement d'hydratation du bandeau de consentement (`hidden` posé par son
    // script en ligne avant l'hydratation, cf. CookieConsent.tsx « SCRIPT_AVANT_HYDRATATION »). Il ne
    // paraît que sous `next dev`, et sur TOUTES les pages dès qu'un choix est enregistré — ce que
    // `loginAsAdmin` fait en refusant les cookies. Tout autre message de ce type reste une erreur.
    const texte = m.text();
    if (texte.includes("A tree hydrated") && texte.includes("cookie-consent-banner")) return;
    erreurs.push(`console (${page.url()}) : ${m.text().slice(0, 600)}`);
  });
  page.on("pageerror", (e) => erreurs.push(`exception : ${e.message.slice(0, 240)}`));
  page.on("response", (r) => {
    if (r.status() >= 500) erreurs.push(`HTTP ${r.status()} : ${r.url().slice(0, 160)}`);
  });
  return {
    verifier(contexte) {
      expect(erreurs, `erreurs console ou 5xx sur ${contexte}`).toEqual([]);
    },
  };
}

async function connecter(page: Page, role?: RoleAdmin): Promise<void> {
  try {
    if (role === undefined) {
      await loginAsAdmin(page);
    } else {
      const c = compteAdmin(role);
      await loginAsAdmin(page, { email: c.email, password: c.motDePasse, sansCachePartage: true });
    }
  } catch (e) {
    if (baseSemeeAttendue()) throw e;
    test.skip(true, "Base non semée : connexion admin impossible.");
  }
}

async function ouvrir(page: Page, onglet?: string, base: string = BASE): Promise<void> {
  const url = onglet === undefined ? base : `${base}?onglet=${onglet}`;
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await expect(page.locator("h1").first()).toHaveText("Visibilité");
}

/** Texte de la zone principale (sans le menu de gauche). */
const principal = (page: Page) => page.locator("main");

/** La base d'e2e n'est pas forcément vide : le message d'absence OU le tableau des relevés. */
async function videOuTableau(page: Page, vide: string, tableau: RegExp): Promise<void> {
  const zone = principal(page);
  await expect(
    zone
      .getByText(vide)
      .or(zone.getByRole("table", { name: tableau }))
      .first(),
  ).toBeVisible();
}

/** Axe sur la page courante : zéro violation `serious`/`critical` (même seuil que `a11y-admin`). */
async function axeSansViolationGrave(page: Page, contexte: string): Promise<void> {
  await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => undefined);
  const resultat = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
    .analyze();
  const graves = resultat.violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical",
  );
  expect(
    graves.map((v) => ({
      id: v.id,
      impact: v.impact,
      cibles: v.nodes.slice(0, 3).map((n) => n.target.join(" ")),
    })),
    `0 violation serious/critical attendue sur ${contexte}`,
  ).toEqual([]);
}

/** Parcours communs : les sept onglets s'ouvrent, avec leur fil d'Ariane et sans erreur. */
async function parcourirLesOnglets(
  page: Page,
  contenu: Readonly<Record<string, RegExp>>,
  avecAxe = true,
): Promise<void> {
  const veille = surveiller(page);
  await ouvrir(page);
  const barre = page.locator(".admin-filter-tabs");
  for (const o of ONGLETS) {
    await barre.getByRole("link", { name: o.libelle, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`[?&]onglet=${o.cle}$`));
    await expect(page.locator("h1").first()).toHaveText("Visibilité");
    // L'onglet courant est annoncé aux lecteurs d'écran, et lui seul.
    await expect(barre.locator("[aria-current='page']")).toHaveText(o.libelle);
    await expect(barre.locator("[aria-current='page']")).toHaveCount(1);
    // Fil d'Ariane : Console › Visibilité (dernier maillon non cliquable, marqué page courante).
    const fil = page.getByRole("navigation", { name: "Fil d'Ariane" });
    await expect(fil.getByRole("link", { name: "Console" })).toHaveAttribute(
      "href",
      `/fr/${ADMIN_PREFIX}`,
    );
    await expect(fil.locator("[aria-current='page']")).toHaveText("Visibilité");
    await expect(principal(page)).toContainText(contenu[o.cle] as RegExp);
    if (avecAxe) await axeSansViolationGrave(page, `${BASE}?onglet=${o.cle}`);
  }
  veille.verifier("les sept onglets");
}

// ─────────────────────────────────────────────────────────────────────────────────────────────────
// 1. Serveur ÉTEINT (celui de Gate B)
// ─────────────────────────────────────────────────────────────────────────────────────────────────
test.describe.serial("Visibilité — interrupteur éteint @visibilite", () => {
  test.skip(
    PRINCIPAL_ALLUME,
    "Le serveur de la suite est allumé (CONTENT_PILOTAGE_SEO=true) : l'état éteint n'y existe pas.",
  );
  test.skip(({ browserName }) => browserName !== "chromium", "Chromium suffit.");

  // Une seule connexion pour tout le bloc : la connexion admin coûte ~25 s sous Gate B (limiteur de débit
  // compris), et ces parcours ne se gênent pas.
  let contexte: BrowserContext;
  let page: Page;
  test.beforeAll(async ({ browser }) => {
    contexte = await browser.newContext();
    page = await contexte.newPage();
    await connecter(page);
  });
  test.afterAll(async () => {
    await contexte?.close();
  });

  test("le menu de gauche ouvre « Visibilité »", async () => {
    const veille = surveiller(page);
    await page.goto(`/fr/${ADMIN_PREFIX}`, { waitUntil: "domcontentloaded" });
    const menu = page.getByRole("complementary", { name: "Navigation admin" });
    // Entrée de 1er niveau, visible sans réglage « avancé » : il suffit de la cliquer.
    // (« Visibilité » est un groupe du menu à un seul lien : on l'ouvre, puis on suit le lien.)
    const lien = menu.getByRole("link", { name: "Visibilité", exact: true });
    if (!(await lien.isVisible())) {
      await menu.getByRole("button", { name: "Visibilité", exact: true }).click();
    }
    await lien.click();
    await expect(page).toHaveURL(new RegExp(`${BASE}$`));
    await expect(page.locator("h1").first()).toHaveText("Visibilité");
    await expect(page).toHaveTitle("Visibilité | Axion-IA.com");
    // Ouvert sans `?onglet=` : « Santé » est l'onglet par défaut.
    await expect(page.locator(".admin-filter-tabs [aria-current='page']")).toHaveText("Santé");
    // …et l'entrée du menu se signale comme courante.
    await expect(menu.getByRole("link", { name: "Visibilité", exact: true })).toHaveAttribute(
      "aria-current",
      "page",
    );
    veille.verifier("le clic sur le menu");
  });

  test("les sept onglets s'ouvrent, sans erreur, avec fil d'Ariane et accessibilité de base", async () => {
    await parcourirLesOnglets(page, CONTENU_ETEINT);
  });

  test("l'en-tête dit « Suivi Google éteint » et aucun chiffre n'est inventé", async () => {
    await ouvrir(page, "google");
    await expect(principal(page).getByText("Suivi Google éteint")).toBeVisible();
    await expect(principal(page).getByRole("heading", { name: "Suivi éteint" })).toBeVisible();
    await expect(principal(page)).toContainText("Rien n'est collecté, rien n'est modifié.");
    // Ni tableau de chiffres, ni carte, ni faux zéro.
    await expect(principal(page).getByRole("table")).toHaveCount(0);
    await ouvrir(page, "equipe");
    await expect(principal(page).getByRole("heading", { name: "Suivi éteint" })).toBeVisible();
    // Le formulaire de lecture et le tableau des coûts ne sont pas rendus.
    await expect(principal(page).getByText("Déposer la lecture")).toHaveCount(0);
  });

  test("l'onglet « Santé » éteint : vérifications des moteurs en place, rien d'autre ne s'invente", async () => {
    await ouvrir(page, "sante");
    const zone = principal(page);
    await expect(
      zone.getByRole("heading", { name: "Site réclamé chez les moteurs de recherche" }),
    ).toBeVisible();
    for (const moteur of ["Google", "Bing", "Pinterest"]) {
      await expect(zone.getByText(moteur, { exact: true }).first()).toBeVisible();
    }
    // La base d'e2e n'a pas les balises de vérification : l'écran le DIT, il ne les déclare pas en règle.
    await expect(zone).toContainText("Balise de vérification posée en dur dans le site");
    // Pas de liste « À faire maintenant » inventée tant que le résumé du jour n'est pas lu.
    await expect(zone.getByRole("heading", { name: "À faire maintenant" })).toHaveCount(0);
    await expect(zone).toContainText("indisponible pour l'instant");
  });

  test("états vides : Exploration annonce « Inventaire indisponible », Prospects dit son absence de données", async () => {
    await ouvrir(page, "exploration");
    await expect(principal(page).getByText("Inventaire indisponible")).toBeVisible();
    await expect(principal(page)).toContainText("rien n'est perdu, rien n'est à faire ici");
    // Prospects : le cadre d'audience annonce qu'il n'est pas configuré, et chaque bloc dit son vide
    // (jamais un tableau de zéros).
    await ouvrir(page, "prospects");
    const zone = principal(page);
    await expect(zone).toContainText("Tableau de bord intégré non configuré.");
    for (const titre of [
      "Pages d'arrivée",
      "Rendez-vous reliés à leur page d'arrivée",
      "Demandes de contact",
    ]) {
      await expect(zone.getByRole("heading", { name: titre, exact: true }), titre).toBeVisible();
    }
  });

  test("« IA et Bing » : aucune donnée = « Pas encore de relevé », jamais 0", async () => {
    await ouvrir(page, "ia-bing");
    const zone = principal(page);
    for (const titre of ["Note de citabilité", "Robots d'IA", "Bing", "IndexNow"]) {
      await expect(zone.getByRole("heading", { name: titre, exact: true })).toBeVisible();
    }
    // Base vide : le message d'absence ; base remplie : le tableau. Jamais un bloc muet.
    await videOuTableau(page, "Pas encore de relevé des robots d'IA.", /^Passages par robot/);
    await videOuTableau(page, "Pas encore de relevé Bing.", /^Pages les plus cliquées dans Bing/);
    // Sans clé Plausible, les visites venues des IA sont « indisponibles », pas nulles.
    await expect(zone).toContainText("Données indisponibles pour le moment.");
  });

  test("les anciennes valeurs de ?onglet= ouvrent le bon onglet", async () => {
    const attendu: ReadonlyArray<readonly [string, string]> = [
      ["aujourdhui", "Santé"],
      ["sante", "Santé"],
      ["ensemble", "Google"],
      ["pages", "Google"],
      ["requetes", "Google"],
      ["indexation", "Google"],
      ["moteurs_ia", "IA et Bing"],
      ["opportunites", "Équipe"],
      ["propositions", "Équipe"],
      ["en_mesure", "Équipe"],
      ["equipe", "Équipe"],
      ["inconnu-xyz", "Santé"],
    ];
    for (const [ancien, libelle] of attendu) {
      await ouvrir(page, ancien);
      await expect(
        page.locator(".admin-filter-tabs [aria-current='page']"),
        `?onglet=${ancien}`,
      ).toHaveText(libelle);
    }
  });

  test("un message de retour inconnu dans l'adresse n'affiche rien, un message connu s'affiche", async () => {
    await page.goto(`${BASE}?onglet=equipe&resultat=<script>x</script>`, {
      waitUntil: "domcontentloaded",
    });
    await expect(principal(page)).not.toContainText("Le pilotage est éteint");
    await expect(principal(page).getByText(/rien n'a été écrit/)).toHaveCount(0);
    await page.goto(`${BASE}?onglet=equipe&resultat=eteint`, { waitUntil: "domcontentloaded" });
    await expect(
      principal(page).getByText("Le pilotage est éteint : rien n'a été écrit."),
    ).toBeVisible();
  });
});

// ─────────────────────────────────────────────────────────────────────────────────────────────────
// 2. Droits : qui ouvre l'écran, qui voit l'argent
// ─────────────────────────────────────────────────────────────────────────────────────────────────
test.describe("Visibilité — droits par rôle @visibilite", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "Chromium suffit.");
  test.skip(
    !armerBacASable(),
    "Comptes de rôle créés par le bac à sable : poser APPORTEUR_BAC_A_SABLE=1 (ou CI sur la base d'e2e locale).",
  );

  test("un éditeur ouvre l'écran ; un lecteur est refusé", async ({ browser }) => {
    for (const [role, ouvre] of [
      ["editor", true],
      ["reader", false],
    ] as const) {
      const contexte = await browser.newContext();
      const page = await contexte.newPage();
      try {
        await connecter(page, role);
        await page.goto(BASE, { waitUntil: "domcontentloaded" });
        if (ouvre) {
          await expect(page.locator("h1").first(), role).toHaveText("Visibilité");
          // L'argent : l'onglet Dépenses est réservé aux administrateurs, il ne montre aucun montant.
          await page.goto(`${BASE}?onglet=depenses`, { waitUntil: "domcontentloaded" });
          await expect(principal(page), role).toContainText("Réservé aux administrateurs");
          await expect(principal(page), role).not.toContainText("Appels facturés par poste");
          await expect(principal(page), role).not.toContainText("$");
          // Prospects (données de personnes) : même réserve.
          await page.goto(`${BASE}?onglet=prospects`, { waitUntil: "domcontentloaded" });
          await expect(principal(page), role).toContainText("Réservé aux administrateurs");
          await expect(principal(page), role).not.toContainText("Demandes de contact");
        } else {
          await expect(page.locator("h1").first(), role).not.toHaveText("Visibilité");
          await expect(principal(page), role).toContainText(
            "réservé aux administrateurs et aux éditeurs",
          );
          // Rien de l'écran ne fuit derrière le refus.
          await expect(page.locator(".admin-filter-tabs"), role).toHaveCount(0);
          // La sous-page « Données structurées » a le même public.
          await page.goto(`${BASE}/donnees-structurees`, { waitUntil: "domcontentloaded" });
          await expect(principal(page), role).toContainText(
            "réservé aux administrateurs et aux éditeurs",
          );
        }
      } finally {
        await contexte.close();
      }
    }
  });
});

// ─────────────────────────────────────────────────────────────────────────────────────────────────
// 3. Serveur ALLUMÉ (second serveur, ou le principal s'il l'est déjà)
// ─────────────────────────────────────────────────────────────────────────────────────────────────
test.describe.serial("Visibilité — interrupteur allumé @visibilite", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "Chromium suffit.");
  test.use({ baseURL: BASE_ALLUME });

  let serveur: ServeurAllume | null = null;
  let motifDeSaut: string | null = null;

  let contexte: BrowserContext | null = null;
  let page: Page;

  test.beforeAll(async ({ browser }) => {
    if (!baseLocaleDeTest()) {
      motifDeSaut = motifDeSautHorsCi(
        "Le décor (imports Google) ne se pose que sur la base locale d'e2e.",
      );
      return;
    }
    serveur = await demarrerServeurAllume(ADMIN_PREFIX);
    if (serveur === null) {
      motifDeSaut = motifDeSautHorsCi(
        "Ni serveur allumé (CONTENT_PILOTAGE_SEO=true) ni build de production pour en démarrer un second.",
      );
      return;
    }
    // Une seule connexion pour tout le bloc (cf. le bloc « éteint »).
    contexte = await browser.newContext({ baseURL: BASE_ALLUME });
    page = await contexte.newPage();
    await connecter(page);
  });

  test.beforeEach(() => {
    test.skip(motifDeSaut !== null, motifDeSaut ?? "");
  });

  test.afterAll(async () => {
    try {
      if (baseLocaleDeTest()) {
        retirerChiffresGoogle();
        retirerRapportEquipe();
        retirerReleves();
      }
    } finally {
      await contexte?.close();
      await serveur?.arreter();
    }
  });

  test("état VIDE — aucun chiffre reçu : « indisponible », jamais zéro", async () => {
    retirerChiffresGoogle();
    const veille = surveiller(page);
    await ouvrir(page, "google");
    const zone = principal(page);
    await expect(page.getByText("Mode observation")).toBeVisible();
    await expect(zone).toContainText(
      "Les chiffres par type de page : indisponible pour l'instant.",
    );
    await expect(zone).toContainText("Ce n'est pas un zéro");
    await expect(zone.getByRole("heading", { name: "Résultats par type de page" })).toBeVisible();
    await expect(zone.getByRole("heading", { name: "Pages du site" })).toBeVisible();
    await expect(zone.getByRole("heading", { name: "Recherches des internautes" })).toBeVisible();
    // « Santé » : un seul « À faire maintenant », avec le problème et son lien vers le détail.
    await ouvrir(page, "sante");
    await expect(zone.getByRole("heading", { name: "À faire maintenant" })).toBeVisible();
    await expect(zone).toContainText("Problème : Aucun chiffre de Google reçu");
    await expect(zone).toContainText("Mis à jour le");
    await expect(zone.getByRole("link", { name: "Voir les imports" }).first()).toBeVisible();
    await expect(zone.getByRole("heading", { name: "Les 10 domaines" })).toBeVisible();
    await expect(zone.locator("[data-domaine]")).toHaveCount(10);
    // L'historique est vide : un message, pas un tableau de zéros.
    await expect(zone).toContainText("Aucun chargement");
    veille.verifier("Visibilité allumée sans donnée");
  });

  test("import en échec : le tableau « Fiabilité » le dit, « À faire maintenant » aussi", async () => {
    poserImportEnEchec();
    await ouvrir(page, "sante");
    const zone = principal(page);
    await expect(
      zone.getByRole("table", { name: "Derniers chargements des chiffres de Google" }),
    ).toBeVisible();
    await expect(zone.getByText("Échec", { exact: true })).toBeVisible();
    await expect(zone).toContainText("e2e_quota");
    // Un import en échec ne compte aucune ligne : « — », pas « 0 ».
    const ligne = zone.getByRole("row").filter({ hasText: "e2e_quota" });
    await expect(ligne.getByRole("cell", { name: "—" })).toHaveCount(2);
    await expect(zone).toContainText("Problème :");
  });

  test("avec données : cartes et tableaux de chiffres de Google", async () => {
    poserChiffresGoogle();
    const veille = surveiller(page);
    await ouvrir(page, "google");
    const zone = principal(page);
    await expect(page.getByText("Mode observation")).toBeVisible();
    await expect(page.getByText(/Chiffres de Google : disponible/)).toBeVisible();
    await expect(page.getByText(/Données jusqu'au \d{2}\/\d{2}/)).toBeVisible();

    const vue = zone.getByRole("table", { name: "Résultats dans Google par type de page" });
    await expect(vue).toBeVisible();
    for (const type of ["Articles", "Pages de villes", "Accueil"]) {
      await expect(vue.getByRole("row").filter({ hasText: type }).first(), type).toBeVisible();
    }
    // 28 jours × 4 clics = 112 pour les articles ; 28 × 100 = 2 800 affichages ; position moyenne 8.
    const articles = vue.getByRole("row").filter({ hasText: "Articles" }).first();
    await expect(articles).toContainText("112");
    await expect(articles).toContainText(/2\s?800/);
    await expect(articles).toContainText("8");
    // Un en-tête par colonne, dans le vocabulaire de la charte (jamais « GSC », « CTR », « HCU »).
    for (const entete of [
      "Clics",
      "Affichages",
      "Position moyenne dans Google",
      "Part des personnes qui cliquent",
    ]) {
      await expect(vue.getByRole("columnheader", { name: entete, exact: true })).toBeVisible();
    }
    await expect(zone).not.toContainText(/\b(GSC|CTR|HCU)\b/);
    // Pages du site : les trois chemins semés.
    const pages = zone.getByRole("table", { name: "Pages les plus affichées sur 28 jours" });
    await expect(pages).toContainText("/e2e-visibilite/article-a");
    await expect(pages).toContainText("/e2e-visibilite/accueil");
    // Le filtre par type de page est annoncé, et le choix courant marqué.
    const filtre = zone.getByRole("navigation", { name: "Filtrer par type de page" });
    await expect(filtre.getByRole("link", { name: "Tous" })).toHaveAttribute(
      "aria-current",
      "true",
    );
    await filtre.getByRole("link", { name: "Pages de villes" }).click();
    await expect(page).toHaveURL(/onglet=google&type=ville/);
    await expect(filtre.getByRole("link", { name: "Pages de villes" })).toHaveAttribute(
      "aria-current",
      "true",
    );
    veille.verifier("Visibilité › Google avec données");
  });

  test("« Santé » avec données : la liste « À faire maintenant » reste une seule liste bornée", async () => {
    poserChiffresGoogle();
    await ouvrir(page, "sante");
    const zone = principal(page);
    await expect(zone.getByRole("heading", { name: "À faire maintenant" })).toHaveCount(1);
    const section = zone.locator("section[aria-labelledby='sante-afaire']");
    await expect(section).toBeVisible();
    // Trois lignes au plus ; au-delà, « et N autres ».
    expect(await section.locator("ul > li").count()).toBeLessThanOrEqual(3);
    // Le résumé n'annonce plus de retard ni d'absence de chiffres.
    await expect(section).not.toContainText("Aucun chiffre de Google reçu");
    await expect(section).not.toContainText("sont en retard");
    // Chaque domaine propose son détail, et le lien mène à une section d'un onglet qui existe.
    const liens = zone.locator("[data-domaine]").getByRole("link", { name: "Voir le détail" });
    expect(await liens.count()).toBe(10);
    const href = await liens.first().getAttribute("href");
    expect(href).toMatch(
      /\?onglet=(sante|prospects|google|exploration|ia-bing|equipe|depenses)#[a-z-]+$/,
    );
  });

  test("droits : un administrateur voit les coûts des passages de l'équipe, un éditeur non", async ({
    browser,
  }) => {
    test.skip(
      !armerBacASable(),
      "Compte éditeur créé par le bac à sable : APPORTEUR_BAC_A_SABLE=1.",
    );
    poserChiffresGoogle();
    poserRapportEquipe();

    const voir = async (role: RoleAdmin | undefined) => {
      const contexte = await browser.newContext({ baseURL: BASE_ALLUME });
      const page = await contexte.newPage();
      try {
        await connecter(page, role);
        await ouvrir(page, "equipe");
        const zone = principal(page);
        await expect(zone.getByRole("heading", { name: "Rapports de l'équipe" })).toBeVisible();
        const table = zone.getByRole("table", { name: "Passages récents de l'équipe SEO" });
        await expect(table.getByRole("row").filter({ hasText: "2099-S01" })).toBeVisible();
        return {
          colonneCout: await table.getByRole("columnheader", { name: "Coût" }).count(),
          phrase: await zone.getByText(/Seuls le jour, le mode/).innerText(),
          texte: await zone.innerText(),
        };
      } finally {
        await contexte.close();
      }
    };

    // Dépenses : l'administrateur lit les montants en dollars, par poste.
    await ouvrir(page, "depenses");
    await expect(principal(page).getByText("Montants en dollars, heure de Paris.")).toBeVisible();
    await expect(principal(page).getByRole("table", { name: "Dépenses par poste" })).toBeVisible();
    await expect(
      principal(page).getByRole("heading", { name: "Équipe d'agents", exact: true }),
    ).toBeVisible();

    const admin = await voir(undefined);
    expect(admin.colonneCout).toBe(1);
    expect(admin.phrase).toContain("et le coût");
    expect(admin.texte).toMatch(/12,34/);

    const editeur = await voir("editor");
    expect(editeur.colonneCout, "un éditeur ne voit pas la colonne Coût").toBe(0);
    expect(editeur.phrase).not.toContain("coût");
    expect(editeur.texte, "le montant ne fuit nulle part dans la page").not.toMatch(/12,34/);
    // Le nombre de chantiers, lui, reste lisible par tous.
    expect(editeur.texte).toContain("3");
  });

  test("« Équipe » : pistes, à valider, changements publiés, rapports, lecture mensuelle", async () => {
    poserChiffresGoogle();
    const veille = surveiller(page);
    await ouvrir(page, "equipe");
    const zone = principal(page);
    for (const titre of [
      "Pistes d'amélioration",
      "À valider",
      "Changements publiés",
      "Rapports de l'équipe",
      "Lecture mensuelle à la main",
      "Derniers passages de l'équipe",
    ]) {
      await expect(zone.getByRole("heading", { name: titre, exact: true }), titre).toBeVisible();
    }
    // Sans piste : un état vide expliqué. Avec des pistes (base remplie) : leur tableau.
    const pistes = zone.locator("section[aria-labelledby='sec-pistes']");
    await expect(
      pistes
        .getByRole("heading", { name: "Aucune opportunité pour l'instant" })
        .or(pistes.getByText("Aucune opportunité pour l'instant"))
        .or(pistes.getByRole("table"))
        .first(),
    ).toBeVisible();
    // Les quinze rubriques de la Search Console sont toutes listées, avec leur statut.
    const rubriques = zone.getByRole("table", {
      name: "État de chaque rubrique de Google Search Console",
    });
    expect(await rubriques.getByRole("row").count()).toBeGreaterThanOrEqual(16);
    // Le formulaire de lecture mensuelle n'envoie rien sans les réponses exigées.
    await expect(zone.getByRole("button", { name: "Déposer la lecture" })).toBeVisible();
    veille.verifier("Visibilité › Équipe");
  });

  test("les sept onglets, serveur allumé : sans erreur console ni 5xx", async () => {
    poserChiffresGoogle();
    const allume: Record<string, RegExp> = {
      sante: /À faire maintenant[\s\S]*Les 10 domaines[\s\S]*Fiabilité des chiffres/,
      prospects:
        /Audience du site[\s\S]*Pages d'arrivée[\s\S]*Rendez-vous reliés[\s\S]*Demandes de contact/,
      google: /Résultats par type de page[\s\S]*Pages du site[\s\S]*Recherches des internautes/,
      exploration: /Inventaire indisponible[\s\S]*rien n'est perdu/,
      "ia-bing": /Note de citabilité[\s\S]*Robots d'IA[\s\S]*Bing[\s\S]*IndexNow/,
      equipe:
        /Pistes d'amélioration[\s\S]*À valider[\s\S]*Changements publiés[\s\S]*Rapports de l'équipe/,
      depenses: /Mis à jour le[\s\S]*Appels facturés par poste[\s\S]*Équipe d'agents/,
    };
    await parcourirLesOnglets(page, allume, false);
  });

  // Écrans neufs : sans relevé puis avec, sur ordinateur et à 390 px.
  test("relevés (redirections, robots, vitesse) : « Pas encore mesuré » puis les mots", async () => {
    retirerReleves();
    const veille = surveiller(page);
    const zone = principal(page);
    await ouvrir(page, "exploration");
    await expect(zone.locator("section[aria-labelledby='expl-redirections']")).toContainText(
      "Pas encore mesuré.",
    );
    await ouvrir(page, "sante");
    await expect(zone.locator("section[aria-labelledby='sante-psi']")).toContainText(
      "Pas encore mesuré.",
    );
    poserReleves();
    await ouvrir(page, "exploration");
    await expect(zone).toContainText("57 contrôlées, 2 non lues");
    await expect(zone).toContainText("plusieurs sauts");
    await expect(zone).toContainText("texte trop court");
    await ouvrir(page, "sante");
    await expect(zone).toContainText("affichage principal 1,4 s, blocage pas encore mesuré");
    await page.setViewportSize({ width: 390, height: 844 });
    try {
      await ouvrir(page, "exploration");
      const largeur = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(largeur, "pas de défilement horizontal à 390 px").toBeLessThanOrEqual(390);
    } finally {
      await page.setViewportSize({ width: 1280, height: 720 });
    }
    veille.verifier("relevés des sondes et vitesse");
  });

  test("contrôle des images : les défauts sont écrits en français", async () => {
    test.skip(
      PRINCIPAL_ALLUME && process.env["SEO_ECRAN_IMAGES_ENABLED"] !== "true",
      "Serveur fourni sans SEO_ECRAN_IMAGES_ENABLED.",
    );
    poserReleves();
    await ouvrir(page, "google");
    const table = principal(page).getByRole("table", { name: "Images des pages" });
    await expect(table).toContainText("Texte alternatif absent");
    await expect(table).toContainText("Image de partage absente");
    await expect(table).not.toContainText("_");
  });

  test("liste des pages : la vraie note « citable par une IA », et le manque dit en toutes lettres", async () => {
    poserChiffresGoogle();
    poserReleves();
    await ouvrir(page, "google");
    const table = principal(page).getByRole("table", {
      name: "Pages les plus affichées sur 28 jours",
    });
    await expect(table.getByRole("row", { name: /article-a/ })).toContainText("65 sur 100");
    await expect(table.getByRole("row", { name: /accueil/ })).toContainText("pas encore mesurée");
  });

  test("essai « lus sans les garder » : écarter au clavier, un second envoi ne redécide pas", async () => {
    test.skip(
      PRINCIPAL_ALLUME && process.env["SEO_EXPLOREES_ENABLED"] !== "true",
      "Serveur fourni sans SEO_EXPLOREES_ENABLED.",
    );
    poserEssaiExplorees();
    const veille = surveiller(page);
    const second = await (contexte as BrowserContext).newPage();
    try {
      await ouvrir(page, "equipe");
      await ouvrir(second, "equipe");
      const carteDe = (p: Page) =>
        principal(p).getByRole("listitem").filter({ hasText: "Article e2e-traite" });
      const bouton = carteDe(page).locator("summary", { hasText: "Écarter" });
      await bouton.focus();
      await page.keyboard.press("Enter");
      await page.keyboard.press("Tab");
      await page.keyboard.press("Enter");
      await expect(principal(page)).toContainText("Article écarté de l'essai");
      await expect(carteDe(page)).toContainText("Écarté le");
      await expect(carteDe(page).locator("summary")).toHaveCount(0);
      // L'onglet resté ouvert montre encore le bouton : renvoyé aussitôt par la même personne (double
      // clic), le geste rend le résultat du premier envoi.
      await carteDe(second).locator("summary", { hasText: "Écarter" }).click();
      await carteDe(second).getByRole("button", { name: "Écarter", exact: true }).click();
      await expect(principal(second)).toContainText("Article écarté de l'essai");
      await expect(carteDe(second)).toContainText("Écarté le");
    } finally {
      await second.close();
      retirerReleves();
    }
    veille.verifier("essai O8");
  });

  test("dépôt « IA générative » : un fichier aux mauvaises colonnes est refusé clairement", async () => {
    await ouvrir(page, "ia-bing");
    const depot = principal(page).locator("input[name='fichier']").first();
    await depot.setInputFiles({
      name: "autre.csv",
      mimeType: "text/csv",
      buffer: Buffer.from("colonne,inconnue\n1,2\n"),
    });
    await depot.locator("xpath=ancestor::form").locator("button[type=submit]").click();
    // D'autres blocs de l'onglet ont aussi le rôle « status » : on cible le message de retour.
    const retour = principal(page)
      .getByRole("status")
      .filter({ hasText: "Colonnes non reconnues" });
    await expect(retour).toContainText("rien n'a été écrit");
  });

  test("téléphone (390 px) : accessibilité de base des onglets à tableaux", async () => {
    poserChiffresGoogle();
    await page.setViewportSize({ width: 390, height: 844 });
    try {
      for (const onglet of ["sante", "google", "depenses"]) {
        await ouvrir(page, onglet);
        await axeSansViolationGrave(page, `${BASE}?onglet=${onglet} (390 px)`);
      }
    } finally {
      await page.setViewportSize({ width: 1280, height: 720 });
    }
  });

  // Accessibilité des onglets REMPLIS de chiffres : axe sur chacun, un test par onglet pour qu'un défaut
  // connu n'en cache pas un autre.
  for (const o of ONGLETS) {
    test(`accessibilité de base — onglet « ${o.libelle} » avec données`, async () => {
      poserChiffresGoogle();
      await ouvrir(page, o.cle);
      await axeSansViolationGrave(page, `${BASE}?onglet=${o.cle} (avec données)`);
    });
  }
});
