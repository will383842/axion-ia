// F2 (lot L4) : HUBS PAR TYPE AUTOMATIQUES, COMME UN VRAI UTILISATEUR DANS UN NAVIGATEUR.
// DONNÉES ENTIÈREMENT FICTIVES — aucune requête vers la production, aucun envoi réel.
//
//   console : un NOUVEAU type est créé par l'écran « Types de collaborateur » ;
//   1 fiche indexable de ce type → hub servi `noindex`, absent du plan du site, de llms.txt, sans lien ;
//   2 fiches → hub indexable, CollectionPage, au plan du site et dans llms.txt ; carte : clic → la personne ;
//   retrait de l'une → retour `noindex` ; collision d'adresse refusée ; adresse forcée → l'ancienne redirige ;
//   360 et 1280 px sans débordement.
//
// Les interrupteurs `equipe.hubs_par_type` et `equipe.llms_collaborateurs` sont allumés pour le test puis
// remis dans leur état d'origine. Pré-requis : serveur sur une base SEMÉE, `E2E_BASE_URL` posé.
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";

import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import sharp from "sharp";

import { PrismaClient } from "../../prisma/generated/client/index.js";
import { ADMIN_PREFIX, baseSemeeAttendue, loginAsAdmin } from "./fixtures/admin-auth";

const prisma = new PrismaClient();

const SUFFIXE = Date.now().toString(36);
const TYPE = `e2e_${SUFFIXE}`;
const HUB = `e2e-hub-${SUFFIXE}`;
const HUB_NEUF = `e2e-hub-neuf-${SUFFIXE}`;
const FICHE_A = `anne-${SUFFIXE}-lyon`;
const FICHE_B = `paul-${SUFFIXE}-nantes`;
const TITRE = "Les collaborateurs d’Axion-IA.com qui testent les hubs";
const CLES = ["equipe.hubs_par_type", "equipe.llms_collaborateurs"] as const;
const CLE_ANCIENNES = "equipe.hubs_par_type.anciennes_adresses";
const CONSOLE_TYPES = `/fr/${ADMIN_PREFIX}/collaborateurs/types`;

let avant: Array<{ key: string; value: unknown } | null> = [];
let anciennesAvant: unknown = null;

const BIO =
  "Je rencontre des dirigeants et je les aide à voir où l'IA leur fait gagner du temps, chaque semaine, dans leur atelier ou leur bureau. ".repeat(
    3,
  );

/** 32 caractères hexadécimaux : la route photo refuse tout autre jeton (404). */
const JETON = randomUUID().replaceAll("-", "");
const PHOTO_DEMO = join(
  process.cwd(),
  "public/images/axion-ia-williams-jullin-discussion-atelier-bureau-thumb.webp",
);
/** Même résolution que `racinePublique()` (hors production : `.reviews-media/equipe`). */
const RACINE_PHOTOS = resolve(
  process.env["TEAM_PHOTO_PUBLIC_PATH"] ?? join(process.cwd(), ".reviews-media", "equipe"),
);

/** Mêmes fichiers que `console-publication.spec.ts` : sans eux, `/fr/equipe` montre des photos en 404. */
function nomsPhoto(): string[] {
  const noms = [`${JETON}-256.webp`, `${JETON}-1024.webp`];
  for (const gabarit of ["p1024", "p640", "c256"]) {
    for (const format of ["avif", "webp"]) {
      for (const logo of ["", "-l"]) noms.push(`${JETON}-${gabarit}${logo}.${format}`);
    }
  }
  return noms;
}

function dimensionsDe(nom: string): [number, number] {
  if (nom.includes("-p1024") || nom.endsWith("-1024.webp")) return [1024, 1280];
  if (nom.includes("-p640")) return [640, 800];
  return [256, 256];
}

