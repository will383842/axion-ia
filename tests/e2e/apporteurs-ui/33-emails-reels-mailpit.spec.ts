// Parcours 33 — trois fonctions éprouvées de bout en bout PAR LES VRAIS ÉCRANS, avec le VRAI worker d'e-mails et de
// vrais e-mails captés par Mailpit (aucun envoi extérieur, données fictives, `@exemple.invalid`) :
//   A. e-mails de réservation d'une déclaration (accusé, point des 10 jours, fin) ;
//   B. lien personnel de réservation `/rdv/<code>` et son rapprochement avec un rendez-vous ;
//   C. e-mails d'appel derrière `equipe.e_mails_demande_appel` (question, décision, rappel avant la fin de l'offre).
//
// Sans Mailpit ou sans worker d'e-mails, tout se saute avec son motif (la CI n'a ni l'un ni l'autre).
// Mise en place, en plus du LISEZ-MOI de `apporteurs-ui/outillage` (Postgres, Redis, faux services, Mailpit) :
//   SMTP_HOST=localhost SMTP_PORT=2525 APPORTEURS_DECLARATION_EMAILS_ENABLED=true
//   APPORTEURS_LIEN_RESERVATION_ENABLED=true APPORTEURS_VALIDATION_RDV=true NEXT_PUBLIC_SITE_URL=http://localhost:3000
//   pnpm dev & npx tsx tests/e2e/apporteurs-ui/outillage/worker-emails.ts &
//   npx playwright test -c tests/e2e/apporteurs-ui/outillage/playwright.config.ts 33-emails
// Les boutons des e-mails `demande-appel-*` n'existent que sur une adresse `https` : jouer C avec
// NEXT_PUBLIC_SITE_URL=https://localhost:3000 (serveur et Playwright) pour les voir ; les liens sont ouverts en `http`.
// Les cas « interrupteur éteint » de A et B se jouent en relançant serveur, worker et Playwright SANS les deux
// variables `APPORTEURS_*_ENABLED` : chaque moitié se saute quand elle ne correspond pas à l'environnement.
import { expect, test, type Page } from "@playwright/test";
import Redis from "ioredis";

import { ADMIN_PREFIX, loginAsAdmin } from "../fixtures/admin-auth";
import {
  aujourdhuiParis,
  capture,
  refuserCookies,
  remplirPersonneEtAdresse,
  siretDe,
  sirenUnique,
} from "./outillage/aides";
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
  DECISION_MAINTENUE_MOTIF,
  DECISION_MAINTENUE_TEXTE,
} from "../../../src/server/equipe/demandes/decision-maintenue-pur";
import type { Message } from "./outillage/mailpit";
import {
  erreursNavigateur,
  journalDe,
  lienEspace,
  manque,
  nouveaux,
  nouvelApporteur,
  outil,
  presentationDe,
  surveiller,
  verifierEcran,
  verifierEmail,
  viderBoite,
  viderPlafondHoraire,
  type Apporteur,
  type Presentation,
} from "./outillage/emails-reels";

test.describe.configure({ timeout: 600_000 });
sauterSansBacASable();
test.use({ viewport: { width: 1280, height: 900 } });

const DECLARATION_ALLUMEE = process.env["APPORTEURS_DECLARATION_EMAILS_ENABLED"] === "true";
const LIEN_ALLUME = process.env["APPORTEURS_LIEN_RESERVATION_ENABLED"] === "true";

