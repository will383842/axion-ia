// Parcours 18 (campagne) — changement d'adresse e-mail d'un apporteur, de la demande à la console.
//
// Plan : `PLAN-CHANGEMENT-EMAIL-APPORTEUR-2026-12-12` (lot 5). Le code : lots 2 (cœur), 3 (espace + page des
// liens) et 4 (console). Cette spec joue, dans un navigateur, sur des dossiers FICTIFS du bac à sable
// (adresses `@exemple.invalid` seulement, aucun vrai apporteur, aucun message réel) :
//
//   18.1  demande valide → message à la NOUVELLE adresse (lien de confirmation) et à l'ANCIENNE (alerte) →
//         page du lien (l'ouvrir n'écrit rien) → confirmation → ancienne ET nouvelle adresse prévenues →
//         adresse unique mise à jour (espace, console) ; l'ancien lien d'accès reste valable ; lien rejoué
//   18.2  adresse déjà utilisée : MÊME réponse à l'écran, message « déjà utilisée » à la boîte tierce,
//         jamais de lien de confirmation, rien ne change
//   18.3  adresse mal écrite : refus, rien en base, rien en file
//   18.4  lien expiré, lien mal signé (signature, identifiant d'une autre demande) : même page neutre
//   18.5  « Ce n'est pas moi » depuis l'ANCIENNE adresse avant la confirmation : demande coupée, lien
//         d'accès coupé, lien d'opposition rejoué lisible mais sans effet, lien neuf envoyé séparément
//   18.6  annulation par l'apporteur depuis son espace
//   18.7  retour en arrière sous 7 jours (adresse remise, lien coupé) ; au-delà de 30 jours : lien mort
//   18.8  demande d'IBAN refusée pendant 7 jours après un changement d'adresse
//   18.9  « voir en tant que » : apporteur RÉEL = changement interdit (même en « Agir comme lui »),
//         dossier d'ESSAI = permis
//   18.10 interrupteur APPORTEUR_CHANGEMENT_EMAIL_ENABLED éteint : l'écran est absent, les liens sont morts
//
// ── Outillage ─────────────────────────────────────────────────────────────────────────────────────────────
// · E-mails : aucun worker ne tourne en Gate B, rien n'est envoyé. Les messages restent dans la file BullMQ
//   du Redis LOCAL, que les specs lisent (`emailsCaptures`) : gabarit, destinataire et charge de chaque
//   message. Un worker branché sur Mailpit (`00-mailpit.spec.ts`) vide cette file : alors cette spec se
//   saute (`fileEmailsDisponible`), faute de pouvoir lire les liens dans les messages.
// · Les états de départ qui ne se jouent pas dans le navigateur (demande déjà confirmée il y a 31 jours,
//   demande de 25 h, etc.) sont posés en base locale par `outillage/monde.ts` (`email-demande`), avec de
//   VRAIS liens signés.
// · La limite de débit « 5 demandes par heure et par IP » du cœur s'applique : la spec ne fait que QUATRE
//   demandes par le formulaire (18.1, 18.2, 18.3, 18.9 essai). Rejouée plusieurs fois dans l'heure sur le
//   même Redis local, elle peut recevoir « Trop de demandes » : vider le Redis du bac à sable.
// · Allumage : l'interrupteur se lit à chaque appel, côté serveur. La spec ne peut pas le basculer : les
//   scénarios 18.1 à 18.9 exigent `APPORTEUR_CHANGEMENT_EMAIL_ENABLED=true` (posé par l'étape « Secrets
//   éphémères des parcours apporteurs » de `ci.yml`) et se sautent sinon ; 18.10 exige le contraire.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { sauterSansBacASable } from "./outillage/bac-a-sable";
import { ADMIN_PREFIX, loginAsAdmin } from "../fixtures/admin-auth";
import {
  clePiiValide,
  emailsCaptures,
  fileEmailsDisponible,
  refuserCookies,
} from "./outillage/aides";
import { apporteurMonde, capturer, etatApporteur, monde } from "./outillage/campagne";

test.describe.configure({ timeout: 300_000 });
sauterSansBacASable();
test.use({ viewport: { width: 1280, height: 900 } });

const ALLUME = process.env["APPORTEUR_CHANGEMENT_EMAIL_ENABLED"] === "true";
const JOUR = 86_400_000;

// ── Textes de l'écran (`textes-email.ts`) ─────────────────────────────────────────────────────────────────
const MESSAGE_ENVOYE =
  "C'est envoyé. Ouvrez le message reçu sur la nouvelle adresse (valable 24 h).";
