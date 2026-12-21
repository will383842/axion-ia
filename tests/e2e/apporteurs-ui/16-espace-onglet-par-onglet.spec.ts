// Parcours 16 — l'espace de l'apporteur, ONGLET PAR ONGLET, avec de vraies données, au gabarit
// téléphone (360 et 390 px). Complète le parcours 11 (qui vérifie seulement qu'un écran s'ouvre) :
// ici chaque onglet est lu pour ce qu'il doit dire, la largeur est mesurée (aucun défilement
// horizontal), et les deux écrans qui reçoivent une saisie — « Besoin d'aide ? » et « Ma page sur le
// site » — sont joués jusqu'au bout, refus compris. Données 100 % fictives, e-mails en file locale.
//
// Les défauts du produit sont portés par `test.fail(...)` avec renvoi à
// docs/audits/E2E-PARCOURS-MANQUANTS-2026-12-04.md : l'assertion reste entière.
import { deflateSync } from "node:zlib";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { sauterSansBacASable } from "./outillage/bac-a-sable";
import { emailsCaptures, fileEmailsDisponible, refuserCookies } from "./outillage/aides";
import {
  apporteurMonde,
  capturer,
  commissionDue,
  monde,
  type ApporteurMonde,
} from "./outillage/campagne";

const PREFIXE_E2E = "[e2e-16-espace-onglet-par-onglet]";
test.describe.configure({ timeout: 300_000 });
sauterSansBacASable();

const LARGEURS = [360, 390] as const;
const INTERDITS = [/\bundefined\b/, /\bNaN\b/, /\[object Object\]/];