async function declarer(page: Page, a: Apporteur, denomination: string): Promise<void> {
  // La limite de débit des déclarations est par IP hachée : remise à zéro entre deux cas.
  const redis = new Redis(process.env["REDIS_URL"] ?? "redis://127.0.0.1:6379");
  const cles = await redis.keys("apporteur-declaration:*");
  if (cles.length > 0) await redis.del(...cles);
  redis.disconnect();
  await page.goto(`${a.lien}/entreprises`, { waitUntil: "networkidle" });
  await refuserCookies(page);
  await page.locator('input[name="siret"]').fill(siretDe(sirenUnique()));
  await page.locator('input[name="denomination"]').fill(denomination);
  await remplirPersonneEtAdresse(page, { prenom: "Marguerite", nom: "Fictive" });
  await page.locator('input[name="personneFonction"]').fill("Gérante");
  await page.locator('input[name="personneEmail"]').fill(`personne.${Date.now()}@exemple.invalid`);
  await page.locator('input[name="personneTelephone"]').fill("0639981234");
  await page.locator('input[name="dateContact"]').fill(aujourdhuiParis());
  await page.locator('input[name="prevenue"]').check();
  // La vérification du SIRET peut compléter le nom depuis le registre (ici un faux) : on le repose.
  await page.locator('input[name="denomination"]').fill(denomination);
  await page.getByRole("button", { name: "Déclarer cette entreprise" }).click();
  await expect(page.getByText("Déclaration reçue")).toBeVisible({ timeout: 90_000 });
}

const dansJours = (j: number): string =>
  new Date(Date.now() + j * 86_400_000).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Paris",
  });