const MESSAGE_INVALIDE = "Cette adresse e-mail n'est pas valide.";
const MESSAGE_ANNULE = "C'est annulé. Votre adresse ne change pas.";
const MESSAGE_EMPRUNT = "Cette action doit être faite par l'apporteur lui-même.";
const LIEN_MORT = "Ce lien n'est plus valable.";
const CONFIRME = "C'est fait. Votre lien d'accès ne change pas.";
const OPPOSE = "C'est noté. Nous vous écrivons dans un message séparé.";
const VERIFICATION =
  "C'est noté. Par sécurité, l'accès à votre espace est coupé. Nous allons vous appeler pour vérifier.";

// ── Données de départ ─────────────────────────────────────────────────────────────────────────────────────
/** Adresse fictive unique, jamais une vraie boîte. */
const adresseFictive = (court: string): string =>
  `${court}.${Date.now()}${Math.floor(Math.random() * 1000)}@exemple.invalid`;
/** Comme `masquerAdresse` du serveur : première lettre, trois étoiles, domaine. */
const masque = (adresse: string): string => `${adresse.slice(0, 1)}***@${adresse.split("@")[1]}`;

interface DemandeEtat {
  id: string;
  statut: string;
  origine: string;
  adresseDejaPrise: boolean;
  nouveauMasque: string;
  confirmeeAt: string | null;
}
interface EtatEmail {
  email: string | null;
  versionLien: number;
  demandes: DemandeEtat[];
}
const etatEmail = (apporteurId: string): EtatEmail =>
  monde<EtatEmail>("email-etat", { apporteurId });

interface DemandeFictive {
  id: string;
  lienConfirmer: string;
  lienOpposer: string;
}
/** Pose en base locale une demande (vrais liens signés). `confirmee` : la fiche porte déjà la nouvelle adresse. */
const demandeFictive = (
  apporteurId: string,
  nouvelle: string,
  extra: { statut?: "a_confirmer" | "confirmee"; ageMs?: number } = {},
): DemandeFictive => monde<DemandeFictive>("email-demande", { apporteurId, nouvelle, ...extra });

// ── Messages de la file locale ────────────────────────────────────────────────────────────────────────────
interface Courrier {
  template: string;
  to: string;
  payload: Record<string, unknown>;
}

/** Les messages en file adressés à `adresse` (jamais envoyés). */
async function courriers(adresse: string): Promise<Courrier[]> {
  const sortie: Courrier[] = [];
  for (const m of await emailsCaptures(adresse)) {
    try {
      const d = JSON.parse(m.data) as Partial<Courrier>;
      if (d.template && d.to?.toLowerCase() === adresse.toLowerCase()) {
        sortie.push({ template: d.template, to: d.to, payload: d.payload ?? {} });
      }
    } catch {
      /* charge illisible : ignorée */
    }
  }
  return sortie;
}
const gabarits = async (adresse: string, prefixe = "apporteur-"): Promise<string[]> =>
  (await courriers(adresse)).map((c) => c.template).filter((t) => t.startsWith(prefixe));

/** Attend (jusqu'à 30 s) un message de ce gabarit pour cette adresse et le rend. */
async function attendre(adresse: string, template: string): Promise<Courrier> {
  let trouve: Courrier | undefined;
  await expect
    .poll(
      async () => {
        trouve = (await courriers(adresse)).find((c) => c.template === template);
        return trouve !== undefined;
      },
      { message: `message « ${template} » en file pour l'adresse`, timeout: 30_000 },
    )
    .toBe(true);
  return trouve!;
}

/** Le chemin d'un lien de la charge (jamais l'hôte : `SITE_URL` vise la production). */
function cheminDe(c: Courrier, cle: string): string {
  const v = c.payload[cle];
  if (typeof v !== "string") throw new Error(`charge « ${c.template} » : pas de « ${cle} »`);
  return new URL(v).pathname;
}
const CHEMIN_LIEN_EMAIL = /^\/apporteur\/dossier\/email\/[0-9a-f-]{36}\/[A-Za-z0-9._-]{40,}$/;
const CHEMIN_ESPACE = /^\/apporteur\/dossier\/[0-9a-f-]{36}\/[A-Za-z0-9_-]{43}$/;

// ── Gestes ────────────────────────────────────────────────────────────────────────────────────────────────
const bloc = (page: Page): Locator => page.locator("section#email");

/** Remplit « Ma nouvelle adresse e-mail » et envoie ; rend après la redirection (`?email=<code>`). */
async function demander(page: Page, adresse: string, code: string): Promise<void> {
  const b = bloc(page);
  await b.getByLabel("Ma nouvelle adresse e-mail").fill(adresse);
  await b.getByRole("button", { name: "Changer mon adresse" }).click();
  await expect(page).toHaveURL(new RegExp(`[?&]email=${code}(&|#|$)`), { timeout: 60_000 });
}

async function ouvrirEspace(page: Page, lien: string): Promise<number> {
  const r = await page.goto(lien, { waitUntil: "domcontentloaded" });
  await refuserCookies(page);
  return r?.status() ?? 0;
}

