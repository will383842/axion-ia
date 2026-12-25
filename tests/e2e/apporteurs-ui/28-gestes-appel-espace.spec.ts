// Parcours 28 — les gestes de la carte « appel réel » de l'espace, PAR L'INTERFACE (bac à sable local).
// Le vrai moteur est branché : prise → essai → 2e essai → contact, heure passée (avant et pendant l'ouverture d'un
// formulaire), à 360 px puis à 1280 px, avec un contrôle axe. Aucun interrupteur n'est posé : la page s'ouvre
// parce qu'une demande « appel_v4 » existe ; sans elle, elle reste le 404 neutre d'aujourd'hui.
// Données fictives ; aucun e-mail réel. Aides propres à ce parcours : `outillage/monde-appel.ts`.
import { execFileSync } from "node:child_process";

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { sauterSansBacASable } from "./outillage/bac-a-sable";
import { capture, refuserCookies, semer, type ApporteurSeme } from "./outillage/aides";

test.describe.configure({ timeout: 300_000 });
sauterSansBacASable();

interface Ligne {
  appelEtat: string | null;
  appelProlongations: number | null;
  regime: string | null;
  appelContactId: string | null;
  journal: string[];
  /** Traces d'équipe écrites par les gestes (actions seulement : jamais une donnée du client). */
  traces: string[];
  /** Lignes du journal que le moteur a retenues (une ligne tardive reste écrite mais « non retenue »). */
  retenues: string[];
}
function monde<T>(commande: string, arg: Record<string, unknown> = {}): T {
  const sortie = execFileSync(
    "npx",
    ["tsx", "tests/e2e/apporteurs-ui/outillage/monde-appel.ts", commande, JSON.stringify(arg)],
    { encoding: "utf8" },
  );
  return JSON.parse(sortie.trim().split("\n").pop()!) as T;
}
const nouvelleDemande = (apporteurId: string, minutes = 120) =>
  monde<{ id: string; entreprise: string }>("demande", { apporteurId, minutes });
const lireLigne = (demandeId: string) => monde<Ligne>("lire", { demandeId });

const carte = (page: Page, entreprise: string) =>
  page.locator("section[id^='demande-']").filter({ hasText: entreprise });

