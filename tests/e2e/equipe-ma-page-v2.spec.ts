// « MA PAGE » VERSION 2, de bout en bout par l'interface, à 390 et 1440 px : brouillon enregistré puis repris,
// aperçu, envoi, refus depuis la console avec sa note, correction par la personne, mise en ligne, retrait.
//
// DONNÉES ENTIÈREMENT FICTIVES, base locale de test seulement. Aucun e-mail ne part (file Redis locale, aucun
// worker), aucun service réel : le bac à sable refuse toute clé d'IA, de messagerie ou SMTP, et le navigateur
// n'atteint que localhost.
import { tmpdir } from "node:os";
import { join } from "node:path";

import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import Redis from "ioredis";

import { PrismaClient, type SiteSetting } from "../../prisma/generated/client/index.js";
import { sauterSansBacASable } from "./apporteurs-ui/outillage/bac-a-sable";
import { apporteurMonde } from "./apporteurs-ui/outillage/campagne";
import {
  atteindre,
  photoFictive,
  remplirChamp,
} from "./apporteurs-ui/outillage/formulaire-ma-page";
import { ADMIN_PREFIX, loginAsAdmin } from "./fixtures/admin-auth";
import {
  attendreInteractif,
  effacerFiche,
  exigerBaseLocale,
  ipDeDocumentation,
  lettres,
} from "./fixtures/equipe-jeton";

// Un seul travailleur : les deux largeurs partagent l'interrupteur, que `afterAll` remet dans son état d'avant.
test.describe.configure({ mode: "serial", timeout: 300_000 });
sauterSansBacASable();

const CLE = "equipe.ma_page_v2";
const prisma = new PrismaClient();
const apporteurs: string[] = [];
let interrupteurAvant: SiteSetting | null | undefined;

test.beforeAll(async () => {
  exigerBaseLocale();
  interrupteurAvant = await prisma.siteSetting.findUnique({ where: { key: CLE } });
  const value = { actif: true, depuis: new Date().toISOString() };
  await prisma.siteSetting.upsert({
    where: { key: CLE },
    create: { key: CLE, value, category: "general" },
    update: { value },
  });
});

test.afterAll(async () => {
  try {
    // L'interrupteur d'abord : ligne absente avant = ligne supprimée, sinon la ligne d'avant à l'identique.
    if (interrupteurAvant === null) {
      await prisma.siteSetting.deleteMany({ where: { key: CLE } });
    } else if (interrupteurAvant) {
      const { value, ...reste } = interrupteurAvant;
      await prisma.siteSetting.update({
        where: { key: CLE },
        data: { ...reste, value: value as object },
      });
    }
    // Puis les seules données créées ici.
    for (const id of apporteurs) {
      const fiche = await prisma.teamMember.findUnique({
        where: { apporteurReseauId: id },
        select: { id: true },
      });
      if (fiche) await effacerFiche(prisma, fiche.id);
      await prisma.teamPageBrouillon.deleteMany({ where: { apporteurId: id } });
      await prisma.apporteurReseau.deleteMany({ where: { id } });
    }
  } finally {
    await prisma.$disconnect();
  }
});

// Réponses nettement plus longues que les minimums du questionnaire (qui vont baisser) : l'essai n'en dépend pas.
const PRESENTATION = [
  "J'ai travaillé vingt ans auprès de dirigeants de petites entreprises, dans le négoce puis dans le service.",
  "J'aime écouter les artisans de ma région et leur expliquer simplement ce que l'IA change dans leur quotidien, avec des exemples pris chez eux.",
  "Je prends le temps de comprendre leur métier avant de proposer quoi que ce soit, sans jamais promettre ce que je ne sais pas tenir.",
  "Je reste joignable après la rencontre pour répondre aux questions qui viennent plus tard.",
].join("\n\n");
const AJOUT =
  "Depuis, je rencontre aussi des associations et des collectivités de mon département.";
const PHRASE_SECTEUR =
  "Des journées bien remplies, des devis à préparer le soir, des relances oubliées et peu de temps pour la paperasse.";
const CHEMIN_IA =
  "Un client m'a montré comment il gagnait deux heures par jour sur ses devis grâce à l'IA. J'ai voulu comprendre, " +
  "j'ai essayé sur mes propres dossiers pendant plusieurs semaines, puis j'en ai parlé autour de moi.";
const POURQUOI =
  "Parce que l'on m'a expliqué les choses simplement, sans promesse excessive, avec des exemples concrets " +
  "pris dans des entreprises de la taille de celles que je rencontre chaque semaine.";
const NOTE_REFUS =
  "Merci de préciser dans la présentation les publics que vous rencontrez aujourd'hui.";

const bouton = (page: Page, nom: string | RegExp) => page.getByRole("button", { name: nom });

async function sansDebordement(page: Page, ecran: string): Promise<void> {
  const d = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect.soft(d, `${ecran} : défilement horizontal`).toBeLessThanOrEqual(0);
}