/**
 * Un bouton d'un composant client : un clic avant l'hydratation est perdu, on recommence jusqu'au résultat.
 * Le bouton est désactivé pendant l'envoi, donc un second clic ne part pas pendant qu'un premier est en cours.
 */
async function cliquerJusquauResultat(bouton: Locator, resultat: Locator): Promise<void> {
  await expect(async () => {
    if (await resultat.isVisible()) return;
    await bouton.click({ timeout: 3_000 });
    await expect(resultat).toBeVisible({ timeout: 15_000 });
  }).toPass({ timeout: 90_000 });
}

/** La page neutre d'un lien qui ne vaut plus. */
async function verifierLienMort(page: Page, chemin: string): Promise<void> {
  await page.goto(chemin, { waitUntil: "domcontentloaded" });
  await expect(page.getByText(LIEN_MORT)).toBeVisible();
  await expect(page.getByRole("button")).toHaveCount(0);
}

/** Signature changée au PREMIER caractère (le dernier d'un encodage base64 porte des bits de bourrage). */
function falsifier(chemin: string): string {
  const i = chemin.lastIndexOf("/") + 1;
  return `${chemin.slice(0, i)}${chemin[i] === "A" ? "B" : "A"}${chemin.slice(i + 1)}`;
}

function sauterSiPasPret(): void {
  test.skip(
    !ALLUME,
    "APPORTEUR_CHANGEMENT_EMAIL_ENABLED=true absent (posé en CI par l'étape « Secrets éphémères des parcours apporteurs ») : le serveur refuse tout changement d'adresse",
  );
  test.skip(
    !clePiiValide(),
    "PII_ENCRYPTION_KEY factice en Gate B : les adresses de l'historique ne peuvent pas être chiffrées",
  );
  test.skip(
    !fileEmailsDisponible(),
    "file BullMQ éteinte en Gate B (BULLMQ_DISABLED=true) : aucun message ne peut être mis en file ni lu",
  );
}