async function sansDebordement(page: Page): Promise<void> {
  const ecart = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(ecart).toBeLessThanOrEqual(0);
}
async function axe(page: Page): Promise<void> {
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(
    r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`),
  ).toEqual([]);
}
/** Jamais de mot technique ou juridique, et pas de débordement. */
async function ecranPropre(page: Page, c: ReturnType<typeof carte>): Promise<void> {
  const texte = await c.innerText();
  for (const interdit of [
    /\bundefined\b/,
    /\bNaN\b/,
    /\[object Object\]/,
    /appel_v4/,
    /regime|régime/i,
  ])
    expect(texte).not.toMatch(interdit);
  // Le geste « Écrire au client » existe (moteur branché) : au plus UN bouton qui l'ouvre ; la feuille reste fermée,
  // donc « Envoyer le message » n'est jamais à l'écran.
  expect(await c.getByRole("button", { name: "Écrire au client" }).count()).toBeLessThanOrEqual(1);
  await expect(c.getByRole("button", { name: "Envoyer le message" })).toHaveCount(0);
  await sansDebordement(page);
}

for (const largeur of [360, 1280] as const) {
  test.describe.serial(`@apporteur parcours 28 — gestes d'appel à ${largeur} px`, () => {
    test.use({ viewport: { width: largeur, height: largeur === 360 ? 740 : 900 } });
    let ap: ApporteurSeme;

    test.beforeAll(() => {
      ap = semer(`appel-ui-${largeur}`);
    });

    test("sans demande appel_v4, l'espace est celui d'aujourd'hui : aucune carte d'appel", async ({
      page,
    }) => {
      // Le lien est bon (l'accueil s'ouvre). Selon les interrupteurs déjà posés dans la base (d'autres parcours les
      // laissent allumés), « Demandes reçues » est le 404 neutre ou la liste vide : jamais une carte d'appel.
      expect((await page.goto(ap.lien, { waitUntil: "networkidle" }))?.status()).toBe(200);
      const r = await page.goto(`${ap.lien}/demandes`, { waitUntil: "networkidle" });
      expect([200, 404]).toContain(r?.status());
      await expect(page.locator("section[id^='demande-']")).toHaveCount(0);
      await expect(page.getByRole("button", { name: "Je prends" })).toHaveCount(0);
    });

    test("prise, essai, 2e essai, contact", async ({ page }) => {
      const d = nouvelleDemande(ap.id);
      await page.goto(`${ap.lien}/demandes`, { waitUntil: "networkidle" });
      await refuserCookies(page);
      const c = carte(page, "Demande reçue");
      // À prendre : un seul bouton principal, le délai restant en clair, pas encore de coordonnées.
      await expect(c.getByRole("button", { name: "Je prends" })).toBeVisible();
      // « dans 2 h », « dans 45 min » ou « dans 3 jours » (espaces insécables)
      await expect(c.getByText(/dans \d+\s(h|min|jours)/)).toBeVisible();
      await expect(c.getByText(d.entreprise)).toHaveCount(0);
      await ecranPropre(page, c);
      await axe(page);
      await capture(page, `28-${largeur}-a-prendre`);

      // Prise (double clic : une seule prise)
      await c.getByRole("button", { name: "Je prends" }).dblclick();
      await expect(page).toHaveURL(/fait=(pris|deja)/);
      await expect(page.getByRole("status").filter({ hasText: "C'est à vous" })).toBeVisible();
      await expect(c.getByText(d.entreprise)).toBeVisible();
      expect(lireLigne(d.id)).toMatchObject({ appelEtat: "option", appelProlongations: 0 });
      expect(lireLigne(d.id).traces).toEqual(["demande.appel_prise"]);
      await ecranPropre(page, c);
      await axe(page);
      await capture(page, `28-${largeur}-prise`);

      // 1er essai
      await c.getByRole("button", { name: "J'ai essayé, pas de réponse" }).click();
      await page.getByRole("radio", { name: "Par téléphone" }).check();
      // Double clic : un seul essai noté (la clé d'envoi de la feuille le garantit)
      await page.getByRole("button", { name: "Noter mon essai" }).dblclick();
      await expect(page).toHaveURL(/fait=(essai|deja)/);
      await expect(
        page.getByRole("status").filter({ hasText: /Essai noté|Déjà enregistré/ }),
      ).toBeVisible();
      expect(lireLigne(d.id)).toMatchObject({ appelEtat: "essai", appelProlongations: 1 });
      expect(lireLigne(d.id).retenues).toEqual(["essai"]);
      expect(lireLigne(d.id).traces).toEqual(["demande.appel_essai", "demande.appel_prise"]);
      await ecranPropre(page, c);
      await axe(page);
      await capture(page, `28-${largeur}-essai`);

      // 2e essai : seulement après l'heure limite de départ
      monde("departPasse", { demandeId: d.id });
      await page.goto(`${ap.lien}/demandes`, { waitUntil: "networkidle" });
      await c.getByRole("button", { name: "J'ai essayé, pas de réponse" }).click();
      await page.getByRole("radio", { name: "Par SMS" }).check();
      await page.getByRole("button", { name: "Noter mon essai" }).click();
      await expect(page).toHaveURL(/fait=essai/);
      await expect(page.getByRole("status").filter({ hasText: "Essai noté" })).toBeVisible();
      expect(lireLigne(d.id)).toMatchObject({ appelProlongations: 2 });
      await ecranPropre(page, c);

      // Contact
      await c.getByRole("button", { name: "J'ai parlé au client" }).click();
      await page.getByRole("radio", { name: "Au téléphone" }).check();
      await page.getByRole("radio", { name: "Être rappelé" }).check();
      await page.getByRole("checkbox", { name: /Je confirme/ }).check();
      // Double clic : un seul contact noté
      await page.getByRole("button", { name: "Enregistrer" }).dblclick();
      await expect(page).toHaveURL(/fait=(contact|deja)/);
      await expect(
        page.getByRole("status").filter({ hasText: "C'est noté, merci." }),
      ).toBeVisible();
      const fin = lireLigne(d.id);
      expect(fin.retenues).toEqual(["contact", "essai", "essai"]);
      expect(fin.traces).toContain("demande.appel_contact");
      // Après un contact noté, les coordonnées restent visibles (règle unique `coordonneesMasquees`)
      await expect(c.getByText(d.entreprise)).toBeVisible();
      await ecranPropre(page, c);
      await axe(page);
      await capture(page, `28-${largeur}-contact`);
    });

    test("heure passée : la carte dit « trop tard » ; un formulaire ouvert avant l'heure est refusé avec un bandeau", async ({
      page,
    }) => {
      // (1) Heure passée avant l'ouverture de la page
      const d1 = nouvelleDemande(ap.id);
      monde("echeance", { demandeId: d1.id, minutes: 5 });
      await page.goto(`${ap.lien}/demandes`, { waitUntil: "networkidle" });
      await refuserCookies(page);
      const c1 = carte(page, "Demande reçue").filter({ hasText: /Trop tard|Délai passé/ });
      await expect(c1.first()).toBeVisible();
      await expect(c1.first().getByRole("button", { name: "Je prends" })).toHaveCount(0);
      await ecranPropre(page, c1.first());
      await axe(page);
      expect(lireLigne(d1.id).appelEtat).toBeNull();

      // (2) Heure passée PENDANT que le formulaire est ouvert : le moteur refuse, le bandeau le dit
      const d2 = nouvelleDemande(ap.id);
      await page.goto(`${ap.lien}/demandes`, { waitUntil: "networkidle" });
      const c2 = page.locator(`#demande-${d2.id}`);
      await c2.getByRole("button", { name: "Je prends" }).click();
      await expect(page.getByRole("status").filter({ hasText: "C'est à vous" })).toBeVisible();
      await c2.getByRole("button", { name: "J'ai parlé au client" }).click();
      await page.getByRole("radio", { name: "Au téléphone" }).check();
      await page.getByRole("radio", { name: "Être rappelé" }).check();
      await page.getByRole("checkbox", { name: /Je confirme/ }).check();
      monde("echeance", { demandeId: d2.id, minutes: 5 });
      await page.getByRole("button", { name: "Enregistrer" }).click();
      await expect(page).toHaveURL(/refus=trop_tard/);
      await expect(page.getByRole("alert").filter({ hasText: "Trop tard" })).toBeVisible();
      // Le moteur garde une trace du clic tardif, mais ne le retient pas : aucun contact n'est noté.
      const tardif = lireLigne(d2.id);
      expect(tardif.retenues).toEqual([]);
      expect(tardif.appelContactId).toBeNull();
      await ecranPropre(page, page.locator(`#demande-${d2.id}`));
      await axe(page);
      await capture(page, `28-${largeur}-trop-tard`);
    });
  });
}
