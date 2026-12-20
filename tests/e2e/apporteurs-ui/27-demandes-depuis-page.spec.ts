// Parcours 27 — « Demandes reçues » depuis la page d'un collaborateur, PAR L'INTERFACE (bac à sable local).
// Le client écrit depuis `/fr/equipe/<slug>/contact` ; l'apporteur lit sa demande dans son espace ; la console
// l'affiche. Données fictives, aucun envoi réel (les e-mails restent dans la file BullMQ du Redis local,
// sans worker). Serveur lancé SANS aucun interrupteur d'environnement particulier : les interrupteurs
// `equipe.*` se posent en base locale (`monde-demandes.ts`), l'espace est celui de `main` (V10 éteint).
//
// Régime testé : « fenêtre de rappel » (`equipe.fenetre_rappel`). Le régime « offre de priorité » est dormant sur
// `main` (`regimeDemande` rend toujours faux) : rien à jouer par l'interface.
import { expect, test, type Page } from "@playwright/test";

import { ADMIN_PREFIX, loginAsAdmin } from "../fixtures/admin-auth";
import { sauterSansBacASable } from "./outillage/bac-a-sable";
import {
  DELAI_AVEC_VERROU_MS,
  ENVOI,
  PARCOURS_ALLUME,
  attendreDemandes,
  carteEspace,
  creerCollab,
  debordement,
  demandeNeuve,
  demandesDe,
  ecrireEtEnvoyer,
  envoyerEtLire,
  carteConsole,
  remplirFormulaireEcrire,
  lireInterrupteurs,
  mondeDemandes,
  poserInterrupteurs,
  prendreVerrouInterrupteurs,
  restaurerInterrupteurs,
  siretFictif,
  viderLimites,
  type Collab,
} from "./outillage/aides-demandes";
import { capture } from "./outillage/aides";

test.describe.configure({ timeout: 300_000 });
sauterSansBacASable();
test.use({ viewport: { width: 1280, height: 900 } });

const CONSOLE = `/fr/${ADMIN_PREFIX}/collaborateurs/demandes`;
const TEL = "+33612345678"; // l'espace affiche le numéro normalisé

/** Texte de la page d'un lien de l'espace (réponse + corps). */
async function lire(page: Page, chemin: string): Promise<{ statut: number; texte: string }> {
  const r = await page.goto(chemin, { waitUntil: "networkidle" });
  return { statut: r?.status() ?? 0, texte: await page.locator("body").innerText() };
}