test.describe("@apporteur parcours 18 — changement d'adresse e-mail (interrupteur allumé)", () => {
  test.beforeEach(() => {
    sauterSiPasPret();
  });

  test("18.1 demande → e-mail à la NOUVELLE adresse → confirmation → ancienne adresse prévenue → adresse unique mise à jour (espace et console)", async ({
    page,
    browser,
  }) => {
    const a = apporteurMonde("em-nominal");
    const nouvelle = adresseFictive("em-nominal-neuf");
    const depart = etatEmail(a.id);
    expect(depart.email).toBe(a.email);

    // 1. L'espace propose « Mon adresse e-mail », l'adresse actuelle est masquée.
    expect(await ouvrirEspace(page, a.lien)).toBe(200);
    const b = bloc(page);
    await expect(b).toContainText("Mon adresse e-mail");
    await expect(b).toContainText(`Nous vous écrivons sur ${masque(a.email)}`);
    await expect(b).not.toContainText(a.email);

    // 2. La demande : réponse « C'est envoyé », jamais l'adresse dans l'adresse de la page.
    await demander(page, nouvelle, "envoye");
    expect(page.url()).not.toContain("exemple.invalid");
    await expect(bloc(page).getByRole("status")).toHaveText(MESSAGE_ENVOYE);
    await expect(bloc(page)).toContainText("Regardez vos e-mails");
    await expect(bloc(page)).toContainText(`Lien envoyé à ${masque(nouvelle)}`);
    await expect(bloc(page).getByRole("button", { name: "Annuler" })).toBeVisible();
    await expect(bloc(page).getByLabel("Ma nouvelle adresse e-mail")).toHaveCount(0);
    await expect(page.locator("body")).not.toContainText(nouvelle);
    await capturer(page, "p18-01-espace-demande-envoyee");

    // 3. Deux messages : le lien à la NOUVELLE adresse, l'alerte (« Ce n'est pas moi ») à l'ANCIENNE.
    const aConfirmer = await attendre(nouvelle, "apporteur-email-a-confirmer");
    const alerte = await attendre(a.email, "apporteur-email-alerte-ancienne");
    expect(await gabarits(nouvelle)).toEqual(["apporteur-email-a-confirmer"]);
    expect(await gabarits(a.email)).toEqual(["apporteur-email-alerte-ancienne"]);
    const lienConfirmer = cheminDe(aConfirmer, "lienConfirmerEmail");
    expect(lienConfirmer).toMatch(CHEMIN_LIEN_EMAIL);
    expect(cheminDe(alerte, "lienOpposerEmail")).toMatch(CHEMIN_LIEN_EMAIL);
    expect(alerte.payload["nouveauMasque"]).toBe(masque(nouvelle));
    // Ni l'adresse entière ni le lien personnel de l'espace dans l'alerte et dans le message de confirmation.
    const jeton = a.lien.split("/").pop()!;
    for (const c of [aConfirmer, alerte]) {
      const charge = JSON.stringify(c.payload);
      expect(charge, `${c.template} : adresse entière`).not.toContain(nouvelle);
      expect(charge, `${c.template} : lien personnel`).not.toContain(jeton);
    }
    // Rien n'a changé tant que l'adresse n'est pas confirmée.
    const attente = etatEmail(a.id);
    expect(attente.email).toBe(a.email);
    expect(attente.versionLien).toBe(depart.versionLien);
    expect(attente.demandes.map((d) => d.statut)).toEqual(["a_confirmer"]);

    // 4. La page du lien : l'afficher n'écrit RIEN (les antivirus de messagerie ouvrent les liens).
    const perime = await page.context().newPage();
    await perime.goto(lienConfirmer, { waitUntil: "domcontentloaded" });
    await expect(perime.getByRole("heading", { name: "Confirmer cette adresse" })).toBeVisible();
    await expect(perime.locator("body")).toContainText(masque(nouvelle));
    await expect(perime.locator("body")).not.toContainText(nouvelle);
    await page.goto(lienConfirmer, { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: "Confirmer cette adresse" })).toBeVisible();
    expect(etatEmail(a.id)).toEqual(attente);
    await capturer(page, "p18-02-page-confirmer");

    // 5. Confirmation (un POST) : l'adresse de la fiche change, l'ancien lien d'accès NE change PAS.
    await cliquerJusquauResultat(
      page.getByRole("button", { name: "Confirmer cette adresse" }),
      page.getByText(CONFIRME),
    );
    const apres = etatEmail(a.id);
    expect(apres.email).toBe(nouvelle);
    expect(apres.versionLien).toBe(depart.versionLien);
    expect(apres.demandes.map((d) => d.statut)).toEqual(["confirmee"]);
    expect(etatApporteur(a.id).email).toBe(nouvelle);

    // 6. L'ANCIENNE adresse est prévenue (avec « Ce n'est pas moi »), la NOUVELLE aussi.
    const ancienne = await attendre(a.email, "apporteur-email-change");
    const changeNouvelle = await attendre(nouvelle, "apporteur-email-change");
    expect(ancienne.payload["pourAdresse"]).toBe("ancienne");
    expect(ancienne.payload["nouveauMasque"]).toBe(masque(nouvelle));
    expect(cheminDe(ancienne, "lienOpposerEmail")).toMatch(CHEMIN_LIEN_EMAIL);
    expect(changeNouvelle.payload["pourAdresse"]).toBe("nouvelle");
    expect(changeNouvelle.payload["ancienMasque"]).toBe(masque(a.email));
    expect(JSON.stringify(changeNouvelle.payload)).not.toContain(a.email);

    // 7. Lien rejoué : l'onglet resté ouvert avant la confirmation, puis une nouvelle visite : même réponse neutre.
    await expect(perime.getByRole("button", { name: "Confirmer cette adresse" })).toBeVisible();
    await cliquerJusquauResultat(
      perime.getByRole("button", { name: "Confirmer cette adresse" }),
      perime.getByText(LIEN_MORT),
    );
    await perime.close();
    await verifierLienMort(page, lienConfirmer);
    expect(etatEmail(a.id).email).toBe(nouvelle);

    // 8. L'ancien lien d'accès à l'espace marche toujours, et affiche la nouvelle adresse (masquée).
    expect(await ouvrirEspace(page, a.lien)).toBe(200);
    await expect(bloc(page)).toContainText(`Nous vous écrivons sur ${masque(nouvelle)}`);
    await expect(bloc(page)).not.toContainText("Regardez vos e-mails");
    await capturer(page, "p18-03-espace-adresse-changee");

    // 9. Console : la fiche porte la nouvelle adresse, l'historique est lisible (adresses masquées).
    await loginAsAdmin(page);
    await page.goto(`/fr/${ADMIN_PREFIX}/apporteurs/${a.id}?onglet=dossier`, {
      waitUntil: "domcontentloaded",
    });
    const carte = page.locator("section", { hasText: "Identité et activité" }).first();
    await expect(carte).toContainText(nouvelle, { timeout: 120_000 });
    await expect(carte).not.toContainText(a.email);
    const historique = page.getByRole("region", { name: "Changements d'adresse" });
    await expect(historique).toContainText("Changée");
    await expect(historique).toContainText(`${masque(a.email)} → ${masque(nouvelle)}`);
    await expect(historique).toContainText("L'apporteur, depuis son espace");
    await expect(historique).not.toContainText(nouvelle);
    await capturer(page, "p18-04-console-historique");
    // Sans session, la fiche reste fermée.
    const anonyme = await browser.newContext();
    const p = await anonyme.newPage();
    await p.goto(`/fr/${ADMIN_PREFIX}/apporteurs/${a.id}?onglet=dossier`, {
      waitUntil: "domcontentloaded",
    });
    expect(p.url()).toMatch(/login/);
    await anonyme.close();
  });

  test("18.2 adresse déjà utilisée : même réponse à l'écran, message à la boîte tierce, jamais de lien, rien ne change", async ({
    page,
  }) => {
    const b = apporteurMonde("em-prise-b");
    const c = apporteurMonde("em-prise-c");
    expect(await ouvrirEspace(page, b.lien)).toBe(200);
    await demander(page, c.email, "envoye");
    // Réponse IDENTIQUE à celle d'une adresse libre : on ne révèle pas qu'elle est prise.
    await expect(bloc(page).getByRole("status")).toHaveText(MESSAGE_ENVOYE);
    await expect(bloc(page)).toContainText("Regardez vos e-mails");

    // La boîte tierce reçoit « déjà utilisée », sans prénom ni lien ; jamais de lien de confirmation.
    const deja = await attendre(c.email, "apporteur-email-deja-utilisee");
    expect(deja.payload["prenom"]).toBeUndefined();
    expect(JSON.stringify(deja.payload)).not.toMatch(/\/apporteur\/|https?:/);
    expect(await gabarits(c.email)).toEqual(["apporteur-email-deja-utilisee"]);
    // L'ancienne adresse de B est prévenue, comme pour une demande ordinaire.
    await attendre(b.email, "apporteur-email-alerte-ancienne");
    expect(await gabarits(b.email)).not.toContain("apporteur-email-a-confirmer");

    // Rien ne change : ni B, ni C. La demande de B est marquée « adresse déjà prise » (jamais confirmable).
    const etatB = etatEmail(b.id);
    expect(etatB.email).toBe(b.email);
    expect(etatB.demandes).toHaveLength(1);
    expect(etatB.demandes[0]).toMatchObject({ statut: "a_confirmer", adresseDejaPrise: true });
    const etatC = etatEmail(c.id);
    expect(etatC.email).toBe(c.email);
    expect(etatC.demandes).toHaveLength(0);
    await capturer(page, "p18-05-adresse-deja-utilisee");
  });

  test("18.3 adresse mal écrite : refus, rien en base, rien en file", async ({ page }) => {
    const a = apporteurMonde("em-mal");
    // Acceptée par le navigateur (champ « e-mail »), refusée par le serveur : pas de point dans le domaine.
    const malEcrite = `mal.ecrite.${Date.now()}@sanspoint`;
    expect(await ouvrirEspace(page, a.lien)).toBe(200);
    await demander(page, malEcrite, "invalide");
    await expect(bloc(page).getByRole("status")).toHaveText(MESSAGE_INVALIDE);
    // Le formulaire reste disponible, aucune attente.
    await expect(bloc(page).getByLabel("Ma nouvelle adresse e-mail")).toBeVisible();
    await expect(bloc(page)).not.toContainText("Regardez vos e-mails");
    const e = etatEmail(a.id);
    expect(e.email).toBe(a.email);
    expect(e.demandes).toHaveLength(0);
    expect(await courriers(malEcrite)).toHaveLength(0);
    expect(await gabarits(a.email)).toEqual([]);
    await capturer(page, "p18-06-adresse-mal-ecrite");
  });

  test("18.4 lien expiré, mal signé ou d'une autre demande : même page neutre, rien ne change", async ({
    page,
  }) => {
    // Expiré : demandé il y a 25 h.
    const vieux = apporteurMonde("em-expire");
    const dVieux = demandeFictive(vieux.id, adresseFictive("em-expire-neuf"), {
      ageMs: 25 * 3_600_000,
    });
    await verifierLienMort(page, dVieux.lienConfirmer);
    expect(etatEmail(vieux.id).email).toBe(vieux.email);
    expect(etatEmail(vieux.id).demandes.map((d) => d.statut)).toEqual(["a_confirmer"]);

    // Mal signé et d'une autre demande : deux demandes valides, signatures croisées.
    const x = apporteurMonde("em-sig-x");
    const y = apporteurMonde("em-sig-y");
    const dx = demandeFictive(x.id, adresseFictive("em-sig-x-neuf"));
    const dy = demandeFictive(y.id, adresseFictive("em-sig-y-neuf"));
    await verifierLienMort(page, falsifier(dx.lienConfirmer));
    await verifierLienMort(page, falsifier(dx.lienOpposer));
    const signatureDeY = dy.lienConfirmer.split("/").pop()!;
    await verifierLienMort(page, `/apporteur/dossier/email/${dx.id}/${signatureDeY}`);
    await verifierLienMort(page, `/apporteur/dossier/email/${dx.id}/n-importe-quoi`);
    await verifierLienMort(
      page,
      "/apporteur/dossier/email/00000000-0000-4000-8000-000000000000/n-importe-quoi",
    );
    for (const f of [x, y]) {
      expect(etatEmail(f.id).email).toBe(f.email);
      expect(etatEmail(f.id).demandes.map((d) => d.statut)).toEqual(["a_confirmer"]);
    }
    // Et le lien valable de X, lui, marche : la neutralité ne vient pas d'une page cassée.
    await page.goto(dx.lienConfirmer, { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: "Confirmer cette adresse" })).toBeVisible();
    await capturer(page, "p18-07-lien-mort");
  });

  test("18.5 « Ce n'est pas moi » avant la confirmation : demande coupée, lien d'accès coupé, lien neuf dans un message séparé", async ({
    page,
  }) => {
    const a = apporteurMonde("em-oppose");
    const nouvelle = adresseFictive("em-oppose-neuf");
    const d = demandeFictive(a.id, nouvelle);
    const depart = etatEmail(a.id);
    expect(await ouvrirEspace(page, a.lien)).toBe(200);

    // L'afficher n'écrit rien ; le bouton coupe.
    await page.goto(d.lienOpposer, { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: "Ce n'est pas moi" })).toBeVisible();
    expect(etatEmail(a.id)).toEqual(depart);
    await cliquerJusquauResultat(
      page.getByRole("button", { name: "Ce n'est pas moi" }),
      page.getByText(OPPOSE),
    );
    const apres = etatEmail(a.id);
    expect(apres.email).toBe(a.email);
    expect(apres.versionLien).toBe(depart.versionLien + 1);
    expect(apres.demandes.map((x) => x.statut)).toEqual(["opposee"]);

    // L'ancien lien d'accès est coupé ; le lien de confirmation et le lien d'opposition ne valent plus.
    expect((await page.goto(a.lien, { waitUntil: "domcontentloaded" }))?.status()).toBe(404);
    await verifierLienMort(page, d.lienConfirmer);
    // Le lien d'opposition rejoué reste lisible (même réponse) mais sans effet : rien ne bouge.
    await page.goto(d.lienOpposer, { waitUntil: "domcontentloaded" });
    await cliquerJusquauResultat(
      page.getByRole("button", { name: "Ce n'est pas moi" }),
      page.getByText(OPPOSE),
    );
    expect(etatEmail(a.id)).toEqual(apres);

    // Deux messages SÉPARÉS à l'adresse de la fiche : l'annulation, puis le lien d'accès neuf.
    await attendre(a.email, "apporteur-email-demande-bloquee");
    const neuf = await attendre(a.email, "apporteur-lien-espace");
    const cheminNeuf = cheminDe(neuf, "lien");
    expect(cheminNeuf).toMatch(CHEMIN_ESPACE);
    expect(cheminNeuf).not.toBe(new URL(a.lien, "http://x").pathname);
    expect(await courriers(nouvelle)).toHaveLength(0);
    // Le lien neuf ouvre l'espace.
    expect(await ouvrirEspace(page, cheminNeuf)).toBe(200);
    await expect(page.getByRole("heading", { name: /Bonjour/ })).toBeVisible();
    await expect(bloc(page)).toContainText(`Nous vous écrivons sur ${masque(a.email)}`);
    await capturer(page, "p18-08-opposition-lien-neuf");
  });

  test("18.6 annulation depuis l'espace : la demande tombe, l'adresse et le lien d'accès ne bougent pas", async ({
    page,
  }) => {
    const a = apporteurMonde("em-annule");
    const nouvelle = adresseFictive("em-annule-neuf");
    const d = demandeFictive(a.id, nouvelle);
    const depart = etatEmail(a.id);
    expect(await ouvrirEspace(page, a.lien)).toBe(200);
    await expect(bloc(page)).toContainText("Regardez vos e-mails");
    await expect(bloc(page)).toContainText(`Lien envoyé à ${masque(nouvelle)}`);
    await bloc(page).getByRole("button", { name: "Annuler" }).click();
    await expect(page).toHaveURL(/[?&]email=annule(&|#|$)/, { timeout: 60_000 });
    await expect(bloc(page).getByRole("status")).toHaveText(MESSAGE_ANNULE);
    await expect(bloc(page).getByLabel("Ma nouvelle adresse e-mail")).toBeVisible();
    const apres = etatEmail(a.id);
    expect(apres.email).toBe(a.email);
    expect(apres.versionLien).toBe(depart.versionLien);
    expect(apres.demandes.map((x) => x.statut)).toEqual(["annulee"]);
    // Le lien de confirmation déjà parti ne vaut plus.
    await verifierLienMort(page, d.lienConfirmer);
    // L'ancien lien d'accès marche toujours.
    expect(await ouvrirEspace(page, a.lien)).toBe(200);
    await capturer(page, "p18-09-annulation");
  });

  test("18.7 retour en arrière sous 7 jours : ancienne adresse remise, lien d'accès coupé ; au-delà de 30 jours, le lien est mort", async ({
    page,
  }) => {
    // Changement confirmé il y a 2 jours : « Ce n'est pas moi » remet l'ancienne adresse.
    const a = apporteurMonde("em-retour");
    const nouvelle = adresseFictive("em-retour-neuf");
    const d = demandeFictive(a.id, nouvelle, { statut: "confirmee", ageMs: 2 * JOUR });
    const depart = etatEmail(a.id);
    expect(depart.email).toBe(nouvelle);
    // Avant le retour, l'ancien lien d'accès est valable (il ne change pas au changement d'adresse).
    expect(await ouvrirEspace(page, a.lien)).toBe(200);
    await page.goto(d.lienOpposer, { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: "Ce n'est pas moi" })).toBeVisible();
    expect(etatEmail(a.id)).toEqual(depart);
    await cliquerJusquauResultat(
      page.getByRole("button", { name: "Ce n'est pas moi" }),
      page.getByText(VERIFICATION),
    );
    const apres = etatEmail(a.id);
    expect(apres.email, "l'ancienne adresse est remise").toBe(a.email);
    expect(apres.versionLien).toBe(depart.versionLien + 1);
    expect(apres.demandes.map((x) => x.statut)).toEqual(["annulee_retour"]);
    expect((await page.goto(a.lien, { waitUntil: "domcontentloaded" }))?.status()).toBe(404);
    // Message neutre vers la NOUVELLE adresse (sans lien) ; rien vers l'ancienne : l'accès reste coupé,
    // l'équipe appelle pour vérifier.
    const neutre = await attendre(nouvelle, "apporteur-email-demande-bloquee");
    expect(neutre.payload["cas"]).toBe("nouvelle-adresse");
    expect(JSON.stringify(neutre.payload)).not.toMatch(/\/apporteur\/|https?:/);
    expect(await gabarits(nouvelle)).toEqual(["apporteur-email-demande-bloquee"]);
    expect(await gabarits(a.email)).toEqual([]);
    // Rejoué : même réponse à l'écran, rien ne bouge, rien n'est envoyé à l'ancienne adresse.
    await page.goto(d.lienOpposer, { waitUntil: "domcontentloaded" });
    await cliquerJusquauResultat(
      page.getByRole("button", { name: "Ce n'est pas moi" }),
      page.getByText(VERIFICATION),
    );
    expect(etatEmail(a.id)).toEqual(apres);
    expect(await gabarits(a.email)).toEqual([]);
    await capturer(page, "p18-10-retour-en-arriere");

    // Changement confirmé il y a 31 jours : opposition tardive recevable 30 jours, le lien est mort.
    const t = apporteurMonde("em-tard");
    const nouvelleT = adresseFictive("em-tard-neuf");
    const dt = demandeFictive(t.id, nouvelleT, { statut: "confirmee", ageMs: 31 * JOUR });
    const departT = etatEmail(t.id);
    await verifierLienMort(page, dt.lienOpposer);
    expect(etatEmail(t.id)).toEqual(departT);
    expect(departT.email).toBe(nouvelleT);
    expect(await gabarits(t.email)).toEqual([]);
  });

  test("18.8 demande d'IBAN refusée pendant 7 jours après un changement d'adresse", async ({
    page,
  }) => {
    test.skip(
      process.env["IBAN_EMPREINTE_SECRET"] === undefined ||
        process.env["APPORTEUR_CHANGEMENT_IBAN_ENABLED"] !== "true",
      "IBAN_EMPREINTE_SECRET et APPORTEUR_CHANGEMENT_IBAN_ENABLED=true absents : le changement de RIB est refusé par le serveur, le blocage ne se distingue pas",
    );
    const a = apporteurMonde("em-iban", { telephone: "06 00 00 00 00" });
    demandeFictive(a.id, adresseFictive("em-iban-neuf"), { statut: "confirmee", ageMs: 1 * JOUR });
    expect(await ouvrirEspace(page, a.lien)).toBe(200);
    const compte = page.getByRole("region", { name: "Mon compte bancaire", exact: true });
    await expect(compte).toBeVisible();
    // Un clic avant l'hydratation est perdu : on recommence jusqu'à voir le formulaire.
    await expect(async () => {
      if (!(await page.getByLabel("Votre nouvel IBAN").isVisible())) {
        await compte.getByRole("button", { name: "Changer de compte" }).click({ timeout: 5_000 });
      }
      await expect(page.getByLabel("Votre nouvel IBAN")).toBeVisible({ timeout: 3_000 });
    }).toPass({ timeout: 45_000 });
    await page.getByLabel("Votre nouvel IBAN").fill("FR14 2004 1010 0505 0001 3M02 606");
    await page.getByLabel(/Le RIB de ce compte/).setInputFiles({
      name: "rib-fictif.png",
      mimeType: "image/png",
      // PNG de 1×1 pixel : un RIB fictif, jamais un vrai document.
      buffer: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGD4DwABBAEAHtYb3QAAAABJRU5ErkJggg==",
        "base64",
      ),
    });
    await page.getByRole("button", { name: "Envoyer ma demande" }).click();
    await expect(compte.getByRole("alert")).toContainText(
      "Votre adresse e-mail vient de changer. Par sécurité, le changement de compte bancaire sera possible à partir du",
      { timeout: 60_000 },
    );
    expect(etatApporteur(a.id).nbChangementsIbanOuverts).toBe(0);
    await capturer(page, "p18-11-iban-bloque");
  });

  test("18.9 « voir en tant que » : apporteur RÉEL = changement interdit (même en « Agir comme lui »), dossier d'ESSAI = permis", async ({
    page,
  }) => {
    await loginAsAdmin(page);
    const ouvrir = async (id: string): Promise<void> => {
      await page.goto(`/fr/${ADMIN_PREFIX}/apporteurs/${id}/espace`, {
        waitUntil: "domcontentloaded",
      });
      await page.getByRole("button", { name: "Ouvrir son espace" }).click();
      await expect(page).toHaveURL(new RegExp(`/apporteur/dossier/${id}/voir-en-tant-que`), {
        timeout: 120_000,
      });
      await expect(
        page.getByRole("region", { name: "Vue administrateur de l'espace" }),
      ).toBeVisible();
    };

    // Apporteur RÉEL (non marqué « essai » par l'équipe) : refusé, rien n'est écrit ni envoyé.
    const reel = apporteurMonde("em-emprunt-reel");
    const nouvelleReel = adresseFictive("em-emprunt-reel-neuf");
    await ouvrir(reel.id);
    await page.getByText("Agir à sa place", { exact: true }).click();
    const agir = page.locator("#emprunt-agir");
    await agir.getByRole("checkbox").check();
    await agir.getByRole("button", { name: "Confirmer et agir à sa place" }).click();
    await expect(page.getByText(/Vous agissez comme/)).toBeVisible({ timeout: 60_000 });
    await demander(page, nouvelleReel, "emprunt");
    await expect(bloc(page).getByRole("status")).toHaveText(MESSAGE_EMPRUNT);
    const etatReel = etatEmail(reel.id);
    expect(etatReel.email).toBe(reel.email);
    expect(etatReel.demandes).toHaveLength(0);
    expect(await courriers(nouvelleReel)).toHaveLength(0);
    expect(await gabarits(reel.email)).toEqual([]);
    await capturer(page, "p18-12-emprunt-reel-refuse");

    // Dossier d'ESSAI (note interne posée par l'équipe) : tout est actif, comme pour l'apporteur.
    const essai = apporteurMonde("em-emprunt-essai", { essai: true });
    const nouvelleEssai = adresseFictive("em-emprunt-essai-neuf");
    await ouvrir(essai.id);
    await demander(page, nouvelleEssai, "envoye");
    await expect(bloc(page).getByRole("status")).toHaveText(MESSAGE_ENVOYE);
    const etatEssai = etatEmail(essai.id);
    expect(etatEssai.email, "l'adresse ne change qu'à la confirmation").toBe(essai.email);
    expect(etatEssai.demandes.map((x) => x.statut)).toEqual(["a_confirmer"]);
    await attendre(nouvelleEssai, "apporteur-email-a-confirmer");
    await attendre(essai.email, "apporteur-email-alerte-ancienne");
    await capturer(page, "p18-13-emprunt-essai-permis");
  });
});

