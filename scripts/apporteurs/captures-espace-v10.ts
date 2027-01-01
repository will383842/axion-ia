// Captures du NOUVEL espace apporteur (`_v10/`) montrées sur les pages publiques (`_v2027/captures-2027.ts`).
// Vrai rendu de l'application LOCALE, base jetable et données 100 % inventées, aucune retouche. Aucun challenge ni
// prime n'est semé. Mêmes refus que `tests/e2e/apporteurs-ui/outillage/semer.ts` (base locale de test).
//
// Serveur lancé à part (voir le LISEZ-MOI de `apporteurs-ui/outillage`), avec les MÊMES variables que ce script :
//   APPORTEUR_ESPACE_V10_ENABLED, APPORTEUR_SUPPORTS_FICHES_ENABLED, APPORTEUR_CARTE_VISITE_ENABLED,
//   APPORTEUR_KIT_RESEAUX_ENABLED, APPORTEUR_MES_COMMISSIONS_ENABLED, APPORTEUR_CHANGEMENT_IBAN_ENABLED,
//   APPORTEURS_VALIDATION_RDV : toutes à « true ».
// Usage, depuis la racine :
//   npx tsx scripts/apporteurs/captures-espace-v10.ts public/refonte/pages/landing-apporteurs
// Sortie : WebP, téléphone 390×844 et ordinateur 1440×900, échelle 2, zone visible seulement.
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium, type Page } from "@playwright/test";
import sharp from "sharp";

