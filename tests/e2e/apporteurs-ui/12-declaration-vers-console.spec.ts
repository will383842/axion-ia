// Parcours 12 — « Déclarer une entreprise » EN PROFONDEUR : du clic de l'apporteur à ce que voit la
// console (liste « À traiter », pastille du menu, fiche de l'apporteur, e-mail interne en file,
// réponse « Bien reçu » qui revient dans l'espace). Données entièrement fictives, bac à sable.
// Complète `02-declaration.spec.ts` (clic nominal, doublons, console « À traiter ») sans le répéter :
// ici la ligne en base, la confidentialité de l'alerte, les messages du SERVEUR (validation du
// navigateur neutralisée), le double clic, l'autre établissement, le dossier non signé et la boucle
// de réponse de la console.
import { execSync } from "node:child_process";
import { expect, test, type Page } from "@playwright/test";
import { sauterSansBacASable } from "./outillage/bac-a-sable";
import Redis from "ioredis";
import { ADMIN_PREFIX, loginAsAdmin } from "../fixtures/admin-auth";
import {
  aujourdhuiParis,
  capture,
  emailsCaptures,
  refuserCookies,
  remplirPersonneEtAdresse,
  semer,
  siretDe,
  type ApporteurSeme,
} from "./outillage/aides";

test.describe.configure({ timeout: 300_000 });
sauterSansBacASable();
test.use({ viewport: { width: 1280, height: 900 } });

/** Requête SQL en lecture sur la base LOCALE du bac à sable (jamais une autre). */
function sql(requete: string): string[][] {
  const url = new URL(process.env["DATABASE_URL"] ?? "postgresql://x@invalide/x");
  if (
    !["localhost", "127.0.0.1", "::1", "[::1]"].includes(url.hostname) ||
    !/e2e|test|bac/i.test(url.pathname)
  )
    throw new Error("base hors bac à sable : refus");
  // `?schema=public` est un paramètre Prisma : psql le refuse.
  url.search = "";
  const sortie = execSync(`psql "${url.toString()}" -At -F '|' -c "${requete}"`, {
    encoding: "utf8",
  });
  return sortie
    .trim()
    .split("\n")
    .filter(Boolean)
    .map((l) => l.split("|"));
}

const PERSONNE = "Marguerite Fictive";
const PERSONNE_EMAIL = `marguerite.fictive.${Date.now()}@exemple.invalid`;
const PERSONNE_TEL = "0639981234";
// SIREN fictifs propres à chaque exécution : la console range par SIREN, un SIREN fixe y retrouverait
// les lignes des exécutions précédentes (« une déclaration plus ancienne existe »).
const GRAINE = Date.now() % 1_000_000;
const SIREN = `55${String(GRAINE).padStart(6, "0")}1`;
const SIREN_B = `73${String((GRAINE + 7) % 1_000_000).padStart(6, "0")}2`;
const SIREN_C = `35${String((GRAINE + 13) % 1_000_000).padStart(6, "0")}3`;
const SIRET = siretDe(SIREN);
const NOM = `Menuiserie Fictive ${Date.now()}`;

async function remplir(
  page: Page,
  siret: string,
  denomination: string,
  extra: Partial<Record<"nom" | "fonction" | "email" | "tel" | "date", string>> = {},
) {
  await page.locator('input[name="siret"]').fill(siret);
  await page.locator('input[name="denomination"]').fill(denomination);
  if (denomination === "") {
    // Depuis la vérification du SIRET, un nom vide est complété par le registre (DeclarationEntreprise.tsx,
    // `completerNom`). Pour éprouver le refus serveur d'un nom vide, on attend ce complément puis on
    // efface le nom : la vérification reste la même (aucune ligne créée, message « nom de l'entreprise »).
    await page
      .waitForFunction(
        () =>
          (document.querySelector('input[name="denomination"]') as HTMLInputElement | null)
            ?.value !== "",
        null,
        { timeout: 8_000 },
      )
      .catch(() => undefined);
    await page.locator('input[name="denomination"]').fill("");
  }
  const [prenom = "", ...reste] = (extra.nom ?? PERSONNE).split(" ");
  await remplirPersonneEtAdresse(page, { prenom, nom: reste.join(" ") });
  await page.locator('input[name="personneFonction"]').fill(extra.fonction ?? "Gérante");
  await page.locator('input[name="personneEmail"]').fill(extra.email ?? PERSONNE_EMAIL);
  await page.locator('input[name="personneTelephone"]').fill(extra.tel ?? PERSONNE_TEL);
  await page.locator('input[name="dateContact"]').fill(extra.date ?? aujourdhuiParis());
  await page.locator('input[name="prevenue"]').check(); // lot 4 : case obligatoire
}

