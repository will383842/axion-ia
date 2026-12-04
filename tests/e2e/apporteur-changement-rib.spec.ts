// CHANGEMENT DE RIB D'UN APPORTEUR (APRÈS LA SIGNATURE), COMME UN VRAI UTILISATEUR DANS UN NAVIGATEUR.
// DONNÉES ENTIÈREMENT FICTIVES — aucun appel vers la production ni un service réel.
//
//   1-7. reprise, à l'identique, des étapes du parcours complet (`apporteur-parcours-complet.spec.ts`) :
//        recrutement, dossier en ligne, signature, pièces conformes, contresignature ;
//   8.   espace apporteur : demande de changement de compte (SECOND IBAN d'exemple + RIB PNG fictif) ;
//   9.   l'e-mail de confirmation reste dans la file Redis locale (jamais envoyé) ; la confirmation est
//        fabriquée en base avec un délai d'opposition déjà écoulé (déclencheur d'horloge désactivé le
//        temps de la mise à jour, comme le documente `tests/sql/apporteur-changement-iban-comportement.sql`) ;
//  10.   console : la demande apparaît, puis validation (trois cases + IBAN recopié, super administrateur) ;
//  11.   espace et console : seuls les quatre derniers caractères du nouveau compte s'affichent, l'ancien
//        n'apparaît plus comme compte actif ;
//  12.   une seconde demande, refusée par la console, laisse le compte inchangé.
//
// Services simulés (voir `apporteur-parcours-complet/outillage/`) : stockage R2, registre SIRENE et
// antivirus répondent depuis 127.0.0.1 (hôtes renvoyés par /etc/hosts du bac à sable) ; l'e-mail reste
// dans la file Redis locale (aucun worker). Pré-requis : serveur sur une base SEMÉE, `E2E_BASE_URL` posé,
// `APPORTEUR_CHANGEMENT_IBAN_ENABLED=true` et `IBAN_EMPREINTE_SECRET` posés.
// Captures : `apporteur-changement-rib/NN-etape.png`.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test, type Locator, type Page } from "@playwright/test";
import Redis from "ioredis";
import sharp from "sharp";
import { PrismaClient } from "../../prisma/generated/client/index.js";
import { ADMIN_PREFIX, loginAsAdmin } from "./fixtures/admin-auth";

const DOSSIER_CAPTURES = join(
  fileURLToPath(new URL(".", import.meta.url)),
  "apporteur-changement-rib",
);
mkdirSync(DOSSIER_CAPTURES, { recursive: true });

const PRENOM = "Camille";
const NOM = "Exemplaire";
const EMAIL = `camille.exemplaire.${Date.now()}@exemple.invalid`;
const TELEPHONE = "0612345678";
/** IBAN d'exemple public, clé de contrôle valide : le compte initial (repris du parcours complet). */
const IBAN_INITIAL = "FR76 3000 6000 0112 3456 7890 189";
/** SECOND IBAN d'exemple public, clé de contrôle valide : le nouveau compte, demandé puis validé. */
const IBAN_NOUVEAU = "FR14 2004 1010 0505 0001 3M02 606";
/** La demande refusée tente un retour au compte initial : elle ne doit jamais être appliquée. */
const IBAN_REFUSE = "FR76 3000 6000 0112 3456 7890 189";
const SIREN = "123456782";
const FIN_INITIAL = "0189";
const FIN_NOUVEAU = "2606";
const sansEspaces = (i: string): string => i.replace(/\s/g, "");
/** La seule forme d'un compte à l'écran de l'espace : « compte qui se termine par 2606 ». */
const compteQuiSeTerminePar = (fin: string): RegExp =>
  new RegExp(`compte qui se termine par ${fin}`);
/** La seule forme d'un compte dans la liste de la console : « compte se terminant par 2606 ». */
const compteSeTerminantPar = (fin: string): RegExp => new RegExp(`compte se terminant par ${fin}`);
/**
 * La section « compte bancaire » de l'espace, ancrée sur son titre RÉEL : le `<section>` porte
 * `aria-labelledby` vers son `<h2>`, dont le texte dépend de l'état (demande en cours, refusée,
 * sans téléphone…). On ne peut donc pas chercher « Mon compte bancaire » dans tous les cas.
 */
