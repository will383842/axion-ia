// Parcours 29, première moitié (offre, prise, retour à l'équipe) — la demande d'appel, de bout en bout PAR L'INTERFACE (bac à sable local, données fictives).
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
//
// Le parcours 29 est coupé en deux fichiers joués sur DEUX tranches de Gate B (`scripts/ci/gate-b-matrice.json`), pour
// ne plus imposer ~9 min d'un seul tenant : l'autre moitié est `29-parcours-appel-gestes.spec.ts`. Chaque test crée ses
// propres données ; seuls les interrupteurs (globaux) et la page de la console sont communs à un fichier, d'où le
// `describe.serial` et le verrou. Dans une MÊME tranche, le verrou ferait attendre un fichier après l'autre.
import { expect, test, type Page } from "@playwright/test";

import { loginAsAdmin } from "../fixtures/admin-auth";
import { capture, refuserCookies } from "./outillage/aides";
import {
  DELAI_AVEC_VERROU_MS,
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
} from "./outillage/aides-demandes";
import { sauterSansBacASable } from "./outillage/bac-a-sable";
import {
  CONSOLE,
  INTERRUPTEURS,
  MARDI_8H,
  MARDI_10H,
  MARDI_10H05,
  VENDREDI_17H,
  VENDREDI_17H05,
  axe,
  carte,
  clientEcrit,
  decaler,
  departPasse,
  etat,
  monde,
  outil,
  passage,
  sansDebordement,
  sansMotTechnique,
  unSeulBoutonPrincipal,
} from "./outillage/parcours-appel";

test.describe.configure({ timeout: 300_000 });
sauterSansBacASable();

test.describe.serial("@apporteur parcours 29 — la demande d'appel de bout en bout (offre)", () => {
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

  test("(e) collaborateur en pause (renvoi direct) ou désactivé : Axion-IA.com appelle", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    // En pause d'emblée : décision du 20/12, renvoi direct (307) vers le formulaire d'Axion-IA.com, sur la page et sa sous-page.
    const enPause = creerCollab({ court: "p29-e-pause", pause: true });
    for (const chemin of [`/fr/equipe/${enPause.slug}`, `/fr/equipe/${enPause.slug}/contact`]) {
      const r = await page.request.get(chemin, { maxRedirects: 0 });
      expect(r.status(), chemin).toBe(307);
      expect(r.headers()["location"] ?? "", chemin).toMatch(/\/fr\/contact\?depuis=relais-equipe/);
    }
    await page.goto(`${enPause.lien}/demandes`, { waitUntil: "networkidle" });
    await refuserCookies(page);
    await expect(
      page.getByRole("button", { name: /Je prends|J'ai essayé|J'ai parlé/ }),
    ).toHaveCount(0);
    await sansMotTechnique(page, "espace en pause");
    await capture(page, "29-e-espace-pause");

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
});