async function semerPhotos(): Promise<void> {
  const source = await readFile(PHOTO_DEMO);
  await mkdir(RACINE_PHOTOS, { recursive: true });
  for (const nom of nomsPhoto()) {
    const [largeur, hauteur] = dimensionsDe(nom);
    const image = sharp(source).resize(largeur, hauteur, { fit: "cover" });
    await writeFile(
      join(RACINE_PHOTOS, nom),
      await (
        nom.endsWith(".avif") ? image.avif({ quality: 40, effort: 0 }) : image.webp()
      ).toBuffer(),
    );
  }
}

/** Deux fiches au MÊME point sont regroupées par la carte : chacune a sa ville. */
const LIEUX = {
  Anne: { departmentCode: "69", locationLabel: "Lyon (69)", latitude: 45.76, longitude: 4.84 },
  Paul: { departmentCode: "44", locationLabel: "Nantes (44)", latitude: 47.22, longitude: -1.55 },
} as const;

async function semerFiche(slug: string, prenom: keyof typeof LIEUX): Promise<void> {
  const maintenant = new Date();
  await prisma.teamMember.create({
    data: {
      slug,
      category: TYPE,
      status: "publie",
      firstName: prenom,
      jobTitle: "Collaborateur de test",
      bioMd: BIO,
      skills: ["Industrie", "Négoce", "BTP"],
      websiteUrl: "https://exemple.invalid/",
      languages: ["français"],
      citySlug: null,
      departmentCode: LIEUX[prenom].departmentCode,
      locationLabel: LIEUX[prenom].locationLabel,
      afficherVille: true,
      latitude: LIEUX[prenom].latitude,
      longitude: LIEUX[prenom].longitude,
      showOnMap: true,
      publicationConsentAt: maintenant,
      publicationConsentVersion: "team-publication-v1",
      consentSource: "console",
      consentNote: "Accord écrit reçu (données fictives de test).",
      photoKind: "reelle",
      photoConsentAt: maintenant,
      photoUrl256: `/api/equipe/photo/${JETON}/256`,
      photoUrl1024: `/api/equipe/photo/${JETON}/1024`,
      publishedAt: maintenant,
    },
  });
}

async function allumer(): Promise<void> {
  avant = await Promise.all(
    CLES.map((key) =>
      prisma.siteSetting.findUnique({ where: { key }, select: { key: true, value: true } }),
    ),
  );
  anciennesAvant =
    (
      await prisma.siteSetting.findUnique({
        where: { key: CLE_ANCIENNES },
        select: { value: true },
      })
    )?.value ?? null;
  for (const key of CLES) {
    const value = { actif: true, depuis: new Date().toISOString() };
    await prisma.siteSetting.upsert({
      where: { key },
      create: { key, value, category: "general", description: "e2e F2" },
      update: { value },
    });
  }
}

async function nettoyer(): Promise<void> {
  for (const nom of nomsPhoto()) await rm(join(RACINE_PHOTOS, nom), { force: true });
  await prisma.teamMemberEvent
    .deleteMany({ where: { member: { slug: { in: [FICHE_A, FICHE_B] } } } })
    .catch(() => undefined);
  await prisma.teamMember.deleteMany({ where: { slug: { in: [FICHE_A, FICHE_B] } } });
  await prisma.teamMemberType.deleteMany({ where: { slug: TYPE } });
  for (const [i, key] of CLES.entries()) {
    const l = avant[i];
    if (l) await prisma.siteSetting.update({ where: { key }, data: { value: l.value as object } });
    else await prisma.siteSetting.deleteMany({ where: { key } });
  }
  if (anciennesAvant === null) {
    await prisma.siteSetting.deleteMany({ where: { key: CLE_ANCIENNES } });
  } else {
    await prisma.siteSetting.update({
      where: { key: CLE_ANCIENNES },
      data: { value: anciennesAvant as object },
    });
  }
}

/** « Enregistrer » le type sans rien changer : purge du hub, de la liste et des plans (aucun geste de plus). */
async function enregistrerType(page: Page): Promise<void> {
  await page.goto(`${CONSOLE_TYPES}/${TYPE}`, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText(`Enregistré : ${TYPE}`)).toBeVisible({ timeout: 30_000 });
}