const sectionCompte = (page: Page, titre: string): Locator =>
  page.getByRole("region", { name: titre, exact: true });

let n = 0;
async function capture(page: Page, etape: string): Promise<void> {
  n += 1;
  await page.screenshot({
    path: join(DOSSIER_CAPTURES, `${String(n).padStart(2, "0")}-${etape}.png`),
    fullPage: true,
  });
}

async function refuserCookies(page: Page): Promise<void> {
  const bouton = page.getByRole("button", {
    name: /refuser|continuer sans accepter|tout refuser/i,
  });
  if (
    await bouton
      .first()
      .isVisible({ timeout: 1500 })
      .catch(() => false)
  ) {
    await bouton
      .first()
      .click()
      .catch(() => undefined);
  }
}

/** SIRET (clé de Luhn valide) d'un SIREN d'exemple : l'établissement siège fictif. */
function siretDe(siren: string): string {
  const luhn = (x: string): boolean =>
    [...x].reverse().reduce((a, c, i) => {
      let d = Number(c);
      if (i % 2 === 1) {
        d *= 2;
        if (d > 9) d -= 9;
      }
      return a + d;
    }, 0) %
      10 ===
    0;
  for (let i = 1; i < 100000; i++) {
    const c = `${siren}${String(i).padStart(5, "0")}`;
    if (luhn(c)) return c;
  }
  throw new Error("aucun SIRET de test");
}

/** Image fictive neutre (aplat gris, 600×400) : sert de RIB de test. */
async function imageFictive(): Promise<Buffer> {
  return sharp({
    create: { width: 600, height: 400, channels: 3, background: { r: 200, g: 200, b: 200 } },
  })
    .png()
    .toBuffer();
}

/** Le lien personnel de l'espace : `/apporteur/dossier/<uuid>/<jeton>`. */
const MOTIF_ESPACE = /\/apporteur\/dossier\/[0-9a-f-]{36}\/[A-Za-z0-9_-]{43}/;
/** Le lien « Je confirme » de l'e-mail : `/apporteur/dossier/compte/<uuid>/<échéance>.<signature>`. */
const MOTIF_CONFIRMATION =
  /\/apporteur\/dossier\/compte\/[0-9a-f-]{36}\/\d{1,15}\.[A-Za-z0-9_-]{43}/;

/**
 * « E-mail simulé » : un lien lu dans la file Redis locale (rien n'est envoyé), sans jamais renvoyer
 * le lien déjà connu (`sauf`, quand il y en a un : la file garde tous les e-mails, anciens compris).
 */
