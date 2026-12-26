// Parcours 29, seconde moitié (gestes de l'équipe, robustesse, interrupteurs éteints) — la demande d'appel, de bout en bout PAR L'INTERFACE (bac à sable local, données fictives).
// Trois regards sur chaque scénario : le client (formulaire de la page du collaborateur, écran après envoi),
// l'apporteur (son espace, à 390 px) et l'équipe (console). Le moteur est le vrai ; seules les heures sont écrites en base
// (jamais d'attente réelle) : `outillage/monde-parcours-appel.ts`. Les interrupteurs ne sont allumés QUE dans la base
// du bac à sable, puis remis comme ils étaient. La réception « appel » n'est en service que si DEUX interrupteurs sont
// allumés ensemble (`garde_demandes` et `appel_reception`) : sans l'un des deux, la demande est reprise sans offre. Aucun e-mail réel : la file reste dans le Redis local.
//
// Limite connue du bac à sable : l'avenant de l'option d'appel n'est pas en vigueur dans le code actuel
// (`src/server/equipe/demandes/garde.ts`, fonction `avenantAppelEnVigueur`), donc un envoi du formulaire ne crée
// jamais de demande « appel_v4 » de lui-même. L'étape « promouvoir » appelle le vrai moteur de réception sur la demande née du
// formulaire ; le test (0) de l'autre fichier constate l'état du formulaire seul.
//
// Le parcours 29 est coupé en deux fichiers (l'autre moitié est `29-parcours-appel-offre.spec.ts`) pour la lecture et
// la reprise. Les deux tombent dans la MÊME tranche de Gate B (`scripts/ci/gate-b-matrice.json`) et le verrou des
// interrupteurs les fait passer l'un après l'autre : la coupe n'y gagne pas de temps. Chaque test crée ses propres
// données ; seuls les interrupteurs (globaux) et la page de la console sont communs à un fichier, d'où le
// `describe.serial` et le verrou.
import { expect, test, type Page } from "@playwright/test";

import { loginAsAdmin } from "../fixtures/admin-auth";
import { capture, refuserCookies } from "./outillage/aides";
import {
  DELAI_AVEC_VERROU_MS,
  carteConsole,
  creerCollab,
  demandeNeuve,
  envoyerEtLire,
  lireInterrupteurs,
  poserInterrupteurs,
  prendreVerrouInterrupteurs,
  restaurerInterrupteurs,
  siretFictif,
  viderLimites,
} from "./outillage/aides-demandes";
import { sauterSansBacASable } from "./outillage/bac-a-sable";
import {
  CONSOLE,
  INTERRUPTEURS,
  MARDI_10H,
  MARDI_10H05,
  carte,
  clientEcrit,
  decaler,
  departPasse,
  etat,
  outil,
  passage,
  sansDebordement,
  sansMotTechnique,
  unSeulBoutonPrincipal,
  type Etat,
} from "./outillage/parcours-appel";

test.describe.configure({ timeout: 300_000 });
sauterSansBacASable();

test.describe.serial("@apporteur parcours 29 — la demande d'appel de bout en bout (gestes)", () => {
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