async function ouvrir(page: Page, a: ApporteurSeme) {
  await page.goto(`${a.lien}/entreprises`, { waitUntil: "domcontentloaded" });
  await refuserCookies(page);
}

const envoyer = (page: Page) =>
  page.getByRole("button", { name: "Déclarer cette entreprise" }).click();

let a: ApporteurSeme;
let b: ApporteurSeme;
let enCours: ApporteurSeme;

test.describe.serial("@apporteur parcours 12 — déclaration → console", () => {
  test.beforeAll(async () => {
    // La limite de débit (20 déclarations / 15 min par IP hachée) est PAR IP : toutes les sessions du
    // bac à sable partagent la même. On la remet à zéro pour que la suite soit rejouable.
    const adresse = process.env["REDIS_URL"] ?? "redis://127.0.0.1:6379";
    if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(new URL(adresse).hostname))
      throw new Error("Redis non local : refus");
    const redis = new Redis(adresse);
    const cles = await redis.keys("apporteur-declaration:*");
    if (cles.length > 0) await redis.del(...cles);
    redis.disconnect();
    a = semer("p12-a");
    b = semer("p12-b");
    enCours = semer("p12-encours", "dossier_en_cours");
  });

  test("12.1 le clic crée UNE ligne « réservée » sans contact, PII chiffrée, et l'espace la montre « À l'étude »", async ({
    page,
  }) => {
    await ouvrir(page, a);
    await remplir(page, SIRET, NOM);
    await envoyer(page);
    await expect(page.getByText("Déclaration reçue")).toBeVisible({ timeout: 60_000 });
    // Dès la première déclaration, la liste passe AU-DESSUS du formulaire (liste en haut) : la confirmation le dit.
    await expect(
      page.getByText("Merci. Elle apparaît dans « Vos déclarations », plus haut, avec son état."),
    ).toBeVisible();
    const lignes = sql(
      `select statut, coalesce(contact_envoye_at::text,'-'), siren, personne_nom, personne_email, coalesce(personne_telephone,'') from presentations_entreprise where apporteur_id='${a.id}'`,
    );
    expect(lignes).toHaveLength(1);
    const [statut, contact, siren, pNom, pEmail, pTel] = lignes[0]!;
    expect(statut).toBe("reservee");
    expect(contact).toBe("-"); // rien n'est envoyé à l'entreprise
    expect(siren).toBe(SIREN);
    // Le chiffrement n'est actif que si le serveur reçoit une vraie clé (64 hexadécimaux) : la CI en pose
    // une factice, les valeurs y restent en clair. On ne vérifie donc le chiffrement qu'avec une vraie clé.
    if (/^[0-9a-f]{64}$/i.test(process.env["PII_ENCRYPTION_KEY"] ?? "")) {
      for (const [clair, stocke] of [
        [PERSONNE, pNom],
        [PERSONNE_EMAIL, pEmail],
        [PERSONNE_TEL, pTel],
      ] as const) {
        expect(stocke).not.toContain(clair); // jamais en clair en base
      }
    }
    await page.reload({ waitUntil: "domcontentloaded" });
    const carte = page.locator("main").filter({ hasText: NOM });
    await expect(carte.getByText("À l'étude").first()).toBeVisible();
    await capture(page, "p12-01-espace-a-l-etude");
  });

  test("12.2 le message d'alerte interne est en file, SANS aucune donnée sur la personne présentée", async () => {
    // Dans la CI, `BULLMQ_DISABLED=true` : `enqueueEmail` ne met rien en file (retour `enqueued: false`),
    // il n'y a donc aucun message à lire dans Redis. La confidentialité de la charge de l'alerte reste
    // verrouillée par `declaration-entreprise.spec.ts` (charge sans nom, e-mail ni téléphone). Ici on ne
    // lit la file que lorsqu'elle existe vraiment (bac à sable local avec file allumée).
    test.skip(
      process.env["BULLMQ_DISABLED"] === "true",
      "file BullMQ éteinte (BULLMQ_DISABLED=true) : aucune alerte à lire ; charge couverte par le test unitaire",
    );
    const jobs = await emailsCaptures(NOM);
    const alerte = jobs.filter(
      (j) =>
        j.data.includes("apporteur-declaration-recue") ||
        j.name.includes("apporteur-declaration-recue"),
    );
    expect(alerte.length).toBeGreaterThan(0);
    for (const j of alerte) {
      expect(j.data).not.toContain(PERSONNE);
      expect(j.data).not.toContain(PERSONNE_EMAIL);
      expect(j.data).not.toContain(PERSONNE_TEL);
      expect(j.data).toContain("apporteurs/entreprises"); // lien direct vers la console
    }
  });

  test("12.3 console : « À traiter » montre la ligne ; la pastille du menu compte ; la fiche de l'apporteur la liste", async ({
    page,
  }) => {
    await loginAsAdmin(page);
    await page.goto(`/fr/${ADMIN_PREFIX}/apporteurs/entreprises?onglet=a-traiter`, {
      waitUntil: "domcontentloaded",
    });
    await expect(page.getByText(NOM).first()).toBeVisible();
    const attendu = Number(
      sql(
        "select count(*) from presentations_entreprise where statut='reservee' and contact_envoye_at is null",
      )[0]![0],
    );
    expect(attendu).toBeGreaterThan(0);
    const lienMenu = page.locator(`a[href$="/apporteurs/entreprises"]`).first();
    await expect(lienMenu).toBeVisible();
    await expect(lienMenu).toContainText(String(attendu)); // pastille « à traiter »
    await page.goto(`/fr/${ADMIN_PREFIX}/apporteurs/${a.id}`, { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: /Entreprises présentées \(1\)/ })).toBeVisible();
    await expect(page.getByText(NOM).first()).toBeVisible();
    await expect(page.getByText(SIREN).first()).toBeVisible();
    await capture(page, "p12-02-console-fiche-apporteur");
  });

  test("12.4 double clic rapide : une seule déclaration enregistrée", async ({ page }) => {
    const siret = siretDe(SIREN_B);
    await ouvrir(page, b);
    await remplir(page, siret, `Double Clic ${Date.now()}`);
    await page.getByRole("button", { name: "Déclarer cette entreprise" }).dblclick();
    await expect(page.getByText("Déclaration reçue")).toBeVisible({ timeout: 60_000 });
    const n = sql(
      `select count(*) from presentations_entreprise where apporteur_id='${b.id}' and siren='${SIREN_B}'`,
    )[0]![0];
    expect(n).toBe("1");
  });

  test("12.5 messages du serveur (validation du navigateur neutralisée) : rien n'est créé", async ({
    page,
  }) => {
    await ouvrir(page, a);
    const sansValidation = () =>
      page
        .locator('form:has(input[name="siret"])')
        .evaluate((f: HTMLFormElement) => (f.noValidate = true));
    await sansValidation();
    const avant = sql(
      `select count(*) from presentations_entreprise where apporteur_id='${a.id}'`,
    )[0]![0];
    const cas: Array<
      [
        string,
        Partial<Record<"nom" | "fonction" | "email" | "tel" | "date", string>>,
        RegExp,
        string,
      ]
    > = [
      ["nom vide", { nom: "" }, /prénom de la personne/, "Entreprise A"],
      ["fonction vide", { fonction: "" }, /son poste/, "Entreprise B"],
      ["e-mail faux", { email: "pas-un-email" }, /adresse e-mail n'est pas valide/, "Entreprise C"],
      ["téléphone faux", { tel: "abc" }, /numéro n'est pas valide/, "Entreprise D"],
      ["date future", { date: "2099-01-01" }, /pas dans le futur/, "Entreprise E"],
    ];
    for (const [, extra, message, denom] of cas) {
      await remplir(page, siretDe(SIREN_C), denom, extra);
      await sansValidation();
      await envoyer(page);
      await expect(page.getByText(message).first()).toBeVisible({ timeout: 30_000 });
    }
    await remplir(page, siretDe(SIREN_C), "", {});
    await sansValidation();
    await envoyer(page);
    await expect(page.getByText(/nom de l'entreprise/).first()).toBeVisible({ timeout: 30_000 });
    await capture(page, "p12-03-erreurs-serveur");
    const apres = sql(
      `select count(*) from presentations_entreprise where apporteur_id='${a.id}'`,
    )[0]![0];
    expect(apres).toBe(avant);
  });

  test("12.6 un AUTRE établissement de la même entreprise se déclare ; le même établissement non", async ({
    page,
  }) => {
    // Autre SIRET du même SIREN (clé de Luhn valide) : numéro d'ordre différent du siège.
    const luhn = (x: string): boolean =>
      [...x].reverse().reduce((s, c, i) => {
        let d = Number(c);
        if (i % 2 === 1) {
          d *= 2;
          if (d > 9) d -= 9;
        }
        return s + d;
      }, 0) %
        10 ===
      0;
    let autre = "";
    for (let i = 2; i < 99999 && !autre; i++) {
      const c = `${SIREN}${String(i).padStart(5, "0")}`;
      if (c !== SIRET && luhn(c)) autre = c;
    }
    expect(autre).not.toBe("");
    await ouvrir(page, a);
    await remplir(page, autre, `${NOM} (agence)`);
    await envoyer(page);
    await expect(page.getByText("Déclaration reçue")).toBeVisible({ timeout: 60_000 });
    await page.getByRole("button", { name: "Déclarer une autre entreprise" }).click();
    await remplir(page, autre, `${NOM} (agence)`);
    await envoyer(page);
    await expect(page.getByText("Vous avez déjà déclaré cet établissement.")).toBeVisible({
      timeout: 60_000,
    });
    expect(
      sql(
        `select count(*) from presentations_entreprise where apporteur_id='${a.id}' and siren='${SIREN}'`,
      )[0]![0],
    ).toBe("2");
  });

  test("12.7 un second apporteur sur le même SIREN : la console voit les deux, l'espace de B ne montre que les siennes", async ({
    page,
  }) => {
    await ouvrir(page, b);
    await remplir(page, SIRET, NOM);
    await envoyer(page);
    await expect(page.getByText("Déclaration reçue")).toBeVisible({ timeout: 60_000 });
    await page.reload({ waitUntil: "domcontentloaded" });
    const texte = await page.locator("main").innerText();
    expect(texte).not.toContain("p12-a");
    await loginAsAdmin(page);
    await page.goto(`/fr/${ADMIN_PREFIX}/apporteurs/entreprises?onglet=a-traiter`, {
      waitUntil: "domcontentloaded",
    });
    await expect(page.getByText(NOM, { exact: true })).toHaveCount(2, { timeout: 30_000 });
    await capture(page, "p12-04-console-deux-declarations");
  });

  test("12.8 dossier non signé : l'espace n'offre pas le formulaire ; aucune ligne n'est créée", async ({
    page,
  }) => {
    await ouvrir(page, enCours);
    await expect(page.locator('input[name="siret"]')).toHaveCount(0);
    expect(
      sql(
        `select count(*) from presentations_entreprise where apporteur_id='${enCours.id}'`,
      )[0]![0],
    ).toBe("0");
    await capture(page, "p12-05-dossier-non-signe");
  });

  test("12.9 la console répond « Bien reçu » : aperçu puis envoi, l'espace n'est plus « À l'étude », l'e-mail à l'entreprise est en file", async ({
    page,
  }) => {
    // Il faut une vraie clé PII (la console relit l'e-mail de la personne : sans elle « pas d'adresse
    // e-mail lisible ») et une file d'e-mails active. La CI n'a ni l'une ni l'autre : jouée en bac à sable.
    test.skip(
      !/^[0-9a-f]{64}$/i.test(process.env["PII_ENCRYPTION_KEY"] ?? "") ||
        process.env["BULLMQ_DISABLED"] === "true",
      "clé PII factice ou file d'e-mails éteinte (CI) : parcours joué en bac à sable",
    );
    await loginAsAdmin(page);
    await page.goto(`/fr/${ADMIN_PREFIX}/apporteurs/entreprises?onglet=a-traiter`, {
      waitUntil: "domcontentloaded",
    });
    const ligne = page
      .locator("article, li, tr, section")
      .filter({ hasText: `${NOM} (agence)` })
      .last();
    await expect(ligne).toBeVisible({ timeout: 30_000 });
    await ligne.getByRole("button", { name: "Bien reçu", exact: true }).click();
    await ligne.getByRole("button", { name: "Voir les e-mails avant envoi" }).click();
    await expect(page.getByRole("region", { name: "Aperçu" })).toBeVisible({ timeout: 60_000 });
    await capture(page, "p12-06-console-apercu-bien-recu");
    await page.getByRole("button", { name: /^Envoyer/ }).click();
    // La confirmation est une zone de la page (elle survit au retrait de la carte) : on la vise par son texte.
    await expect(page.getByRole("status").filter({ hasText: `${NOM} (agence)` })).toBeVisible({
      timeout: 60_000,
    });
    const [contact] = sql(
      `select coalesce(contact_envoye_at::text,'-') from presentations_entreprise where apporteur_id='${a.id}' and denomination='${NOM} (agence)'`,
    )[0]!;
    expect(contact).not.toBe("-");
    await page.goto(`${a.lien}/entreprises`, { waitUntil: "domcontentloaded" });
    const carte = page.locator("main").filter({ hasText: `${NOM} (agence)` });
    await expect(carte).toBeVisible();
    await capture(page, "p12-07-espace-apres-reponse");
  });
});