async function robots(request: APIRequestContext, chemin: string): Promise<[number, string]> {
  // Sans suivre les renvois : un 307 vers /contact rendrait « 200 » et les balises de la page contact.
  const r = await request.get(chemin, { maxRedirects: 0 });
  const html = await r.text();
  return [r.status(), html.match(/<meta name="robots" content="([^"]*)"/)?.[1] ?? ""];
}

test.describe("hubs par type automatiques", () => {
  test.describe.configure({ timeout: 300_000, mode: "serial" });
  test.use({ viewport: { width: 1280, height: 900 } });

  test.beforeAll(async () => {
    await nettoyer().catch(() => undefined);
    await allumer();
    await semerPhotos();
  });
  test.afterAll(async () => {
    await nettoyer();
    await prisma.$disconnect();
  });

  test("nouveau type en console → hub sans déploiement, seuil de 2, collision, ancienne adresse", async ({
    page,
    request,
  }) => {
    try {
      await loginAsAdmin(page);
    } catch (e) {
      if (baseSemeeAttendue()) throw e;
      test.skip(true, "Base non semée : connexion admin impossible.");
    }

    // ── 1. Nouveau type, créé par l'écran de la console ─────────────────────────────────────
    await page.goto(CONSOLE_TYPES, { waitUntil: "domcontentloaded" });
    const f = page.locator("form[data-formulaire-type]");
    await f.locator('input[name="slug"]').fill(TYPE);
    await f.locator('input[name="hubSlug"]').fill(HUB);
    await f.locator('input[name="libelleInterne"]').fill("Type de test");
    await f.locator('input[name="libellePublic"]').fill("Hubs de test");
    await f.locator('input[name="titreHub"]').fill(TITRE);
    await f.locator('input[name="faq_q_0"]').fill("Que font-ils ?");
    await f.locator('input[name="faq_r_0"]').fill("Ils vous présentent à Axion-IA.com.");
    await f.getByRole("button", { name: "Créer le type" }).click();
    await expect(page.getByText(`Enregistré : ${TYPE}`)).toBeVisible({ timeout: 30_000 });
    await expect(page.locator(`tr[data-type="${TYPE}"]`)).toContainText(
      "Absent (renvoi vers le contact)",
    );

    // Aucune fiche : 307 quand même. L'adresse est celle d'un type en base (`estAdresseDeHub`), dont aucune trace ne dit
    // s'il a déjà été en ligne : le renvoi est gardé dans le doute (interrupteur lu avec un cache de 30 s).
    await expect
      .poll(async () => (await request.get(`/fr/equipe/${HUB}`, { maxRedirects: 0 })).status(), {
        timeout: 60_000,
      })
      .toBe(307);

    // ── 2. Une fiche indexable : aperçu `noindex`, hors plan, hors llms, sans lien ───────────
    await semerFiche(FICHE_A, "Anne");
    await enregistrerType(page);
    await expect
      .poll(async () => (await robots(request, `/fr/equipe/${HUB}`))[0], { timeout: 60_000 })
      .toBe(200);
    const [, r1] = await robots(request, `/fr/equipe/${HUB}`);
    expect(r1).toContain("noindex");
    expect(await (await request.get("/sitemap/pages.xml")).text()).not.toContain(
      `/fr/equipe/${HUB}`,
    );
    expect(await (await request.get("/llms.txt")).text()).not.toContain(`/fr/equipe/${HUB}`);
    expect(await (await request.get("/fr/equipe")).text()).not.toContain(
      `href="/fr/equipe/${HUB}"`,
    );

    // ── 3. Deux fiches : indexable, CollectionPage, plan du site, llms.txt ──────────────────
    await semerFiche(FICHE_B, "Paul");
    await enregistrerType(page);
    await expect
      .poll(async () => (await robots(request, `/fr/equipe/${HUB}`))[1], { timeout: 60_000 })
      .not.toContain("noindex");
    const html = await (await request.get(`/fr/equipe/${HUB}`)).text();
    expect(html).toContain('"@type":"CollectionPage"');
    expect(html).toContain(`/fr/equipe/${FICHE_A}#person`);
    expect(html).toContain(`/fr/equipe/${FICHE_B}#person`);
    await expect
      .poll(
        async () =>
          (await (await request.get("/sitemap/pages.xml")).text()).includes(`/fr/equipe/${HUB}`),
        {
          timeout: 60_000,
        },
      )
      .toBe(true);
    expect(await (await request.get("/llms.txt")).text()).toContain(`/fr/equipe/${HUB}`);

    // Page réelle : H1, aucun « réseau » ni « apporteur », carte → la personne, 1280 puis 360 px sans débordement.
    await page.goto(`/fr/equipe/${HUB}`, { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(TITRE);
    expect(await page.locator("main").innerText()).not.toMatch(/r[ée]seau|apporteu/i);
    const debordement = () =>
      page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
    expect(await debordement()).toBeLessThanOrEqual(0);
    await page
      .locator('section[aria-labelledby="hub-type-carte-titre"]')
      .locator(`a[href="/fr/equipe/${FICHE_A}"]`)
      .first()
      .click();
    await expect(page).toHaveURL(new RegExp(`/fr/equipe/${FICHE_A}$`));
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(`/fr/equipe/${HUB}`, { waitUntil: "domcontentloaded" });
    expect(await debordement()).toBeLessThanOrEqual(0);
    await page.setViewportSize({ width: 1280, height: 900 });

    // ── 4. Retrait de l'une : retour `noindex` ───────────────────────────────────────────────
    await prisma.teamMember.update({ where: { slug: FICHE_B }, data: { status: "retire" } });
    await enregistrerType(page);
    await expect
      .poll(async () => (await robots(request, `/fr/equipe/${HUB}`))[1], { timeout: 60_000 })
      .toContain("noindex");

    // ── 5. Collision : un type ne prend pas l'adresse d'une personne ─────────────────────────
    await page.goto(CONSOLE_TYPES, { waitUntil: "domcontentloaded" });
    await f.locator('input[name="slug"]').fill(`${TYPE}_bis`);
    await f.locator('input[name="hubSlug"]').fill(FICHE_A);
    await f.locator('input[name="libelleInterne"]').fill("Collision");
    await f.locator('input[name="libellePublic"]').fill("Collision");
    await f.locator('input[name="titreHub"]').fill("Collision");
    await f.getByRole("button", { name: "Créer le type" }).click();
    await expect(page.locator('p[role="alert"]')).toContainText("page d'une personne");
    expect(await prisma.teamMemberType.findUnique({ where: { slug: `${TYPE}_bis` } })).toBeNull();

    // ── 6. Adresse figée, changement forcé → l'ancienne adresse redirige ───────────────────
    await page.goto(`${CONSOLE_TYPES}/${TYPE}`, { waitUntil: "domcontentloaded" });
    await page.locator('input[name="hubSlug"]').fill(HUB_NEUF);
    await page.getByRole("button", { name: "Enregistrer" }).click();
    await expect(page.locator('p[role="alert"]')).toContainText("Adresse figée");
    await page.locator('input[name="hubSlug"]').fill(HUB_NEUF);
    await page.locator('input[name="forcer"]').check();
    await page.getByRole("button", { name: "Enregistrer" }).click();
    await expect(page.getByText(`Enregistré : ${TYPE}`)).toBeVisible({ timeout: 30_000 });
    await expect
      .poll(
        async () => {
          const r = await request.get(`/fr/equipe/${HUB}`, { maxRedirects: 0 });
          return `${r.status()} ${r.headers()["location"] ?? ""}`;
        },
        { timeout: 60_000 },
      )
      .toMatch(new RegExp(`^30[18] .*/fr/equipe/${HUB_NEUF}$`));
  });
});
