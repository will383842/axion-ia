// A3 — RELANCES par le passage automatique (dates simulées dans la base d'essai) : Kbis (demande puis relance J+7)
// et pièces de vigilance (demande puis relance J+15). Le passage est lancé comme le fait le worker ; les e-mails
// sont envoyés par le worker local vers le puits SMTP.
import { expect, test } from "@playwright/test";
import { ADMIN_PREFIX, loginAsAdmin } from "../fixtures/admin-auth";
import { apporteurMonde, monde as mondeUi } from "../apporteurs-ui/outillage/campagne";
import {
  attendreMail,
  capturerMail,
  mailsDe,
  mondeEmails,
  verifierMail,
  viderLimiteurs,
} from "./outillage/puits";

test.skip(
  !process.env["APPORTEUR_BAC_A_SABLE"],
  "bac à sable local seulement : APPORTEUR_BAC_A_SABLE=1",
);
test.describe.configure({ timeout: 600_000 });

// Registre « muet » pour le processus du passage : le certificat des faux services n'est pas annoncé à Node.
const REGISTRE_MUET = {
  NODE_EXTRA_CA_CERTS: "/root/.ccr/ca-bundle.crt",
  APPORTEURS_KBIS_AUTO: "true",
};

test("A3a relances Kbis : demande automatique puis relance à J+7", async ({ browser }) => {
  await viderLimiteurs();
  const ap = mondeUi<{ id: string; email: string }>("apporteur", {
    court: "kbis",
    statut: "dossier_en_cours",
  });
  mondeEmails("marqueur-registre", ap.email);
  const sortie1 = mondeEmails("kbis-passage", ap.email, undefined, {}, REGISTRE_MUET);
  console.warn("KBIS passage 1 :: " + sortie1.trim().split("\n").pop());
  const demande = await attendreMail(ap.email, /./, 90_000);
  await verifierMail(demande, { habillage: true });
  await capturerMail(browser, demande, "a3a-kbis-demande");
  console.warn(`KBIS demande :: « ${demande.objet} »`);
  mondeEmails("vieillir-emails", ap.email, undefined, { jours: 8 });
  const sortie2 = mondeEmails("kbis-passage", ap.email, undefined, {}, REGISTRE_MUET);
  console.warn("KBIS passage 2 :: " + sortie2.trim().split("\n").pop());
  const relance = await attendreMail(ap.email, /./, 90_000, demande.n);
  await verifierMail(relance, { habillage: true });
  await capturerMail(browser, relance, "a3b-kbis-relance");
  console.warn(`KBIS relance :: « ${relance.objet} »`);
});

test("A3b relances de vigilance : commission gros montant en attente → demande (passage quotidien) → relance à J+15", async ({
  page,
  browser,
}) => {
  await viderLimiteurs();
  const ap = apporteurMonde("vigil");
  mondeUi("identite-of");
  const c = mondeUi<{ denomination: string }>("commande", {
    apporteurId: ap.id,
    activite: "formation",
    montantHtCents: 50_000_000,
  });
  mondeUi("passage-horaire");
  await loginAsAdmin(page);
  await page.goto(`/fr/${ADMIN_PREFIX}/apporteurs/commissions?statut=a_qualifier`, {
    waitUntil: "domcontentloaded",
  });
  const carte = page.locator("article", { hasText: c.denomination }).first();
  await expect(carte).toBeVisible({ timeout: 30_000 });
  await carte.getByLabel("Palier de formation").selectOption({ index: 1 });
  await carte.getByRole("button", { name: "Qualifier" }).click();
  await expect
    .poll(() => mondeUi<{ statut: string }[]>("commissions", { apporteurId: ap.id })[0]!.statut, {
      timeout: 60_000,
    })
    .toMatch(/due|en_attente_vigilance/);
  mondeEmails("commission-en-attente", ap.email);
  const avantDemande = (await mailsDe(ap.email)).at(-1)?.n ?? -1;
  mondeUi("passage-quotidien", {});
  const demande = await attendreMail(ap.email, /documents/i, 90_000, avantDemande);
  await verifierMail(demande, { habillage: true });
  await capturerMail(browser, demande, "a3c-vigilance-demande");
  console.warn(`VIGILANCE demande :: « ${demande.objet} »`);
  mondeEmails("vieillir-emails", ap.email, undefined, { jours: 16 });
  mondeUi("passage-quotidien", {});
  const relance = await attendreMail(ap.email, /documents/i, 90_000, demande.n);
  await verifierMail(relance, { habillage: true });
  await capturerMail(browser, relance, "a3d-vigilance-relance");
  console.warn(`VIGILANCE relance :: « ${relance.objet} »`);
});