/** PNG uni de `cote` × `cote` pixels (le serveur exige 400 px de côté au moins), sans dépendance. */
function png(cote: number): Buffer {
  const table = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (b: Buffer): number => {
    let c = 0xffffffff;
    for (const x of b) c = table[(c ^ x) & 0xff]! ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const bloc = (type: string, data: Buffer): Buffer => {
    const t = Buffer.concat([Buffer.from(type), data]);
    const l = Buffer.alloc(4);
    l.writeUInt32BE(data.length);
    const c = Buffer.alloc(4);
    c.writeUInt32BE(crc(t));
    return Buffer.concat([l, t, c]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(cote, 0);
  ihdr.writeUInt32BE(cote, 4);
  ihdr.set([8, 2, 0, 0, 0], 8);
  const ligne = Buffer.concat([Buffer.from([0]), Buffer.alloc(cote * 3, 0x9c)]);
  const brut = Buffer.concat(Array.from({ length: cote }, () => ligne));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    bloc("IHDR", ihdr),
    bloc("IDAT", deflateSync(brut)),
    bloc("IEND", Buffer.alloc(0)),
  ]);
}
const PHOTO = png(512);

let ap: ApporteurMonde;
const entreprise = "Dupont Conseil";
const entrepriseLongue = "Société d'Exploitation des Établissements Martin et Fils";

test.beforeAll(() => {
  // Cette spec ne crée aucun challenge : la purge de son préfixe est un filet (reste d'un run interrompu).
  monde("purger-challenges", { prefixe: PREFIXE_E2E });
  ap = apporteurMonde("onglets");
  commissionDue(ap.id, entreprise);
});

async function ouvrir(page: Page, chemin: string): Promise<void> {
  await refuserCookies(page);
  const r = await page.goto(ap.lien + chemin, { waitUntil: "domcontentloaded" });
  expect(r?.status(), chemin || "/").toBe(200);
  await expect(page.locator("main, body").first()).toContainText(/Axion-IA\.com/, {
    timeout: 60_000,
  });
}

/** Largeur de défilement du document moins sa largeur visible : 0 = aucun défilement horizontal. */
const debordement = (page: Page): Promise<number> =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test.describe("@apporteur parcours 16 — espace, téléphone", () => {
  for (const largeur of LARGEURS) {
    test.describe(`${largeur} px`, () => {
      test.use({ viewport: { width: largeur, height: 844 } });

      test(`16.1 chaque onglet dit ce qu'il doit dire, sans valeur cassée, sans défilement horizontal`, async ({
        page,
      }) => {
        const ATTENDU: [string, string, RegExp[]][] = [
          ["accueil", "", [/Bonjour Test/, /Entreprises suivies\s*1/, /Déclarer une entreprise/]],
          ["entreprises", "/entreprises", [/Mes entreprises/, /Comment ça se passe/]],
          [
            "commissions",
            "/mes-commissions",
            [/Mes commissions/, /Commission due/, /500,00\s*€/, /Aucune facture pour l'instant/],
          ],
          [
            "stats",
            "/stats",
            [/Mes statistiques/, /Entreprises déclarées\s*1/, /Entreprises validées\s*1/],
          ],
          // Les challenges d'AUTRES specs (08) peuvent être visibles en parallèle sur la même base : on ne
          // vérifie plus l'état vide global, seulement que l'onglet s'affiche (ni erreur ni page vide).
          ["challenge", "/challenge", [/Challenge/]],
          [
            "documents",
            "/documents",
            [/Mes documents/, /Votre guide de démarrage/, /La fiche des commissions/],
          ],
          ["factures", "/factures", [/Mes factures/, /Aucune facture pour l'instant/]],
          ["aide", "/aide", [/Besoin d'aide/, /Votre question porte sur/, /Envoyer mon message/]],
          [
            "ma-page",
            "/ma-page",
            [/Ma page web/, /Votre photo \(nécessaire pour publier la page\)/],
          ],
        ];
        for (const [cle, chemin, attendus] of ATTENDU) {
          await ouvrir(page, chemin);
          const texte = await page.locator("body").innerText();
          for (const motif of attendus) expect(texte, `${cle} : ${motif}`).toMatch(motif);
          for (const interdit of INTERDITS)
            expect(texte, `${cle} : ${interdit}`).not.toMatch(interdit);
          expect
            .soft(await debordement(page), `${cle} : défilement horizontal`)
            .toBeLessThanOrEqual(0);
          if (cle === "entreprises" && largeur === 390) await capturer(page, "16-entreprises-390");
        }
      });

      test(`16.2 la barre d'onglets du bas mène à chaque écran`, async ({ page }) => {
        await ouvrir(page, "");
        // La barre du bas : des liens en colonne (icône + libellé), distincts de ceux du menu latéral.
        const lienDeLaBarre = (nom: string) =>
          page.locator("nav a.flex-col").filter({ hasText: new RegExp(`^${nom}$`) });
        for (const [lien, chemin] of [
          ["Entreprises", "/entreprises"],
          ["Commissions", "/mes-commissions"],
          ["Stats", "/stats"],
          ["Documents", "/documents"],
          ["Accueil", ""],
        ] as const) {
          await lienDeLaBarre(lien).click();
          await expect(page).toHaveURL(new RegExp(`${ap.id}/[^/]+${chemin}$`), { timeout: 60_000 });
          // Chaque cible tactile de la barre fait au moins 44 px de haut (doigt, pas souris).
          const boite = await lienDeLaBarre(lien).boundingBox();
          expect(boite?.height ?? 0, `${lien} : cible tactile`).toBeGreaterThanOrEqual(44);
        }
      });
    });
  }
});

test.describe("@apporteur parcours 16 — entreprise au nom long (390 px)", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  // Ex-DÉFAUT 4 (docs/audits/E2E-PARCOURS-MANQUANTS-2026-12-04.md), corrigé par #2976 : le nom d'une entreprise un peu long
  // (« Société d'Exploitation des Établissements Martin et Fils ») élargit la page au-delà de l'écran,
  // sur l'accueil (`truncate` dans un `li` de grille sans `min-w-0`) et sur « Mes entreprises »
  // (pastille `shrink-0`, nom qui ne se replie pas) : l'apporteur doit faire défiler la page de côté.
  test("16.3 un nom d'entreprise long ne fait défiler ni l'accueil ni « Mes entreprises »", async ({
    page,
  }) => {
    const b = apporteurMonde("onglets-long");
    commissionDue(b.id, entrepriseLongue);
    for (const chemin of ["", "/entreprises"]) {
      await refuserCookies(page);
      await page.goto(b.lien + chemin, { waitUntil: "domcontentloaded" });
      await expect(page.locator("main")).toContainText("Société d'Exploitation", {
        timeout: 60_000,
      });
      expect(await debordement(page), chemin || "/").toBeLessThanOrEqual(0);
    }
  });
});

test.describe("@apporteur parcours 16 — « Besoin d'aide ? » (390 px)", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("16.5 un message trop court est refusé, rien ne part", async ({ page }) => {
    const marqueur = `question-e2e-${Date.now()}`;
    await ouvrir(page, "/aide");
    const message = page.getByLabel("Votre message");
    await page.getByLabel("Votre question porte sur").selectOption({ label: "Mon dossier" });
    // Trop court : le navigateur et le serveur le refusent, rien ne part.
    await message.fill("court");
    await page.getByRole("button", { name: "Envoyer mon message" }).click();
    expect(await message.evaluate((e: HTMLTextAreaElement) => e.validity.tooShort)).toBe(true);
    await expect(page.getByText("Votre message est bien parti")).toHaveCount(0);
    expect(await emailsCaptures(marqueur)).toHaveLength(0);
  });

  test("16.5b un message correct part dans la file (jamais envoyé)", async ({ page }) => {
    test.skip(
      !fileEmailsDisponible(),
      "file BullMQ éteinte en Gate B (BULLMQ_DISABLED=true) : le message ne peut pas être mis en file, l'écran répond « échec »",
    );
    const marqueur = `question-e2e-${Date.now()}`;
    await ouvrir(page, "/aide");
    const message = page.getByLabel("Votre message");
    await page.getByLabel("Votre question porte sur").selectOption({ label: "Mon dossier" });
    await message.fill(`Bonjour, ceci est une question de test : ${marqueur}`);
    await page.getByRole("button", { name: "Envoyer mon message" }).click();
    await expect(page.getByText("Votre message est bien parti")).toBeVisible({ timeout: 60_000 });
    await expect
      .poll(async () => (await emailsCaptures(marqueur)).length, { timeout: 30_000 })
      .toBeGreaterThan(0);
    await capturer(page, "16-aide-envoyee");
  });
});

test.describe("@apporteur parcours 16 — « Ma page web » (390 px)", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  async function remplir(page: Page): Promise<void> {
    // Tous les champs obligatoires du formulaire, avec un texte assez long pour la longueur minimale.
    const longs = page.locator(
      "form input[required]:not([type=checkbox]):not([type=file]), form textarea[required]",
    );
    const n = await longs.count();
    for (let i = 0; i < n; i++) {
      const champ = longs.nth(i);
      const nom = await champ.getAttribute("name");
      const valeur =
        nom === "prenom"
          ? "Camille"
          : nom === "lieu"
            ? "Lyon"
            : "Je présente Axion IA aux dirigeants de PME que je rencontre dans mon entourage depuis plusieurs années, avec simplicité, et je garde le contact avec eux après chaque rendez-vous. ".repeat(
                3,
              );
      await champ.fill(valeur.slice(0, 700));
    }
  }

  test("16.6 refus : sans photo, puis sans la case d'accord — rien n'est envoyé", async ({
    page,
  }) => {
    const b = apporteurMonde("page-refus");
    await refuserCookies(page);
    await page.goto(`${b.lien}/ma-page`, { waitUntil: "domcontentloaded" });
    await expect(page.getByText("Votre photo (nécessaire pour publier la page)")).toBeVisible({
      timeout: 60_000,
    });
    await remplir(page);
    await page.getByRole("checkbox", { name: /Je confirme la clause/ }).check();
    await page.getByRole("button", { name: "Envoyer ma page web pour relecture" }).click();
    await expect(page.getByText("Ajoutez votre photo pour envoyer votre page.")).toBeVisible();
    // Photo ajoutée, case décochée : l'accord manque.
    await page.locator("input[name=photo]").setInputFiles({
      name: "moi.png",
      mimeType: "image/png",
      buffer: PHOTO,
    });
    await page.getByRole("checkbox", { name: /Je confirme la clause/ }).uncheck();
    await page.getByRole("button", { name: "Envoyer ma page web pour relecture" }).click();
    await expect(page.getByText("Cochez la case pour envoyer votre page.")).toBeVisible();
    await expect(page.getByText("Merci, c'est envoyé")).toHaveCount(0);
    expect(await debordement(page)).toBeLessThanOrEqual(0);
    await capturer(page, "16-ma-page-refus");
  });

  // Fiche d'équipe « Camille » créée par le test 16.7 : supprimée ensuite (événements, puis fiche).
  let apporteurPageOk: string | null = null;
  test.afterAll(() => {
    if (apporteurPageOk) monde("supprimer-fiche-equipe", { apporteurId: apporteurPageOk });
  });

  test("16.7 parcours complet : la page part en relecture et l'écran le dit", async ({ page }) => {
    const b = apporteurMonde("page-ok");
    apporteurPageOk = b.id;
    await refuserCookies(page);
    await page.goto(`${b.lien}/ma-page`, { waitUntil: "domcontentloaded" });
    await expect(page.getByText("Votre photo (nécessaire pour publier la page)")).toBeVisible({
      timeout: 60_000,
    });
    // Le formulaire est un assistant à étapes : on clique « Suivant → » jusqu'à voir chaque champ, puis
    // « Préparer ma page » enchaîne la préparation et l'envoi (plus d'écran « C'est bon pour moi »).
    // (Pas d'import de l'outillage « pages collaborateurs » : il refuse de se charger hors bac à sable.)
    const atteindre = async (champ: Locator): Promise<Locator> => {
      for (let i = 0; i < 14; i++) {
        if (
          await champ
            .first()
            .isVisible()
            .catch(() => false)
        )
          return champ.first();
        const suivant = page.getByRole("button", { name: /Suivant/ });
        if (!(await suivant.isVisible().catch(() => false))) break;
        await suivant.click();
        await page.waitForTimeout(300);
      }
      return champ.first();
    };
    const remplirChamp = async (sel: string, v: string) =>
      (await atteindre(page.locator(sel))).fill(v);
    await page.locator("input[name=photo]").setInputFiles({
      name: "moi.png",
      mimeType: "image/png",
      buffer: PHOTO,
    });
    await remplirChamp("#q-prenom", "Camille");
    await (
      await atteindre(page.getByLabel("Collaboratrice", { exact: true }))
    ).check({ force: true });
    await remplirChamp("#q-lieu", "Lyon");
    await remplirChamp("#q-intitule", "Je connais les artisans de ma région depuis vingt ans.");
    await remplirChamp(
      "#q-presentation",
      [
        "J'ai travaillé vingt ans auprès de dirigeants de petites entreprises.",
        "J'aime écouter les artisans de ma région et leur expliquer simplement ce que l'IA change dans leur quotidien.",
        "Je prends le temps de comprendre leur métier avant de proposer quoi que ce soit, sans jamais promettre l'impossible.",
      ].join("\n\n"),
    );
    await remplirChamp("#q-etape_1_periode", "2004 à 2014");
    await remplirChamp("#q-etape_1_texte", "Commerciale dans une entreprise de matériel, à Lyon.");
    for (const [n, nom] of [
      [1, "Bâtiment"],
      [2, "Santé"],
    ] as const) {
      await remplirChamp(`#q-secteur_${n}_nom`, nom);
      await remplirChamp(
        `#q-secteur_${n}_phrase`,
        "Des journées bien remplies, des devis à faire et peu de temps pour la paperasse.",
      );
    }
    await remplirChamp(
      "#q-chemin_ia",
      "Un client m'a montré comment il gagnait deux heures par jour grâce à l'IA, et cela m'a donné envie de comprendre. ".repeat(
        2,
      ),
    );
    await remplirChamp(
      "#q-pourquoi_axion",
      "Parce que l'on m'a expliqué les choses simplement et sans promesse excessive, avec des exemples concrets.",
    );
    await (await atteindre(page.locator('input[name="accord"]'))).check();
    await page.getByRole("button", { name: "Préparer ma page" }).click();
    await expect(page.getByText("Envoyée à Axion-IA.com")).toBeVisible({ timeout: 180_000 });
    // Rechargée, la page affiche l'état « en relecture » (écrit en base, pas seulement à l'écran).
    await page.goto(`${b.lien}/ma-page`, { waitUntil: "domcontentloaded" });
    await expect(page.getByText(/en relecture/i).first()).toBeVisible({ timeout: 60_000 });
    await capturer(page, "16-ma-page-envoyee");
  });
});
