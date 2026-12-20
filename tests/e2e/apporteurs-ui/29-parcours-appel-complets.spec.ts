// Parcours 29 — la demande d'appel, de bout en bout PAR L'INTERFACE (bac à sable local, données fictives).
// Trois regards sur chaque scénario : le client (formulaire de la page du collaborateur, écran après envoi),
// l'apporteur (son espace, à 390 px) et l'équipe (console). Le moteur est le vrai ; seules les heures sont écrites en base
// (jamais d'attente réelle) : `outillage/monde-parcours-appel.ts`. Les interrupteurs ne sont allumés QUE dans la base
// du bac à sable, puis remis comme ils étaient. La réception « appel » n'est en service que si DEUX interrupteurs sont
// allumés ensemble (`garde_demandes` et `appel_reception`) : sans l'un des deux, la demande est reprise sans offre. Aucun e-mail réel : la file reste dans le Redis local.
//
// Limite connue du bac à sable : l'avenant de l'option d'appel n'est pas en vigueur dans le code actuel
// (`src/server/equipe/demandes/garde.ts`, fonction `avenantAppelEnVigueur`), donc un envoi du formulaire ne crée
// jamais de demande « appel_v4 » de lui-même. L'étape « promouvoir » appelle le vrai moteur de réception sur la demande née du
// formulaire ; le premier test ci-dessous constate l'état du formulaire seul.
import { execFileSync } from "node:child_process";

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { ADMIN_PREFIX, loginAsAdmin } from "../fixtures/admin-auth";
import { capture, refuserCookies } from "./outillage/aides";
import {
  DELAI_AVEC_VERROU_MS,
  carteConsole,
  creerCollab,
  demandeNeuve,
  envoyerEtLire,
  lireInterrupteurs,
  mondeDemandes,
  poserInterrupteurs,
  prendreVerrouInterrupteurs,
  restaurerInterrupteurs,
  siretFictif,
  viderLimites,
  type Collab,
} from "./outillage/aides-demandes";
import { sauterSansBacASable } from "./outillage/bac-a-sable";

test.describe.configure({ timeout: 300_000 });
sauterSansBacASable();

const CONSOLE = `/fr/${ADMIN_PREFIX}/collaborateurs/demandes`;
const INTERRUPTEURS = {
  contact_page: true,
  informer_collaborateur: true,
  fenetre_rappel: true,
  garde_demandes: true,
  appel_reception: true,
  console_appels: true,
} as const;

// Instants fictifs (heure de Paris, hiver) : la durée entre eux est conservée, la ligne est replacée autour de maintenant.
const MARDI_8H = "2026-12-15T08:00:00+01:00";
const MARDI_10H = "2026-12-15T10:00:00+01:00";
const MARDI_10H05 = "2026-12-15T10:05:00+01:00";
const VENDREDI_17H = "2026-12-18T17:00:00+01:00";
const VENDREDI_17H05 = "2026-12-18T17:05:00+01:00";

function outil<T>(script: string, commande: string, arg: Record<string, unknown> = {}): T {
  const sortie = execFileSync(
    "npx",
    ["tsx", `tests/e2e/apporteurs-ui/outillage/${script}.ts`, commande, JSON.stringify(arg)],
    { encoding: "utf8" },
  );
  return JSON.parse(sortie.trim().split("\n").pop()!) as T;
}
interface Etat {
  statut?: string;
  regime: string | null;
  informe: string;
  siren: string | null;
  appelEtat: string | null;
  appelProlongations: number | null;
  appelContactId: string | null;
  repriseAt: string | null;
  repriseMotif: string | null;
  gardeJusquAt: string | null;
  appelJusquAt: string | null;
  campagneExclueAt: string | null;
  journal: string[];
  retenues: number;
  prisesEnCharge: number;
  presentations: string[];
}
const promouvoir = (demandeId: string, recue: string, maintenant: string, sansDecalage = false) =>
  outil<Etat>("monde-parcours-appel", "promouvoir", { demandeId, recue, maintenant, sansDecalage });
const etat = (demandeId: string) => outil<Etat>("monde-parcours-appel", "etat", { demandeId });
const passage = () =>
  outil<{ reprises: number; sansOffre: number; echecs: number }>("monde-parcours-appel", "passage");
const decaler = (demandeId: string, minutes: number) =>
  outil<Etat>("monde-parcours-appel", "decaler", { demandeId, minutes });
const departPasse = (demandeId: string) =>
  outil<unknown>("monde-appel", "departPasse", { demandeId });
const monde = <T>(commande: string, arg: Record<string, unknown>) =>
  outil<T>("monde-appel", commande, arg);

const carte = (page: Page, entreprise: string) =>
  page.locator("section[id^='demande-']").filter({ hasText: entreprise });

