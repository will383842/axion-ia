// Visite complète PAR L'INTERFACE de la console des apporteurs et de l'espace d'un apporteur fictif,
// comme le ferait une personne : on CLIQUE (menu, boutons, liens), on ne tape pas les adresses.
// Rapport écrit à la main à partir des défauts relevés : docs/audits/VISITE-UI-CONSOLE-APPORTEURS-2026-12-04.md
//
// 🔑 Ce test RELÈVE les défauts, il ne les fait pas échouer. Il est dans le dossier lu par Gate B
// (contexte exigé) : un défaut d'interface déjà là ferait rougir toutes les PR, alors que la refonte
// de l'interface est en cours ailleurs. Les défauts sont :
//   - joints au rapport Playwright (pièce « defauts.json » et « defauts.md ») ;
//   - écrits dans test-results/visite-ui-defauts.md ;
//   - posés en annotations du test.
// Seul un échec de l'outillage (connexion admin, apporteur fictif impossible à semer) fait échouer.
//
// Par page : capture pleine page à 1280 px puis à 390 px (testInfo.attach) ; pas d'erreur console ni
// de réponse 5xx ; pas de défilement horizontal aux deux largeurs ; liens internes < 400 ; aucune
// image plus large que l'écran ; un H1 ; aucun texte anglais visible ; aucun « Grenoble ».
//
// Aucune action irréversible : on n'envoie rien, on ne contresigne rien, on ne clique sur aucun
// bouton d'envoi, de décision, de retrait ou de suppression. Les liens « Se déconnecter » ne sont pas
// suivis par le contrôle des liens morts.
//
// Même garde que le parcours 11 : bac à sable (APPORTEUR_BAC_A_SABLE=1, ou CI sur la base d'e2e locale).
import { mkdirSync, writeFileSync } from "node:fs";
import { expect, test, type Locator, type Page, type TestInfo } from "@playwright/test";
import { ADMIN_PREFIX, loginAsAdmin } from "./fixtures/admin-auth";
import { refuserCookies } from "./apporteurs-ui/outillage/aides";
import { apporteurMonde, type ApporteurMonde } from "./apporteurs-ui/outillage/campagne";

const enCi = !!process.env["CI"];
const baseLocaleE2e = (() => {
  try {
    const u = new URL(process.env["DATABASE_URL"] ?? "");
    return ["localhost", "127.0.0.1"].includes(u.hostname) && /(e2e|test|bac)/i.test(u.pathname);
  } catch {
    return false;
  }
})();
if (enCi && baseLocaleE2e && process.env["APPORTEUR_BAC_A_SABLE"] === undefined) {
  process.env["APPORTEUR_BAC_A_SABLE"] = "1";
}
test.skip(
  process.env["APPORTEUR_BAC_A_SABLE"] !== "1",
  "bac à sable seulement : poser APPORTEUR_BAC_A_SABLE=1 (ou CI sur la base d'e2e locale)",
);
test.describe.configure({ mode: "serial", timeout: 900_000 });

const BUREAU = { width: 1280, height: 900 } as const;
const MOBILE = { width: 390, height: 844 } as const;
const BASE_ADMIN = `/fr/${ADMIN_PREFIX}`;

interface Defaut {
  page: string;
  largeur: number;
  regle: string;
  detail: string;
}
const defauts: Defaut[] = [];
const etats = new Map<string, string>();
/** Pages réellement OUVERTES et contrôlées (etats compte aussi les ABSENT et les sections). */
const visitees = new Set<string>();
/** Pages que la visite n'a pas pu atteindre en cliquant (ou qui n'existent pas). */
const absentes: string[] = [];

// Surveillance de la page courante : erreurs console, réponses 5xx.
let erreursCourantes: string[] = [];
function surveiller(page: Page): void {
  page.on("console", (m) => {
    if (m.type() === "error") erreursCourantes.push(`console : ${m.text().slice(0, 200)}`);
  });
  page.on("pageerror", (e) => erreursCourantes.push(`pageerror : ${e.message.slice(0, 200)}`));
  page.on("response", (r) => {
    if (r.status() >= 500)
      erreursCourantes.push(`réponse ${r.status()} : ${r.url().slice(0, 160)}`);
  });
}