async function lienDansLaFile(motif: RegExp, sauf?: string): Promise<string> {
  const redis = new Redis(process.env["REDIS_URL"] ?? "redis://127.0.0.1:6379");
  try {
    for (let essai = 0; essai < 20; essai++) {
      const cles = await redis.keys("bull:*");
      for (const cle of cles) {
        if ((await redis.type(cle)) !== "hash") continue;
        const data = (await redis.hget(cle, "data")) ?? "";
        if (!data.includes(EMAIL)) continue;
        const trouve = data.replace(/\\\//g, "/").match(motif)?.[0];
        if (trouve && trouve !== sauf) return trouve;
      }
      await new Promise((r) => setTimeout(r, 500));
    }
    throw new Error("aucun lien trouvé dans la file d'e-mails simulée");
  } finally {
    redis.disconnect();
  }
}

let prisma: PrismaClient | null = null;
function client(): PrismaClient {
  prisma ??= new PrismaClient();
  return prisma;
}

/** L'identifiant de la demande ouverte (à confirmer) la plus récente de l'apporteur. */
async function demandeOuverte(apporteurId: string): Promise<string> {
  const d = await client().apporteurChangementIban.findFirst({
    where: { apporteurId, statut: "a_confirmer" },
    orderBy: { demandeeAt: "desc" },
    select: { id: true },
  });
  if (!d) throw new Error("aucune demande ouverte en base");
  return d.id;
}

/**
 * Passe la demande à « confirmée » en base. Pour la validation, `ancienne` recule la confirmation de
 * 73 heures : le déclencheur d'horloge pose normalement `confirmee_at` à l'instant, et la garde refuse
 * de réécrire une date déjà posée — on le désactive donc le temps de la mise à jour, puis on le remet.
 */
async function confirmerEnBase(demandeId: string, ancienne: boolean): Promise<void> {
  const p = client();
  if (!ancienne) {
    // Le déclencheur d'horloge pose `confirmee_at` à l'instant de la transition.
    await p.apporteurChangementIban.update({
      where: { id: demandeId },
      data: { statut: "confirmee" },
    });
    return;
  }
  await p.$executeRawUnsafe(
    "ALTER TABLE apporteur_changements_iban DISABLE TRIGGER apporteur_changements_iban_horloge",
  );
  try {
    const lignes = await p.$executeRawUnsafe(
      `UPDATE apporteur_changements_iban
       SET statut = 'confirmee',
           confirmee_at = now() - interval '73 hours',
           avis_envoye_at = now() - interval '73 hours'
       WHERE id = $1::uuid`,
      demandeId,
    );
    if (lignes !== 1) throw new Error(`confirmation fabriquée : ${lignes} ligne(s) modifiée(s)`);
  } finally {
    await p.$executeRawUnsafe(
      "ALTER TABLE apporteur_changements_iban ENABLE TRIGGER apporteur_changements_iban_horloge",
    );
  }
}

test.describe("@apporteur changement de RIB", () => {
  test.describe.configure({ timeout: 900_000 });
  test.skip(
    !process.env["APPORTEUR_BAC_A_SABLE"],
    "parcours local seulement (faux R2/SIRENE/ClamAV) : poser APPORTEUR_BAC_A_SABLE=1",
  );
  test.use({ viewport: { width: 1280, height: 900 } });

  test("demande → confirmation → validation → refus d'une seconde demande", async ({ page }) => {
    let lien = "";
    let idApporteur = "";

    await test.step("1. page de recrutement : réservation d'un rendez-vous en visio", async () => {
      // Plus de formulaire court : la page propose un échange en visio ; la console crée l'apporteur
      // à la main à l'étape suivante (voir `apporteur-parcours-complet.spec.ts`).
      await page.goto("/fr/apporteur-affaires", { waitUntil: "domcontentloaded" });
      await refuserCookies(page);
      await expect(page.getByText(/Réserver un rendez-vous en visio/).first()).toBeVisible();
      await capture(page, "recrutement-page");
    });

    await test.step("2. console : nouvel apporteur créé à la main, envoi du lien", async () => {
      await loginAsAdmin(page);
      await page.goto(`/fr/${ADMIN_PREFIX}/apporteurs`, { waitUntil: "domcontentloaded" });
      await capture(page, "console-liste-apporteurs");
      await page.getByRole("button", { name: "Nouvel apporteur" }).click();
      await page.getByLabel("Prénom", { exact: true }).fill(PRENOM);
      await page.getByLabel("Nom", { exact: true }).fill(NOM);
      await page.getByLabel("E-mail", { exact: true }).fill(EMAIL);
      await capture(page, "console-nouvel-apporteur");
      await page.getByRole("button", { name: /Ouvrir son dossier/ }).click();
      await expect(page.getByRole("status").filter({ hasText: "Dossier ouvert" })).toBeVisible();
      await capture(page, "console-apercu-email-lien");
      await page
        .getByRole("button", { name: /Envoyer le (lien|contrat et les documents)/ })
        .click();
      await page.waitForURL(/\/apporteurs\/[0-9a-f-]{36}$/, { timeout: 60_000 });
      await capture(page, "console-fiche-apres-envoi");
      idApporteur = page.url().match(/apporteurs\/([0-9a-f-]{36})/)![1]!;
      lien = await lienDansLaFile(MOTIF_ESPACE);
    });

    await test.step("3. dossier en ligne : coordonnées", async () => {
      await page.context().clearCookies();
      await page.goto(lien, { waitUntil: "domcontentloaded" });
      await refuserCookies(page);
      await expect(page.getByRole("heading", { name: "Vous" })).toBeVisible();
      await page.getByLabel("Téléphone").fill(TELEPHONE);
      await capture(page, "dossier-1-vous");
      await page.getByRole("button", { name: "Continuer" }).click();
    });

    await test.step("4. dossier en ligne : activité (SIRET, statut, TVA, IBAN)", async () => {
      await expect(page.getByRole("heading", { name: "Votre activité" })).toBeVisible();
      await page.getByLabel("Numéro SIRET").fill(siretDe(SIREN));
      await page.getByRole("button", { name: "Rechercher" }).click();
      await expect(page.getByText("✓", { exact: false }).first()).toBeVisible();
      await page.getByLabel("Votre statut").selectOption("micro_entrepreneur");
      await page.getByLabel("Non (franchise)").check();
      await page.getByLabel(/^IBAN/).fill(IBAN_INITIAL);
      await capture(page, "dossier-2-activite");
      await page.getByRole("button", { name: "Continuer" }).click();
    });

    await test.step("5. dossier en ligne : pièce d'identité (PNG fictif) et RIB", async () => {
      await expect(page.getByRole("heading", { name: "Vos pièces" })).toBeVisible();
      const png = await imageFictive();
      await page
        .getByLabel(/Pièce d'identité : (prendre une photo ou )?choisir un fichier/i)
        .setInputFiles({
          name: "identite-fictive.png",
          mimeType: "image/png",
          buffer: png,
        });
      await expect(page.getByText(/identite-fictive\.png/).first()).toBeVisible();
      await page.getByLabel(/RIB : (prendre une photo ou )?choisir un fichier/i).setInputFiles({
        name: "rib-fictif.png",
        mimeType: "image/png",
        buffer: png,
      });
      await expect(page.getByText(/rib-fictif\.png/).first()).toBeVisible();
      await capture(page, "dossier-3-pieces");
      await page.getByRole("button", { name: "Continuer" }).click();
    });

    await test.step("6. dossier en ligne : contrat lu, deux cases, signature", async () => {
      await expect(page.getByRole("heading", { name: "Votre contrat" })).toBeVisible();
      await capture(page, "dossier-4-contrat");
      const cases = page.locator('input[type="checkbox"]');
      for (let i = 0; i < (await cases.count()); i++) await cases.nth(i).check();
      await capture(page, "dossier-4-cases-cochees");
      await page.getByRole("button", { name: "Signer mon contrat" }).click();
      await expect(page.getByRole("heading", { name: /c'est signé|Dossier reçu/ })).toBeVisible({
        timeout: 120_000,
      });
      await capture(page, "dossier-5-signe-en-attente");
    });

    await test.step("7. console : pièces conformes, contresignature", async () => {
      // Les cookies ont été vidés pour jouer l'apporteur (pas de session admin) : on se reconnecte.
      await loginAsAdmin(page, { sansCachePartage: true });
      await page.goto(`/fr/${ADMIN_PREFIX}/apporteurs/${idApporteur}`, {
        waitUntil: "domcontentloaded",
      });
      await capture(page, "console-fiche-a-verifier");
      const conformes = page.getByRole("button", { name: /^Marquer conforme/ });
      // `count()` ne patiente pas : on attend d'abord la liste des pièces (pièce d'identité + RIB).
      await expect(conformes).toHaveCount(2, { timeout: 60_000 });
      const nbPieces = await conformes.count();
      for (let i = 0; i < nbPieces; i++) {
        await conformes.nth(i).click();
        await expect(page.getByText("Pièce conforme.")).toHaveCount(i + 1, { timeout: 60_000 });
      }
      await capture(page, "console-pieces-conformes");
      await page.getByRole("button", { name: "Oui, contresigner" }).click();
      await expect(
        page.getByRole("button", { name: "Contresigner et envoyer le contrat" }),
      ).toBeVisible();
      await capture(page, "console-apercu-contresignature");
      await page.getByRole("button", { name: "Contresigner et envoyer le contrat" }).click();
      await expect(page.getByText("Contrat contresigné et envoyé.")).toBeVisible({
        timeout: 120_000,
      });
      await capture(page, "console-contresigne");
    });

    await test.step("8. espace apporteur : demande de changement de compte (nouvel IBAN + RIB)", async () => {
      await page.context().clearCookies();
      await page.goto(lien, { waitUntil: "domcontentloaded" });
      await refuserCookies(page);
      await expect(page.getByRole("heading", { name: /Bonjour/ })).toBeVisible();
      const compte = sectionCompte(page, "Mon compte bancaire");
      await expect(compte.getByText(compteQuiSeTerminePar(FIN_INITIAL))).toBeVisible();
      await capture(page, "espace-compte-initial");
      // Un clic avant l'hydratation de la page est perdu : on recommence jusqu'à voir le formulaire.
      await expect(async () => {
        if (!(await page.getByLabel("Votre nouvel IBAN").isVisible())) {
          await page.getByRole("button", { name: "Changer de compte" }).click({ timeout: 5_000 });
        }
        await expect(page.getByLabel("Votre nouvel IBAN")).toBeVisible({ timeout: 3_000 });
      }).toPass({ timeout: 45_000 });
      await page.getByLabel("Votre nouvel IBAN").fill(IBAN_NOUVEAU);
      await page.getByLabel(/Le RIB de ce compte/).setInputFiles({
        name: "rib-fictif.png",
        mimeType: "image/png",
        buffer: await imageFictive(),
      });
      await capture(page, "espace-formulaire-nouveau-rib");
      await page.getByRole("button", { name: "Envoyer ma demande" }).click();
      await expect(page.getByRole("heading", { name: "Regardez vos e-mails" })).toBeVisible({
        timeout: 60_000,
      });
      await capture(page, "espace-demande-envoyee");
    });

    await test.step("9. l'e-mail de confirmation reste dans la file locale ; confirmation en base", async () => {
      // L'e-mail de confirmation est en file (jamais envoyé) : on en lit le lien, sans l'ouvrir.
      await lienDansLaFile(MOTIF_CONFIRMATION);
      await confirmerEnBase(await demandeOuverte(idApporteur), true);
    });

    await test.step("10. console : la demande apparaît, puis validation", async () => {
      await loginAsAdmin(page, { sansCachePartage: true });
      await page.goto(`/fr/${ADMIN_PREFIX}/apporteurs/changements-de-compte`, {
        waitUntil: "domcontentloaded",
      });
      await expect(page.getByText(compteSeTerminantPar(FIN_NOUVEAU)).first()).toBeVisible();
      await capture(page, "console-liste-demandes");
      const demandeId = await client().apporteurChangementIban.findFirstOrThrow({
        where: { apporteurId: idApporteur, statut: "confirmee" },
        orderBy: { demandeeAt: "desc" },
        select: { id: true },
      });
      await page.goto(`/fr/${ADMIN_PREFIX}/apporteurs/changements-de-compte/${demandeId.id}`, {
        waitUntil: "domcontentloaded",
      });
      await expect(
        page.getByRole("heading", { name: "Changement de compte bancaire" }),
      ).toBeVisible();
      await expect(
        page.getByText(new RegExp(`Compte actuel : se termine par ${FIN_INITIAL}`)).first(),
      ).toBeVisible();
      await capture(page, "console-ecran-decision");
      await page.getByRole("checkbox", { name: /Le compte est au nom de l'apporteur/ }).check();
      await page.getByRole("checkbox", { name: /L'IBAN du RIB est lisible/ }).check();
      await page.getByRole("checkbox", { name: /J'ai rappelé l'apporteur/ }).check();
      await page.getByLabel(/IBAN lu sur le RIB/).fill(IBAN_NOUVEAU);
      await capture(page, "console-validation-remplie");
      await page.getByRole("button", { name: "Valider le changement" }).click();
      await expect(page.getByText("Décision enregistrée.")).toBeVisible({ timeout: 120_000 });
      await capture(page, "console-validation-enregistree");
    });

    await test.step("11. espace et console : seuls les quatre derniers caractères du nouveau compte", async () => {
      // Le lien personnel est renouvelé par la validation : on relit le nouveau dans la file.
      const nouveauLien = await lienDansLaFile(MOTIF_ESPACE, lien);
      await page.context().clearCookies();
      await page.goto(nouveauLien, { waitUntil: "domcontentloaded" });
      await refuserCookies(page);
      const compte = sectionCompte(page, "Mon compte bancaire");
      await expect(compte.getByText(compteQuiSeTerminePar(FIN_NOUVEAU))).toBeVisible();
      const corpsEspace = await page.locator("body").innerText();
      expect(corpsEspace).not.toContain(sansEspaces(IBAN_NOUVEAU));
      expect(corpsEspace).not.toContain(FIN_INITIAL);
      await capture(page, "espace-compte-nouveau");

      await loginAsAdmin(page, { sansCachePartage: true });
      await page.goto(`/fr/${ADMIN_PREFIX}/apporteurs/${idApporteur}`, {
        waitUntil: "domcontentloaded",
      });
      const main = page.locator("main");
      await expect(main).toContainText(FIN_NOUVEAU);
      const texteConsole = await main.innerText();
      expect(texteConsole).not.toContain(sansEspaces(IBAN_NOUVEAU));
      expect(texteConsole).not.toContain(FIN_INITIAL);
      await capture(page, "console-fiche-nouveau-compte");

      // Le lien renouvelé sert à la suite (seconde demande).
      lien = nouveauLien;
    });

    await test.step("12. seconde demande, refusée par la console : le compte reste inchangé", async () => {
      await page.context().clearCookies();
      await page.goto(lien, { waitUntil: "domcontentloaded" });
      await refuserCookies(page);
      // Un clic avant l'hydratation de la page est perdu : on recommence jusqu'à voir le formulaire.
      await expect(async () => {
        if (!(await page.getByLabel("Votre nouvel IBAN").isVisible())) {
          await page.getByRole("button", { name: "Changer de compte" }).click({ timeout: 5_000 });
        }
        await expect(page.getByLabel("Votre nouvel IBAN")).toBeVisible({ timeout: 3_000 });
      }).toPass({ timeout: 45_000 });
      await page.getByLabel("Votre nouvel IBAN").fill(IBAN_REFUSE);
      await page.getByLabel(/Le RIB de ce compte/).setInputFiles({
        name: "rib-fictif-2.png",
        mimeType: "image/png",
        buffer: await imageFictive(),
      });
      await page.getByRole("button", { name: "Envoyer ma demande" }).click();
      await expect(page.getByRole("heading", { name: "Regardez vos e-mails" })).toBeVisible({
        timeout: 60_000,
      });
      await capture(page, "espace-seconde-demande");
      // Refus possible dès la confirmation : pas de délai d'opposition requis.
      await confirmerEnBase(await demandeOuverte(idApporteur), false);

      await loginAsAdmin(page, { sansCachePartage: true });
      const demandeId = await client().apporteurChangementIban.findFirstOrThrow({
        where: { apporteurId: idApporteur, statut: "confirmee" },
        orderBy: { demandeeAt: "desc" },
        select: { id: true },
      });
      await page.goto(`/fr/${ADMIN_PREFIX}/apporteurs/changements-de-compte/${demandeId.id}`, {
        waitUntil: "domcontentloaded",
      });
      await page.getByLabel(/Motif/).fill("RIB illisible");
      await capture(page, "console-refus-rempli");
      await page.getByRole("button", { name: "Refuser la demande" }).click();
      await expect(page.getByText("Décision enregistrée.")).toBeVisible({ timeout: 120_000 });
      await capture(page, "console-refus-enregistre");

      // Espace : la demande est refusée, le compte actif est TOUJOURS le nouveau compte.
      await page.context().clearCookies();
      await page.goto(lien, { waitUntil: "domcontentloaded" });
      await refuserCookies(page);
      // Le titre de la section devient « Votre demande n'a pas été acceptée » : on ancre la
      // section sur ce titre réel avant de vérifier le compte affiché à l'intérieur.
      const compte = sectionCompte(page, "Votre demande n'a pas été acceptée");
      await expect(compte).toBeVisible();
      await expect(compte.getByText(compteQuiSeTerminePar(FIN_NOUVEAU))).toBeVisible();
      await expect(compte.getByText(/Raison/)).toBeVisible();
      await capture(page, "espace-compte-inchange-apres-refus");

      // Console : la fiche porte toujours le nouveau compte, pas le compte refusé.
      await loginAsAdmin(page, { sansCachePartage: true });
      await page.goto(`/fr/${ADMIN_PREFIX}/apporteurs/${idApporteur}`, {
        waitUntil: "domcontentloaded",
      });
      const main = page.locator("main");
      await expect(main).toContainText(FIN_NOUVEAU);
      expect(await main.innerText()).not.toContain(FIN_INITIAL);
      await capture(page, "console-fiche-inchangee-apres-refus");
    });

    expect(lien).not.toBe("");
  });
});
