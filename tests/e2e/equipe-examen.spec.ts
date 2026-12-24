// EXAMEN DES PAGES AVANT MISE EN LIGNE (RED-4z), PAR L'INTERFACE. DONNÉES ENTIÈREMENT FICTIVES.
//
// Deux scénarios du § 12 « Bout en bout » de RED-4-CONCEPTION.md :
//   1. interrupteur allumé : « Examen en cours… » → « À refaire » avec une raison → l'examen conseille seulement :
//      un clic sur « Valider et mettre en ligne » (écran « À valider ») → la page répond 200 ;
//   2. retrait demandé : « À vérifier », aucun bouton « Publier quand même », la page reste introuvable ;
//   3. téléphone (fictif) dans la présentation : le clic est refusé, la page reste introuvable.
//
// Le verdict est ÉCRIT DANS `team_page_examens` par le test, comme le ferait le worker : ce spec éprouve la
// console (états, conseils, protections revérifiées au clic), pas les modèles. La mesure du coût réel d'un examen
// complet (worker + faux modèle) se joue dans le bac à sable : `pages-collaborateurs/mesurer-cout-examen.ts`.
//
// Pré-requis : serveur sur une base SEMÉE, `E2E_BASE_URL` posé (comme `console-publication.spec.ts`).
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";

import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";

import { PrismaClient } from "../../prisma/generated/client/index.js";
import { ADMIN_EMAIL, ADMIN_PREFIX, baseSemeeAttendue, loginAsAdmin } from "./fixtures/admin-auth";
import { attendreInteractif } from "./fixtures/equipe-jeton";

// Le spec écrit puis supprime des lignes (fiches, réglages ; la ville « lyon » reste) : toute base non locale est refusée AVANT
// d'ouvrir le moindre accès. Le contrôle est fait dans `beforeAll` (jamais au chargement du module : un échec au
// chargement ferait tomber TOUTE la suite Playwright, pas seulement ce spec).
function verifierBaseLocale(env: NodeJS.ProcessEnv = process.env): void {
  let hote = "";
  try {
    hote = new URL(env["DATABASE_URL"] ?? "").hostname;
  } catch {
    /* URL illisible : refusée plus bas */
  }
  if (hote !== "127.0.0.1" && hote !== "localhost") {
    throw new Error("Essai refusé : DATABASE_URL doit viser 127.0.0.1 ou localhost.");
  }
}

const prisma = new PrismaClient();

// Adresses PROPRES À CHAQUE TENTATIVE, tirées dans `beforeAll`. Le retrait du scénario 1 laisse une empreinte de
// l'adresse (`team_member_redirections`, jamais supprimée) : elle répond ensuite 307, plus jamais 404. Avec une
// adresse fixe, aucune reprise ne pouvait donc passer le scénario 1.
let SLUG_A = "";
let SLUG_B = "";
const JETON = randomUUID().replaceAll("-", "");
const ACCORD_V2 = "team-publication-apporteur-v2";
const CLE_EXAMEN = "equipe.examen_pages";
const CLE_AUTORISES = "equipe.publication_forcee.autorises";
const PHOTO_DEMO = join(
  process.cwd(),
  "public/images/axion-ia-williams-jullin-discussion-atelier-bureau-thumb.webp",
);
const RACINE_PHOTOS = resolve(
  process.env["TEAM_PHOTO_PUBLIC_PATH"] ?? join(process.cwd(), ".reviews-media", "equipe"),
);

const texte = (n: number): string =>
  "Je rencontre des dirigeants de PME et je les aide à voir où l'IA leur fait gagner du temps. "
    .repeat(10)
    .slice(0, n);

const ids: Record<string, string> = {};
const dossiers: string[] = [];
let valeurAvant: { examen: unknown; autorises: unknown } | null = null;

// État initial des deux réglages (et adresses semées), gardé HORS mémoire : si l'exécution est interrompue (Ctrl-C, kill, crash), le
// démarrage suivant le restitue AVANT de relire quoi que ce soit comme « état initial ».
const FICHIER_ETAT_INITIAL = join(
  process.cwd(),
  ".reviews-media",
  "equipe-examen-etat-initial.json",
);