/** Rien ne sort de la machine : le navigateur n'atteint que le serveur local. */
async function fermerLExterieur(context: BrowserContext): Promise<void> {
  await context.route(
    (url) => url.protocol.startsWith("http") && !["localhost", "127.0.0.1"].includes(url.hostname),
    (route) => route.abort(),
  );
}

/** Du formulaire à la fiche chez Axion-IA.com : préparer, relire l'aperçu, envoyer. */
async function preparerRelireEnvoyer(page: Page, base: string, attendu: string): Promise<void> {
  await (await atteindre(page, page.locator('input[name="accord"]'))).check();
  await bouton(page, "Préparer ma page").click();
  const voir = page.getByRole("link", { name: /aperçu/i }).first();
  await expect(voir).toBeVisible({ timeout: 60_000 });
  await voir.click();
  await expect(page.locator("[data-bandeau-apercu]")).toBeVisible({ timeout: 30_000 });
  await expect(page.locator("[data-apercu-inert]")).toContainText(attendu);
  await sansDebordement(page, "aperçu");
  await attendreInteractif(bouton(page, /envoyer/i));
  await bouton(page, /envoyer/i).click();
  await expect(page.locator("[data-page-envoyee]")).toBeVisible({ timeout: 30_000 });
  expect(page.url()).toContain(`${base}/ma-page`);
}

/** La carte de la fiche dans « Fiches à valider ». */
async function carteConsole(admin: Page, prenom: string) {
  await admin.goto(`/fr/${ADMIN_PREFIX}/collaborateurs/a-valider`, {
    waitUntil: "domcontentloaded",
  });
  const carte = admin.locator("article").filter({ hasText: `${prenom} ·` });
  await expect(carte).toBeVisible({ timeout: 30_000 });
  return carte;
}

/**
 * L'anti double clic refuse un second envoi dans les 15 s (avec le message « réessayez dans une heure »).
 * Une personne met plus longtemps à corriger ; l'essai non : il retire la clé de CE dossier plutôt que d'attendre.
 */
async function laisserPasserLeDelaiDeDoubleClic(apporteurId: string): Promise<void> {
  const redis = new Redis(process.env["REDIS_URL"] ?? "redis://localhost:6379");
  try {
    await redis.del(`apporteur-page-equipe:clic:${apporteurId}`);
  } finally {
    redis.disconnect();
  }
}

const statut = async (apporteurId: string): Promise<string | undefined> =>
  (
    await prisma.teamMember.findUnique({
      where: { apporteurReseauId: apporteurId },
      select: { status: true },
    })
  )?.status;