test.describe.serial("@apporteur parcours 27 — demandes depuis la page d'un collaborateur", () => {
  let c: Collab; // l'apporteur de référence
  let autre: Collab; // un second apporteur, avec sa propre demande
  let admin: Page;
  const dA = demandeNeuve();
  let idA = "";
  let interrupteursAvant: Record<string, unknown> = {}; // l'état d'avant la tranche, remis dans afterAll

  let libererVerrou: (() => Promise<void>) | undefined;

  test.beforeAll(async ({ browser }) => {
    // Valeur écrite en clair : la garde des délais (delai-interne-sous-le-budget) ne lit qu'un nombre.
    test.setTimeout(1_740_000); // au-dessus des 180 s de `loginAsAdmin` ; attente du verrou comprise
    expect(DELAI_AVEC_VERROU_MS).toBeLessThanOrEqual(1_740_000);
    libererVerrou = await prendreVerrouInterrupteurs();
    await viderLimites();
    interrupteursAvant = lireInterrupteurs(Object.keys(PARCOURS_ALLUME));
    c = creerCollab({ court: "demandes-a" });
    autre = creerCollab({ court: "demandes-b" });
    await poserInterrupteurs(PARCOURS_ALLUME);
    admin = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await loginAsAdmin(admin);
  });

  test.afterAll(async () => {
    try {
      await admin?.close();
      restaurerInterrupteurs(interrupteursAvant);
    } finally {
      await libererVerrou?.();
    }
  });

  test("(a) formulaire envoyé : écran de succès juste, une seule demande même en double clic", async ({
    page,
  }) => {
    const d = { ...dA, siret: siretFictif().siret };
    await viderLimites();
    await page.goto(`/fr/equipe/${c.slug}/contact`, { waitUntil: "networkidle" });
    await remplirFormulaireEcrire(page, d);
    // Double clic : le deuxième doit tomber sur un bouton déjà occupé.
    await page.getByRole("button", { name: ENVOI }).dblclick();
    await expect(page.getByText("C'est envoyé, merci.")).toBeVisible({ timeout: 60_000 });
    await expect(page.getByRole("status")).toContainText(/vous rappelle .+ entre \d+ h et \d+ h/);
    await expect(
      page.getByRole("status").getByRole("link", { name: /Réserver un appel/ }),
    ).toBeVisible();
    await capture(page, "27a-succes");

    const l = await attendreDemandes(c.id, 1);
    // Laisser une éventuelle seconde écriture arriver avant de compter.
    await page.waitForTimeout(3000);
    expect(demandesDe(c.id)).toHaveLength(1);
    expect(mondeDemandes<{ n: number }>("soumissions", { email: d.email }).n).toBe(1);
    expect(l[0]!.informe).toBe("avec_coordonnees");
    idA = l[0]!.id;
  });

  test("(b) l'apporteur voit sa demande, jamais celle d'un autre, et une adresse modifiée est refusée", async ({
    page,
  }) => {
    const dB = demandeNeuve({ telephone: "0698765432", siret: siretFictif().siret });
    const ligneB = await envoyerEtLire(page, autre.id, autre.slug, dB);

    const { statut, texte } = await lire(page, `${c.lien}/demandes`);
    expect(statut).toBe(200);
    expect(texte).toContain(dA.entreprise);
    expect(texte).toContain(TEL);
    expect(texte).toContain(dA.email);
    expect(texte).toContain("Message reçu le");
    // Jamais celle d'un autre apporteur.
    expect(texte).not.toContain(dB.entreprise);
    expect(texte).not.toContain("+33698765432");
    expect(texte).not.toContain(dB.email);
    await capture(page, "27b-espace");

    // Adresse modifiée à la main : jeton changé, identifiant d'un autre, demande d'un autre en paramètre.
    const [, , , id, jeton] = c.lien.split("/");
    const jetonFaux = `${jeton!.slice(0, -2)}${jeton!.endsWith("AA") ? "BB" : "AA"}`;
    const bases = [
      `/apporteur/dossier/${id}/${jetonFaux}/demandes`, // jeton modifié
      `/apporteur/dossier/${autre.id}/${jeton}/demandes`, // mon jeton sur le dossier d'un autre
      `${autre.lien}x/demandes`, // jeton de l'autre rallongé
    ];
    for (const adresse of bases) {
      const r = await lire(page, adresse);
      expect(r.statut, adresse).toBe(404);
      expect(r.texte, adresse).not.toContain(dB.entreprise);
      expect(r.texte, adresse).not.toContain(dA.entreprise);
    }
    // Demande d'un autre désignée dans l'adresse : rien de plus que mes propres demandes.
    const r2 = await lire(page, `${c.lien}/demandes?demande=${ligneB.id}#demande-${ligneB.id}`);
    expect(r2.statut).toBe(200);
    expect(r2.texte).not.toContain(dB.entreprise);
    expect(r2.texte).not.toContain(dB.email);
    // Et un apporteur sans demande n'en voit aucune (le contrôle inverse).
    const vide = creerCollab({ court: "demandes-vide" });
    const rv = await lire(page, `${vide.lien}/demandes`);
    expect(rv.texte).toContain("Aucune demande pour l'instant");
    expect(rv.texte).not.toContain(dA.entreprise);
  });

  test("(c) « J'ai parlé au client » : résultat visible dans l'espace, la console l'affiche", async ({
    page,
  }) => {
    await page.goto(`${c.lien}/demandes`, { waitUntil: "networkidle" });
    const carte = carteEspace(page, dA.entreprise);
    await carte.getByText("J'ai parlé au client").click();
    await expect(carte.getByText(`Vous confirmez avoir parlé à ${dA.entreprise}`)).toBeVisible();
    await carte.getByRole("button", { name: "Oui, je lui ai parlé" }).click();
    await expect(carteEspace(page, dA.entreprise)).toContainText(
      /Vous avez indiqué avoir rappelé ce client le \d{2}\/\d{2} à\s\d{2}\s?h\s?\d{2}/,
      { timeout: 30_000 },
    );
    await expect(carteEspace(page, dA.entreprise).getByText("J'ai parlé au client")).toHaveCount(0);
    await capture(page, "27c-rappele");
    expect(demandesDe(c.id).find((l) => l.id === idA)?.rappelPersonneAt).not.toBeNull();

    // La console l'affiche : « Rappelé par Camille » sur la carte de cette entreprise.
    await admin.goto(CONSOLE, { waitUntil: "networkidle" });
    const ligne = await carteConsole(admin, dA.entreprise);
    await expect(ligne).toContainText("Rappelé par Camille");
    await capture(admin, "27c-console");
  });

  test("(d) délai dépassé : la console montre que l'équipe doit rappeler", async ({ page }) => {
    const dD = demandeNeuve({ siret: siretFictif().siret });
    const l = await envoyerEtLire(page, c.id, c.slug, dD);
    // Avant : la personne est dans sa fenêtre.
    await admin.goto(CONSOLE, { waitUntil: "networkidle" });
    await expect(await carteConsole(admin, dD.entreprise)).toContainText("À rappeler par Camille");
    // Le délai passe : la fin de fenêtre est dépassée de 30 minutes.
    mondeDemandes("depasser", { demandeId: l.id, minutes: 30 });
    await admin.goto(CONSOLE, { waitUntil: "networkidle" });
    await expect(await carteConsole(admin, dD.entreprise)).toContainText(
      /Axion-IA\.com doit rappeler MAINTENANT|Client non recontacté depuis/,
    );
    await capture(admin, "27d-console-delai");
    // Côté apporteur : l'équipe rappelle, la demande reste lisible.
    await page.goto(`${c.lien}/demandes`, { waitUntil: "networkidle" });
    await expect(carteEspace(page, dD.entreprise)).toContainText(
      "Axion-IA.com rappelle ce client.",
    );
  });

  test("(e) entreprise déjà suivie par un autre : refus neutre, sans nommer personne", async ({
    page,
  }) => {
    const { siret } = mondeDemandes<{ siret: string }>("suivie", {
      apporteurId: autre.id,
      denomination: "Societe Rivale Nommee",
    });
    const dE = demandeNeuve({ siret, telephone: "0611223344" });
    await ecrireEtEnvoyer(page, c.slug, dE);
    const succes = await page.getByRole("status").innerText();
    expect(succes).not.toMatch(/rival|déjà suivi|autre apporteur|demandes-b|Societe/i);
    const l = (await attendreDemandes(c.id, 3)).find((x) => x.siret === siret)!;
    expect(l.informe).toBe("sans_coordonnees_deja_suivie");

    const { texte } = await lire(page, `${c.lien}/demandes`);
    expect(texte).toMatch(/Une demande est arrivée le \d{2}\/\d{2}\. Axion-IA\.com s'en occupe\./);
    for (const interdit of [dE.email, "+33611223344", "Societe Rivale", "demandes-b", dE.message]) {
      expect(texte, interdit).not.toContain(interdit);
    }
    expect(texte).not.toContain(dE.entreprise); // sans coordonnées : pas même le nom du client
    await capture(page, "27e-deja-suivie");
  });

  // Sa propre entreprise (même SIREN que son dossier) : aucune coordonnée n'est livrée à l'apporteur, quel que soit le
  // régime ; la demande reste chez Axion-IA.com.
  test("(f) sa propre entreprise : refus neutre", async ({ page }) => {
    const { siren, siret } = siretFictif();
    const propre = creerCollab({ court: "demandes-propre", siren });
    const dF = demandeNeuve({ siret });
    await ecrireEtEnvoyer(page, propre.slug, dF);
    const succes = await page.getByRole("status").innerText();
    expect(succes).not.toMatch(/propre|votre entreprise|vous-même/i);
    const l = (await attendreDemandes(propre.id, 1))[0]!;
    // Une demande de SA PROPRE entreprise ne doit jamais lui livrer de coordonnées.
    expect(l.informe).toBe("non_envoye_meme_entreprise");
    const { texte } = await lire(page, `${propre.lien}/demandes`);
    expect(texte).not.toContain(dF.email);
    expect(texte).not.toContain(TEL);
    await capture(page, "27f-propre-entreprise");
  });

  test("(g) client sans SIRET : aucune coordonnée, l'équipe s'en occupe", async ({ page }) => {
    const dG = demandeNeuve();
    const l = await envoyerEtLire(page, c.id, c.slug, dG);
    expect(l.informe).toBe("sans_coordonnees_sans_siret");
    const { texte } = await lire(page, `${c.lien}/demandes`);
    expect(texte).toMatch(/Une demande est arrivée le \d{2}\/\d{2}\. Axion-IA\.com s'en occupe\./);
    expect(texte).not.toContain(dG.email);
    expect(texte).not.toContain(dG.entreprise);
    await capture(page, "27g-sans-siret");
    await admin.goto(CONSOLE, { waitUntil: "networkidle" });
    await expect(admin.locator("body")).toContainText(dG.entreprise);
  });

  test("(h) apporteur en pause ou désactivé : renvoi direct, rien ne lui est transmis", async ({
    page,
    request,
  }) => {
    const RENVOI = /\/fr\/contact\?depuis=relais-equipe/;
    const enPause = creerCollab({ court: "demandes-pause", pause: true });
    const resilie = creerCollab({ court: "demandes-resilie", statut: "resilie" });

    for (const [cas, collab] of [
      ["pause", enPause],
      ["résilié", resilie],
    ] as const) {
      // Décision du 20/12 : jamais de 404, un 307 direct vers le formulaire d'Axion-IA.com, sur la page et sa sous-page.
      for (const chemin of [`/fr/equipe/${collab.slug}`, `/fr/equipe/${collab.slug}/contact`]) {
        const r = await request.get(chemin, { maxRedirects: 0 });
        expect(r.status(), `${cas} : ${chemin}`).toBe(307);
        expect(r.headers()["location"] ?? "", `${cas} : ${chemin}`).toMatch(RENVOI);
      }
    }

    // Le visiteur écrit alors à Axion-IA.com : le formulaire du site, pas celui de l'apporteur.
    const dH = demandeNeuve({ siret: siretFictif().siret });
    await viderLimites();
    await page.goto(`/fr/equipe/${enPause.slug}/contact`, { waitUntil: "networkidle" });
    await expect(page).toHaveURL(RENVOI);
    await expect(page.locator("#ecrire-message")).toHaveCount(0);
    await page.locator('input[type="radio"][value="audit"]').check();
    await page.locator("#unified-prenom").fill("Essai");
    await page.locator("#unified-nom-famille").fill(dH.nom);
    await page.locator("#unified-email").fill(dH.email);
    await page.locator("#unified-telephone").fill(dH.telephone);
    await page.locator("#unified-ville").fill("Lyon");
    await page.locator("#unified-companyName").fill(dH.entreprise);
    await page.locator("#unified-message").fill(dH.message);
    await page.locator("#unified-consent").check();
    await page.getByRole("button", { name: "Envoyer ma demande" }).click();
    await expect(page.getByText("Demande reçue.")).toBeVisible({ timeout: 60_000 });
    await page.waitForTimeout(3000); // laisser une écriture éventuelle arriver avant de relire l'état

    // Rien n'est transmis à l'apporteur : aucune ligne en base, aucune coordonnée dans son espace.
    for (const collab of [enPause, resilie]) {
      expect(demandesDe(collab.id)).toHaveLength(0);
      const rr = await lire(page, `${collab.lien}/demandes`);
      expect(rr.texte).not.toContain(dH.email);
      expect(rr.texte).not.toContain(TEL);
      expect(rr.texte).not.toContain(dH.entreprise);
    }
    await capture(page, "27h-renvoi");
  });

  // Apporteur résilié : aucune demande n'est classée « avec coordonnées », quel que soit le régime.
  test("(h2) apporteur résilié : renvoi direct, aucune ligne en base", async ({ request }) => {
    const resilie = creerCollab({ court: "demandes-resilie-2", statut: "resilie" });
    const r = await request.get(`/fr/equipe/${resilie.slug}/contact`, { maxRedirects: 0 });
    expect(r.status()).toBe(307);
    expect(r.headers()["location"] ?? "").toMatch(/\/fr\/contact\?depuis=relais-equipe/);
    expect(demandesDe(resilie.id)).toHaveLength(0);
  });

  test("(i) mobile 375 px : aucun débordement, et tout se fait au clavier", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    // Formulaire : au clavier, de bout en bout.
    const dI = demandeNeuve({ siret: siretFictif().siret });
    await viderLimites();
    await page.goto(`/fr/equipe/${c.slug}/contact`, { waitUntil: "networkidle" });
    expect(await debordement(page), "formulaire à 375 px").toBeLessThanOrEqual(0);
    await page.locator("#ecrire-nom").focus();
    const saisir = async (texte: string) => {
      await page.keyboard.type(texte);
      await page.keyboard.press("Tab");
    };
    await saisir(dI.nom);
    await saisir(dI.entreprise);
    await saisir(dI.siret!);
    await saisir(dI.email);
    await saisir(dI.telephone);
    await page.keyboard.press("Space"); // case « rappel »
    await page.keyboard.press("Tab");
    await page.keyboard.type(dI.message);
    await page.keyboard.press("Tab");
    await page.keyboard.press("Space"); // consentement
    await expect(page.locator("#ecrire-consent")).toBeChecked();
    await page.getByRole("button", { name: ENVOI }).focus();
    await page.keyboard.press("Enter");
    await expect(page.getByText("C'est envoyé, merci.")).toBeVisible({ timeout: 60_000 });
    expect(await debordement(page), "écran de succès à 375 px").toBeLessThanOrEqual(0);
    await capture(page, "27i-succes-375");

    // Espace : la carte, et « J'ai parlé au client » au clavier.
    await page.goto(`${c.lien}/demandes`, { waitUntil: "networkidle" });
    expect(await debordement(page), "espace à 375 px").toBeLessThanOrEqual(0);
    const carte = carteEspace(page, dI.entreprise);
    const resume = carte.getByText("J'ai parlé au client");
    await resume.focus();
    await page.keyboard.press("Enter");
    const oui = carte.getByRole("button", { name: "Oui, je lui ai parlé" });
    await expect(oui).toBeVisible();
    expect(await debordement(page), "confirmation à 375 px").toBeLessThanOrEqual(0);
    await oui.focus();
    await page.keyboard.press("Enter");
    await expect(carteEspace(page, dI.entreprise)).toContainText(
      "Vous avez indiqué avoir rappelé ce client",
      { timeout: 30_000 },
    );
    await capture(page, "27i-espace-375");

    // Console : la page ne déborde pas (le tableau défile dans son cadre).
    await admin.setViewportSize({ width: 375, height: 800 });
    await admin.goto(CONSOLE, { waitUntil: "networkidle" });
    expect(await debordement(admin), "console à 375 px").toBeLessThanOrEqual(0);
    await capture(admin, "27i-console-375");
    await admin.setViewportSize({ width: 1280, height: 900 });
  });

  test("(j) interrupteurs éteints : aucune trace du parcours à l'écran", async ({ page }) => {
    await poserInterrupteurs({
      contact_page: false,
      informer_collaborateur: false,
      fenetre_rappel: false,
      garde_demandes: false,
    });
    // Espace : la rubrique n'existe plus (404 neutre), l'accueil ne la propose pas.
    const r = await lire(page, `${c.lien}/demandes`);
    expect(r.statut).toBe(404);
    expect(r.texte).not.toContain(dA.entreprise);
    const accueil = await lire(page, c.lien);
    expect(accueil.texte).not.toMatch(/Demandes reçues|Une entreprise a écrit depuis votre page/);
    // Page publique : pas de formulaire d'écriture ; la page de contact n'accepte rien.
    const fiche = await lire(page, `/fr/equipe/${c.slug}`);
    expect(fiche.statut).toBe(200);
    // Le bloc générique « Écrire à Axion-IA.com » mène au contact du site ; aucun lien ne mène à la sous-page du parcours.
    expect(await page.locator(`a[href*="/equipe/${c.slug}/contact"]`).count()).toBe(0);
    expect(fiche.texte).not.toMatch(/Demandes reçues/);
    const contact = await page.goto(`/fr/equipe/${c.slug}/contact`, { waitUntil: "networkidle" });
    const formulaire = await page.locator("#ecrire-message").count();
    expect(contact?.status() === 404 || formulaire === 0).toBe(true);
    await capture(page, "27j-eteint");
    // Console : plus de file de rappel.
    await admin.goto(CONSOLE, { waitUntil: "networkidle" });
    await expect(admin.locator("body")).not.toContainText("À rappeler par Camille");
  });
});
