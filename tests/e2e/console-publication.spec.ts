// MISE EN LIGNE D'UNE PAGE DE COLLABORATEUR (PUB-1a), COMME UN VRAI UTILISATEUR DANS UN NAVIGATEUR.
// DONNÉES ENTIÈREMENT FICTIVES — aucune requête vers la production, aucun envoi réel.
//
//   graine : fiche « à valider » (Ombeline, Lyon, 69), liée à un dossier fictif, photo validée, accord v2 ;
//   console : « Valider et mettre en ligne » ;
//   public : la page répond 200, robots `index` (pas `noindex`), plan du site, liste et carte la montrent.
//
// Pré-requis : serveur sur une base SEMÉE, `E2E_BASE_URL` posé (comme `apporteur-parcours-complet`).
//
// ⚠️ Préfixe `console-` et non `equipe-` : la tranche de `equipe-examen` allume l’interrupteur de l’examen, que
// l’application garde 30 s en mémoire. Ce spec a besoin qu’il soit éteint : il joue sur un autre serveur.
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";

import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import sharp from "sharp";

import { PrismaClient } from "../../prisma/generated/client/index.js";
import { ADMIN_PREFIX, baseSemeeAttendue, loginAsAdmin } from "./fixtures/admin-auth";
import { attendreInteractif } from "./fixtures/equipe-jeton";

const prisma = new PrismaClient();

// Prénom propre à ce spec : « Camille » est aussi semé par 16.7 (apporteurs-ui) et equipe-examen, dans la même
// tranche ; la liste « À valider » (updatedAt croissant) mettait leur fiche avant celle-ci.
const PRENOM = "Ombeline";
const PREFIXE_SLUG = "ombeline-lyon-";
// Adresse PROPRE À CHAQUE TENTATIVE, tirée dans `beforeAll`. Le retrait final laisse une empreinte de l'adresse
// (`team_member_redirections`, jamais supprimée) : elle répond ensuite 307, plus jamais 404. Avec une adresse
// fixe, aucune reprise ne pouvait donc passer.
let SLUG = "";
/** 32 caractères hexadécimaux : la route photo refuse tout autre jeton (404). */
const JETON = randomUUID().replaceAll("-", "");
const ACCORD_V2 = "team-publication-apporteur-v2";
const PHOTO_DEMO = join(
  process.cwd(),
  "public/images/axion-ia-williams-jullin-discussion-atelier-bureau-thumb.webp",
);

/** Même résolution que `racinePublique()` (hors production : `.reviews-media/equipe`). */
const RACINE_PHOTOS = resolve(
  process.env["TEAM_PHOTO_PUBLIC_PATH"] ?? join(process.cwd(), ".reviews-media", "equipe"),
);

const texte = (n: number): string =>
  "Je rencontre des dirigeants de PME et je les aide à voir où l'IA leur fait gagner du temps. "
    .repeat(10)
    .slice(0, n);

let dossierId = "";
/** `<jeton>-p1024[-l].avif|webp`, `-p640`, `-c256` (carré), plus `-256.webp` et `-1024.webp` hérités. */
function nomsPhoto(): string[] {
  const noms = [`${JETON}-256.webp`, `${JETON}-1024.webp`];
  for (const gabarit of ["p1024", "p640", "c256"]) {
    for (const format of ["avif", "webp"]) {
      for (const logo of ["", "-l", "-l2"]) noms.push(`${JETON}-${gabarit}${logo}.${format}`);
    }
  }
  return noms;
}

function dimensionsDe(nom: string): [number, number] {
  if (nom.includes("-p1024") || nom.endsWith("-1024.webp")) return [1024, 1280];
  if (nom.includes("-p640")) return [640, 800];
  return [256, 256];
}

async function semer(): Promise<void> {
  // La console recalcule le lieu côté serveur depuis la table des villes : sans « lyon », la validation est refusée.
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
  const dossier = await prisma.apporteurReseau.create({
    data: {
      prenom: PRENOM,
      nom: "Exemplaire",
      email: `ombeline.pub1a.${Date.now()}@exemple.invalid`,
      emailHash: randomUUID().replaceAll("-", "").padEnd(64, "0"),
    },
    select: { id: true },
  });
  dossierId = dossier.id;

  const source = await readFile(PHOTO_DEMO);
  await mkdir(RACINE_PHOTOS, { recursive: true });
  // Les 20 noms de fichiers de la photo (12 variantes + 6 anciennes `-l` + 2 hérités), mêmes noms que `tousLesNomsDisque` : la page
  // publique demande les variantes AVIF et WebP, pas seulement les fichiers hérités.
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

  const maintenant = new Date();
  await prisma.teamMember.create({
    data: {
      slug: SLUG,
      category: "apporteur",
      status: "a_valider",
      firstName: PRENOM,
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
      // Sans CARTE-1, la carte lit encore les coordonnées.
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
      apporteurReseauId: dossierId,
    },
  });
}

