// Parcours 34 — suite du 33 : les e-mails d'appel qui n'avaient pas été joués, avec le VRAI worker d'e-mails et de vrais
// e-mails captés par Mailpit (aucun envoi extérieur, données fictives, `@exemple.invalid`).
//   D. décision « ne pas retenir » ;           E. décision « maintenue » non partie, puis rejouée ;
//   F. « vous pouvez rappeler » ;              G. « délai fini » ;
//   H. « vous est attribuée » ;                I. « l'entreprise vous a répondu » (et I bis : interrupteur éteint) ;
//   J. message au client.
// Mise en place : celle du parcours 33 (en-tête), avec NEXT_PUBLIC_SITE_URL=https://localhost:3000 pour voir les
// boutons. Deux déclencheurs ne sont pas des écrans : le rejeu (worker planifié) et le relevé de la boîte de réception,
// joués par `monde-emails.ts` avec les vrais traitements (boîte Zoho FAUSSE, aucune connexion).
import { expect, test, type Page } from "@playwright/test";
import Redis from "ioredis";

import { ADMIN_PREFIX, loginAsAdmin } from "../fixtures/admin-auth";
import { refuserCookies } from "./outillage/aides";
import {
  creerCollab,
  demandeNeuve,
  envoyerEtLire,
  lireInterrupteurs,
  poserInterrupteurs,
  prendreVerrouInterrupteurs,
  restaurerInterrupteurs,
  siretFictif,
  viderLimites,
  type Collab,
} from "./outillage/aides-demandes";
import { sauterSansBacASable } from "./outillage/bac-a-sable";
import {
  erreursNavigateur,
  journalDe,
  lienEspace,
  manque,
  nouveaux,
  outil,
  surveiller,
  verifierEcran,
  verifierEmail,
  viderBoite,
  viderPlafondHoraire,
} from "./outillage/emails-reels";

test.describe.configure({ timeout: 600_000 });
sauterSansBacASable();
test.use({ viewport: { width: 1280, height: 900 } });

const CONSOLE = `/fr/${ADMIN_PREFIX}/collaborateurs/demandes`;
const INTERRUPTEURS = {
  contact_page: true,
  informer_collaborateur: true,
  fenetre_rappel: true,
  garde_demandes: true,
  appel_reception: true,
  console_appels: true,
  e_mails_demande_appel: true,
  e_mail_reponse_client: true,
  affectation_forcee: true,
} as const;
const FAITS = "L'entreprise indique ne pas avoir reçu votre appel à la date notée.";

/** Le client écrit par le vrai formulaire ; la demande est posée sous le régime d'appel par le vrai moteur. */
async function nouvelleDemande(page: Page, collab: Collab) {
  const d = demandeNeuve({ siret: siretFictif().siret });
  const l = await envoyerEtLire(page, collab.id, collab.slug, d);
  const e = outil<{ statut: string }>("monde-parcours-appel", "promouvoir", {
    demandeId: l.id,
    recue: "2026-12-15T10:00:00+01:00",
    maintenant: "2026-12-15T10:05:00+01:00",
  });
  expect(e.statut).toBe("garde");
  return { id: l.id, d };
}

const carte = (page: Page, entreprise: string) =>
  page.locator("section[id^='demande-']").filter({ hasText: entreprise });

/** L'apporteur ouvre « Demandes reçues » à 375 px et prend la demande. */
async function prendre(page: Page, collab: Collab, entreprise: string) {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(`${collab.lien}/demandes`, { waitUntil: "networkidle" });
  await refuserCookies(page);
  const k = page.locator("section[id^='demande-']").filter({ hasText: "Demande reçue" }).first();
  await k.getByRole("button", { name: "Je prends" }).click();
  await expect(page.getByRole("status").filter({ hasText: "C'est à vous" })).toBeVisible();
  await expect(carte(page, entreprise)).toBeVisible();
}