test.describe("@apporteur parcours 18 — changement d'adresse e-mail (interrupteur éteint)", () => {
  test.skip(
    ALLUME,
    "APPORTEUR_CHANGEMENT_EMAIL_ENABLED=true : l'interrupteur est allumé pour toute la passe, le scénario « éteint » se joue sur une passe sans la variable",
  );
  test.beforeEach(() => {
    test.skip(
      !clePiiValide(),
      "PII_ENCRYPTION_KEY factice en Gate B : fiche d'historique impossible",
    );
  });

  test("18.10 interrupteur éteint : l'écran « Mon adresse e-mail » est absent et les liens sont morts", async ({
    page,
  }) => {
    const a = apporteurMonde("em-eteint");
    // Une demande existe en base (posée avant l'extinction, par exemple) : éteint, elle ne sert à rien.
    const d = demandeFictive(a.id, adresseFictive("em-eteint-neuf"));
    const depart = etatEmail(a.id);
    expect(await ouvrirEspace(page, a.lien)).toBe(200);
    await expect(page.getByRole("heading", { name: /Bonjour/ })).toBeVisible();
    await expect(page.locator("section#email")).toHaveCount(0);
    await expect(page.getByText("Mon adresse e-mail")).toHaveCount(0);
    await expect(page.getByLabel("Ma nouvelle adresse e-mail")).toHaveCount(0);
    await verifierLienMort(page, d.lienConfirmer);
    await verifierLienMort(page, d.lienOpposer);
    expect(etatEmail(a.id)).toEqual(depart);
    await capturer(page, "p18-14-interrupteur-eteint");
  });
});