// Mots d'anglais qui ne s'écrivent pas en français (liste volontairement courte : pas de faux positif).
const ANGLAIS =
  /\b(the|with|your|please|loading|submit|cancel|delete|welcome|click here|back to|sign in|log ?out|no results|not found|something went wrong|dashboard|settings|upload|download|next|previous|learn more|read more)\b/i;
// Liens GET que le contrôle des liens morts ne SUIT PAS, car la route écrit en base ou touche une donnée
// sensible : /pieces/<id> écrit une ligne d'ActivityLog « piece_ouverte » (et décompresse la pièce
// d'identité, antivirus compris) ; /changements-de-compte/<id>/rib écrit une ligne de journal
// « rib_ouvert » sur un RIB. Ce sont des journalisations voulues (qui a ouvert quoi), mais une visite
// automatique ne doit pas en fabriquer. Les autres routes GET du périmètre (contrat, avenant, relevés,
// autofacture, exports, PDF de l'espace) ont été relues : lecture seule.
const MORTS_EXCLUS =
  /deconnexion|logout|signout|quitter|supprimer|retrait|resili|\/api\/auth|\/pieces\/|\/rib(\/|\?|$)/i;
const liensVerifies = new Map<string, number | string>();

/** Le jeton d'accès de l'espace apporteur (`/apporteur/dossier/<id>/<jeton>`) ne s'écrit jamais au rapport. */
const masquerJeton = (t: string): string =>
  t.replace(/(\/apporteur\/dossier\/[^/\s?#]+\/)[^/\s?#]+/g, "$1<jeton>");

function defaut(page: string, largeur: number, regle: string, detail: string): void {
  defauts.push({ page, largeur, regle, detail: masquerJeton(detail) });
}

async function liensMorts(page: Page, cle: string, largeur: number): Promise<void> {
  const origine = new URL(page.url()).origin;
  const hrefs = await page.$$eval("a[href]", (as) =>
    as.map((a) => (a as HTMLAnchorElement).href).filter(Boolean),
  );
  const internes = [
    ...new Set(
      hrefs
        .filter((h) => h.startsWith(origine))
        .map((h) => h.split("#")[0]!)
        .filter((h) => !MORTS_EXCLUS.test(h) && !h.includes("_rsc=")),
    ),
  ].slice(0, 80);
  // Par lots de 6 : la spec approche le délai de Gate B, les liens à vérifier se vérifient ensemble.
  const aVerifier = internes.filter((u) => !liensVerifies.has(u));
  for (let i = 0; i < aVerifier.length; i += 6) {
    await Promise.all(
      aVerifier.slice(i, i + 6).map(async (url) => {
        try {
          const r = await page.request.get(url, { timeout: 25_000 });
          liensVerifies.set(url, r.status());
        } catch (e) {
          liensVerifies.set(url, `injoignable (${String(e).slice(0, 80)})`);
        }
      }),
    );
  }
  for (const url of internes) {
    const s = liensVerifies.get(url)!;
    if (typeof s === "string" || s >= 400)
      defaut(cle, largeur, "lien mort", `${url.replace(origine, "")} → ${s}`);
  }
}

async function controles(page: Page, cle: string, largeur: number): Promise<void> {
  const h1 = await page.locator("h1").count();
  if (h1 === 0) defaut(cle, largeur, "titre H1 absent", "aucun <h1> dans la page");
  const defile = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  if (defile > 1) defaut(cle, largeur, "défilement horizontal", `la page déborde de ${defile} px`);
  const larges = await page.evaluate(() => {
    const l = window.innerWidth;
    return [...document.images]
      .filter((i) => i.getBoundingClientRect().width > l + 1)
      .map((i) => `${i.currentSrc || i.src}`.slice(-80));
  });
  for (const src of larges) defaut(cle, largeur, "image plus large que l'écran", src);
  const corps = await page.locator("body").innerText();
  const titre = await page.title();
  if (/grenoble/i.test(corps) || /grenoble/i.test(titre))
    defaut(cle, largeur, "mot interdit « Grenoble »", "présent dans le texte visible ou le titre");
  const en = corps.match(ANGLAIS);
  if (en) {
    const i = corps.search(ANGLAIS);
    defaut(
      cle,
      largeur,
      "texte anglais visible",
      `« ${corps.slice(Math.max(0, i - 25), i + 40).replace(/\s+/g, " ")} »`,
    );
  }
}

/** Visite une page déjà atteinte : captures + contrôles à 1280 puis 390 px. */
async function visiter(page: Page, testInfo: TestInfo, cle: string, statut = 200): Promise<void> {
  await page.waitForLoadState("domcontentloaded");
  await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => undefined);
  const avant = defauts.length;
  if (statut >= 400) defaut(cle, 1280, "page en erreur", `statut ${statut}`);
  for (const [largeur, vp] of [
    [1280, BUREAU],
    [390, MOBILE],
  ] as const) {
    await page.setViewportSize(vp);
    await page.waitForTimeout(300);
    await testInfo.attach(`${cle}-${largeur}`, {
      body: await page.screenshot({ fullPage: true }),
      contentType: "image/png",
    });
    await controles(page, cle, largeur);
    if (largeur === 1280) await liensMorts(page, cle, largeur);
  }
  await page.setViewportSize(BUREAU);
  // Les erreurs de la page sont relevées UNE fois (pas une par largeur d'écran), puis remises à zéro.
  for (const e of new Set(erreursCourantes)) defaut(cle, 1280, "erreur console ou 5xx", e);
  erreursCourantes = [];
  visitees.add(cle);
  const n = defauts.length - avant;
  etats.set(cle, n === 0 ? "OK" : `${n} défaut(s)`);
}

/** Clique un lien de la page (jamais une adresse tapée). Rend le statut du document ou 0 si absent. */
async function cliquer(page: Page, lien: Locator, cle: string): Promise<number> {
  if ((await lien.count()) === 0) {
    absentes.push(`${cle} : lien introuvable dans la page`);
    etats.set(cle, "ABSENT (lien introuvable)");
    return 0;
  }
  if (!(await lien.isVisible().catch(() => false))) {
    // Menu replié ? On tente d'ouvrir le groupe parent avant de conclure.
    await lien
      .evaluate((el) => {
        let n: Element | null = el;
        while (n) {
          if (n instanceof HTMLDetailsElement) n.open = true;
          n = n.parentElement;
        }
      })
      .catch(() => undefined);
    // Menu latéral en accordéon : tous les groupes sont FERMÉS par défaut (bouton aria-expanded="false"),
    // sauf celui de la page courante. Comme une personne, on clique l'intitulé du groupe pour l'ouvrir.
    const entete = lien.locator(
      'xpath=ancestor::div[./button[@aria-expanded]][1]/button[@aria-expanded="false"]',
    );
    if ((await entete.count()) > 0)
      await entete
        .first()
        .click()
        .catch(() => undefined);
  }
  if (!(await lien.isVisible().catch(() => false))) {
    absentes.push(`${cle} : lien présent mais invisible (menu replié ?)`);
    etats.set(cle, "ABSENT (lien invisible)");
    return 0;
  }
  const [reponse] = await Promise.all([
    page
      .waitForResponse((r) => r.request().resourceType() === "document", { timeout: 20_000 })
      .catch(() => null),
    lien.click(),
  ]);
  await page.waitForLoadState("domcontentloaded");
  return reponse?.status() ?? 200;
}

async function aller(page: Page, testInfo: TestInfo, lien: Locator, cle: string): Promise<boolean> {
  const s = await cliquer(page, lien, cle);
  if (s === 0) return false;
  await visiter(page, testInfo, cle, s);
  return true;
}

/** Les liens du menu de la console : href exact, premier visible ou non. */
const lienAdmin = (page: Page, chemin: string): Locator =>
  page.locator(`a[href="${BASE_ADMIN}${chemin}"]`).first();

let ap: ApporteurMonde;
let fichePath = "";

test.beforeAll(() => {
  ap = apporteurMonde("visite-ui");
});

test("@visite console des apporteurs — visite à la souris", async ({ page, context }, testInfo) => {
  surveiller(page);
  await loginAsAdmin(page);
  await refuserCookies(page);
  await page.goto(BASE_ADMIN, { waitUntil: "domcontentloaded" });

  // ── 1. Liste des apporteurs (depuis le menu), onglets, filtres, recherche ──────────────────────
  if (!(await aller(page, testInfo, lienAdmin(page, "/apporteurs"), "console-liste-apporteurs"))) {
    // Lien absent du menu : défaut d'interface RELEVÉ (absentes), mais la visite continue par l'adresse,
    // sinon la garde de fin mesurerait l'interface et rougirait Gate B pour un défaut déjà là.
    absentes.push("liste des apporteurs : pas de lien dans le menu (ouverte par l'adresse)");
    await page.goto(`${BASE_ADMIN}/apporteurs`, { waitUntil: "domcontentloaded" });
    await visiter(page, testInfo, "console-liste-apporteurs");
  }
  const recherche = page
    .getByRole("searchbox")
    .or(page.getByRole("textbox", { name: /recherch/i }));
  if ((await recherche.count()) > 0 && (await recherche.first().isVisible())) {
    await recherche.first().fill("visite");
    await recherche
      .first()
      .press("Enter")
      .catch(() => undefined);
    await visiter(page, testInfo, "console-liste-recherche");
  } else {
    absentes.push("recherche : aucune barre de recherche sur la liste des apporteurs");
    etats.set("console-liste-recherche", "ABSENT (pas de barre de recherche)");
  }
  const filtres = page.getByRole("navigation", { name: "Filtrer" });
  for (const nom of [
    "À vérifier",
    "Dossier en cours",
    "Retirés",
    "Refusés ou terminés",
    "Actifs",
  ]) {
    const l = filtres.getByRole("link", { name: new RegExp(`^${nom}`) });
    await aller(
      page,
      testInfo,
      l,
      `console-liste-filtre-${nom.toLowerCase().replace(/\W+/g, "-")}`,
    );
  }

  // ── 2. Fiche de l'apporteur fictif : un clic sur son nom dans la liste ─────────────────────────
  const ouvrir = page.locator(`a[href$="/apporteurs/${ap.id}"]`).first();
  if ((await ouvrir.count()) === 0) {
    absentes.push("fiche : l'apporteur fictif n'est pas dans la liste « Actifs »");
  }
  const sFiche = await cliquer(page, ouvrir, "console-fiche-apporteur");
  if (sFiche === 0) {
    // Dernier recours, signalé : sans la fiche, tout le reste de la visite est impossible.
    absentes.push("fiche : ouverte par l'adresse faute de lien (visite dégradée)");
    await page.goto(`${BASE_ADMIN}/apporteurs/${ap.id}`, { waitUntil: "domcontentloaded" });
  }
  fichePath = new URL(page.url()).pathname;
  await visiter(page, testInfo, "console-fiche-apporteur", sFiche || 200);

  // La fiche est UNE page à sections (pas d'onglets) : on relève chaque section par son titre et
  // on fait défiler jusqu'à elle, comme une personne qui lit.
  const SECTIONS = [
    "Identité et activité", // identité + coordonnées
    "Pièces",
    "Contrat",
    "Parrainage et note",
    "Rendez-vous",
    "Entreprises présentées",
    "Documents remis",
    "Commissions",
    "Challenges",
    "Historique des e-mails",
    "Journal",
  ];
  for (const s of SECTIONS) {
    const t = page.getByRole("heading", { name: new RegExp(`^${s}`, "i") }).first();
    if ((await t.count()) === 0) {
      absentes.push(`fiche : section « ${s} » absente`);
      etats.set(`fiche-section-${s}`, "ABSENTE de la fiche");
      continue;
    }
    await t.scrollIntoViewIfNeeded().catch(() => undefined);
    etats.set(`fiche-section-${s}`, (await t.isVisible()) ? "présente" : "présente mais cachée");
  }

  // ── 3. Boutons qui ouvrent un contrat ou une pièce (lecture seule, nouvel onglet) ──────────────
  for (const nom of [
    /Contrat signé par l.apporteur/,
    /Contrat signé des deux parties/,
    /Ouvrir|Voir la pièce|Agrandir/,
  ]) {
    const b = page.getByRole("link", { name: nom }).first();
    if ((await b.count()) === 0 || !(await b.isVisible().catch(() => false))) {
      absentes.push(`fiche : bouton « ${String(nom)} » absent`);
      continue;
    }
    const [popup] = await Promise.all([
      context.waitForEvent("page", { timeout: 10_000 }).catch(() => null),
      b.click(),
    ]);
    if (popup) {
      await popup.waitForLoadState("domcontentloaded").catch(() => undefined);
      // Une pièce (/pieces/) écrit au journal à chaque ouverture : le clic l'a ouverte une fois, on ne la redemande pas.
      if (MORTS_EXCLUS.test(popup.url())) {
        await popup.close();
        continue;
      }
      const r = await popup.request.get(popup.url()).catch(() => null);
      if (!r || r.status() >= 400)
        defaut(
          "console-fiche-apporteur",
          1280,
          "lien mort",
          `${String(nom)} → ${r?.status() ?? "injoignable"}`,
        );
      await popup.close();
    }
  }

  // ── 4. Pages liées, atteintes par un clic depuis la liste ou la fiche ──────────────────────────
  const LIEES: Array<{ cle: string; chemin: string; depuis: "liste" | "fiche" }> = [
    { cle: "console-entreprises-presentees", chemin: "/apporteurs/entreprises", depuis: "liste" },
    { cle: "console-commissions", chemin: "/apporteurs/commissions", depuis: "liste" },
    {
      cle: "console-changements-de-compte",
      chemin: "/apporteurs/changements-de-compte",
      depuis: "liste",
    },
  ];
  for (const p of LIEES) {
    await page.goto(`${BASE_ADMIN}/apporteurs`, { waitUntil: "domcontentloaded" }); // retour à la liste
    await aller(page, testInfo, lienAdmin(page, p.chemin), p.cle);
  }
  // Pages du menu de la console : documents envoyés, réglages, vérification, exports, registre…
  const MENU = [
    { cle: "console-file-attente", chemin: "/apporteurs/entreprises/file-attente" },
    { cle: "console-annulations", chemin: "/apporteurs/entreprises/annulations" },
    { cle: "console-releves", chemin: "/apporteurs/releves" },
    { cle: "console-journal-commissions", chemin: "/apporteurs/commissions/journal" },
    { cle: "console-registre", chemin: "/apporteurs/registre" },
    { cle: "console-modeles-emails", chemin: "/apporteurs/modeles-emails" },
    { cle: "console-challenges", chemin: "/apporteurs/challenges" },
    { cle: "console-tunnels-apporteurs", chemin: "/tunnels/apporteurs" },
    { cle: "console-trame-apporteur", chemin: "/imprimes/trame-apporteur" },
  ];
  for (const p of MENU) {
    await page.goto(`${BASE_ADMIN}`, { waitUntil: "domcontentloaded" });
    let ok = await aller(page, testInfo, lienAdmin(page, p.chemin), p.cle);
    if (!ok) {
      // Pas dans le menu : on essaie depuis la liste des apporteurs.
      await page.goto(`${BASE_ADMIN}/apporteurs`, { waitUntil: "domcontentloaded" });
      ok = await aller(page, testInfo, lienAdmin(page, p.chemin), p.cle);
    }
    if (!ok) absentes.push(`${p.cle} : page non atteignable par un clic (menu, liste)`);
  }
  // Pages liées sans entrée visible : on le dit au rapport, on ne les ouvre pas par l'adresse.
  absentes.push(
    "« voir l'espace de l'apporteur » en lecture seule : aucune route de ce nom sur main (page.tsx introuvable sous apporteurs/[id]) — non visité",
    "documents envoyés aux apporteurs : pas de page dédiée, seulement le suivi d'envoi sur la fiche (bloc « Contrat et documents »)",
    "exports : aucune page d'export dans la console des apporteurs",
  );

  // ── 5. Côté apporteur fictif : chaque page de son espace, au menu ──────────────────────────────
  const ctxAp = await context.browser()!.newContext({ viewport: BUREAU });
  const pa = await ctxAp.newPage();
  surveiller(pa);
  const r0 = await pa.goto(ap.lien, { waitUntil: "domcontentloaded" });
  await refuserCookies(pa);
  await visiter(pa, testInfo, "espace-accueil", r0?.status() ?? 200);

  // « Déclarer une entreprise » : le formulaire est sur l'accueil ; on le repère et on y descend.
  const decl = pa.getByRole("heading", { name: /déclarer|présenter une entreprise/i }).first();
  if ((await decl.count()) > 0) {
    await decl.scrollIntoViewIfNeeded().catch(() => undefined);
    etats.set("espace-declarer-une-entreprise", "présent sur l'accueil (pas de page à part)");
  } else {
    absentes.push("espace : formulaire « déclarer une entreprise » introuvable sur l'accueil");
  }
  const MENU_AP = [
    { cle: "espace-mes-entreprises", nom: "Entreprises" },
    { cle: "espace-mes-commissions", nom: "Commissions" },
    { cle: "espace-stats", nom: "Stats" },
    { cle: "espace-challenge", nom: "Challenge" },
    { cle: "espace-documents", nom: "Documents" },
    { cle: "espace-factures", nom: "Factures" },
    { cle: "espace-aide", nom: "Aide" },
  ];
  for (const m of MENU_AP) {
    const lien = pa.getByRole("link", { name: m.nom, exact: true }).first();
    await aller(pa, testInfo, lien, m.cle);
    await pa.setViewportSize(BUREAU);
  }
  // Profil : « Ma page » / « Mon compte » — atteint depuis l'accueil.
  await pa.goto(ap.lien, { waitUntil: "domcontentloaded" });
  await aller(pa, testInfo, pa.locator('a[href$="/ma-page"]').first(), "espace-profil-ma-page");
  await ctxAp.close();

  // ── 6. Rapport brut : pièces jointes + fichier ─────────────────────────────────────────────────
  const lignes = [
    "| Page | État |",
    "|---|---|",
    ...[...etats].map(([k, v]) => `| ${k} | ${v} |`),
    "",
    "| Page | Largeur | Règle | Détail |",
    "|---|---|---|---|",
    ...defauts.map(
      (d) => `| ${d.page} | ${d.largeur} | ${d.regle} | ${d.detail.replace(/\|/g, "/")} |`,
    ),
    "",
    ...absentes.map((a) => `- ${a}`),
  ].join("\n");
  mkdirSync("test-results", { recursive: true });
  writeFileSync("test-results/visite-ui-defauts.md", lignes);
  await testInfo.attach("defauts.json", {
    body: JSON.stringify({ etats: [...etats], defauts, absentes, fiche: fichePath }, null, 2),
    contentType: "application/json",
  });
  await testInfo.attach("defauts.md", { body: lignes, contentType: "text/markdown" });
  for (const d of defauts)
    testInfo.annotations.push({
      type: "defaut",
      description: `${d.page} @${d.largeur} — ${d.regle} : ${d.detail}`,
    });

  // Garde-fou d'outillage : une visite qui n'a rien ouvert ne prouve rien.
  // etats compte aussi les ABSENT : on compte les pages réellement visitées, et les trois points d'entrée.
  for (const cle of ["console-liste-apporteurs", "console-fiche-apporteur", "espace-accueil"])
    expect(visitees.has(cle), `la visite n'a pas ouvert « ${cle} »`).toBe(true);
  expect(visitees.size, "la visite a ouvert trop peu de pages").toBeGreaterThanOrEqual(8);
});