for (const [largeur, hauteur] of [
  [390, 844],
  [1440, 900],
] as const) {
  test(`${largeur} px : remplir, revoir, envoyer, corriger après un refus, retirer`, async ({
    browser,
  }) => {
    const reglages = {
      viewport: { width: largeur, height: hauteur },
      extraHTTPHeaders: ipDeDocumentation(),
    };
    const contextePersonne = await browser.newContext(reglages);
    const contexteConsole = await browser.newContext(reglages);
    try {
      await fermerLExterieur(contextePersonne);
      await fermerLExterieur(contexteConsole);
      const page = await contextePersonne.newPage();
      const admin = await contexteConsole.newPage();

      const prenom = `E${lettres()}`;
      const ap = apporteurMonde(`Zz${lettres()}`);
      apporteurs.push(ap.id);
      const base = ap.lien.replace(/\/$/, "").replace(/^https?:\/\/[^/]+/, "");
      const maPage = `${base}/ma-page`;

      // 1. Début de saisie, puis brouillon. Le serveur garde l'interrupteur 30 s en mémoire : on recharge
      //    jusqu'à voir le formulaire de la version 2.
      await expect(async () => {
        await page.goto(maPage, { waitUntil: "domcontentloaded" });
        await expect(page.locator("#q-prenom")).toBeAttached({ timeout: 2_000 });
      }).toPass({ timeout: 60_000 });
      await attendreInteractif(bouton(page, /Suivant/));
      const photo = await photoFictive(join(tmpdir(), `portrait-${prenom}.jpg`));
      await page.locator('input[name="photo"]').setInputFiles(photo);
      await remplirChamp(page, "#q-prenom", prenom);
      await (
        await atteindre(page, page.getByLabel("Une femme", { exact: true }))
      ).check({
        force: true,
      });
      await remplirChamp(page, "#q-lieu", "Rhône");
      await remplirChamp(
        page,
        "#q-intitule",
        "Je connais les artisans de ma région depuis vingt ans.",
      );
      await remplirChamp(page, "#q-presentation", PRESENTATION);
      await sansDebordement(page, "formulaire");
      await bouton(page, /Enregistrer et/).click();
      await expect(page.getByText("Vos réponses sont enregistrées")).toBeVisible({
        timeout: 30_000,
      });

      // 2. Reprise après être parti : les réponses et la photo sont là.
      await page.goto(maPage, { waitUntil: "domcontentloaded" });
      await expect(page.locator("main")).toContainText("Vous aviez commencé le");
      await expect(page.locator("#q-prenom")).toHaveValue(prenom);
      await expect(page.locator("#q-presentation")).toHaveValue(PRESENTATION);
      await attendreInteractif(bouton(page, /Suivant/));

      // 3. La suite du formulaire, aperçu, envoi.
      await (await atteindre(page, page.locator("#q-etape_1_periode"))).selectOption("2004");
      await page.locator("#q-etape_1_periode-fin-annee").selectOption("2014");
      await remplirChamp(
        page,
        "#q-etape_1_texte",
        "Responsable commerciale dans une entreprise de matériel pour les artisans, à Lyon.",
      );
      const secteurs = await atteindre(page, page.locator('input[name="q_secteurs_choix"]'));
      await expect(secteurs).toBeVisible();
      // La case est recouverte par son étiquette : la personne touche l'étiquette.
      for (const rang of [0, 1]) {
        await page.locator('label:has(input[name="q_secteurs_choix"])').nth(rang).click();
        await expect(page.locator('input[name="q_secteurs_choix"]').nth(rang)).toBeChecked();
      }
      await remplirChamp(page, "#q-secteur_1_phrase", PHRASE_SECTEUR);
      await remplirChamp(page, "#q-chemin_ia", CHEMIN_IA);
      await remplirChamp(page, "#q-pourquoi_axion", POURQUOI);
      await preparerRelireEnvoyer(page, base, "le négoce puis dans le service");
      expect(await statut(ap.id)).toBe("a_valider");

      // 4. Refus depuis la console, avec sa note.
      await loginAsAdmin(admin);
      let carte = await carteConsole(admin, prenom);
      const refus = carte.getByRole("region", { name: "Refus" });
      await attendreInteractif(refus.getByRole("button", { name: "Refuser" }));
      await refus.getByRole("textbox").fill(NOTE_REFUS);
      await refus.getByRole("button", { name: "Refuser" }).click();
      await expect(carte).toHaveCount(0, { timeout: 30_000 });
      expect(await statut(ap.id)).toBe("brouillon");

      // 5. La personne lit le mot, corrige sa présentation (réponses pré-remplies) et renvoie.
      await page.goto(maPage, { waitUntil: "domcontentloaded" });
      await expect(page.locator("main")).toContainText(NOTE_REFUS.replace(/\.$/, ""));
      await expect(page.locator("#q-prenom")).toHaveValue(prenom);
      await attendreInteractif(bouton(page, /Suivant/));
      await remplirChamp(page, "#q-presentation", `${PRESENTATION}\n\n${AJOUT}`);
      await laisserPasserLeDelaiDeDoubleClic(ap.id);
      await preparerRelireEnvoyer(page, base, AJOUT);
      expect(await statut(ap.id)).toBe("a_valider");

      // 6. La page corrigée est mise en ligne.
      carte = await carteConsole(admin, prenom);
      await expect(carte).toContainText(AJOUT);
      await attendreInteractif(carte.getByRole("button", { name: "Photo validée" }));
      await carte.getByRole("button", { name: "Photo validée" }).click();
      // Valider la photo change la version de la fiche : on attend que l'écran la montre avant de publier.
      await expect(carte.getByText(/validée le \d/)).toBeVisible({ timeout: 30_000 });
      carte = await carteConsole(admin, prenom);
      const publier = carte.getByRole("button", { name: "Valider et mettre en ligne" });
      await attendreInteractif(publier);
      await publier.click();
      await expect.poll(() => statut(ap.id), { timeout: 30_000 }).toBe("publie");
      const { slug } = await prisma.teamMember.findUniqueOrThrow({
        where: { apporteurReseauId: ap.id },
        select: { slug: true },
      });
      // La page doit vraiment s'afficher : sans ce contrôle, sa disparition au retrait ne prouverait rien.
      await expect
        .poll(
          async () => (await page.request.get(`/fr/equipe/${slug}`, { maxRedirects: 0 })).status(),
          { timeout: 30_000, message: "la page mise en ligne doit répondre 200" },
        )
        .toBe(200);

      // 7. La personne retire sa page : plus rien de public.
      await page.goto(maPage, { waitUntil: "domcontentloaded" });
      await sansDebordement(page, "page en ligne");
      await page.getByRole("link", { name: "Retirer ma page" }).click();
      const oui = bouton(page, /Oui, retirer ma page/);
      await expect(oui).toBeVisible({ timeout: 30_000 });
      await attendreInteractif(oui);
      await oui.click();
      await expect.poll(() => statut(ap.id), { timeout: 30_000 }).toBe("retire");
      await expect(page).toHaveURL(/ma-page\?ok=retiree$/, { timeout: 30_000 });
      await expect
        .poll(
          async () => (await page.request.get(`/fr/equipe/${slug}`, { maxRedirects: 0 })).status(),
          { timeout: 30_000, message: "la page retirée ne doit plus répondre 200" },
        )
        .not.toBe(200);
    } finally {
      await contextePersonne.close();
      await contexteConsole.close();
    }
  });
}