async function sansDebordement(page: Page, ou: string): Promise<void> {
  const ecart = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(ecart, ou).toBeLessThanOrEqual(0);
}
async function axe(page: Page): Promise<void> {
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(
    r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`),
  ).toEqual([]);
}
const MOTS_TECHNIQUES = [
  /\bundefined\b/,
  /\bNaN\b/,
  /\[object Object\]/,
  /appel_v4|garde_v3|reprise_motif|appel_echu|appel_sans_offre/,
  /\bregime\b|régime/i,
  /\bnull\b/,
  /\bSIREN\b.*\bnull\b/,
];
/** Aucun mot technique à l'écran. */
async function sansMotTechnique(page: Page, ou: string): Promise<void> {
  const texte = await page.locator("body").innerText();
  for (const m of MOTS_TECHNIQUES) expect(texte, `${ou} : ${m}`).not.toMatch(m);
}
/** Au plus un bouton plein (principal) visible dans la zone donnée. */
async function unSeulBoutonPrincipal(zone: ReturnType<Page["locator"]>, ou: string): Promise<void> {
  const n = await zone.locator("button:visible").evaluateAll(
    (boutons) =>
      boutons.filter((b) => {
        const c = getComputedStyle(b);
        const fond = c.backgroundColor;
        return (
          fond !== "rgba(0, 0, 0, 0)" && fond !== "transparent" && fond !== "rgb(255, 255, 255)"
        );
      }).length,
  );
  expect(n, `${ou} : boutons pleins visibles`).toBeLessThanOrEqual(1);
}

test.describe.serial("@apporteur parcours 29 — la demande d'appel de bout en bout", () => {
  let admin: Page;
  let avant: Record<string, unknown> = {};
  let libererVerrou: (() => Promise<void>) | undefined;

  test.beforeAll(async ({ browser }) => {
    // Valeur écrite en clair : la garde des délais (delai-interne-sous-le-budget) ne lit qu'un nombre.
    test.setTimeout(1_740_000); // au-dessus des 180 s de `loginAsAdmin` ; attente du verrou comprise
    expect(DELAI_AVEC_VERROU_MS).toBeLessThanOrEqual(1_740_000);
    libererVerrou = await prendreVerrouInterrupteurs();
    await viderLimites();
    avant = lireInterrupteurs(Object.keys(INTERRUPTEURS));
    await poserInterrupteurs(INTERRUPTEURS);
    admin = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await loginAsAdmin(admin);
  });
  test.afterAll(async () => {
    try {
      await admin?.close();
      restaurerInterrupteurs(avant);
    } finally {
      await libererVerrou?.();
    }
  });

  /** Le client écrit par le vrai formulaire (390 px) : écran de succès lu, puis la demande est posée sous le régime d'appel. */
  async function clientEcrit(
    page: Page,
    c: Collab,
    d: ReturnType<typeof demandeNeuve>,
    recue: string,
    maintenant: string,
    nom: string,
    sansDecalage = false,
  ) {
    await page.setViewportSize({ width: 390, height: 844 });
    const l = await envoyerEtLire(page, c.id, c.slug, d);
    await expect(page.getByText("C'est envoyé, merci.")).toBeVisible();
    await sansMotTechnique(page, "écran client après envoi");
    await sansDebordement(page, "écran client après envoi");
    await capture(page, `29-${nom}-client-envoye`);
    const e = await promouvoir(l.id, recue, maintenant, sansDecalage);
    return { id: l.id, e };
  }

  test("(0) constat : le formulaire seul ne crée pas de demande « appel » (avenant non en vigueur)", async ({
    page,
  }) => {
    const c = creerCollab({ court: "p29-constat" });
    const d = demandeNeuve({ siret: siretFictif().siret });
    const l = await envoyerEtLire(page, c.id, c.slug, d);
    const e = await etat(l.id);
    expect(e.regime).toBeNull();
  });

  test.fixme("(0b) le formulaire crée de lui-même une demande « appel » quand l'interrupteur est allumé", async ({
    page,
  }) => {
    // Attendu : interrupteur « réception sous le régime appel » allumé, apporteur actif => la demande née du formulaire
    // porte le régime d'appel et une offre. Constaté : jamais, car `avenantAppelEnVigueur` rend toujours faux
    // (src/server/equipe/demandes/garde.ts:141-146). À activer avec l'avenant.
    const c = creerCollab({ court: "p29-0b" });
    const l = await envoyerEtLire(page, c.id, c.slug, demandeNeuve({ siret: siretFictif().siret }));
    expect((await etat(l.id)).regime).toBe("appel_v4");
  });

  test("(a) mardi 10 h : l'apporteur prend, appelle à 11 h, note le contact : client réservé", async ({
    page,
  }) => {
    const c = creerCollab({ court: "p29-a" });
    const d = demandeNeuve({ siret: siretFictif().siret });
    const { id, e } = await clientEcrit(page, c, d, MARDI_10H, MARDI_10H05, "a");
    expect(e.statut).toBe("garde");
    expect(e.regime).toBe("appel_v4");

    // Apporteur, sur mobile
    await page.goto(`${c.lien}/demandes`, { waitUntil: "networkidle" });
    await refuserCookies(page);
    const k = carte(page, "Demande reçue");
    await expect(k.getByRole("button", { name: "Je prends" })).toBeVisible();
    await expect(k.getByText(d.entreprise)).toHaveCount(0);
    await expect(k.getByText(d.email)).toHaveCount(0);
    await unSeulBoutonPrincipal(k, "à prendre");
    await sansMotTechnique(page, "espace, à prendre");
    await sansDebordement(page, "espace, à prendre");
    await axe(page);
    await capture(page, "29-a-espace-a-prendre");

    await k.getByRole("button", { name: "Je prends" }).click();
    await expect(page.getByRole("status").filter({ hasText: "C'est à vous" })).toBeVisible();
    await expect(k.getByText(d.entreprise)).toBeVisible();
    expect((await etat(id)).appelEtat).toBe("option");
    await capture(page, "29-a-espace-pris");

    // « À 11 h » : il a appelé, il note le contact.
    await k.getByRole("button", { name: "J'ai parlé au client" }).click();
    await page.getByRole("radio", { name: "Au téléphone" }).check();
    await page.getByRole("radio", { name: "Être rappelé" }).check();
    await page.getByRole("checkbox", { name: /Je confirme/ }).check();
    await unSeulBoutonPrincipal(page.locator("form:visible"), "formulaire de contact");
    await page.getByRole("button", { name: "Enregistrer" }).click();
    await expect(page).toHaveURL(/fait=contact/);
    await expect(page.getByRole("status").filter({ hasText: "C'est noté, merci." })).toBeVisible();
    // (a2) la fin réelle de la réservation est lue et dite : « reste à vous jusqu'au JJ/MM ».
    await expect(k).toContainText(
      /C'est noté\. Vous avez parlé au client le \d{2}\/\d{2}\. Cette entreprise reste à vous jusqu'au \d{2}\/\d{2}(\/\d{4})?\./,
    );
    await expect(k).not.toContainText("regarde cette demande");
    await expect(k.getByText(d.entreprise)).toBeVisible(); // les coordonnées restent lisibles après le contact
    await sansMotTechnique(page, "espace, contact noté");
    await sansDebordement(page, "espace, contact noté");
    await axe(page);
    await capture(page, "29-a-espace-contact");

    const fin = await etat(id);
    expect(fin.retenues).toBe(1);
    expect(fin.appelContactId).not.toBeNull();
    expect(fin.presentations).toContain("reservee:lui"); // client réservé pour lui
    expect(fin.repriseAt).toBeNull();

    // Même après un passage planifié, rien ne revient à l'équipe : le contact est noté.
    passage();
    expect((await etat(id)).repriseAt).toBeNull();

    // Équipe : la fiche montre l'appel noté.
    await admin.goto(`${CONSOLE}/${id}`, { waitUntil: "networkidle" });
    await expect(admin.locator("#appel")).toContainText(/Collaborateur : Contact avec le client/);
    await sansMotTechnique(admin, "console, fiche");
    await capture(admin, "29-a-console-fiche");
  });

  test("(b) mardi 8 h : personne ne prend ; à 11 h la demande revient à Axion-IA.com, l'apporteur ne voit plus les coordonnées", async ({
    page,
  }) => {
    const c = creerCollab({ court: "p29-b" });
    const d = demandeNeuve({ siret: siretFictif().siret });
    const { id } = await clientEcrit(page, c, d, MARDI_8H, "2026-12-15T08:05:00+01:00", "b");

    // 8 h 05 : à prendre, sans coordonnées.
    await page.goto(`${c.lien}/demandes`, { waitUntil: "networkidle" });
    await refuserCookies(page);
    const k = carte(page, "Demande reçue");
    await expect(k.getByRole("button", { name: "Je prends" })).toBeVisible();
    await expect(k.getByText(d.entreprise)).toHaveCount(0);
    await capture(page, "29-b-espace-8h");

    // 11 h : l'heure limite est passée, personne n'a pris. La carte le dit avant même le passage planifié.
    decaler(id, -(3 * 60 + 5));
    await page.goto(`${c.lien}/demandes`, { waitUntil: "networkidle" });
    await expect(k.getByRole("button", { name: "Je prends" })).toHaveCount(0);
    await expect(k).toContainText(/Trop tard|Délai passé/);
    await expect(k.getByText(d.entreprise)).toHaveCount(0);
    await sansMotTechnique(page, "espace, 11 h avant le passage");
    await capture(page, "29-b-espace-11h-avant-passage");

    // Le passage planifié rend la demande à l'équipe, qui a désormais l'entreprise.
    const p = passage();
    expect(p.echecs).toBe(0);
    const fin = await etat(id);
    expect(fin.repriseAt).not.toBeNull();
    expect(fin.appelEtat === null || fin.appelEtat === "echue").toBe(true);
    expect(fin.prisesEnCharge).toBeGreaterThanOrEqual(1);
    await page.goto(`${c.lien}/demandes`, { waitUntil: "networkidle" });
    const k2 = carte(page, "Demande reçue");
    await expect(k2).toContainText("Axion-IA.com s'occupe de cette demande.");
    for (const interdit of [d.entreprise, d.email, "+33 6 12 34 56 78", "+33612345678"])
      await expect(page.locator("body")).not.toContainText(interdit);
    await expect(k2.getByRole("button")).toHaveCount(0);
    await sansMotTechnique(page, "espace, après reprise");
    await sansDebordement(page, "espace, après reprise");
    await axe(page);
    await capture(page, "29-b-espace-repris");

    // Équipe : la fiche porte la demande et le journal ne montre aucun appel de l'apporteur.
    await admin.goto(`${CONSOLE}/${id}`, { waitUntil: "networkidle" });
    await expect(admin.locator("#appel")).toContainText("Aucun appel noté.");
    await expect(admin.locator("body")).toContainText(d.entreprise);
    await sansMotTechnique(admin, "console, fiche reprise");
    await capture(admin, "29-b-console-fiche");
  });

  test("(c) vendredi 17 h, délai lundi 11 h : deux essais sans réponse, puis retour à l'équipe ; 2e essai refusé avant la fin du premier délai", async ({
    page,
  }) => {
    const c = creerCollab({ court: "p29-c" });
    const d = demandeNeuve({ siret: siretFictif().siret });
    const { id, e } = await clientEcrit(page, c, d, VENDREDI_17H, VENDREDI_17H05, "c", true); // heures du moteur à l'heure réelle : la carte exige la limite calculée par la règle
    expect(e.statut).toBe("garde");

    await page.goto(`${c.lien}/demandes`, { waitUntil: "networkidle" });
    await refuserCookies(page);
    const k = carte(page, "Demande reçue");
    await k.getByRole("button", { name: "Je prends" }).click();
    await expect(page.getByRole("status").filter({ hasText: "C'est à vous" })).toBeVisible();

    // Un second onglet ouvre dès maintenant le formulaire d'essai (avant que le 1er essai soit noté).
    const onglet2 = await page.context().newPage();
    await onglet2.setViewportSize({ width: 390, height: 844 });
    await onglet2.goto(`${c.lien}/demandes`, { waitUntil: "networkidle" });
    const k2e = carte(onglet2, "Demande reçue");
    await k2e.getByRole("button", { name: "J'ai essayé, pas de réponse" }).click();
    await onglet2.getByRole("radio", { name: "Par SMS" }).check();

    // 1er essai, dans le premier onglet
    await k.getByRole("button", { name: "J'ai essayé, pas de réponse" }).click();
    await page.getByRole("radio", { name: "Par téléphone" }).check();
    await page.getByRole("button", { name: "Noter mon essai" }).click();
    await expect(page).toHaveURL(/fait=essai/);
    await expect(page.getByRole("status").filter({ hasText: "Essai noté" })).toBeVisible();
    expect(await etat(id)).toMatchObject({ appelEtat: "essai", appelProlongations: 1 });
    await expect(k).toContainText(/Vous pourrez noter un autre essai à partir de/);
    // Avant la fin du premier délai, l'écran ne propose plus de 2e essai.
    await expect(k.getByRole("button", { name: "J'ai essayé, pas de réponse" })).toHaveCount(0);
    await sansMotTechnique(page, "espace, 1er essai");
    await sansDebordement(page, "espace, 1er essai");
    await capture(page, "29-c-espace-essai1");

    // 2e essai AVANT la fin du premier délai, envoyé depuis le formulaire resté ouvert dans l'autre onglet : refusé, et
    // le refus se voit (un bandeau d'alerte). Rien n'est écrit.
    await onglet2.getByRole("button", { name: "Noter mon essai" }).click();
    // (c2) le refus dit à partir de quand un autre essai sera possible, au lieu d'un « réessayez » inutile.
    await expect(
      onglet2
        .getByRole("alert")
        .filter({ hasText: /Vous pourrez noter un autre essai à partir de/ }),
    ).toBeVisible();
    const refuse = await etat(id);
    expect(refuse.appelProlongations).toBe(1);
    expect(refuse.retenues).toBe(1);
    await sansMotTechnique(onglet2, "espace, 2e essai refusé");
    await sansDebordement(onglet2, "espace, 2e essai refusé");
    await capture(onglet2, "29-c-espace-essai2-refuse");
    await onglet2.close();

    // Le premier délai est passé : le 2e essai est accepté.
    departPasse(id);
    await page.goto(`${c.lien}/demandes`, { waitUntil: "networkidle" });
    await k.getByRole("button", { name: "J'ai essayé, pas de réponse" }).click();
    await page.getByRole("radio", { name: "Par SMS" }).check();
    await page.getByRole("button", { name: "Noter mon essai" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Essai noté" })).toBeVisible();
    expect((await etat(id)).appelProlongations).toBe(2);
    await expect(k).toContainText(/Ensuite, Axion-IA\.com appelle le client/);
    await expect(k.getByRole("button", { name: "J'ai essayé, pas de réponse" })).toHaveCount(0);
    await capture(page, "29-c-espace-essai2");

    // Fin du dernier délai, sans contact : retour à l'équipe.
    monde<unknown>("echeance", { demandeId: id, minutes: 5 });
    passage();
    const fin = await etat(id);
    expect(fin.repriseAt).not.toBeNull();
    expect(fin.appelContactId).toBeNull();
    await page.goto(`${c.lien}/demandes`, { waitUntil: "networkidle" });
    await expect(carte(page, "Demande reçue")).toContainText(
      "Axion-IA.com s'occupe de cette demande.",
    );
    await expect(page.locator("body")).not.toContainText(d.email);
    await sansMotTechnique(page, "espace, après retour à l'équipe");
    await axe(page);
    await capture(page, "29-c-espace-repris");

    await admin.goto(`${CONSOLE}/${id}`, { waitUntil: "networkidle" });
    await expect(admin.locator("#appel")).toContainText(/Pas de réponse/);
    await sansMotTechnique(admin, "console, fiche");
    await capture(admin, "29-c-console-fiche");
  });

  test("(d) client déjà suivi par un autre collaborateur : texte neutre, aucune offre", async ({
    page,
  }) => {
    const c = creerCollab({ court: "p29-d" });
    const autre = creerCollab({ court: "p29-d-autre" });
    const { siret } = mondeDemandes<{ siret: string }>("suivie", {
      apporteurId: autre.id,
      denomination: "Societe Rivale Nommee",
    });
    const d = demandeNeuve({ siret });
    await page.setViewportSize({ width: 390, height: 844 });
    const l = await envoyerEtLire(page, c.id, c.slug, d);
    // Client : le même écran de succès que pour tout le monde, sans rien dire de l'autre collaborateur.
    const succes = await page.getByRole("status").innerText();
    expect(succes).not.toMatch(/rival|déjà suivi|autre|p29-d|Societe/i);
    await sansMotTechnique(page, "écran client");
    await capture(page, "29-d-client-envoye");

    const e = await etat(l.id);
    expect(e.informe).toBe("sans_coordonnees_deja_suivie");
    expect(e.regime).toBeNull();
    expect(e.gardeJusquAt).toBeNull(); // aucune offre

    // Apporteur : texte neutre, aucune coordonnée, aucun bouton.
    await page.goto(`${c.lien}/demandes`, { waitUntil: "networkidle" });
    await refuserCookies(page);
    const corps = await page.locator("body").innerText();
    expect(corps).toMatch(/Une demande est arrivée le \d{2}\/\d{2}\. Axion-IA\.com s'en occupe\./);
    for (const interdit of [
      d.email,
      d.entreprise,
      "Societe Rivale",
      "p29-d-autre",
      "+33 6 12 34 56 78",
    ])
      expect(corps, interdit).not.toContain(interdit);
    await expect(
      page.getByRole("button", { name: /Je prends|J'ai essayé|J'ai parlé/ }),
    ).toHaveCount(0);
    await sansMotTechnique(page, "espace");
    await sansDebordement(page, "espace");
    await axe(page);
    await capture(page, "29-d-espace");

    // L'autre collaborateur n'en voit rien non plus.
    await page.goto(`${autre.lien}/demandes`, { waitUntil: "networkidle" });
    expect(await page.locator("body").innerText()).not.toContain(d.entreprise);

    // Équipe : la demande est là, c'est elle qui rappelle.
    await admin.goto(CONSOLE, { waitUntil: "networkidle" });
    await expect(admin.locator("body")).toContainText(d.entreprise);
    await capture(admin, "29-d-console");
  });

  test("(e) collaborateur en pause ou désactivé : Axion-IA.com appelle", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    // En pause d'emblée
    const enPause = creerCollab({ court: "p29-e-pause", pause: true });
    const dP = demandeNeuve({ siret: siretFictif().siret });
    const lp = await envoyerEtLire(page, enPause.id, enPause.slug, dP);
    await expect(page.getByText("C'est envoyé, merci.")).toBeVisible();
    await capture(page, "29-e-client-pause");
    const ep = await etat(lp.id);
    expect(ep.informe).toBe("non_envoye_pause");
    expect(ep.gardeJusquAt).toBeNull();
    await page.goto(`${enPause.lien}/demandes`, { waitUntil: "networkidle" });
    await refuserCookies(page);
    const corpsP = await page.locator("body").innerText();
    for (const interdit of [dP.email, dP.entreprise, "+33 6 12 34 56 78"])
      expect(corpsP, interdit).not.toContain(interdit);
    await expect(
      page.getByRole("button", { name: /Je prends|J'ai essayé|J'ai parlé/ }),
    ).toHaveCount(0);
    await sansMotTechnique(page, "espace en pause");
    await capture(page, "29-e-espace-pause");
    await admin.goto(CONSOLE, { waitUntil: "networkidle" });
    await expect(admin.locator("body")).toContainText(dP.entreprise);
    await capture(admin, "29-e-console-pause");

    // Désactivé (dossier résilié) : l'espace est un 404 neutre, la demande, déjà reçue, ne lui livre rien.
    const resilie = creerCollab({ court: "p29-e-resilie" });
    const dR = demandeNeuve({ siret: siretFictif().siret });
    const rr = await clientEcrit(page, resilie, dR, MARDI_10H, MARDI_10H05, "e-resilie");
    outil<unknown>("monde-parcours-appel", "resilier", { apporteurId: resilie.id });
    const r = await page.goto(`${resilie.lien}/demandes`, { waitUntil: "networkidle" });
    expect(r?.status()).toBe(404);
    const corpsR = await page.locator("body").innerText();
    for (const interdit of [dR.email, dR.entreprise, "+33 6 12 34 56 78"])
      expect(corpsR, interdit).not.toContain(interdit);
    await capture(page, "29-e-espace-resilie");
    // À l'heure limite, le passage ne nomme aucun apporteur et la demande revient à l'équipe.
    decaler(rr.id, -(8 * 60 + 5));
    expect(passage().echecs).toBe(0);
    expect((await etat(rr.id)).repriseAt).not.toBeNull();
    await admin.goto(`${CONSOLE}/${rr.id}`, { waitUntil: "networkidle" });
    await expect(admin.locator("body")).toContainText(dR.entreprise);
    await capture(admin, "29-e-console-resilie");
  });

  test("(e2) pause posée après l'offre : plus de bouton « Je prends », Axion-IA.com appelle", async ({
    page,
  }) => {
    const c = creerCollab({ court: "p29-e2" });
    const d = demandeNeuve({ siret: siretFictif().siret });
    const { id } = await clientEcrit(page, c, d, MARDI_10H, MARDI_10H05, "e2");
    outil<unknown>("monde-parcours-appel", "pause", { memberId: c.memberId });
    await page.goto(`${c.lien}/demandes`, { waitUntil: "networkidle" });
    await refuserCookies(page);
    await expect(page.getByRole("button", { name: "Je prends" })).toHaveCount(0);
    await expect(page.locator("body")).toContainText(
      "Axion-IA.com s'en occupe pendant votre pause.",
    );
    for (const interdit of [d.entreprise, d.email, "+33 6 12 34 56 78"])
      await expect(page.locator("body")).not.toContainText(interdit);
    await sansMotTechnique(page, "espace, pause après l'offre");
    await sansDebordement(page, "espace, pause après l'offre");
    await axe(page);
    await capture(page, "29-e2-espace-pause-apres-offre");
    // Rien n'a été pris, rien n'est prolongé.
    expect(await etat(id)).toMatchObject({ appelEtat: null, appelProlongations: null });
    // À l'heure limite, la demande revient à l'équipe comme avant.
    decaler(id, -(8 * 60 + 5));
    expect(passage().echecs).toBe(0);
    expect((await etat(id)).repriseAt).not.toBeNull();
  });

  test("(f) deux demandes de la même entreprise sur deux pages : une seule offre vivante", async ({
    page,
  }) => {
    const A = creerCollab({ court: "p29-f-a" });
    const B = creerCollab({ court: "p29-f-b" });
    const { siret } = siretFictif();
    const d1 = demandeNeuve({ siret, email: `premier.${Date.now()}@exemple.invalid` });
    const d2 = demandeNeuve({ siret, email: `second.${Date.now()}@exemple.invalid` });
    const un = await clientEcrit(page, A, d1, MARDI_10H, MARDI_10H05, "f1");
    expect(un.e.statut).toBe("garde");
    const deux = await clientEcrit(page, B, d2, MARDI_10H, MARDI_10H05, "f2");
    // La 2e demande ne porte pas d'offre : l'entreprise est déjà offerte à la page A.
    expect(deux.e.gardeJusquAt).toBeNull();
    expect(deux.e.repriseAt).not.toBeNull();
    expect((await etat(un.id)).gardeJusquAt).not.toBeNull();
    const vivantes = [await etat(un.id), await etat(deux.id)].filter(
      (x) => x.gardeJusquAt !== null && x.repriseAt === null,
    );
    expect(vivantes).toHaveLength(1);

    await page.goto(`${A.lien}/demandes`, { waitUntil: "networkidle" });
    await refuserCookies(page);
    await expect(page.getByRole("button", { name: "Je prends" })).toHaveCount(1);
    await capture(page, "29-f-espace-a");
    await page.goto(`${B.lien}/demandes`, { waitUntil: "networkidle" });
    const corpsB = await page.locator("body").innerText();
    expect(corpsB).not.toContain(d2.entreprise);
    expect(corpsB).not.toContain(d2.email);
    expect(corpsB).not.toContain(d1.email);
    await expect(page.getByRole("button", { name: /Je prends/ })).toHaveCount(0);
    await sansMotTechnique(page, "espace B");
    await sansDebordement(page, "espace B");
    await capture(page, "29-f-espace-b");

    await admin.goto(CONSOLE, { waitUntil: "networkidle" });
    await expect(admin.locator("body")).toContainText(d2.entreprise);
    await capture(admin, "29-f-console");
  });

  test("(f2) l'entreprise de l'apporteur lui-même : aucune offre, aucune coordonnée", async ({
    page,
  }) => {
    const { siren, siret } = siretFictif();
    const c = creerCollab({ court: "p29-f2", siren });
    const d = demandeNeuve({ siret });
    const { id, e } = await clientEcrit(page, c, d, MARDI_10H, MARDI_10H05, "f2");
    expect(e.gardeJusquAt).toBeNull();
    expect(e.repriseAt).not.toBeNull();
    await page.goto(`${c.lien}/demandes`, { waitUntil: "networkidle" });
    await refuserCookies(page);
    const corps = await page.locator("body").innerText();
    for (const interdit of [d.email, d.entreprise, "+33 6 12 34 56 78"])
      expect(corps, interdit).not.toContain(interdit);
    await expect(page.getByRole("button", { name: "Je prends" })).toHaveCount(0);
    await sansMotTechnique(page, "espace");
    await capture(page, "29-f2-espace");
    await admin.goto(`${CONSOLE}/${id}`, { waitUntil: "networkidle" });
    await expect(admin.locator("body")).toContainText(d.entreprise);
  });

  test("(g1) l'équipe enregistre un appel sans réponse depuis la fiche", async ({ page }) => {
    const c = creerCollab({ court: "p29-g1" });
    const { id } = await clientEcrit(page, c, demandeNeuve(), MARDI_10H, MARDI_10H05, "g1");
    await admin.goto(`${CONSOLE}/${id}`, { waitUntil: "networkidle" });
    const bloc = admin.locator("#appel");
    await bloc.getByLabel("Résultat").selectOption("sans_reponse");
    await bloc.getByRole("button", { name: "Enregistrer l'appel" }).click();
    await expect(bloc).toContainText(/Équipe : Pas de réponse/, { timeout: 30_000 });
    expect((await etat(id)).journal.join()).toContain("societe:essai");
  });

  test("(g2) la fiche de la console n'a qu'un seul bouton principal", async ({ page }) => {
    const c = creerCollab({ court: "p29-g2" });
    const { id } = await clientEcrit(page, c, demandeNeuve(), MARDI_10H, MARDI_10H05, "g2");
    await admin.goto(`${CONSOLE}/${id}`, { waitUntil: "networkidle" });
    await unSeulBoutonPrincipal(admin.locator("#appel"), "fiche de la console");
  });

  test("(g) l'équipe enregistre un appel, reprend, ajoute le SIRET, ne relance plus", async ({
    page,
  }) => {
    // Client sans SIRET : sous le régime d'appel, la demande naît tout de même avec coordonnées.
    const c = creerCollab({ court: "p29-g" });
    const d = demandeNeuve();
    const { id, e } = await clientEcrit(page, c, d, MARDI_10H, MARDI_10H05, "g");
    expect(e.regime).toBe("appel_v4");
    expect(e.siren).toBeNull();

    await admin.goto(`${CONSOLE}/${id}`, { waitUntil: "networkidle" });
    const bloc = admin.locator("#appel");
    await expect(bloc).toContainText("Aucun appel noté.");
    await capture(admin, "29-g-console-avant");

    // 1. Reprendre la demande (la saisie d'un appel par l'équipe est le test (g1) ci-dessus)
    await bloc.getByRole("button", { name: "Reprendre cette demande" }).click();
    await expect.poll(async () => (await etat(id)).repriseAt, { timeout: 30_000 }).not.toBeNull();
    await expect(
      bloc.locator("form").filter({ hasText: "Reprendre la demande" }).getByRole("status"),
    ).toContainText(/\S/);
    const reprise = await etat(id);
    expect(reprise.repriseAt).not.toBeNull();
    await capture(admin, "29-g-console-reprise");

    // 2. Ajouter le SIRET
    const { siret } = siretFictif();
    await bloc.getByLabel(/SIRET de l'entreprise/).fill(siret);
    await bloc.getByRole("button", { name: "Ajouter le SIRET" }).click();
    await expect
      .poll(async () => (await etat(id)).siren, { timeout: 30_000 })
      .toBe(siret.slice(0, 9));
    await capture(admin, "29-g-console-siret");

    // 3. Ne plus relancer
    await bloc.getByRole("button", { name: /Ne plus relancer/ }).click();
    await expect
      .poll(async () => (await etat(id)).campagneExclueAt, { timeout: 30_000 })
      .not.toBeNull();
    await expect(bloc).toContainText("Cette demande ne sera plus relancée.");
    await sansMotTechnique(admin, "console, fiche après les gestes");
    await capture(admin, "29-g-console-fin");

    // Apporteur : après la reprise, plus aucune coordonnée.
    await page.goto(`${c.lien}/demandes`, { waitUntil: "networkidle" });
    await refuserCookies(page);
    const corps = await page.locator("body").innerText();
    for (const interdit of [d.email, d.entreprise, "+33 6 12 34 56 78"])
      expect(corps, interdit).not.toContain(interdit);
    await sansMotTechnique(page, "espace, après reprise");
    await capture(page, "29-g-espace");
  });

  test("(g3) contact noté sans SIRET : l'équipe ajoute le SIRET, la réservation de l'apporteur se pose depuis son appel", async ({
    page,
  }) => {
    const c = creerCollab({ court: "p29-g3" });
    const d = demandeNeuve();
    const { id, e } = await clientEcrit(page, c, d, MARDI_10H, MARDI_10H05, "g3");
    expect(e.regime).toBe("appel_v4");
    expect(e.siren).toBeNull();

    // L'apporteur prend, puis note son contact : sans SIRET, aucune réservation encore.
    await page.goto(`${c.lien}/demandes`, { waitUntil: "networkidle" });
    await refuserCookies(page);
    const k = carte(page, "Demande reçue");
    await k.getByRole("button", { name: "Je prends" }).click();
    await expect(page.getByRole("status").filter({ hasText: "C'est à vous" })).toBeVisible();
    await k.getByRole("button", { name: "J'ai parlé au client" }).click();
    await page.getByRole("radio", { name: "Au téléphone" }).check();
    await page.getByRole("radio", { name: "Être rappelé" }).check();
    await page.getByRole("checkbox", { name: /Je confirme/ }).check();
    await page.getByRole("button", { name: "Enregistrer" }).click();
    await expect(page).toHaveURL(/fait=contact/);
    await expect(k).toContainText("Axion-IA.com regarde cette demande");
    expect((await etat(id)).presentations).toEqual([]);

    // L'équipe trouve le SIRET et l'ajoute depuis la fiche.
    await admin.goto(`${CONSOLE}/${id}`, { waitUntil: "networkidle" });
    const bloc = admin.locator("#appel");
    const { siret } = siretFictif();
    await bloc.getByLabel(/SIRET de l'entreprise/).fill(siret);
    await bloc.getByRole("button", { name: "Ajouter le SIRET" }).click();
    await expect
      .poll(async () => (await etat(id)).siren, { timeout: 30_000 })
      .toBe(siret.slice(0, 9));
    // Plusieurs zones « status » vides sur la fiche : on vise celle qui porte le résultat.
    const resultat = bloc.getByRole("status").filter({ hasText: /SIRET ajouté/ });
    await expect(resultat).toContainText(/réservée à l'apporteur/);
    await sansMotTechnique(admin, "console, SIRET après contact");
    await capture(admin, "29-g3-console-siret");
    expect((await etat(id)).presentations).toContain("reservee:lui");

    // Apporteur : la carte dit jusqu'à quand l'entreprise reste à lui.
    await page.goto(`${c.lien}/demandes`, { waitUntil: "networkidle" });
    await expect(k).toContainText(/Cette entreprise reste à vous jusqu'au \d{2}\/\d{2}/);
    await expect(k).not.toContainText("regarde cette demande");
    await sansMotTechnique(page, "espace, après le SIRET");
    await sansDebordement(page, "espace, après le SIRET");
    await capture(page, "29-g3-espace");

    // Console « À relancer » : la section des rappels sans nouvelles est là, sans total ni classement.
    await admin.goto(`${CONSOLE}/a-relancer`, { waitUntil: "networkidle" });
    await expect(
      admin.getByRole("heading", { name: "Rappels annoncés, sans nouvelles" }),
    ).toBeVisible();
    await sansMotTechnique(admin, "console, à relancer");
  });

  test("(h1) double clic : une seule prise, un seul essai, un seul contact", async ({ page }) => {
    const c = creerCollab({ court: "p29-h1" });
    const d = demandeNeuve({ siret: siretFictif().siret });
    const { id } = await clientEcrit(page, c, d, MARDI_10H, MARDI_10H05, "h1");
    await page.goto(`${c.lien}/demandes`, { waitUntil: "networkidle" });
    await refuserCookies(page);
    const k = carte(page, "Demande reçue");
    await k.getByRole("button", { name: "Je prends" }).dblclick();
    await expect(page.getByRole("status").filter({ hasText: "C'est à vous" })).toBeVisible();
    await k.getByRole("button", { name: "J'ai essayé, pas de réponse" }).click();
    await page.getByRole("radio", { name: "Par téléphone" }).check();
    await page.getByRole("button", { name: "Noter mon essai" }).dblclick();
    await expect(page.getByRole("status").filter({ hasText: "Essai noté" })).toBeVisible();
    const apresEssai = await etat(id);
    expect(apresEssai.appelProlongations).toBe(1);
    expect(apresEssai.retenues).toBe(1);

    // Contact : premier délai passé, puis double clic sur « Enregistrer ».
    departPasse(id);
    await page.goto(`${c.lien}/demandes`, { waitUntil: "networkidle" });
    await k.getByRole("button", { name: "J'ai parlé au client" }).click();
    await page.getByRole("radio", { name: "Au téléphone" }).check();
    await page.getByRole("radio", { name: "Être rappelé" }).check();
    await page.getByRole("checkbox", { name: /Je confirme/ }).check();
    await page.getByRole("button", { name: "Enregistrer" }).dblclick();
    await expect(page.getByRole("status").filter({ hasText: "C'est noté, merci." })).toBeVisible();
    const fin = await etat(id);
    expect(fin.retenues).toBe(2); // un essai + un contact, jamais deux contacts
    expect(fin.journal.filter((x) => x.includes(":contact:"))).toHaveLength(1);
    expect(fin.presentations.filter((x) => x === "reservee:lui")).toHaveLength(1);
    await capture(page, "29-h1-espace");
  });

  test("(h2) deux onglets : la même demande ne se prend qu'une fois", async ({ page }) => {
    const c = creerCollab({ court: "p29-h2" });
    const d = demandeNeuve({ siret: siretFictif().siret });
    const { id } = await clientEcrit(page, c, d, MARDI_10H, MARDI_10H05, "h2");
    const onglet2 = await page.context().newPage();
    await onglet2.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${c.lien}/demandes`, { waitUntil: "networkidle" });
    await refuserCookies(page);
    await onglet2.goto(`${c.lien}/demandes`, { waitUntil: "networkidle" });
    await carte(page, "Demande reçue").getByRole("button", { name: "Je prends" }).click();
    await expect(page.getByRole("status").filter({ hasText: "C'est à vous" })).toBeVisible();
    // Le 2e onglet montre encore l'ancien écran : son clic est reçu, sans seconde prise.
    await carte(onglet2, "Demande reçue").getByRole("button", { name: "Je prends" }).click();
    await expect(onglet2.getByRole("status").or(onglet2.getByRole("alert")).first()).toContainText(
      /Déjà enregistré|déjà prise/,
    );
    await sansMotTechnique(onglet2, "second onglet");
    await capture(onglet2, "29-h2-second-onglet");
    const e = await etat(id);
    expect(e.appelEtat).toBe("option");
    expect(e.journal).toHaveLength(0);
    await onglet2.close();
  });

  test("(h3) retour arrière puis avant : l'écran reste juste et rien n'est renvoyé", async ({
    page,
  }) => {
    const c = creerCollab({ court: "p29-h3" });
    const d = demandeNeuve({ siret: siretFictif().siret });
    const { id } = await clientEcrit(page, c, d, MARDI_10H, MARDI_10H05, "h3");
    await page.goto(`${c.lien}/demandes`, { waitUntil: "networkidle" });
    await refuserCookies(page);
    await carte(page, "Demande reçue").getByRole("button", { name: "Je prends" }).click();
    await expect(page.getByRole("status").filter({ hasText: "C'est à vous" })).toBeVisible();
    await page.goBack({ waitUntil: "networkidle" });
    await page.goForward({ waitUntil: "networkidle" });
    const k = carte(page, "Demande reçue");
    await expect(k.getByText(d.entreprise)).toBeVisible();
    await expect(k.getByRole("button", { name: "Je prends" })).toHaveCount(0);
    await sansMotTechnique(page, "après retour arrière");
    await sansDebordement(page, "après retour arrière");
    await capture(page, "29-h3-retour");
    const e = await etat(id);
    expect(e.appelEtat).toBe("option");
    expect(e.journal).toHaveLength(0);
  });

  test("(h4) page rechargée après le délai : « trop tard », rien ne se prend", async ({ page }) => {
    const c = creerCollab({ court: "p29-h4" });
    const d = demandeNeuve({ siret: siretFictif().siret });
    const { id } = await clientEcrit(page, c, d, MARDI_10H, MARDI_10H05, "h4");
    await page.goto(`${c.lien}/demandes`, { waitUntil: "networkidle" });
    await refuserCookies(page);
    const k = carte(page, "Demande reçue");
    await expect(k.getByRole("button", { name: "Je prends" })).toBeVisible();
    // Le délai passe pendant que la page est ouverte.
    decaler(id, -(8 * 60 + 5));
    await k.getByRole("button", { name: "Je prends" }).click();
    await expect(
      page
        .getByRole("alert")
        .filter({ hasText: /Trop tard|l'heure est passée/ })
        .first(),
    ).toBeVisible();
    expect((await etat(id)).appelEtat).toBeNull();
    await page.reload({ waitUntil: "networkidle" });
    await expect(carte(page, "Demande reçue")).toContainText(/Trop tard|Délai passé/);
    await expect(page.locator("body")).not.toContainText(d.entreprise);
    await sansMotTechnique(page, "après rechargement");
    await capture(page, "29-h4-trop-tard");
  });

  test("(h5) clavier seul : prendre, noter un essai", async ({ page }) => {
    const c = creerCollab({ court: "p29-h5" });
    const d = demandeNeuve({ siret: siretFictif().siret });
    const { id } = await clientEcrit(page, c, d, MARDI_10H, MARDI_10H05, "h5");
    await page.goto(`${c.lien}/demandes`, { waitUntil: "networkidle" });
    await refuserCookies(page);
    const atteindre = async (nom: string | RegExp) => {
      for (let i = 0; i < 60; i++) {
        await page.keyboard.press("Tab");
        const ok = await page.evaluate(
          (n) => {
            const el = document.activeElement as HTMLElement | null;
            const t = (el?.getAttribute("aria-label") ?? el?.textContent ?? "").trim();
            return new RegExp(n).test(t);
          },
          typeof nom === "string" ? nom.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") : nom.source,
        );
        if (ok) return;
      }
      throw new Error(`pas atteint au clavier : ${String(nom)}`);
    };
    await atteindre("Je prends");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("status").filter({ hasText: "C'est à vous" })).toBeVisible();
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await atteindre("J'ai essayé, pas de réponse");
    await page.keyboard.press("Enter");
    const radio = page.getByRole("radio", { name: "Par téléphone" });
    await radio.focus();
    await page.keyboard.press("Space");
    await expect(radio).toBeChecked();
    await atteindre("Noter mon essai");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("status").filter({ hasText: "Essai noté" })).toBeVisible();
    expect(await etat(id)).toMatchObject({ appelEtat: "essai", appelProlongations: 1 });
    await capture(page, "29-h5-clavier");
  });

  test("(h6) sans JavaScript : la carte se lit et « Je prends » fonctionne", async ({
    browser,
  }) => {
    const c = creerCollab({ court: "p29-h6" });
    const d = demandeNeuve({ siret: siretFictif().siret });
    const contexte = await browser.newContext({
      viewport: { width: 390, height: 844 },
      javaScriptEnabled: false,
    });
    const page = await contexte.newPage();
    try {
      const { id } = await clientEcrit(page, c, d, MARDI_10H, MARDI_10H05, "h6").catch(async () => {
        // Le formulaire du client demande JavaScript : la demande est alors posée avec JavaScript, puis lue sans.
        const avecJs = await browser.newContext({ viewport: { width: 390, height: 844 } });
        const p = await avecJs.newPage();
        const r = await clientEcrit(p, c, d, MARDI_10H, MARDI_10H05, "h6");
        await avecJs.close();
        return r;
      });
      await page.goto(`${c.lien}/demandes`, { waitUntil: "load" });
      await expect(page.getByRole("button", { name: "Je prends" })).toBeVisible();
      await page.getByRole("button", { name: "Je prends" }).click();
      await page.waitForLoadState("load");
      await expect(page.locator("body")).toContainText(d.entreprise);
      expect((await etat(id)).appelEtat).toBe("option");
      await capture(page, "29-h6-sans-js");
    } finally {
      await contexte.close();
    }
  });

  test("(k) un autre apporteur réserve l'entreprise pendant l'option : demande close, terminée pour l'équipe", async ({
    page,
  }) => {
    const c = creerCollab({ court: "p29-k" });
    const d = demandeNeuve({ siret: siretFictif().siret });
    const { id } = await clientEcrit(page, c, d, MARDI_10H, MARDI_10H05, "k");

    // L'apporteur prend : l'option est à lui.
    await page.goto(`${c.lien}/demandes`, { waitUntil: "networkidle" });
    await refuserCookies(page);
    const k = carte(page, "Demande reçue");
    await k.getByRole("button", { name: "Je prends" }).click();
    await expect(page.getByRole("status").filter({ hasText: "C'est à vous" })).toBeVisible();
    expect((await etat(id)).appelEtat).toBe("option");

    // Un autre apporteur déclare et réserve l'entreprise.
    const r = outil<Etat & { closes: number }>("monde-parcours-appel", "declarationAutre", {
      demandeId: id,
    });
    expect(r.closes).toBe(1);
    expect(r.appelEtat).toBe("close_autre");
    expect(r.prisesEnCharge).toBe(0);

    // Apporteur : plus disponible, sans coordonnées ni bouton.
    await page.goto(`${c.lien}/demandes`, { waitUntil: "networkidle" });
    const k2 = carte(page, "Demande reçue");
    await expect(k2).toContainText("Cette demande n'est plus disponible.");
    await expect(k2.getByRole("button")).toHaveCount(0);
    await expect(page.locator("body")).not.toContainText(d.entreprise);
    await sansMotTechnique(page, "espace, demande close");
    await sansDebordement(page, "espace, demande close");
    await capture(page, "29-k-espace-close");

    // Le passage planifié ne la rend pas à l'équipe.
    expect(passage().echecs).toBe(0);
    const fin = await etat(id);
    expect(fin.appelEtat).toBe("close_autre");
    expect(fin.prisesEnCharge).toBe(0);

    // Équipe, écran des appels : la demande n'est ni « à appeler » ni « chez un apporteur ».
    await admin.goto(CONSOLE, { waitUntil: "networkidle" });
    await expect(admin.getByRole("heading", { name: "À appeler maintenant" })).toBeVisible();
    await expect(admin.locator("main, body").first()).not.toContainText(d.entreprise);
    await capture(admin, "29-k-console-appels");
    // Équipe, file de rappel (écran des appels éteint) : la demande est terminée, avec un libellé clair.
    await poserInterrupteurs({ ...INTERRUPTEURS, console_appels: false });
    try {
      await admin.goto(CONSOLE, { waitUntil: "networkidle" });
      const terminee = await carteConsole(admin, d.entreprise);
      await expect(terminee).toContainText("Terminé · entreprise réservée par un autre apporteur");
      await expect(terminee).not.toContainText("rendue à l'équipe");
      await sansMotTechnique(admin, "console, file de rappel, demande close");
      await capture(admin, "29-k-console-terminee");
    } finally {
      await poserInterrupteurs(INTERRUPTEURS);
    }
    await admin.goto(`${CONSOLE}/${id}`, { waitUntil: "networkidle" });
    await expect(admin.locator("body")).toContainText(
      "Demande close : un autre apporteur a réservé l'entreprise",
    );
    await expect(admin.locator("body")).not.toContainText("rendue à l'équipe");
  });

  test("(i) interrupteurs éteints : tout se comporte comme avant", async ({ page }) => {
    await poserInterrupteurs({ appel_reception: false, console_appels: false });
    const c = creerCollab({ court: "p29-i" });
    const d = demandeNeuve({ siret: siretFictif().siret });
    await page.setViewportSize({ width: 390, height: 844 });
    const l = await envoyerEtLire(page, c.id, c.slug, d);
    await expect(page.getByText("C'est envoyé, merci.")).toBeVisible();
    await sansMotTechnique(page, "écran client");
    await capture(page, "29-i-client-envoye");
    const e = await etat(l.id);
    expect(e.regime).toBeNull(); // aucune offre d'appel
    expect(e.appelEtat).toBeNull();

    await page.goto(`${c.lien}/demandes`, { waitUntil: "networkidle" });
    await refuserCookies(page);
    await expect(page.getByRole("button", { name: "Je prends" })).toHaveCount(0);
    await expect(page.locator("body")).toContainText(d.entreprise); // le parcours d'avant (fenêtre de rappel)
    await expect(page.locator("body")).toContainText(
      "Si vous le souhaitez, vous pouvez rappeler ce client vous-même",
    );
    await sansMotTechnique(page, "espace");
    await sansDebordement(page, "espace");
    await capture(page, "29-i-espace");

    await admin.goto(`${CONSOLE}/${l.id}`, { waitUntil: "networkidle" });
    await expect(admin.locator("#appel")).toHaveCount(0);
    await expect(admin.locator("body")).toContainText(d.entreprise);
    const r = await admin.goto(`${CONSOLE}/a-relancer`, { waitUntil: "networkidle" });
    expect(r?.status()).toBeLessThan(500);
    await expect(
      admin.getByRole("button", { name: /Enregistrer l'appel|Reprendre cette demande/ }),
    ).toHaveCount(0);
    await capture(admin, "29-i-console");
  });
});