async function restaurerEtatInterrompu(): Promise<void> {
  let brut: string;
  try {
    brut = await readFile(FICHIER_ETAT_INITIAL, "utf8");
  } catch {
    return;
  }
  const etat = JSON.parse(brut) as { examen: unknown; autorises: unknown; slugs?: string[] };
  await retirerFiches(etat.slugs ?? []);
  await rendreSetting(CLE_EXAMEN, etat.examen);
  await rendreSetting(CLE_AUTORISES, etat.autorises);
  await rm(FICHIER_ETAT_INITIAL, { force: true });
}

async function rendreEtatInitial(): Promise<void> {
  if (valeurAvant) {
    await rendreSetting(CLE_EXAMEN, valeurAvant.examen);
    await rendreSetting(CLE_AUTORISES, valeurAvant.autorises);
    valeurAvant = null;
  }
  await rm(FICHIER_ETAT_INITIAL, { force: true });
}

function surSignal(signal: NodeJS.Signals): void {
  void nettoyer()
    .catch(() => undefined)
    .finally(() => process.exit(signal === "SIGINT" ? 130 : 143));
}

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

async function semerFiche(slug: string, prenom: string): Promise<void> {
  const dossier = await prisma.apporteurReseau.create({
    data: {
      prenom,
      nom: "Exemplaire",
      email: `${prenom.toLowerCase()}.red4z.${Date.now()}@exemple.invalid`,
      emailHash: randomUUID().replaceAll("-", "").padEnd(64, "0"),
    },
    select: { id: true },
  });
  dossiers.push(dossier.id);
  const maintenant = new Date();
  const m = await prisma.teamMember.create({
    data: {
      slug,
      category: "apporteur",
      status: "a_valider",
      firstName: prenom,
      jobTitle: "Je fais connaître Axion-IA.com aux dirigeants de PME",
      bioMd: texte(320),
      languages: ["français"],
      questionnaireVersion: "v2",
      categoryAnswers: {
        commun: { presenteeComme: "collaboratrice" },
        categorie: {
          etape_1_periode: "2009 – 2024",
          etape_1_texte: "Cheffe d'agence dans le négoce de matériaux, à Vénissieux",
          chemin_ia: texte(130),
        },
      },
      citySlug: "lyon",
      departmentCode: "69",
      locationLabel: "Lyon (69)",
      afficherVille: true,
      latitude: 45.76,
      longitude: 4.84,
      publicationConsentAt: maintenant,
      publicationConsentVersion: ACCORD_V2,
      consentSource: "questionnaire",
      photoKind: "reelle",
      photoEtat: "validee",
      photoConsentAt: maintenant,
      photoValideeAt: maintenant,
      photoUrl256: `/api/equipe/photo/${JETON}/256`,
      photoUrl1024: `/api/equipe/photo/${JETON}/1024`,
      apporteurReseauId: dossier.id,
    },
    select: { id: true },
  });
  ids[slug] = m.id;
}

async function semer(): Promise<void> {
  // La ville « lyon » est partagée entre specs : créée si absente, jamais retirée. `createMany` +
  // `skipDuplicates` est atomique (ON CONFLICT DO NOTHING) ; lire puis créer ne l'est pas, et `upsert` à
  // `update` vide non plus avec Prisma 5.
  await prisma.city.createMany({
    data: [
      {
        slug: "lyon",
        name: "Lyon",
        population: 522_000,
        departmentCode: "69",
        departmentName: "Rhône",
        regionSlug: "auvergne-rhone-alpes",
        regionName: "Auvergne-Rhône-Alpes",
        inseeCode: "69123",
        latitude: 45.76,
        longitude: 4.84,
        populationTier: 1,
        priority: 1,
      },
    ],
    skipDuplicates: true,
  });
  const source = await readFile(PHOTO_DEMO);
  await mkdir(RACINE_PHOTOS, { recursive: true });
  for (const nom of nomsPhoto()) {
    const [l, h] = dimensionsDe(nom);
    const image = sharp(source).resize(l, h, { fit: "cover" });
    await writeFile(
      join(RACINE_PHOTOS, nom),
      await (
        nom.endsWith(".avif") ? image.avif({ quality: 40, effort: 0 }) : image.webp()
      ).toBuffer(),
    );
  }
  // Interrupteur ALLUMÉ (avant toute visite de la console : l'application le met en cache 30 s) ; liste des
  // administrateurs autorisés à forcer : VIDE au départ.
  valeurAvant = {
    examen: (await prisma.siteSetting.findUnique({ where: { key: CLE_EXAMEN } }))?.value ?? null,
    autorises:
      (await prisma.siteSetting.findUnique({ where: { key: CLE_AUTORISES } }))?.value ?? null,
  };
  await mkdir(join(process.cwd(), ".reviews-media"), { recursive: true });
  // Écrit AVANT les fiches : une exécution tuée net laisse de quoi retirer les siennes, et elles seules.
  const etat = JSON.stringify({ ...valeurAvant, slugs: [SLUG_A, SLUG_B] });
  await writeFile(FICHIER_ETAT_INITIAL, etat, "utf8");
  await semerFiche(SLUG_A, "Camille");
  await semerFiche(SLUG_B, "Paul");
  const commun = { category: "general" as const, description: "Essai RED-4z (fictif)" };
  await prisma.siteSetting.upsert({
    where: { key: CLE_EXAMEN },
    create: {
      key: CLE_EXAMEN,
      value: { actif: true, depuis: new Date().toISOString() },
      ...commun,
    },
    update: { value: { actif: true, depuis: new Date().toISOString() } },
  });
  await ecrireAutorises([]);
}