/** Retire aussi la fiche laissée par une exécution interrompue : le préfixe est propre à ce spec. */
async function nettoyer(): Promise<void> {
  await prisma.teamMemberEvent
    .deleteMany({ where: { member: { slug: { startsWith: PREFIXE_SLUG } } } })
    .catch(() => undefined);
  await prisma.teamMember.deleteMany({ where: { slug: { startsWith: PREFIXE_SLUG } } });
  if (dossierId) await prisma.apporteurReseau.deleteMany({ where: { id: dossierId } });
  for (const nom of nomsPhoto()) await rm(join(RACINE_PHOTOS, nom), { force: true });
}

async function retirerParLaConsole(page: Page, request: APIRequestContext): Promise<void> {
  const fiche = await prisma.teamMember.findUnique({
    where: { slug: SLUG },
    select: { id: true, status: true },
  });
  if (!fiche || fiche.status !== "publie") return;
  await page.goto(`/fr/${ADMIN_PREFIX}/collaborateurs/${fiche.id}`, {
    waitUntil: "domcontentloaded",
  });
  const depublier = page.getByRole("button", { name: "Dépublier maintenant" });
  await attendreInteractif(depublier);
  await depublier.click();
  await expect
    .poll(
      async () =>
        (await prisma.teamMember.findUnique({ where: { slug: SLUG }, select: { status: true } }))
          ?.status,
      { timeout: 30_000 },
    )
    .toBe("retire");
  await expect
    .poll(
      async () => (await (await request.get("/fr/equipe")).text()).includes(`/fr/equipe/${SLUG}`),
      {
        timeout: 30_000,
        message: "la liste publique ne doit plus montrer la fiche retirée",
      },
    )
    .toBe(false);
}

test.describe("mise en ligne d'une page de collaborateur", () => {
  // Budget déclaré : la connexion admin (Argon2id) seule peut dépasser les 30 s par défaut sous quatre workers.
  test.describe.configure({ timeout: 300_000 });
  test.use({ viewport: { width: 1440, height: 900 } });
  test.beforeAll(async () => {
    await nettoyer();
    SLUG = `${PREFIXE_SLUG}${randomUUID().slice(0, 8)}`;
    await semer();
  });
  test.afterAll(async () => {
    await nettoyer();
    await prisma.$disconnect();
  });

  test("Will valide : la page est en ligne, indexable, dans le plan du site, la liste et la carte", async ({
    page,
    request,
  }) => {
    try {
      await loginAsAdmin(page);
    } catch (e) {
      if (baseSemeeAttendue()) throw e;
      test.skip(true, "Base non semée : connexion admin impossible.");
    }

    // Avant : l'adresse n'a jamais été en ligne : 404, sans redirection.
    const avant = await request.get(`/fr/equipe/${SLUG}`, { maxRedirects: 0 });
    expect(avant.status()).toBe(404);
    expect(avant.headers()["location"] ?? "").toBe("");

    await page.goto(`/fr/${ADMIN_PREFIX}/collaborateurs/a-valider`, {
      waitUntil: "domcontentloaded",
    });
    const fiche = page.locator("article").filter({ hasText: PRENOM });
    await expect(fiche).toBeVisible();
    const valider = fiche.getByRole("button", { name: "Valider et mettre en ligne" });
    // Un clic parti avant que React ait pris la main est perdu sans un mot.
    await attendreInteractif(valider);
    await valider.click();
    // Le message de succès disparaît quand la liste « À valider » se recharge (la fiche en sort) : la preuve
    // est l'état de la fiche en base, puis ce que voit le public.
    try {
      await expect
        .poll(
          async () =>
            (
              await prisma.teamMember.findUnique({
                where: { slug: SLUG },
                select: { status: true },
              })
            )?.status,
          { timeout: 30_000 },
        )
        .toBe("publie");
    } catch (e) {
      const refus = await fiche
        .getByRole("alert")
        .allInnerTexts()
        .catch(() => []);
      throw new Error(
        `la fiche n'est pas passée à « publie » ; message de la console : ${refus.join(" | ") || "(aucun)"}`,
        { cause: e },
      );
    }

    try {
      // La page : 200, `index` et pas `noindex`.
      const reponse = await request.get(`/fr/equipe/${SLUG}`);
      expect(reponse.status()).toBe(200);
      const html = await reponse.text();
      const robots = html.match(/<meta name="robots" content="([^"]*)"/)?.[1] ?? "";
      expect(robots).toContain("index");
      expect(robots).not.toContain("noindex");

      // Le plan du site.
      const plan = await request.get("/sitemaps/equipe.xml");
      expect(plan.status()).toBe(200);
      expect(await plan.text()).toContain(`/fr/equipe/${SLUG}`);

      // La liste ET la carte.
      const liste = await (await request.get("/fr/equipe")).text();
      const liens = liste.match(new RegExp(`href="/fr/equipe/${SLUG}"`, "g")) ?? [];
      expect(liens.length).toBeGreaterThanOrEqual(2);
    } finally {
      // Le test rend la base et le cache comme il les a trouvés : la fiche est retirée PAR LA CONSOLE (ce qui
      // invalide la liste publique). Sans cela, la page en cache garderait le lien vers une photo qui n'existe
      // plus, et le test voisin `public-routes` verrait un 404 sur `/fr/equipe`.
      await retirerParLaConsole(page, request);
    }
  });
});