let motifAbsence: string | null = null;
test.beforeAll(async () => {
  motifAbsence = await manque();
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

// ── A. Déclaration ──────────────────────────────────────────────────────────────────────────────────────────
test.describe.serial("@apporteur parcours 33 A — e-mails de réservation", () => {
  test.skip(!DECLARATION_ALLUMEE, "APPORTEURS_DECLARATION_EMAILS_ENABLED n'est pas « true »");
  let a: Apporteur;
  const connus = new Set<string>();
  const nom = `Menuiserie Réunie des Trois Chênes ${Date.now()}`;

  test("A1 — déclaration par l'écran : un seul accusé, complet, dont le bouton ouvre son espace", async ({
    page,
  }) => {
    a = nouvelApporteur("r33-a");
    await declarer(page, a, nom);
    await verifierEcran(page, "a1-declaration");
    const [m] = await nouveaux(a.email, connus, 1);
    const p = presentationDe(a.id);
    expect(p.regle).toBe("rendez_vous");
    // 60 jours calendaires à Paris, le jour de la saisie comptant pour le jour 1 (`finDuNiemeJourParis`).
    expect(p.terme).toBe(dansJours(59));
    const texte = await verifierEmail(page, m!, "a1-accuse");
    expect(texte).toContain("Éléonore");
    expect(texte).toContain(nom);
    expect(texte).toContain(p.terme!);
    expect(journalDe(a.email).filter((l) => l.template === "apporteur-declaration-accuse")).toEqual(
      [{ template: "apporteur-declaration-accuse", status: "sent", error: null }],
    );
    const reponse = await page.goto(lienEspace(m!.texte, a.id), { waitUntil: "networkidle" });
    expect(reponse?.status()).toBe(200);
    await verifierEcran(page, "a1-espace-par-le-bouton");
    await page.goto(`${a.lien}/entreprises`, { waitUntil: "networkidle" });
    await expect(page.getByText(nom).first()).toBeVisible();
  });

  test("A2 — à 10 jours du terme : le rappel part une seule fois, même après deux passages", async ({
    page,
  }) => {
    const p = presentationDe(a.id);
    const { terme } = outil<{ terme: string }>("monde-emails", "deplacer", {
      presentationId: p.id,
      jours: 9.5,
    });
    expect(outil<{ erreurs: number }>("monde-emails", "passage").erreurs).toBe(0);
    const [m] = await nouveaux(a.email, connus, 1);
    const texte = await verifierEmail(page, m!, "a2-rappel");
    expect(texte).toContain("Éléonore");
    expect(texte).toContain(nom);
    expect(texte).toContain(terme);
    expect((await page.goto(lienEspace(m!.texte, a.id)))?.status()).toBe(200);
    outil("monde-emails", "passage");
    await nouveaux(a.email, connus, 0);
  });

  test("A3 — terme passé : l'e-mail de fin part une seule fois, même après deux passages", async ({
    page,
  }) => {
    const p = presentationDe(a.id);
    outil("monde-emails", "deplacer", { presentationId: p.id, jours: -0.05 });
    outil("monde-emails", "passage");
    const [m] = await nouveaux(a.email, connus, 1);
    const texte = await verifierEmail(page, m!, "a3-fin");
    expect(texte).toContain("Éléonore");
    expect(texte).toContain(nom);
    expect(presentationDe(a.id).statut).toBe("terminee");
    expect((await page.goto(lienEspace(m!.texte, a.id)))?.status()).toBe(200);
    outil("monde-emails", "passage");
    await nouveaux(a.email, connus, 0);
  });
});

test.describe.serial("@apporteur parcours 33 A — interrupteur éteint", () => {
  test.skip(DECLARATION_ALLUMEE, "interrupteur allumé : relancer sans la variable");

  test("A4 — aucune des trois étapes n'envoie quoi que ce soit", async ({ page }) => {
    const a = nouvelApporteur("r33-a-eteint");
    await declarer(page, a, `Menuiserie Éteinte ${Date.now()}`);
    await verifierEcran(page, "a4-eteint-declaration");
    const connus = new Set<string>();
    await nouveaux(a.email, connus, 0);
    const p = presentationDe(a.id);
    for (const jours of [9.5, -0.05]) {
      outil("monde-emails", "deplacer", { presentationId: p.id, jours });
      outil("monde-emails", "passage");
      await nouveaux(a.email, connus, 0);
    }
    expect(journalDe(a.email)).toEqual([]);
  });
});

// ── B. Lien de réservation ──────────────────────────────────────────────────────────────────────────────────
test.describe.serial("@apporteur parcours 33 B — lien personnel de réservation", () => {
  test.skip(!LIEN_ALLUME, "APPORTEURS_LIEN_RESERVATION_ENABLED n'est pas « true »");
  let a: Apporteur;
  let pa: Presentation;

  test("B1 — le bloc du lien apparaît, le message copié porte le lien", async ({
    page,
    context,
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    a = nouvelApporteur("r33-b1");
    await declarer(page, a, `Atelier Bélier ${Date.now()}`);
    pa = presentationDe(a.id);
    expect(pa.code).toMatch(/^[0-9a-hjkmnp-tv-z]{8}$/);
    await page.goto(`${a.lien}/entreprises`, { waitUntil: "networkidle" });
    await page.getByText("Lien de réservation pour cette entreprise").first().click();
    const site = process.env["NEXT_PUBLIC_SITE_URL"] ?? "http://localhost:3000";
    const lien = `${site.replace(/\/$/, "")}/rdv/${pa.code}`;
    await expect(page.getByText(lien, { exact: true })).toBeVisible();
    await verifierEcran(page, "b1-bloc-lien");
    await page.getByRole("button", { name: "Copier le message" }).first().click();
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain(lien);
  });

  test("B1 bis — à 375 et 360 px, les messages restent dans la carte, sans défilement de côté", async ({
    page,
  }) => {
    for (const largeur of [375, 360]) {
      await page.setViewportSize({ width: largeur, height: 812 });
      await page.goto(`${a.lien}/entreprises`, { waitUntil: "networkidle" });
      await refuserCookies(page);
      await page.getByText("Lien de réservation pour cette entreprise").first().click();
      const depassement = await page.locator("details[open]").evaluate((d) => {
        const carte = d.closest("li")!;
        const bord =
          carte.getBoundingClientRect().right - parseFloat(getComputedStyle(carte).paddingRight);
        return Math.max(
          ...[...d.querySelectorAll("ul > li")].map((m) => m.getBoundingClientRect().right - bord),
        );
      });
      expect(depassement, `${largeur} px : message hors de la carte`).toBeLessThanOrEqual(1);
      const ecart = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(ecart, `${largeur} px : défilement de côté`).toBeLessThanOrEqual(0);
      await capture(page, `33-b1bis-bloc-${largeur}`);
    }
  });

  test("B2 — /rdv/<code> mène au calendrier avec son code ; un code inconnu ne révèle rien", async ({
    page,
    request,
  }) => {
    const suivre = async (chemin: string) => {
      const r = await request.get(chemin, { maxRedirects: 0 });
      return { statut: r.status(), vers: r.headers()["location"] ?? "", r };
    };
    const bon = await suivre(`/rdv/${pa.code}`);
    expect(bon.statut).toBe(302);
    expect(bon.vers).toContain("/appel");
    expect(bon.vers).toContain(`decl-${pa.code}`);
    expect(bon.r.headers()["cache-control"]).toContain("no-store");
    expect((await suivre(`/rdv/${pa.code!.toUpperCase()}`)).vers).toBe(bon.vers);

    // Bien formé mais inconnu : même réponse qu'un vrai (aucune lecture en base), rien de la personne.
    const inconnu = await suivre("/rdv/zzzzzzzz");
    expect(inconnu.statut).toBe(302);
    expect(inconnu.vers).toBe(bon.vers.replace(pa.code!, "zzzzzzzz"));
    // Mal formé : le même calendrier, sans emplacement.
    for (const chemin of ["/rdv/nimporte", "/rdv/a/b", "/rdv"]) {
      const m = await suivre(chemin);
      expect(m.statut, chemin).toBe(302);
      expect(m.vers, chemin).toContain("/appel");
      expect(m.vers, chemin).not.toContain("decl-");
    }
    // La redirection est construite sur l'adresse du site : en mode `https` (boutons des e-mails), on l'ouvre en `http`.
    const arrivee = await page.goto(bon.vers.replace(/^https:\/\/localhost/, "http://localhost"), {
      waitUntil: "domcontentloaded",
    });
    expect(arrivee?.status()).toBe(200);
    expect(page.url()).toContain(`decl-${pa.code}`);
    await refuserCookies(page);
    await verifierEcran(page, "b2-calendrier");
  });

  test("B3 — un apporteur n'a jamais le code d'un autre", async ({ page }) => {
    const b = nouvelApporteur("r33-b2", "Zoé");
    await declarer(page, b, `Atelier Cèdre ${Date.now()}`);
    const pb = presentationDe(b.id);
    expect(pb.code).not.toBeNull();
    expect(pb.code).not.toBe(pa.code);
    await page.goto(`${b.lien}/entreprises`, { waitUntil: "networkidle" });
    const html = await page.content();
    expect(html).toContain(`/rdv/${pb.code}`);
    expect(html).not.toContain(pa.code!);
    expect(html).not.toContain(pa.denomination);
  });

  test("B4 — un rendez-vous pris par ce lien est rapproché de la bonne déclaration", () => {
    const r = outil<{ creees: number; propositions: { presentationId: string; motif: string }[] }>(
      "monde-emails",
      "rendezVous",
      { code: pa.code },
    );
    expect(r.propositions).toEqual([{ presentationId: pa.id, motif: "lien_declaration" }]);
    expect(r.creees).toBe(1);
  });
});

test.describe.serial("@apporteur parcours 33 B — interrupteur éteint", () => {
  test.skip(LIEN_ALLUME, "interrupteur allumé : relancer sans la variable");

  test("B5 — /rdv répond 404 et le bloc est absent, même avec un code en base", async ({
    page,
    request,
  }) => {
    const a = nouvelApporteur("r33-b-eteint");
    await declarer(page, a, `Atelier Éteint ${Date.now()}`);
    const p = presentationDe(a.id);
    expect(p.code).toBeNull();
    const code = `e${String(Date.now()).slice(-7)}`;
    outil("monde-emails", "poserCode", { presentationId: p.id, code });
    for (const chemin of [`/rdv/${code}`, "/rdv/zzzzzzzz", "/rdv"])
      expect((await request.get(chemin, { maxRedirects: 0 })).status(), chemin).toBe(404);
    await page.goto(`${a.lien}/entreprises`, { waitUntil: "networkidle" });
    await expect(page.getByText(p.denomination).first()).toBeVisible();
    await expect(page.getByText("Lien de réservation pour cette entreprise")).toHaveCount(0);
    expect(await page.content()).not.toContain(code);
    await verifierEcran(page, "b5-eteint");
  });
});

// ── C. Demande d'appel ──────────────────────────────────────────────────────────────────────────────────────
const CONSOLE = `/fr/${ADMIN_PREFIX}/collaborateurs/demandes`;
const INTERRUPTEURS = {
  contact_page: true,
  informer_collaborateur: true,
  fenetre_rappel: true,
  garde_demandes: true,
  appel_reception: true,
  console_appels: true,
  e_mails_demande_appel: true,
} as const;
const QUESTION =
  "À quelle heure avez-vous parlé à l'entreprise, et qui a répondu ? Précisez s'il s'agissait de la gérante.";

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

test.describe.serial("@apporteur parcours 33 C — e-mails d'appel", () => {
  let admin: Page;
  let avant: Record<string, unknown> = {};
  let libererVerrou: (() => Promise<void>) | undefined;
  let c: Collab;
  let demandeId: string;
  let messageQuestion: Message;
  let messageRappel: Message;
  let idRappel: string;
  const connus = new Set<string>();

  test.beforeAll(async ({ browser }) => {
    // Valeur écrite en clair : la garde des délais ne lit qu'un nombre.
    test.setTimeout(1_740_000);
    if ((await manque()) !== null) return;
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

  /** L'apporteur prend la demande et note son appel, à 375 px. */
  async function noterAppel(page: Page, collab: Collab, entreprise: string) {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(`${collab.lien}/demandes`, { waitUntil: "networkidle" });
    await refuserCookies(page);
    const k = page.locator("section[id^='demande-']").filter({ hasText: "Demande reçue" }).first();
    await k.getByRole("button", { name: "Je prends" }).click();
    await expect(page.getByRole("status").filter({ hasText: "C'est à vous" })).toBeVisible();
    const prise = page.locator("section[id^='demande-']").filter({ hasText: entreprise });
    await prise.getByRole("button", { name: "J'ai parlé au client" }).click();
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

  const champQuestion = (p: Page) => p.getByRole("textbox", { name: /Question à l'apporteur/ });
  const envoyerQuestion = (p: Page) =>
    p.getByRole("button", { name: "Envoyer la question" }).click();

  async function maintenir(motif: string): Promise<void> {
    await admin.locator("#examen-motif").fill(`${motif} Ouverture.`);
    await admin.getByRole("button", { name: "Ouvrir un examen" }).click();
    await expect(admin.getByRole("button", { name: "Maintenir" })).toBeVisible();
    await admin.locator("#examen-motif").fill(`${motif} Faits concordants.`);
    await admin.getByRole("button", { name: "Maintenir" }).click();
    await expect(admin.getByRole("button", { name: "Maintenir" })).toHaveCount(0);
  }

  test("C1 — question du super administrateur : reçue une fois, texte exact, lien qui marche", async ({
    page,
  }) => {
    c = creerCollab({ court: "r33-c" });
    const { id, d } = await nouvelleDemande(page, c);
    demandeId = id;
    await noterAppel(page, c, d.entreprise);
    await verifierEcran(page, "c1-appel-note");
    // Les e-mails de l'offre, des coordonnées et de la réservation : lus et contrôlés eux aussi.
    for (const [i, m] of (await viderBoite(c.email, connus)).entries())
      await verifierEmail(page, m, `c1-avant-question-${i + 1}`);

    await admin.goto(`${CONSOLE}/${demandeId}`, { waitUntil: "networkidle" });
    await champQuestion(admin).fill(QUESTION);
    await envoyerQuestion(admin);
    await expect(admin.getByRole("button", { name: "Envoyer la question" })).toBeDisabled();
    await verifierEcran(admin, "c1-console-question");
    const [m] = await nouveaux(c.email, connus, 1);
    const texte = await verifierEmail(page, m!, "c1-question");
    expect(texte).toContain(QUESTION);
    expect(
      journalDe(c.email).filter((l) => l.template === "demande-appel-question-declaration"),
    ).toEqual([{ template: "demande-appel-question-declaration", status: "sent", error: null }]);
    messageQuestion = m!;
    await page.goto(`${c.lien}/demandes`, { waitUntil: "networkidle" });
    await verifierEcran(page, "c1-espace-apres-question");
    await expect(page.locator("body")).toContainText(d.entreprise);
    // Constat (voir C1 bis) : la question n'est affichée nulle part dans l'espace.
    await expect(page.locator("body")).not.toContainText(QUESTION);
  });

  test("C1 bis — l'e-mail de question porte un lien qui ouvre l'espace, sans promettre d'y répondre", async ({
    page,
  }) => {
    const texte = messageQuestion.texte.replace(/\s+/g, " ");
    expect(texte).toContain("Répondez à cet e-mail.");
    expect(texte).not.toContain("ou dans votre espace");
    const reponse = await page.goto(lienEspace(messageQuestion.texte, c.id), {
      waitUntil: "networkidle",
    });
    expect(reponse?.status()).toBe(200);
  });

  test("C2 — une seconde question sur la même ligne est refusée", async () => {
    await admin.goto(`${CONSOLE}/${demandeId}`, { waitUntil: "networkidle" });
    await champQuestion(admin).fill(
      "Une seconde question sur le même appel, qui ne doit pas partir.",
    );
    await envoyerQuestion(admin);
    await expect(
      admin
        .getByRole("alert")
        .filter({ hasText: "Une question a déjà été envoyée sur cet appel." }),
    ).toBeVisible();
    await verifierEcran(admin, "c2-seconde-question-refusee");
    await nouveaux(c.email, connus, 0);
  });

  test("C3 — décision « maintenu » après examen : un e-mail à l'apporteur", async ({ page }) => {
    await admin.goto(`${CONSOLE}/${demandeId}`, { waitUntil: "networkidle" });
    await maintenir("Contrôle fictif de la recette des e-mails.");
    await verifierEcran(admin, "c3-console-decision");
    const [m] = await nouveaux(c.email, connus, 1);
    const texte = await verifierEmail(page, m!, "c3-decision");
    // La décision et le motif ÉCRITS POUR L'APPORTEUR (`decision-maintenue-pur.ts`) : le motif saisi à la console est
    // interne et ne doit jamais partir.
    expect(texte).toContain(`Notre réponse : ${DECISION_MAINTENUE_TEXTE}`);
    expect(texte).toContain(`Pourquoi : ${DECISION_MAINTENUE_MOTIF}`);
    expect(texte).not.toContain("Contrôle fictif de la recette");
    expect(texte).not.toContain("Faits concordants");
    expect((await page.goto(lienEspace(m!.texte, c.id)))?.status()).toBe(200);
    expect(
      journalDe(c.email).filter((l) => l.template === "demande-appel-decision-declaration"),
    ).toHaveLength(1);
  });

  const caseRappel = (page: Page) => page.getByRole("checkbox", { name: /Recevoir un rappel/ });

  test("C4 bis — l'espace propose la case du rappel à un apporteur qui a une demande d'appel", async ({
    page,
  }) => {
    const c4 = creerCollab({ court: "r33-c4bis" });
    await nouvelleDemande(page, c4);
    await page.goto(`${c4.lien}/demandes`, { waitUntil: "networkidle" });
    await refuserCookies(page);
    await expect(caseRappel(page)).toBeVisible({ timeout: 5_000 });
  });

  test("C4 bis écran — la page des demandes, avec la case, ne déborde pas", async ({ page }) => {
    const c4 = creerCollab({ court: "r33-c4ecran" });
    await nouvelleDemande(page, c4);
    await page.goto(`${c4.lien}/demandes`, { waitUntil: "networkidle" });
    await refuserCookies(page);
    await verifierEcran(page, "c4bis-avec-case");
  });

  test("C4 — case cochée à l'écran, puis le rappel avant la fin de l'offre arrive une seule fois", async ({
    page,
  }) => {
    const c4 = creerCollab({ court: "r33-c4" });
    const vus = new Set<string>();
    const { id, d } = await nouvelleDemande(page, c4);
    await page.goto(`${c4.lien}/demandes`, { waitUntil: "networkidle" });
    await refuserCookies(page);
    await expect(caseRappel(page)).not.toBeChecked();
    await caseRappel(page).check();
    await page
      .getByRole("form", { name: /rappel/i })
      .getByRole("button")
      .click();
    await page.waitForLoadState("networkidle", { timeout: 30_000 });
    await page.reload({ waitUntil: "networkidle" });
    await expect(caseRappel(page)).toBeChecked();
    await verifierEcran(page, "c4-case-cochee");
    await viderBoite(c4.email, vus);
    const passer = (arg: Record<string, unknown>) =>
      outil<{ mis: number }>("monde-emails", "rappelOffre", { demandeId: id, ...arg }).mis;
    // Le passage sert toutes les offres éligibles de la base : on compte les e-mails de CET apporteur.
    expect(passer({ minutes: 30 })).toBeGreaterThanOrEqual(1);
    const [m] = await nouveaux(c4.email, vus, 1);
    const texte = await verifierEmail(page, m!, "c4-rappel-offre");
    expect(texte).toContain(d.entreprise);
    messageRappel = m!;
    idRappel = c4.id;
    passer({}); // second passage : rien de plus pour lui
    await nouveaux(c4.email, vus, 0);
  });

  test("C4 ter — l'e-mail de rappel porte un lien qui ouvre l'espace", async ({ page }) => {
    expect((await page.goto(lienEspace(messageRappel.texte, idRappel)))?.status()).toBe(200);
  });

  test("C5 — interrupteur éteint : refus clair à la console et aucun e-mail", async ({ page }) => {
    const c5 = creerCollab({ court: "r33-c5" });
    const vus = new Set<string>();
    const { id, d } = await nouvelleDemande(page, c5);
    await noterAppel(page, c5, d.entreprise);
    await admin.goto(`${CONSOLE}/${id}`, { waitUntil: "networkidle" });
    await champQuestion(admin).fill(
      "Question fictive qui ne doit pas partir, interrupteur éteint.",
    );
    // Éteint PENDANT que le formulaire est ouvert.
    await poserInterrupteurs({ e_mails_demande_appel: false });
    await viderBoite(c5.email, vus);
    await envoyerQuestion(admin);
    await expect(
      admin
        .getByRole("alert")
        .filter({ hasText: "Les questions sur un appel ne sont pas ouvertes pour le moment." }),
    ).toBeVisible();
    await verifierEcran(admin, "c5-refus-eteint");
    // Rechargée, la console ne propose plus la question.
    await admin.goto(`${CONSOLE}/${id}`, { waitUntil: "networkidle" });
    await expect(admin.getByRole("button", { name: "Envoyer la question" })).toHaveCount(0);
    // Décision « maintenu » et rappel : rien ne part non plus.
    await maintenir("Contrôle fictif, interrupteur éteint.");
    await nouveaux(c5.email, vus, 0);
    const autre = await nouvelleDemande(page, c5);
    outil("monde-emails", "cocherRappel", { apporteurId: c5.id });
    await viderBoite(c5.email, vus);
    expect(
      outil<{ mis: number }>("monde-emails", "rappelOffre", { demandeId: autre.id, minutes: 30 })
        .mis,
    ).toBe(0);
    await nouveaux(c5.email, vus, 0);
    expect(
      journalDe(c5.email).filter((l) => /question|decision|rappel-offre/.test(l.template)),
    ).toEqual([]);
  });
});