async function ecrireAutorises(adminIds: string[]): Promise<void> {
  const commun = { category: "general" as const, description: "Essai RED-4z (fictif)" };
  await prisma.siteSetting.upsert({
    where: { key: CLE_AUTORISES },
    create: { key: CLE_AUTORISES, value: { adminIds }, ...commun },
    update: { value: { adminIds } },
  });
}

async function rendreSetting(cle: string, valeur: unknown): Promise<void> {
  if (valeur === null) await prisma.siteSetting.deleteMany({ where: { key: cle } });
  else await prisma.siteSetting.update({ where: { key: cle }, data: { value: valeur as never } });
}

/** Retire les fiches de ces adresses exactes, avec leurs examens, leur journal et leur dossier. */
async function retirerFiches(slugs: string[]): Promise<void> {
  const fiches = await prisma.teamMember.findMany({
    where: { slug: { in: slugs } },
    select: { apporteurReseauId: true },
  });
  await prisma.teamPageExamen
    .deleteMany({ where: { member: { slug: { in: slugs } } } })
    .catch(() => undefined);
  await prisma.teamMemberEvent
    .deleteMany({ where: { member: { slug: { in: slugs } } } })
    .catch(() => undefined);
  await prisma.teamMember.deleteMany({ where: { slug: { in: slugs } } });
  const aRetirer = [...dossiers, ...fiches.flatMap((f) => f.apporteurReseauId ?? [])];
  await prisma.apporteurReseau.deleteMany({ where: { id: { in: aRetirer } } });
}

async function nettoyer(): Promise<void> {
  await retirerFiches([SLUG_A, SLUG_B]);
  for (const nom of nomsPhoto()) await rm(join(RACINE_PHOTOS, nom), { force: true });
  await rendreEtatInitial();
}

async function connecter(page: Page): Promise<void> {
  try {
    await loginAsAdmin(page);
  } catch (e) {
    if (baseSemeeAttendue()) throw e;
    test.skip(true, "Base non semée : connexion admin impossible.");
  }
}

const fiche = (slug: string): string => `/fr/${ADMIN_PREFIX}/collaborateurs/${ids[slug]}`;

/** Un clic sur « Valider et mettre en ligne », sur la carte de cette fiche (écran « À valider »). */
async function valider(page: Page, slug: string, prenom: string): Promise<void> {
  await page.goto(`/fr/${ADMIN_PREFIX}/collaborateurs/a-valider`, {
    waitUntil: "domcontentloaded",
  });
  // La carte se reconnaît à SA fiche (aperçu de la photo) : un prénom peut être porté par une autre.
  const carte = page
    .locator("article")
    .filter({ has: page.locator(`img[src="/api/admin/equipe/photo/${ids[slug]}"]`) });
  await expect(carte).toContainText(`${prenom} ·`);
  const bouton = carte.getByRole("button", { name: "Valider et mettre en ligne" });
  // La page n'est attendue que jusqu'à `domcontentloaded` : un clic parti avant React est perdu sans un mot.
  await attendreInteractif(bouton);
  await bouton.click();
}

