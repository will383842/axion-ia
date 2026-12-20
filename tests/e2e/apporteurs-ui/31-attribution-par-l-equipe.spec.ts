// Parcours 31 — une demande attribuée PAR L'ÉQUIPE depuis la console (bac à sable local, données fictives).
// Le client écrit depuis la page d'un collaborateur ; le super administrateur ouvre la fiche de la demande, ouvre
// « Attribuer à un collaborateur », choisit, motive et envoie ; l'apporteur lit le résultat dans son espace.
// Aucun envoi réel : les e-mails restent dans la file BullMQ du Redis local, sans worker.
//
// Cas : (a) attribution réussie ; (b) motif trop court ; (c) entreprise déjà suivie par un autre ; (d) propre entreprise
// de l'apporteur (confirmation demandée, aucune commission créée par ce geste) ; (e) un rôle sans droit ne voit pas le
// geste ; (f) les cas (a) et (b) à 390 px, au clavier pour l'un des deux.
//
// Ce parcours pose des interrupteurs globaux : il prend le verrou commun en premier et le rend en dernier.
import { execFileSync } from "node:child_process";

import { expect, test, type Page } from "@playwright/test";

import { ADMIN_PREFIX, loginAsAdmin } from "../fixtures/admin-auth";
import { capture, refuserCookies } from "./outillage/aides";
import {
  PARCOURS_ALLUME,
  carteConsole,
  creerCollab,
  debordement,
  demandeNeuve,
  envoyerEtLire,
  etatAttribution,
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
import { compteAdmin } from "./outillage/campagne";

test.describe.configure({ timeout: 300_000 });
sauterSansBacASable();
test.use({ viewport: { width: 1280, height: 900 } });

const CONSOLE = `/fr/${ADMIN_PREFIX}/collaborateurs/demandes`;
const INTERRUPTEURS = {
  ...PARCOURS_ALLUME,
  // La réception n'est « en service » (donc l'offre d'appel posée) que si les DEUX interrupteurs sont allumés.
  garde_demandes: true,
  appel_reception: true,
  console_appels: false, // la file de rappel porte l'étiquette « Attribuée à un apporteur »
  affectation_forcee: true,
} as const;
// Instants fictifs (mardi 10 h, heure de Paris) : la ligne est replacée autour de maintenant, jamais d'attente réelle.
const MARDI_10H = "2026-12-15T10:00:00+01:00";
const MARDI_10H05 = "2026-12-15T10:05:00+01:00";

/** Donne à la demande née du formulaire le régime d'appel (vrai moteur de réception), comme le parcours 29. */
function promouvoir(demandeId: string): void {
  execFileSync(
    "npx",
    [
      "tsx",
      "tests/e2e/apporteurs-ui/outillage/monde-parcours-appel.ts",
      "promouvoir",
      JSON.stringify({ demandeId, recue: MARDI_10H, maintenant: MARDI_10H05 }),
    ],
    { encoding: "utf8" },
  );
}
const MOTIF = "Le client a été appelé par l'équipe, il attend son collaborateur.";
const OUVRIR = /^Attribuer à un collaborateur$/;
const ENVOYER = "Attribuer l'entreprise";

/** Une demande neuve, écrite par le vrai formulaire de la page du collaborateur. */
async function demandeEcrite(page: Page, c: Collab, siret: string) {
  const d = demandeNeuve({ siret });
  const l = await envoyerEtLire(page, c.id, c.slug, d);
  promouvoir(l.id); // sans preneur : l'offre est posée, personne ne l'a prise
  return { d, id: l.id };
}

/** Ouvre la fiche de la demande et le formulaire d'attribution. */
async function ouvrirFormulaire(admin: Page, id: string) {
  await admin.goto(`${CONSOLE}/${id}`, { waitUntil: "networkidle" });
  const section = admin.locator("section").filter({ hasText: "Attribuer cette entreprise" });
  await section.getByText(OUVRIR).click();
  return section;
}

test.describe.serial("@apporteur parcours 31 — attribution d'une demande par l'équipe", () => {
  let admin: Page;
  let sansDroit: Page; // un administrateur (pas super administrateur), connecté une seule fois
  let avant: Record<string, unknown> = {};
  let libererVerrou: (() => Promise<void>) | undefined;

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(1_740_000); // = DELAI_AVEC_VERROU_MS (25 min de verrou + 240 s) ; en valeur littérale pour la garde des délais
    libererVerrou = await prendreVerrouInterrupteurs();
    await viderLimites();
    avant = lireInterrupteurs(Object.keys(INTERRUPTEURS));
    // Les connexions (super administrateur, puis administrateur) se font pendant les 31 s d'attente du cache des interrupteurs.
    admin = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    sansDroit = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const compte = compteAdmin("admin");
    await Promise.all([
      poserInterrupteurs(INTERRUPTEURS),
      loginAsAdmin(admin),
      loginAsAdmin(sansDroit, {
        email: compte.email,
        password: compte.motDePasse,
        sansCachePartage: true,
      }),
    ]);
  });

  test.afterAll(async () => {
    try {
      await admin?.close();
      await sansDroit?.close();
      restaurerInterrupteurs(avant);
    } finally {
      await libererVerrou?.();
    }
  });

  test("(a) une demande sans preneur est attribuée avec un motif : l'écran, la demande et l'espace le disent", async ({
    page,
  }) => {
    const c = creerCollab({ court: "p31-a" });
    const s = siretFictif();
    const { d, id } = await demandeEcrite(page, c, s.siret);
    expect(etatAttribution({ demandeId: id, apporteurId: c.id, siren: s.siren }).affectations).toBe(
      0,
    );

    const section = await ouvrirFormulaire(admin, id);
    await expect(section.getByLabel("Collaborateur")).toHaveValue(c.id);
    await expect(section.getByLabel("SIRET")).toHaveValue(s.siret);
    await section.getByLabel(/^Motif/).fill(MOTIF);
    await capture(admin, "31a-formulaire");
    await section.getByRole("button", { name: ENVOYER }).click();

    // L'écran dit le résultat : la fiche se recharge et le journal porte l'attribution et son motif
    // (le message du formulaire, lui, est lu par le cas (a-bis) plus bas).
    await expect(admin.locator("body")).toContainText(/Attribuée par affectation le \d{2}\/\d{2}/, {
      timeout: 30_000,
    });
    await capture(admin, "31a-resultat");

    const apres = etatAttribution({ demandeId: id, apporteurId: c.id, siren: s.siren });
    expect(apres.affectations).toBe(1);
    expect(apres.presentations).toBe(1);

    // La demande : le journal porte l'attribution et son motif, le geste a disparu.
    await admin.goto(`${CONSOLE}/${id}`, { waitUntil: "networkidle" });
    await expect(admin.locator("body")).toContainText(/Attribuée par affectation le \d{2}\/\d{2}/);
    await expect(admin.locator("body")).toContainText(MOTIF);
    await expect(admin.getByText(OUVRIR)).toHaveCount(0);

    // La liste : la demande est terminée, « Attribuée à un apporteur ».
    await admin.goto(CONSOLE, { waitUntil: "networkidle" });
    await expect(await carteConsole(admin, d.entreprise)).toContainText("Attribuée à un apporteur");
    await capture(admin, "31a-liste");

    // L'espace de l'apporteur montre la demande, désormais à lui, avec le lien vers son entreprise.
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`${c.lien}/demandes`, { waitUntil: "networkidle" });
    await refuserCookies(page);
    const carte = page.getByRole("listitem").filter({ hasText: "Demande reçue" });
    await expect(carte).toContainText("Cette demande est à vous.");
    await expect(carte.getByRole("link", { name: "Voir mon entreprise" })).toBeVisible();
    await capture(page, "31a-espace");
  });

  test("(a-bis) le message « Entreprise attribuée à … » reste lu à l'écran après l'envoi, et reçoit le focus", async ({
    page,
  }) => {
    // La fiche se rafraîchit après l'attribution et ne propose plus le formulaire ; le composant reste monté et garde
    // le résultat dans une zone `status` qui reçoit le focus.
    const c = creerCollab({ court: "p31-abis" });
    const { id } = await demandeEcrite(page, c, siretFictif().siret);
    const section = await ouvrirFormulaire(admin, id);
    await section.getByLabel(/^Motif/).fill(MOTIF);
    await section.getByRole("button", { name: ENVOYER }).click();
    const resultat = admin
      .getByRole("status")
      .filter({ hasText: "Entreprise attribuée à Camille." });
    await expect(resultat).toBeVisible();
    // Le focus est sur la zone du résultat (ou à l'intérieur), pas perdu sur la page.
    await expect
      .poll(() =>
        admin.evaluate(() => {
          const a = document.activeElement;
          return !!a && a !== document.body && !!a.querySelector("[role=status]");
        }),
      )
      .toBe(true);
  });

  test("(b) motif trop court : refus lisible, rien n'est écrit", async ({ page }) => {
    const c = creerCollab({ court: "p31-b" });
    const s = siretFictif();
    const { id } = await demandeEcrite(page, c, s.siret);
    const section = await ouvrirFormulaire(admin, id);
    const motif = section.getByLabel(/^Motif/);
    await motif.fill("Trop court");
    await expect(section.getByText("10 / 15")).toBeVisible(); // le compteur dit où l'on en est
    await section.getByRole("button", { name: ENVOYER }).click();
    // Le navigateur refuse l'envoi : le champ est signalé, le message est lisible, rien ne part.
    const message = await motif.evaluate((e: HTMLTextAreaElement) => ({
      tropCourt: e.validity.tooShort,
      texte: e.validationMessage,
    }));
    expect(message.tropCourt).toBe(true);
    expect(message.texte.length).toBeGreaterThan(0);
    await expect(section.getByRole("status")).toHaveCount(0);
    await capture(admin, "31b-refus");
    expect(etatAttribution({ demandeId: id, apporteurId: c.id, siren: s.siren })).toMatchObject({
      affectations: 0,
      presentations: 0,
      demandeLiee: false,
    });
    await admin.goto(`${CONSOLE}/${id}`, { waitUntil: "networkidle" });
    await expect(admin.locator("body")).not.toContainText("Attribuée par affectation");
  });

  test("(c) entreprise déjà suivie par un autre : refus lisible, rien n'est écrit", async ({
    page,
  }) => {
    const c = creerCollab({ court: "p31-c" });
    const autre = creerCollab({ court: "p31-c-autre" });
    const s = siretFictif();
    mondeDemandes("suivie", { apporteurId: autre.id, siren: s.siren });
    const { id } = await demandeEcrite(page, c, s.siret);
    const section = await ouvrirFormulaire(admin, id);
    await section.getByLabel(/^Motif/).fill(MOTIF);
    await section.getByRole("button", { name: ENVOYER }).click();
    await expect(section.getByRole("alert")).toContainText(
      /Entreprise déjà suivie par .+ : la commande lui revient/,
    );
    await capture(admin, "31c-refus");
    expect(etatAttribution({ demandeId: id, apporteurId: c.id, siren: s.siren })).toMatchObject({
      affectations: 0,
      presentations: 0,
      presentationsToutes: 1, // celle de l'autre, inchangée
      demandeLiee: false,
    });
  });

  test("(d) propre entreprise de l'apporteur : confirmation demandée, puis attribution sans commission automatique", async ({
    page,
  }) => {
    const s = siretFictif();
    const c = creerCollab({ court: "p31-d", siren: s.siren }); // même SIREN que la demande
    const { id } = await demandeEcrite(page, c, s.siret);
    const section = await ouvrirFormulaire(admin, id);
    await section.getByLabel(/^Motif/).fill(MOTIF);
    await section.getByRole("button", { name: ENVOYER }).click();
    await expect(section.getByRole("alert")).toContainText(
      "Cette entreprise est celle du collaborateur lui-même.",
    );
    expect(etatAttribution({ demandeId: id, apporteurId: c.id, siren: s.siren })).toMatchObject({
      affectations: 0,
      presentations: 0,
    });
    await capture(admin, "31d-confirmation-demandee");

    // La case de confirmation apparaît ; une fois cochée, l'attribution passe.
    await section.getByRole("checkbox", { name: /Je confirme l'attribution malgré cela/ }).check();
    await section.getByRole("button", { name: ENVOYER }).click();
    await expect(admin.locator("body")).toContainText(/Attribuée par affectation le \d{2}\/\d{2}/, {
      timeout: 30_000,
    });
    await capture(admin, "31d-attribuee");
    expect(etatAttribution({ demandeId: id, apporteurId: c.id, siren: s.siren })).toMatchObject({
      affectations: 1,
      presentations: 1,
    });
    // Aucune commission n'est créée par ce geste.
    const commissions = mondeDemandes<{ n: number }>("commissions", { apporteurId: c.id });
    expect(commissions.n).toBe(0);
  });

  test("(e) un rôle sans droit ne voit pas le geste", async ({ page }) => {
    const c = creerCollab({ court: "p31-e" });
    const s = siretFictif();
    const { d, id } = await demandeEcrite(page, c, s.siret);
    await sansDroit.goto(`${CONSOLE}/${id}`, { waitUntil: "networkidle" });
    await expect(sansDroit.locator("body")).toContainText(d.entreprise); // il lit la demande…
    await expect(sansDroit.getByText(OUVRIR)).toHaveCount(0); // …mais n'a pas le geste
    await expect(sansDroit.getByText("Attribuer cette entreprise")).toHaveCount(0);
    await capture(sansDroit, "31e-sans-geste");
    expect(etatAttribution({ demandeId: id, apporteurId: c.id, siren: s.siren }).affectations).toBe(
      0,
    );
  });

  test("(f-bis) à 390 px, le bouton « Attribuer l'entreprise » fait au moins 44 px de haut", async ({
    page,
  }) => {
    await admin.setViewportSize({ width: 390, height: 844 });
    try {
      const c = creerCollab({ court: "p31-fbis" });
      const { id } = await demandeEcrite(page, c, siretFictif().siret);
      const section = await ouvrirFormulaire(admin, id);
      const boite = await section.getByRole("button", { name: ENVOYER }).boundingBox();
      expect(boite!.height).toBeGreaterThanOrEqual(44);
    } finally {
      await admin.setViewportSize({ width: 1280, height: 900 });
    }
  });

  test("(f) à 390 px : (a) au clavier, (b) à la souris, sans débordement", async ({ page }) => {
    await admin.setViewportSize({ width: 390, height: 844 });
    try {
      // (f-a) au clavier : ouvrir, saisir le motif, envoyer, sans souris.
      const c = creerCollab({ court: "p31-fa" });
      const s = siretFictif();
      const { id } = await demandeEcrite(page, c, s.siret);
      await admin.goto(`${CONSOLE}/${id}`, { waitUntil: "networkidle" });
      expect(await debordement(admin), "fiche à 390 px").toBeLessThanOrEqual(0);
      const section = admin.locator("section").filter({ hasText: "Attribuer cette entreprise" });
      await section.getByText(OUVRIR).focus();
      await admin.keyboard.press("Enter");
      await expect(section.getByLabel(/^Motif/)).toBeVisible();
      expect(await debordement(admin), "formulaire ouvert à 390 px").toBeLessThanOrEqual(0);
      const motif = section.getByLabel(/^Motif/);
      await motif.focus(); // le champ est atteint par le clavier : on y tape, puis Tab mène au bouton
      await admin.keyboard.type(MOTIF);
      await admin.keyboard.press("Tab");
      const bouton = section.getByRole("button", { name: ENVOYER });
      await expect(bouton).toBeFocused();
      await admin.keyboard.press("Enter");
      await expect(admin.locator("body")).toContainText(
        /Attribuée par affectation le \d{2}\/\d{2}/,
        { timeout: 30_000 },
      );
      expect(await debordement(admin), "résultat à 390 px").toBeLessThanOrEqual(0);
      await capture(admin, "31f-a-clavier-390");
      expect(
        etatAttribution({ demandeId: id, apporteurId: c.id, siren: s.siren }).affectations,
      ).toBe(1);

      // (f-b) à la souris : motif trop court.
      const c2 = creerCollab({ court: "p31-fb" });
      const s2 = siretFictif();
      const b = await demandeEcrite(page, c2, s2.siret);
      const section2 = await ouvrirFormulaire(admin, b.id);
      await section2.getByLabel(/^Motif/).fill("Trop court");
      await section2.getByRole("button", { name: ENVOYER }).click();
      const tropCourt = await section2
        .getByLabel(/^Motif/)
        .evaluate((e: HTMLTextAreaElement) => e.validity.tooShort);
      expect(tropCourt).toBe(true);
      expect(await debordement(admin), "refus à 390 px").toBeLessThanOrEqual(0);
      await capture(admin, "31f-b-refus-390");
      expect(
        etatAttribution({ demandeId: b.id, apporteurId: c2.id, siren: s2.siren }).affectations,
      ).toBe(0);
    } finally {
      await admin.setViewportSize({ width: 1280, height: 900 });
    }
  });
});
