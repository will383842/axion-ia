// RETRAIT D'UNE PAGE DE COLLABORATEUR PAR LIEN PERSONNEL (`/fr/equipe/retrait/<jeton>`), sans compte.
// DONNÉES ENTIÈREMENT FICTIVES, base locale, aucun envoi réel.
//
//   retrait partiel (LinkedIn) → la page reste en ligne sans le lien, et le lien personnel sert encore ;
//   retrait total → la page renvoie vers Axion-IA.com, sort de la liste et du plan du site, le lien est mort ;
//   ouvrir le lien ne retire RIEN (les messageries ouvrent les liens toutes seules).
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

import { PrismaClient } from "../../prisma/generated/client/index.js";
import {
  attendreInteractif,
  effacerFiche,
  exigerBaseLocale,
  exigerConfirmation,
  ipDeDocumentation,
  jetonNeuf,
  semerFichePubliee,
  type FichePubliee,
} from "./fixtures/equipe-jeton";

const prisma = new PrismaClient();
const semees: string[] = [];

async function publier(categorie?: "specialiste_ia"): Promise<FichePubliee> {
  const f = await semerFichePubliee(prisma, categorie);
  semees.push(f.id);
  return f;
}

const lire = (id: string) => prisma.teamMember.findUniqueOrThrow({ where: { id } });
const adresse = (jeton: string): string => `/fr/equipe/retrait/${jeton}`;

async function pageEnLigne(request: APIRequestContext, slug: string): Promise<string> {
  const r = await request.get(`/fr/equipe/${slug}`, { maxRedirects: 0 });
  expect(r.status(), "la fiche semée doit être en ligne").toBe(200);
  return r.text();
}

async function retirer(page: Page, choix: RegExp): Promise<void> {
  await attendreInteractif(page.getByRole("button", { name: "Retirer", exact: true }));
  await page.getByRole("radio", { name: choix }).check();
  await page.getByRole("button", { name: "Retirer", exact: true }).click();
}

test.describe("retrait d'une page de collaborateur par lien personnel", () => {
  test.describe.configure({ timeout: 120_000 });
  test.use({ extraHTTPHeaders: ipDeDocumentation() });

  test.beforeAll(() => exigerBaseLocale());
  test.afterAll(async () => {
    for (const id of semees) await effacerFiche(prisma, id);
    await prisma.$disconnect();
  });

  test("LinkedIn seul : la page reste en ligne sans le lien, et le lien personnel sert encore", async ({
    page,
    request,
  }) => {
    const f = await publier("specialiste_ia");
    expect(await pageEnLigne(request, f.slug)).toContain(f.linkedin);

    await page.goto(adresse(f.jeton), { waitUntil: "domcontentloaded" });
    await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute("content", /noindex/);
    await expect(page.locator('meta[name="referrer"]')).toHaveAttribute("content", "no-referrer");
    // Pas de photo sur cette fiche : le choix « photo » n'est pas proposé.
    await expect(page.getByRole("radio")).toHaveCount(2);
    await retirer(page, /Seulement mon lien LinkedIn/);
    await expect(
      page.getByRole("status").filter({ hasText: "Votre lien LinkedIn est retiré" }),
    ).toBeVisible({ timeout: 30_000 });

    expect(await lire(f.id)).toMatchObject({
      status: "publie",
      linkedinUrl: null,
      linkedinConsentAt: null,
    });
    await expect
      .poll(async () => (await pageEnLigne(request, f.slug)).includes(f.linkedin), {
        timeout: 30_000,
        message: "le lien LinkedIn doit disparaître de la page publique",
      })
      .toBe(false);

    // Le lien personnel ouvre encore le formulaire ; LinkedIn n'est plus proposé.
    await page.goto(adresse(f.jeton), { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Retirer ma page web");
    await expect(page.getByRole("radio")).toHaveCount(1);
    // Il sert vraiment encore : la page entière se retire par le même lien (et la liste publique est rendue
    // sans cette fiche fictive aux autres specs).
    await retirer(page, /Toute ma page web/);
    await expect.poll(async () => (await lire(f.id)).status, { timeout: 30_000 }).toBe("retire");
  });

  test("toute la page : ouvrir ne retire rien, confirmer retire partout, le lien ne sert plus", async ({
    page,
    request,
  }) => {
    const f = await publier();
    await pageEnLigne(request, f.slug);

    await page.goto(adresse(f.jeton), { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Retirer ma page web");
    expect((await lire(f.id)).status, "ouvrir le lien ne doit rien retirer").toBe("publie");

    await retirer(page, /Toute ma page web/);
    await exigerConfirmation(page, "Votre page web est retirée du site.");
    expect(await lire(f.id)).toMatchObject({
      status: "retire",
      withdrawnBy: "personne",
      // Republier demandera un NOUVEL accord.
      publicationConsentAt: null,
      showOnMap: false,
      withdrawTokenHash: null,
    });

    // La page a été en ligne : elle garde un renvoi 307 vers le formulaire, sans dire le motif du retrait.
    await expect
      .poll(
        async () => {
          const r = await request.get(`/fr/equipe/${f.slug}`, { maxRedirects: 0 });
          return `${r.status()} ${r.headers()["location"] ?? ""}`;
        },
        { timeout: 30_000 },
      )
      .toBe("307 /fr/contact?depuis=relais-equipe#formulaire");
    // Une adresse jamais en ligne n'est pas renvoyée : 404.
    const inconnue = await request.get("/fr/equipe/adresse-jamais-en-ligne", { maxRedirects: 0 });
    expect(inconnue.status()).toBe(404);
    expect(inconnue.headers()["location"] ?? "").toBe("");

    for (const chemin of ["/fr/equipe", "/sitemaps/equipe.xml"]) {
      await expect
        .poll(async () => (await (await request.get(chemin)).text()).includes(f.slug), {
          timeout: 30_000,
          message: `${chemin} ne doit plus citer la page retirée`,
        })
        .toBe(false);
    }

    await page.goto(adresse(f.jeton), { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ce lien n'est plus valable.");
    const neutre = await page.locator("main").innerText();

    // Un lien inventé donne exactement la même page.
    await page.goto(adresse(jetonNeuf()), { waitUntil: "domcontentloaded" });
    await expect(page.locator("main")).toHaveText(neutre, { useInnerText: true });
    await expect(page.getByRole("radio")).toHaveCount(0);
  });
});