/** Ce que le worker écrit à la fin d'un examen (empreinte du dossier actuel = verdict non périmé). */
async function ecrireVerdict(
  slug: string,
  v: { verdict: "a_refaire" | "bloquee"; raisons?: object[]; codesGardes?: string[] },
): Promise<void> {
  const memberId = ids[slug]!;
  const empreinte = execFileSync(
    "pnpm",
    ["exec", "tsx", "tests/e2e/pages-collaborateurs/empreinte-dossier.ts", memberId],
    { encoding: "utf8", cwd: process.cwd() },
  ).trim();
  // Un échec silencieux du processus enfant donnerait une empreinte vide, donc un état « périmé » trompeur.
  expect(empreinte, "empreinte du dossier non calculée (échec du tsx enfant)").toMatch(
    /^[0-9a-f]{64}$/,
  );
  await prisma.teamPageExamen.updateMany({
    where: { memberId },
    data: {
      etat: "termine",
      verdict: v.verdict,
      tours: 1,
      reprises: 0,
      raisons: v.raisons ?? [],
      codesGardes: v.codesGardes ?? [],
      empreinteDossier: empreinte,
      coutUsd: "0.1700",
      termineLe: new Date(),
    },
  });
}

/** Page jamais mise en ligne : 404, sans redirection. */
async function attendre404(
  request: import("@playwright/test").APIRequestContext,
  slug: string,
): Promise<void> {
  const r = await request.get(`/fr/equipe/${slug}`, { maxRedirects: 0 });
  expect(r.status()).toBe(404);
  expect(r.headers()["location"] ?? "").toBe("");
}

