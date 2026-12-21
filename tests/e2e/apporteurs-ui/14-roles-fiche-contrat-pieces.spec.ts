// Parcours 14 — les six rôles de la console devant UNE fiche d'apporteur à vérifier : données
// personnelles, contrat signé, pièces justificatives, et ce que chaque rôle peut ou ne peut pas faire.
// Règle 2 (Williams, 04/12/2026) : qualité et secrétariat LISENT le contrat et les pièces, n'écrivent
// jamais ; `reader` et `editor` ne lisent aucune donnée personnelle.
//
// Pour chaque rôle, un compte FICTIF est créé en base locale (mot de passe connu, 2FA active avec un secret fictif) et la
// connexion se fait par l'écran. Les refus sont vérifiés par leur EFFET (base et file d'e-mails
// inchangées), jamais par le seul message. Aucun e-mail réel : les tâches restent dans la file BullMQ
// du Redis local, sans worker.
import { expect, test, type Page } from "@playwright/test";
import { sauterSansBacASable } from "./outillage/bac-a-sable";
import { ADMIN_PREFIX, loginAsAdmin } from "../fixtures/admin-auth";
import { refuserCookies } from "./outillage/aides";
import {
  apporteurMonde,
  capturer,
  compteAdmin,
  contratFictif,
  etatApporteur,
  pieceFictive,
  type ApporteurMonde,
  type RoleAdmin,
} from "./outillage/campagne";
import { emailsCaptures, r2Disponible } from "./outillage/aides";

test.describe.configure({ timeout: 300_000 });
sauterSansBacASable();
test.use({ viewport: { width: 1280, height: 900 } });
// Le contrat signé et les pièces vivent dans le stockage R2 : sans lui (Gate B), le décor ne peut pas être
// posé et les routes PDF ne peuvent rien servir. Le parcours entier en dépend, il est sauté en bloc.
test.skip(
  !r2Disponible(),
  "R2_* absent (Gate B n'a pas de stockage R2) : contrat et pièces impossibles à déposer et à relire",
);

const MASQUE = "Réservé aux rôles autorisés";

interface Cas {
  role: RoleAdmin;
  lit: boolean; // données personnelles, contrat, pièces
  engage: boolean; // contresigner, décider, juger, déposer
  corrige: boolean; // « Corriger les coordonnées » (super_admin seul)
}
const CAS: Cas[] = [
  { role: "super_admin", lit: true, engage: true, corrige: true },
  { role: "admin", lit: true, engage: true, corrige: false },
  { role: "responsable_qualite", lit: true, engage: false, corrige: false },
  { role: "secretaire", lit: true, engage: false, corrige: false },
  { role: "editor", lit: false, engage: false, corrige: false },
  { role: "reader", lit: false, engage: false, corrige: false },
];

let ap: ApporteurMonde;
let pieceId: string;
const fiche = (): string => `/fr/${ADMIN_PREFIX}/apporteurs/${ap.id}`;

async function ouvrirFiche(page: Page, role: RoleAdmin): Promise<void> {
  const c = compteAdmin(role);
  await refuserCookies(page);
  await loginAsAdmin(page, { email: c.email, password: c.motDePasse, sansCachePartage: true });
  await page.goto(fiche(), { waitUntil: "domcontentloaded" });
  // La fiche est rendue côté serveur : l'adresse de l'apporteur ou son masque doit apparaître.
  await expect(page.locator("main")).toContainText(/E-mail/, { timeout: 120_000 });
}

