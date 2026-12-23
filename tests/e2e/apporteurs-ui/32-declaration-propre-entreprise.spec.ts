// Parcours 32 — un apporteur ne peut pas présenter SA PROPRE entreprise (même SIREN que son dossier), par
// l'espace, siège comme autre établissement. Données fictives, bac à sable.
// Les parcours 27 (f) et 31 (d) couvrent le même refus par la page publique et par l'équipe ; ici, c'est la
// déclaration faite par l'apporteur lui-même.
import { expect, test, type Page } from "@playwright/test";
import { PrismaClient } from "../../../prisma/generated/client/index.js";
import { sauterSansBacASable } from "./outillage/bac-a-sable";
import {
  aujourdhuiParis,
  emailsCaptures,
  fileEmailsDisponible,
  refuserCookies,
  remplirPersonneEtAdresse,
  sirenUnique,
  siretDe,
} from "./outillage/aides";
import { apporteurMonde, type ApporteurMonde } from "./outillage/campagne";

test.describe.configure({ timeout: 300_000 });

sauterSansBacASable();
test.use({ viewport: { width: 1280, height: 900 } });

const prisma = new PrismaClient();
const SIREN = sirenUnique();
const NOM = `Entreprise Propre Fictive ${Date.now()}`;

/** Un autre établissement du même SIREN : SIRET différent, clé de Luhn valide. */
function autreEtablissement(siren: string, premier: string): string {
  const luhn = (x: string): boolean =>
    [...x].reverse().reduce((s, c, i) => {
      const d = Number(c) * (i % 2 === 1 ? 2 : 1);
      return s + (d > 9 ? d - 9 : d);
    }, 0) %
      10 ===
    0;
  for (let i = Number(premier.slice(9)) + 1; i < 100_000; i += 1) {
    const siret = `${siren}${String(i).padStart(5, "0")}`;
    if (luhn(siret)) return siret;
  }
  throw new Error("aucun second SIRET de test");
}

let a: ApporteurMonde;

async function declarer(page: Page, siret: string): Promise<void> {
  await page.goto(`${a.lien}/entreprises`, { waitUntil: "domcontentloaded" });
  await refuserCookies(page);
  await page.locator('input[name="siret"]').fill(siret);
  await page.locator('input[name="denomination"]').fill(NOM);
  await remplirPersonneEtAdresse(page);
  await page.locator('input[name="personneFonction"]').fill("Directrice");
  await page.locator('input[name="personneEmail"]').fill("contact.fictif@exemple.invalid");
  await page.locator('input[name="personneTelephone"]').fill("0639980001");
  await page.locator('input[name="dateContact"]').fill(aujourdhuiParis());
  await page.locator('input[name="prevenue"]').check();
  await page.getByRole("button", { name: "Déclarer cette entreprise" }).click();
}

test.describe("@apporteur parcours 32 — sa propre entreprise", () => {
  test.beforeAll(() => {
    a = apporteurMonde("propre-entreprise", { siren: SIREN });
  });
  test.afterAll(() => prisma.$disconnect());

  test("32.1 le siège puis un autre établissement : refus neutre, rien n'est enregistré ni envoyé", async ({
    page,
  }) => {
    const siege = siretDe(SIREN);
    for (const siret of [siege, autreEtablissement(SIREN, siege)]) {
      await declarer(page, siret);
      const refus = page.getByRole("alert").filter({
        hasText: "Nous ne pouvons pas enregistrer cette déclaration telle quelle.",
      });
      await expect(refus, siret).toBeVisible({ timeout: 60_000 });
      // Refus NEUTRE : il ne dit pas pourquoi, et il donne une issue.
      await expect(refus).not.toContainText(/SIREN|votre (propre )?(entreprise|société)/i);
      await expect(refus).toContainText("contact@axion-ia.com");
      await expect(page.getByText("Déclaration reçue")).toHaveCount(0);
    }
    expect(await prisma.presentationEntreprise.count({ where: { apporteurId: a.id } })).toBe(0);
    if (fileEmailsDisponible()) expect(await emailsCaptures(NOM)).toHaveLength(0);

    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page.getByText(NOM)).toHaveCount(0);
  });
});