test.describe("examen des pages avant mise en ligne", () => {
  test.describe.configure({ mode: "serial", timeout: 300_000 });
  test.use({ viewport: { width: 1440, height: 900 } });
  test.beforeAll(async () => {
    verifierBaseLocale();
    process.on("SIGINT", surSignal);
    process.on("SIGTERM", surSignal);
    await restaurerEtatInterrompu();
    const tentative = randomUUID().slice(0, 8);
    SLUG_A = `camille-examen-${tentative}`;
    SLUG_B = `paul-examen-${tentative}`;
    await semer();
  });
  test.afterAll(async () => {
    process.off("SIGINT", surSignal);
    process.off("SIGTERM", surSignal);
    await nettoyer();
    await prisma.$disconnect();
  });

  test("scénario 1 : en cours, à refaire, pas de forçage, puis un clic sur « Valider »", async ({
    page,
    request,
  }) => {
    await connecter(page);
    const memberId = ids[SLUG_A]!;
    await attendre404(request, SLUG_A);

    // Passage « à valider » : un examen est en cours.
    await prisma.teamPageExamen.create({
      data: { memberId, declencheur: "a_valider", demandePar: "systeme", etat: "en_cours" },
    });
    const bloc = page.getByRole("region", { name: "Examen avant mise en ligne" });
    // Le serveur garde les interrupteurs 30 s : une page de la console ouverte avant le semis (autre spec, ou
    // tentative précédente qui vient de rendre le réglage) peut encore dire « Éteint ». On relit jusqu'à l'allumage.
    await expect(async () => {
      await page.goto(fiche(SLUG_A), { waitUntil: "domcontentloaded" });
      await expect(bloc).toBeVisible();
      await expect(bloc).not.toContainText("Éteint.", { timeout: 1_000 });
    }).toPass({ timeout: 60_000, intervals: [2_000] });
    await expect(bloc).toContainText("Examen en cours…");

    // Le worker rend « à refaire » avec une raison.
    await ecrireVerdict(SLUG_A, {
      verdict: "a_refaire",
      raisons: [{ section: "presentation", code: "seo_titre_long", gravite: "majeur" }],
    });
    await page.goto(fiche(SLUG_A), { waitUntil: "domcontentloaded" });
    await expect(bloc).toContainText("À refaire");
    await expect(bloc.getByRole("listitem")).toHaveCount(1);
    await expect(bloc).toContainText("coût : 0,17 $");

    // L'examen conseille : aucun bouton « Publier quand même », et l'écran le dit.
    await expect(bloc.getByRole("button", { name: "Publier quand même" })).toHaveCount(0);
    await expect(bloc).toContainText("ils n'empêchent pas la mise en ligne");

    // Même un administrateur autorisé au forçage n'a plus de formulaire : « Valider » suffit.
    const admin = await prisma.adminUser.findUnique({
      where: { email: ADMIN_EMAIL },
      select: { id: true },
    });
    expect(admin, "compte administrateur de l'essai introuvable").not.toBeNull();
    await ecrireAutorises([admin!.id]);
    await page.goto(fiche(SLUG_A), { waitUntil: "domcontentloaded" });
    await expect(bloc.getByRole("form", { name: "Publier quand même" })).toHaveCount(0);
    await valider(page, SLUG_A, "Camille");

    await expect
      .poll(
        async () =>
          (
            await prisma.teamMember.findUnique({
              where: { slug: SLUG_A },
              select: { status: true },
            })
          )?.status,
        { timeout: 30_000 },
      )
      .toBe("publie");
    // Aucun forçage n'est tracé ; le journal de la fiche garde les codes des conseils laissés de côté.
    const trace = await prisma.teamPageExamen.findFirst({
      where: { memberId },
      orderBy: { creeLe: "desc" },
    });
    expect(trace?.forceMotif).toBeNull();
    expect(trace?.forcePar).toBeNull();
    const publication = await prisma.teamMemberEvent.findFirst({
      where: { memberId, action: "publication" },
    });
    expect(publication?.actor).toBe(admin!.id);
    expect(publication?.details).toMatchObject({
      examen: trace!.id,
      conseilsIgnores: ["seo_titre_long"],
    });
    await expect
      .poll(async () => (await request.get(`/fr/equipe/${SLUG_A}`)).status(), { timeout: 30_000 })
      .toBe(200);

    // Rend le cache public comme trouvé : retrait par la console.
    await page.goto(fiche(SLUG_A), { waitUntil: "domcontentloaded" });
    const depublier = page.getByRole("button", { name: "Dépublier maintenant" });
    await attendreInteractif(depublier);
    await depublier.click();
    await expect
      .poll(
        async () =>
          (
            await prisma.teamMember.findUnique({
              where: { slug: SLUG_A },
              select: { status: true },
            })
          )?.status,
        { timeout: 30_000 },
      )
      .toBe("retire");
  });

  test("scénario 2 : retrait demandé, « À vérifier », aucun bouton", async ({ page, request }) => {
    await connecter(page);
    const memberId = ids[SLUG_B]!;
    // Même un administrateur autorisé n'a pas de bouton de forçage.
    const admin = await prisma.adminUser.findUnique({
      where: { email: ADMIN_EMAIL },
      select: { id: true },
    });
    await ecrireAutorises(admin ? [admin.id] : []);
    // Le retrait est réellement posé sur la fiche : la garde se calcule depuis le dossier, pas depuis le test.
    await prisma.teamMember.update({
      where: { id: memberId },
      data: { erasureRequestedAt: new Date() },
    });
    await prisma.teamPageExamen.create({
      data: { memberId, declencheur: "console", demandePar: "systeme", etat: "en_cours" },
    });
    await ecrireVerdict(SLUG_B, { verdict: "bloquee", codesGardes: ["retrait_effacement"] });

    await page.goto(fiche(SLUG_B), { waitUntil: "domcontentloaded" });
    const bloc = page.getByRole("region", { name: "Examen avant mise en ligne" });
    await expect(bloc).toContainText("À vérifier");
    await expect(bloc).not.toContainText("ils n'empêchent pas la mise en ligne");
    await expect(bloc).toContainText("Un retrait ou un effacement est demandé.");
    await expect(bloc.getByRole("button", { name: "Publier quand même" })).toHaveCount(0);
    await expect(bloc.getByRole("form", { name: "Publier quand même" })).toHaveCount(0);
    await attendre404(request, SLUG_B);
  });

  test("scénario 3 : un téléphone dans la présentation bloque toujours le clic", async ({
    page,
    request,
  }) => {
    await connecter(page);
    await prisma.teamMember.update({
      where: { id: ids[SLUG_B]! },
      data: { erasureRequestedAt: null, bioMd: `${texte(320)} 06 12 34 56 78` },
    });
    await valider(page, SLUG_B, "Paul");
    await expect(
      page.getByText("apparaît dans le champ « Présentation »", { exact: false }),
    ).toBeVisible({ timeout: 30_000 });
    const apres = await prisma.teamMember.findUnique({
      where: { slug: SLUG_B },
      select: { status: true },
    });
    expect(apres?.status).toBe("a_valider");
    await attendre404(request, SLUG_B);
  });
});