import { jetonDossier } from "@/features/apporteurs-reseau/jeton";
import { encryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { creerOuRetrouverClient } from "@/server/qualiopi/crm/porte-client";
import { armerBacASable } from "../../tests/e2e/apporteurs-ui/outillage/bac-a-sable";

if (process.env["APPORTEUR_BAC_A_SABLE"] !== "1" || !armerBacASable())
  throw new Error("APPORTEUR_BAC_A_SABLE=1 requis");
const BASE = process.env["E2E_BASE_URL"] ?? "http://localhost:3000";
if (!["localhost", "127.0.0.1"].includes(new URL(BASE).hostname))
  throw new Error("E2E_BASE_URL doit viser localhost ou 127.0.0.1");
if (process.env["APPORTEUR_ESPACE_V10_ENABLED"] !== "true")
  throw new Error("APPORTEUR_ESPACE_V10_ENABLED=true requis (serveur et script)");

const sortie = process.argv[2];
if (!sortie) throw new Error("dossier de sortie requis");
mkdirSync(sortie, { recursive: true });

const JOUR = 86_400_000;
const u = String(Date.now());
const COMMISSION_CENTS = 50_000;
const HT_JOURNEE_CENTS = 149_000;
const ids = {
  apporteur: "",
  fiche: "",
  villes: [] as string[],
  presentations: [] as string[],
  clients: [] as string[],
  devis: [] as string[],
  factures: [] as string[],
  commissions: [] as string[],
};

async function semer(): Promise<string> {
  const maintenant = new Date();
  const email = `julie.${u}@exemple.invalid`;
  const a = await prisma.apporteurReseau.create({
    data: {
      prenom: encryptPii("Julie")!,
      nom: encryptPii("Exemple")!,
      email: encryptPii(email)!,
      emailHash: hashEmailForLookup(email)!,
      statut: "signe",
      siren: "987654324",
      denomination: "Julie Exemple",
      statutJuridique: "micro_entrepreneur",
      regimeTva: "franchise_293b",
      adresse: "12 rue de l'Exemple 69001 Lyon",
      // Numéro de la plage réservée à la fiction par l’ARCEP (06 39 98 …).
      telephone: encryptPii("06 39 98 00 00")!,
      iban: encryptPii("FR7630006000011234567890189")!,
      signeParApporteurAt: new Date(maintenant.getTime() - 90 * JOUR),
      signeParSocieteAt: new Date(maintenant.getTime() - 90 * JOUR),
      signatureApporteur: { version: "2.8", nom: "Julie Exemple" },
    },
    select: { id: true, versionLien: true },
  });
  ids.apporteur = a.id;

  // Une page web fictive déjà publiée : sans elle, l'espace commence par « Faites d'abord votre page web ».
  if (!(await prisma.city.findUnique({ where: { slug: "lyon" }, select: { id: true } }))) {
    const ville = await prisma.city.create({
      data: {
        id: `capture-lyon-${u}`,
        slug: "lyon",
        name: "Lyon",
        population: 500000,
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
    });
    ids.villes.push(ville.id);
  }
  const fiche = await prisma.teamMember.create({
    data: {
      slug: `julie-lyon-${u.slice(-5)}`,
      category: "apporteur",
      status: "publie",
      firstName: "Julie",
      jobTitle: "Je fais connaître Axion-IA.com aux dirigeants de PME",
      bioMd: "Je présente Axion-IA.com aux dirigeants de PME de ma région.",
      languages: ["français"],
      questionnaireVersion: "v2",
      categoryAnswers: { commun: { presenteeComme: "collaboratrice" }, categorie: {} },
      citySlug: "lyon",
      departmentCode: "69",
      locationLabel: "Lyon (69)",
      afficherVille: true,
      latitude: 45.76,
      longitude: 4.84,
      publicationConsentAt: maintenant,
      publicationConsentVersion: "capture",
      consentSource: "console",
      publishedAt: maintenant,
      validatedAt: maintenant,
      apporteurReseauId: a.id,
    },
    select: { id: true },
  });
  ids.fiche = fiche.id;

  // Entreprises manifestement fictives : une commission versée, une due (prochain virement), les autres en cours.
  const entreprises = [
    ["Menuiserie Exemple", "900000019"],
    ["Boulangerie Exemple", "900000027"],
    ["Atelier Exemple", "900000035"],
    ["Garage Exemple", "900000043"],
  ] as const;
  for (const [i, [nom, siren]] of entreprises.entries()) {
    const siret = `${siren}0001${i}`;
    const p = await prisma.presentationEntreprise.create({
      data: {
        apporteurId: a.id,
        siren,
        denomination: nom,
        personneNom: encryptPii("Personne Exemple")!,
        personneEmail: encryptPii(`contact.${i}.${u}@exemple.invalid`)!,
        recueAt: new Date(maintenant.getTime() - (60 - i * 12) * JOUR),
        statut: i === 3 ? "reservee" : "confirmee",
        ...(i === 3
          ? {}
          : {
              confirmeeAt: new Date(maintenant.getTime() - (20 - i) * JOUR),
              protegeeJusquAt: new Date(maintenant.getTime() + 150 * JOUR),
            }),
      },
    });
    ids.presentations.push(p.id);
    await prisma.presentationEtablissement.create({
      data: { presentationId: p.id, siret, entreprise: true },
    });
    if (i > 1) continue;
    const versee = i === 0;
    const ilYA = (j: number): Date => new Date(maintenant.getTime() - (versee ? j + 20 : j) * JOUR);
    // Par la porte unique des fiches client, comme le produit (jamais `client.create` ici).
    const client = await creerOuRetrouverClient(
      prisma,
      { raisonSociale: nom, siren, siret },
      null,
      { parAdminId: null },
    );
    if (client.statut !== "cree") throw new Error(`fiche ${nom} : ${client.statut}`);
    ids.clients.push(client.id);
    const lignes = [
      {
        designation: "Journée IA",
        offreCode: "journee-ia",
        quantite: 1,
        prixUnitaireHtCents: HT_JOURNEE_CENTS,
      },
    ];
    const devis = await prisma.devis.create({
      data: {
        numero: `DEV-C-${u}-${i}`,
        activite: "formation",
        clientId: client.id,
        lignes,
        montantTotalHtCents: HT_JOURNEE_CENTS,
        mentionTva: "TVA 20 %",
        statut: "accepte",
        dateValidite: new Date(maintenant.getTime() + 30 * JOUR),
        sentAt: ilYA(10),
        acceptedAt: ilYA(8),
        journeeIa: true,
      },
    });
    ids.devis.push(devis.id);
    const facture = await prisma.factureFormation.create({
      data: {
        numero: `FAC-C-${u}-${i}`,
        activite: "formation",
        clientId: client.id,
        devisId: devis.id,
        destinataire: "entreprise",
        destinataireNom: nom,
        montantHtCents: HT_JOURNEE_CENTS,
        montantTvaCents: Math.round(HT_JOURNEE_CENTS * 0.2),
        montantTtcCents: Math.round(HT_JOURNEE_CENTS * 1.2),
        lignes,
        statut: "payee",
        emiseAt: ilYA(6),
        paidAt: ilYA(4),
      },
    });
    ids.factures.push(facture.id);
    const c = await prisma.commissionApporteur.create({
      data: {
        apporteurId: a.id,
        presentationId: p.id,
        factureId: facture.id,
        activite: "formation",
        factureHtCents: HT_JOURNEE_CENTS,
        montantCents: COMMISSION_CENTS,
        statut: versee ? "versee" : "due",
        autofactureNumero: `AXI-APP-C-${u.slice(-6)}-${i}`,
        autofactureEmiseAt: ilYA(2),
        ...(versee ? { verseeAt: ilYA(1) } : {}),
      },
      select: { id: true },
    });
    ids.commissions.push(c.id);
  }
  return `/apporteur/dossier/${a.id}/${jetonDossier(a.id, a.versionLien)}`;
}

async function purger(): Promise<void> {
  const parIds = (liste: string[]) => ({ where: { id: { in: liste } } });
  await prisma.commissionApporteur.deleteMany(parIds(ids.commissions));
  await prisma.factureFormation.deleteMany(parIds(ids.factures));
  await prisma.devis.deleteMany(parIds(ids.devis));
  await prisma.client.deleteMany(parIds(ids.clients));
  await prisma.presentationEtablissement.deleteMany({
    where: { presentationId: { in: ids.presentations } },
  });
  await prisma.presentationEntreprise.deleteMany(parIds(ids.presentations));
  if (ids.fiche) {
    await prisma.teamMemberEvent.deleteMany({ where: { memberId: ids.fiche } });
    await prisma.teamMember.delete({ where: { id: ids.fiche } });
  }
  await prisma.city.deleteMany(parIds(ids.villes));
  if (ids.apporteur) await prisma.apporteurReseau.delete({ where: { id: ids.apporteur } });
}

const ECRANS = [
  ["accueil", ""],
  ["suivi-entreprises", "/entreprises"],
  ["commissions-virements", "/mes-commissions"],
  ["supports", "/supports"],
] as const;
const TAILLES = [
  ["telephone", { width: 390, height: 844 }, true],
  ["ordinateur", { width: 1440, height: 900 }, false],
] as const;

/** Attend polices et images visibles ; retire les outils de développement de Next (jamais le contenu). */
async function preparer(page: Page): Promise<void> {
  await page.waitForLoadState("networkidle").catch(() => undefined);
  await page.evaluate(async () => {
    await document.fonts.ready;
    // Les images différées hors champ ne chargent jamais : on n'attend que les visibles.
    const visibles = [...document.images].filter((i) => {
      const r = i.getBoundingClientRect();
      return r.width > 0 && r.top < innerHeight && r.bottom > 0;
    });
    await Promise.all(visibles.map((i) => i.decode().catch(() => undefined)));
    document.querySelectorAll("nextjs-portal").forEach((e) => e.remove());
  });
  await page.waitForTimeout(1500);
}

async function main(): Promise<void> {
  const lien = await semer();
  const chromiumPath =
    process.env["CHROMIUM_PATH"] ??
    (existsSync("/opt/pw-browsers/chromium") ? "/opt/pw-browsers/chromium" : undefined);
  const navigateur = await chromium.launch({
    ...(chromiumPath ? { executablePath: chromiumPath } : {}),
    args: ["--no-sandbox"],
  });
  try {
    for (const [taille, viewport, mobile] of TAILLES) {
      const contexte = await navigateur.newContext({
        viewport,
        deviceScaleFactor: 2,
        isMobile: mobile,
        hasTouch: mobile,
        locale: "fr-FR",
        timezoneId: "Europe/Paris",
        reducedMotion: "reduce",
      });
      for (const [nom, suite] of ECRANS) {
        const page = await contexte.newPage();
        page.setDefaultNavigationTimeout(300_000);
        const r = await page.goto(BASE + lien + suite, { waitUntil: "load" });
        if (r?.status() !== 200) throw new Error(`${nom} : statut ${r?.status()}`);
        const refuser = page
          .getByRole("button", { name: /tout refuser|refuser|continuer sans accepter/i })
          .first();
        if (await refuser.isVisible({ timeout: 3000 }).catch(() => false)) {
          await refuser.click();
          await refuser.waitFor({ state: "hidden" });
          await page.reload({ waitUntil: "load" });
        }
        await preparer(page);
        const png = await page.screenshot({ animations: "disabled" });
        const fichier = join(sortie!, `espace-apporteur-affaires-${nom}-${taille}.webp`);
        // Qualité 80, abaissée par pas de 4 seulement si le fichier dépasse 150 Ko.
        let qualite = 80;
        let info = await sharp(png).webp({ quality: qualite }).toFile(fichier);
        while (info.size >= 150_000 && qualite > 60) {
          qualite -= 4;
          info = await sharp(png).webp({ quality: qualite }).toFile(fichier);
        }
        process.stdout.write(
          `${fichier} ${info.width}x${info.height} ${info.size} o, qualité ${qualite}\n`,
        );
        await page.close();
      }
      await contexte.close();
    }
  } finally {
    await navigateur.close();
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    try {
      await purger();
    } finally {
      await prisma.$disconnect();
    }
  });