test.describe.serial("@apporteur parcours 14 — rôles devant une fiche", () => {
  test.beforeAll(() => {
    ap = apporteurMonde("roles", { statut: "a_verifier" });
    contratFictif(ap.id);
    pieceFictive(ap.id, "rib");
    pieceId = pieceFictive(ap.id, "identite");
  });

  // Une seule connexion par rôle : le limiteur de débit de la connexion admin refuse « Trop de
  // tentatives » au-delà de quelques essais, et chaque test rejouait la connexion.
  for (const c of CAS) {
    test(`14.${c.role} : ${c.lit ? "lit les données, le contrat et les pièces" : "ne lit rien de personnel"}, ${c.engage ? "peut engager" : "ne peut rien engager"}`, async ({
      page,
    }) => {
      await ouvrirFiche(page, c.role);
      const main = page.locator("main");

      await test.step("lecture de la fiche", async () => {
        const liensContrat = page.locator('main a[href*="/contrat?quel="]');
        const liensPieces = page.locator('main a[href*="/pieces/"]');
        if (c.lit) {
          await expect(main).toContainText(ap.email);
          await expect(main).not.toContainText(MASQUE);
          // Le lien d'une pièce n'est plus dans la page : il vit dans la visionneuse (`dialog`), qu'ouvre
          // le bouton « Agrandir ». On l'ouvre, on lit le lien, on referme (Échap).
          const agrandir = page.getByRole("button", { name: "Agrandir", exact: true });
          // La visionneuse est chargée côté client (`dynamic`, `ssr: false`) : on attend le bouton.
          await expect(agrandir.first()).toBeVisible({ timeout: 60_000 });
          await agrandir.first().click();
          await expect(page.locator('dialog[open] a[href*="/pieces/"]').first()).toBeVisible();
          await page.keyboard.press("Escape");
        } else {
          // Ni l'e-mail, ni le téléphone, ni l'adresse postale : le masque à leur place.
          await expect(main).not.toContainText(ap.email);
          expect((await main.innerText()).split(MASQUE).length - 1).toBeGreaterThanOrEqual(3);
          // Preuve que la fiche est chargée avant de compter zéro : les masques sont déjà comptés
          // ci-dessus (≥ 3), et l'onglet des pièces nomme les types de pièce.
          await expect(main).toContainText(MASQUE);
          await expect(liensPieces).toHaveCount(0);
          await expect(page.getByRole("button", { name: "Agrandir", exact: true })).toHaveCount(0);
        }
        await capturer(page, `14-${c.role}-lecture`);
        // Les deux liens du contrat vivent dans l'onglet « Contrat » de la fiche, pas dans l'onglet
        // ouvert par défaut : on l'ouvre (`?onglet=contrat`), puis on revient à la fiche pour la suite.
        await page.goto(`${fiche()}?onglet=contrat`, { waitUntil: "domcontentloaded" });
        await expect(main).toContainText(/Contrat/, { timeout: 120_000 });
        if (c.lit) await expect(liensContrat).toHaveCount(2);
        else await expect(liensContrat).toHaveCount(0);
        await page.goto(fiche(), { waitUntil: "domcontentloaded" });
        await expect(main).toContainText(/E-mail/, { timeout: 120_000 });
      });

      await test.step("routes du contrat et de la pièce", async () => {
        for (const url of [
          `${fiche()}/contrat?quel=apporteur`,
          `${fiche()}/contrat?quel=signe`,
          `${fiche()}/pieces/${pieceId}`,
        ]) {
          const r = await page.request.get(url);
          if (c.lit) {
            expect(r.status(), url).toBe(200);
            expect(r.headers()["content-type"], url).toContain("application/pdf");
          } else {
            expect(r.status(), url).toBe(403);
            expect(r.headers()["content-type"] ?? "", url).not.toContain("application/pdf");
          }
        }
      });

      await test.step("« Corriger les coordonnées » : super_admin seul", async () => {
        const lien = page.getByText("Corriger les coordonnées");
        // La fiche doit être chargée avant de compter zéro (sinon 0 par absence de rendu).
        await expect(main).toContainText(/E-mail/);
        if (c.corrige) await expect(lien).toHaveCount(1);
        else await expect(lien).toHaveCount(0);
      });

      if (c.lit && !c.engage) {
        await test.step("pas de geste d'engagement : aucun bouton de décision, de jugement ni de dépôt", async () => {
          // Depuis la refonte, la fiche ne MONTRE plus ces boutons à qui ne peut pas engager (avant, ils
          // étaient visibles et refusés au clic par le serveur). Le refus serveur reste couvert par les
          // tests d'actions ; ici on vérifie ce que voit la personne, et que rien n'a bougé.
          const avant = etatApporteur(ap.id);
          // La fiche est chargée (la visionneuse des pièces, côté client, a son bouton) : sans cette
          // preuve, « 0 bouton » serait vrai d'une page encore vide.
          await expect(
            page.getByRole("button", { name: "Agrandir", exact: true }).first(),
          ).toBeVisible({
            timeout: 60_000,
          });
          await expect(page.getByRole("button", { name: "À compléter", exact: true })).toHaveCount(
            0,
          );
          await expect(page.getByRole("button", { name: /^Marquer conforme/ })).toHaveCount(0);
          await expect(page.locator("label", { hasText: "Choisir un fichier" })).toHaveCount(0);
          const apres = etatApporteur(ap.id);
          expect(apres.statut).toBe(avant.statut);
          expect(apres.pieces).toEqual(avant.pieces);
          expect(await emailsCaptures(ap.email)).toHaveLength(0);
          await capturer(page, `14-${c.role}-refus-ecriture`);
        });
      }
    });
  }

  test("14.sans-session : contrat et pièce ne sont jamais servis à un visiteur non connecté", async ({
    playwright,
  }) => {
    const anonyme = await playwright.request.newContext({
      baseURL: process.env["E2E_BASE_URL"] ?? "http://localhost:3000",
    });
    try {
      for (const url of [`${fiche()}/contrat?quel=apporteur`, `${fiche()}/pieces/${pieceId}`]) {
        const r = await anonyme.get(url, { maxRedirects: 0 });
        expect(r.status(), url).not.toBe(200);
        expect(r.headers()["content-type"] ?? "", url).not.toContain("application/pdf");
      }
    } finally {
      await anonyme.dispose();
    }
  });
});