async function noterContact(page: Page, entreprise: string) {
  await carte(page, entreprise).getByRole("button", { name: "J'ai parlé au client" }).click();
  await page.getByRole("radio", { name: "Au téléphone" }).check();
  await page.getByRole("radio", { name: "Être rappelé" }).check();
  await page.getByRole("checkbox", { name: /Je confirme/ }).check();
  // La case du rappel a aussi un bouton « Enregistrer » : on vise celui de la feuille du contact.
  await page
    .locator("form")
    .filter({ has: page.getByRole("checkbox", { name: /Je confirme/ }) })
    .getByRole("button", { name: "Enregistrer" })
    .click();
  await expect(page.getByRole("status").filter({ hasText: "C'est noté, merci." })).toBeVisible();
}

test.describe.serial("@apporteur parcours 34 — autres e-mails d'appel", () => {
  let admin: Page;
  let motifAbsence: string | null = null;
  let avant: Record<string, unknown> = {};
  let libererVerrou: (() => Promise<void>) | undefined;

  test.beforeAll(async ({ browser }) => {
    // Valeur écrite en clair : la garde des délais ne lit qu'un nombre.
    test.setTimeout(1_740_000);
    motifAbsence = await manque();
    if (motifAbsence !== null) return;
    libererVerrou = await prendreVerrouInterrupteurs();
    await viderLimites();
    avant = lireInterrupteurs(Object.keys(INTERRUPTEURS));
    await poserInterrupteurs(INTERRUPTEURS);
    admin = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    surveiller(admin);
    await loginAsAdmin(admin);
  });
  test.afterAll(async () => {
    try {
      await admin?.close();
      if (libererVerrou) restaurerInterrupteurs(avant);
    } finally {
      await libererVerrou?.();
    }
  });
  test.beforeEach(async ({ page }) => {
    test.skip(motifAbsence !== null, motifAbsence ?? "Mailpit ou worker d'e-mails absent");
    await viderPlafondHoraire();
    erreursNavigateur.length = 0;
    surveiller(page);
  });
  test.afterEach(() => {
    expect.soft(erreursNavigateur, "erreurs dans la console du navigateur").toEqual([]);
  });

  /** Ouvre un examen sur l'appel noté, puis rend le champ du motif prêt pour la décision. */
  async function ouvrirExamen(demandeId: string) {
    await admin.goto(`${CONSOLE}/${demandeId}`, { waitUntil: "networkidle" });
    await admin.locator("#examen-motif").fill("Contrôle fictif de la recette. Ouverture.");
    await admin.getByRole("button", { name: "Ouvrir un examen" }).click();
    await expect(admin.getByRole("button", { name: "Maintenir" })).toBeVisible();
    await admin.locator("#examen-motif").fill("Contrôle fictif de la recette. Motif interne.");
  }

  test("D — « ne pas retenir » : un seul courrier, avec les faits, sans le motif interne", async ({
    page,
  }) => {
    const c = creerCollab({ court: "r34-d" });
    const vus = new Set<string>();
    const { id, d } = await nouvelleDemande(page, c);
    await prendre(page, c, d.entreprise);
    await noterContact(page, d.entreprise);
    await viderBoite(c.email, vus);
    await ouvrirExamen(id);
    await admin.locator("#examen-faits").fill(FAITS);
    await admin.getByRole("button", { name: "Ne pas retenir" }).click();
    await expect(admin.getByRole("button", { name: "Ne pas retenir" })).toHaveCount(0);
    await verifierEcran(admin, "34d-console-non-retenu");
    const [m] = await nouveaux(c.email, vus, 1);
    const texte = await verifierEmail(page, m!, "34d-non-retenu");
    expect(texte).toContain(FAITS);
    expect(texte).not.toContain("Motif interne");
    expect((await page.goto(lienEspace(m!.texte, c.id)))?.status()).toBe(200);
    expect(
      journalDe(c.email).filter((l) => l.template === "apporteur-examen-appel-non-retenu"),
    ).toEqual([{ template: "apporteur-examen-appel-non-retenu", status: "sent", error: null }]);
  });

  test("E — décision « maintenue » non partie (file en panne), puis rejouée une seule fois", async ({
    page,
  }) => {
    const c = creerCollab({ court: "r34-e" });
    const vus = new Set<string>();
    const { id, d } = await nouvelleDemande(page, c);
    await prendre(page, c, d.entreprise);
    await noterContact(page, d.entreprise);
    await viderBoite(c.email, vus);
    await ouvrirExamen(id);
    // Panne provoquée dans le Redis LOCAL : mémoire pleine, plus aucune écriture n'entre dans la file.
    const redis = new Redis(process.env["REDIS_URL"] ?? "redis://127.0.0.1:6379");
    try {
      await redis.config("SET", "maxmemory", "1");
      await admin.getByRole("button", { name: "Maintenir" }).click();
      await expect(admin.getByRole("button", { name: "Maintenir" })).toHaveCount(0, {
        timeout: 120_000,
      });
    } finally {
      await redis.config("SET", "maxmemory", "0");
      redis.disconnect();
    }
    await verifierEcran(admin, "34e-console-decision");
    await nouveaux(c.email, vus, 0);
    const rejouer = () =>
      outil<{ rejouees: number; echecs: string[] }>("monde-emails", "rejeuDecisions", {
        minutes: 11,
      });
    expect(rejouer().rejouees).toBeGreaterThanOrEqual(1);
    const [m] = await nouveaux(c.email, vus, 1);
    const texte = await verifierEmail(page, m!, "34e-decision-rejouee");
    expect(texte).toContain("Nous maintenons l'appel que vous avez noté.");
    expect((await page.goto(lienEspace(m!.texte, c.id)))?.status()).toBe(200);
    rejouer();
    await nouveaux(c.email, vus, 0);
  });

  test("F — un essai sans réponse : « vous pouvez rappeler », une seule fois", async ({ page }) => {
    const c = creerCollab({ court: "r34-f" });
    const vus = new Set<string>();
    const { d } = await nouvelleDemande(page, c);
    await prendre(page, c, d.entreprise);
    await viderBoite(c.email, vus);
    await carte(page, d.entreprise)
      .getByRole("button", { name: "J'ai essayé, pas de réponse" })
      .click();
    await page.getByRole("radio", { name: "Par téléphone" }).check();
    await page.getByRole("button", { name: "Noter mon essai" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Essai noté" })).toBeVisible();
    await verifierEcran(page, "34f-essai");
    const [m] = await nouveaux(c.email, vus, 1);
    const texte = await verifierEmail(page, m!, "34f-rappeler");
    expect(texte).toContain(d.entreprise);
    expect(texte).toContain(`rappeler ${d.entreprise}`);
  });

  test("G — délai passé sans contact : « Axion-IA.com s'occupe de la demande », une seule fois", async ({
    page,
  }) => {
    const c = creerCollab({ court: "r34-g" });
    const vus = new Set<string>();
    const { id, d } = await nouvelleDemande(page, c);
    await prendre(page, c, d.entreprise);
    await viderBoite(c.email, vus);
    outil("monde-parcours-appel", "decaler", { demandeId: id, minutes: -3 * 24 * 60 });
    expect(outil<{ echecs: number }>("monde-parcours-appel", "passage").echecs).toBe(0);
    const [m] = await nouveaux(c.email, vus, 1);
    const texte = await verifierEmail(page, m!, "34g-delai-fini");
    expect(texte).toContain("Axion-IA.com s'occupe de la demande.");
    expect(texte).toContain(d.entreprise);
    outil("monde-parcours-appel", "passage");
    await nouveaux(c.email, vus, 0);
  });

  test("H — attribuée depuis la console : un e-mail avec un bouton qui ouvre l'espace", async ({
    page,
  }) => {
    const c = creerCollab({ court: "r34-h" });
    const vus = new Set<string>();
    const { id, d } = await nouvelleDemande(page, c);
    await viderBoite(c.email, vus);
    await admin.goto(`${CONSOLE}/${id}`, { waitUntil: "networkidle" });
    const section = admin.locator("section").filter({ hasText: "Attribuer cette entreprise" });
    await section.getByText(/^Attribuer à un collaborateur$/).click();
    await section
      .getByLabel(/^Motif/)
      .fill("Le client a été appelé par l'équipe, il attend son collaborateur.");
    await section.getByRole("button", { name: "Attribuer l'entreprise" }).click();
    await expect(admin.locator("body")).toContainText(/Attribuée par affectation le/, {
      timeout: 30_000,
    });
    await verifierEcran(admin, "34h-console-attribuee");
    const recus = await viderBoite(c.email, vus);
    const m = recus.find((x) => x.objet.includes("vous est attribuée"));
    expect(m, `objets reçus : ${recus.map((x) => x.objet).join(" | ")}`).toBeDefined();
    const texte = await verifierEmail(page, m!, "34h-attribuee");
    expect(texte).toContain(d.entreprise);
    expect((await page.goto(lienEspace(m!.texte, c.id)))?.status()).toBe(200);
  });

  test("I — le client répond : « vous a répondu », avec un bouton qui ouvre l'espace", async ({
    page,
  }) => {
    const c = creerCollab({ court: "r34-i" });
    const vus = new Set<string>();
    const { d } = await nouvelleDemande(page, c);
    await prendre(page, c, d.entreprise);
    await viderBoite(c.email, vus);
    const releve = outil<{ enregistrees: { humaines: number }; suspendu: string | null }>(
      "monde-emails",
      "reponseClient",
      { adresse: d.email },
    );
    expect(releve).toMatchObject({ enregistrees: { humaines: 1 }, suspendu: null });
    const [m] = await nouveaux(c.email, vus, 1);
    const texte = await verifierEmail(page, m!, "34i-reponse");
    expect(texte).toContain(d.entreprise);
    expect(texte).not.toContain("rappelez-moi");
    expect((await page.goto(lienEspace(m!.texte, c.id)))?.status()).toBe(200);
  });

  test("I bis — interrupteur éteint : la réponse est enregistrée, aucun e-mail n'arrive", async ({
    page,
  }) => {
    const c = creerCollab({ court: "r34-ib" });
    const vus = new Set<string>();
    const { d } = await nouvelleDemande(page, c);
    await prendre(page, c, d.entreprise);
    await viderBoite(c.email, vus);
    await poserInterrupteurs({ e_mail_reponse_client: false });
    try {
      // Le relevé tourne dans un processus neuf : il lit l'interrupteur à jour.
      const releve = outil<{ enregistrees: { humaines: number }; suspendu: string | null }>(
        "monde-emails",
        "reponseClient",
        { adresse: d.email },
      );
      expect(releve).toMatchObject({ enregistrees: { humaines: 1 }, suspendu: null });
      expect(await viderBoite(c.email, vus)).toEqual([]);
    } finally {
      await poserInterrupteurs({ e_mail_reponse_client: true });
    }
  });

  test("J — « Écrire au client » : le client reçoit un seul message, sans rien de l'apporteur", async ({
    page,
  }) => {
    const c = creerCollab({ court: "r34-j" });
    const vus = new Set<string>();
    const { d } = await nouvelleDemande(page, c);
    await prendre(page, c, d.entreprise);
    // Le message au client n'est proposé qu'après un essai sans réponse.
    await carte(page, d.entreprise)
      .getByRole("button", { name: "J'ai essayé, pas de réponse" })
      .click();
    await page.getByRole("radio", { name: "Par téléphone" }).check();
    await page.getByRole("button", { name: "Noter mon essai" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Essai noté" })).toBeVisible();
    await viderBoite(d.email, vus);
    await carte(page, d.entreprise).getByRole("button", { name: "Écrire au client" }).click();
    await page.getByRole("button", { name: "Envoyer le message" }).click();
    await expect(page.getByRole("status").filter({ hasText: /Message/ })).toBeVisible();
    await verifierEcran(page, "34j-message-demande");
    const [m] = await nouveaux(d.email, vus, 1);
    const texte = await verifierEmail(page, m!, "34j-client");
    expect(m!.objet).toBe("Nous avons essayé de vous joindre");
    expect(texte).toContain("a essayé de vous joindre");
    expect(texte).not.toContain(c.lien);
    expect(texte).not.toContain("/apporteur/dossier/");
  });
});
