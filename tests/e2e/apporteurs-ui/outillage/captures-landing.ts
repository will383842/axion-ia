// Les six captures de la landing apporteurs (`_v2027/captures-2027.ts`), prises sur l'application LOCALE avec des
// données 100 % fictives. Jamais jouées par la CI (ce n'est pas une spec). Mêmes refus que `semer.ts`.
//
// Serveur lancé à part (voir LISEZ-MOI.md), avec les MÊMES variables que ce script. L'espace capturé est celui
// en ligne (menu simplifié) : ces interrupteurs doivent tous valoir « true », pour le serveur ET le script :
//   APPORTEUR_SUPPORTS_FICHES_ENABLED (sans lui, le script refuse de démarrer)
//   APPORTEUR_CARTE_VISITE_ENABLED, APPORTEUR_KIT_RESEAUX_ENABLED, APPORTEUR_CHANGEMENT_IBAN_ENABLED
//   APPORTEUR_MES_COMMISSIONS_ENABLED
//   APPORTEUR_CHALLENGES_ESPACE_ENABLED, APPORTEUR_CHALLENGES_CONSOLE_ENABLED, APPORTEUR_CHALLENGES_PRIMES_ENABLED
//   APPORTEURS_VALIDATION_RDV
// APPORTEUR_ESPACE_V10_ENABLED et APPORTEUR_ESPACE_V10_PILOTES restent ABSENTES.
// CHROMIUM_PATH : chemin du Chromium à lancer. Absente : /opt/pw-browsers/chromium s'il existe, sinon celui de
// Playwright. E2E_BASE_URL : localhost ou 127.0.0.1 seulement.
// L'encart « Pour démarrer » est retiré de la page avant la prise de vue (ses étapes 2 et 3 n'ont aucun signal
// enregistré : il resterait affiché pour tout compte d'exemple).
// Usage, depuis la racine : npx tsx tests/e2e/apporteurs-ui/outillage/captures-landing.ts <dossier-de-sortie>
//
// Sortie : six PNG (téléphone 390×844 et bureau 1440×900, échelle 2, zone visible seulement) convertis en WebP
// dans le dossier demandé. Les données semées sont effacées ensuite, par identifiant.
import { createHash, randomUUID } from "node:crypto";
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium, type Page } from "@playwright/test";
import sharp from "sharp";

import { COMMISSION } from "@/app/[locale]/devenir-commercial-ia/_v2027/contenu-2027";
import { PALIER_MAX } from "@/app/[locale]/devenir-commercial-ia/_v2027/primes-2027";
import { jetonDossier } from "@/features/apporteurs-reseau/jeton";
import { encryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { armerBacASable } from "./bac-a-sable";

if (process.env["APPORTEUR_BAC_A_SABLE"] !== "1" || !armerBacASable())
  throw new Error("APPORTEUR_BAC_A_SABLE=1 requis");

const BASE = process.env["E2E_BASE_URL"] ?? "http://localhost:3000";
if (!["localhost", "127.0.0.1"].includes(new URL(BASE).hostname))
  throw new Error("E2E_BASE_URL doit viser localhost ou 127.0.0.1");
if (process.env["APPORTEUR_SUPPORTS_FICHES_ENABLED"] !== "true")
  throw new Error("APPORTEUR_SUPPORTS_FICHES_ENABLED=true requis (serveur et script)");
const CHROMIUM_LINUX = "/opt/pw-browsers/chromium";

const sortie = process.argv[2];
if (!sortie) throw new Error("dossier de sortie requis");
mkdirSync(sortie, { recursive: true });

const JOUR = 86_400_000;
const u = String(Date.now());
const PRENOM = "Julie";
// « 500 € » → 50000 centimes : la commission semée est celle que la landing affiche.
const COMMISSION_CENTS = Number(COMMISSION.replace(/\D/g, "")) * 100;
const HT_JOURNEE_CENTS = 149_000;

const ids = {
  apporteur: "",
  fiche: "",
  challenge: "",
  presentations: [] as string[],
  clients: [] as string[],
  devis: [] as string[],
  factures: [] as string[],
  commissions: [] as string[],
  villes: [] as string[],
};

async function semer(): Promise<{ lien: string; slug: string }> {
  const maintenant = new Date();
  const email = `julie.${u}@exemple.invalid`;
  const a = await prisma.apporteurReseau.create({
    data: {
      prenom: encryptPii(PRENOM)!,
      nom: encryptPii("Exemple")!,
      email: encryptPii(email)!,
      emailHash: hashEmailForLookup(email)!,
      statut: "signe",
      siren: "987654324",
      denomination: "Julie Exemple",
      statutJuridique: "micro_entrepreneur",
      regimeTva: "franchise_293b",
      adresse: "12 rue de l'Exemple 69001 Lyon",
      iban: encryptPii("FR7630006000011234567890189")!,
      signeParApporteurAt: maintenant,
      signeParSocieteAt: maintenant,
      signatureApporteur: { version: "2.8", nom: `${PRENOM} Exemple` },
    },
    select: { id: true, versionLien: true },
  });
  ids.apporteur = a.id;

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

  // La page publique à son nom, sans photo (l'état prévu sans photo).
  const slug = `julie-lyon-${u.slice(-5)}`;
  const fiche = await prisma.teamMember.create({
    data: {
      slug,
      category: "apporteur",
      status: "publie",
      firstName: PRENOM,
      jobTitle: "Je fais connaître Axion-IA.com aux dirigeants de PME",
      bioMd: "Je présente Axion-IA.com aux dirigeants de PME de ma région.",
      languages: ["français"],
      questionnaireVersion: "v2",
      categoryAnswers: {
        commun: { presenteeComme: "collaboratrice" },
        categorie: {
          etape_1_periode: "2009 – 2024",
          etape_1_texte: "Responsable d'agence dans le négoce de matériaux, près de Lyon",
        },
      },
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

  // Trois entreprises manifestement fictives. Deux ont payé leur Journée IA : une commission déjà versée,
  // une autre due avec son autofacture (prochain virement). Sans elles, l'accueil serait un état vide.
  const entreprises = [
    ["Menuiserie Exemple", "900000019"],
    ["Boulangerie Exemple", "900000027"],
    ["Atelier Exemple", "900000035"],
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
        recueAt: new Date(maintenant.getTime() - (40 - i) * JOUR),
        statut: "confirmee",
        confirmeeAt: new Date(maintenant.getTime() - (20 - i) * JOUR),
        protegeeJusquAt: new Date(maintenant.getTime() + 150 * JOUR),
      },
    });
    ids.presentations.push(p.id);
    await prisma.presentationEtablissement.create({
      data: { presentationId: p.id, siret, entreprise: true },
    });
    if (i > 1) continue;
    const versee = i === 0;
    const ilYA = (j: number): Date => new Date(maintenant.getTime() - (versee ? j + 40 : j) * JOUR);
    const client = await prisma.client.create({
      data: { numero: `CLI-C-${u}-${i}`, raisonSociale: nom, siren, siret },
    });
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

  // Le challenge publié : janvier 2027, le plus haut palier du mois de la landing.
  const reglement = [
    "Ce challenge est une invitation libre, ouverte à tous les apporteurs aux mêmes conditions.",
    "Rien n'est attendu de vous : ne pas obtenir la prime ne change rien à votre contrat ni à vos commissions.",
    "Aucune prime si votre entreprise n'est pas active au registre public au moment de la vérification.",
    "La prime reste due si votre contrat était en cours le jour où le seuil a été atteint.",
    "Si une Journée est remboursée après le versement, la prime est reprise.",
  ].join("\n");
  const challenge = await prisma.challengeApporteur.create({
    data: {
      id: randomUUID(),
      titre: "Challenge de janvier",
      debutLe: new Date("2027-01-01T00:00:00Z"),
      finLe: new Date("2027-01-31T00:00:00Z"),
      paiementJusquAu: new Date("2027-03-31T00:00:00Z"),
      produit: "journee-ia",
      critere: "facturees_dans_la_periode",
      seuil: PALIER_MAX.journees,
      primeHtCents: PALIER_MAX.montantEur * 100,
      reglement,
      reglementSha256: createHash("sha256").update(reglement).digest("hex"),
      statut: "publie",
      publieAt: maintenant,
      affiche: { cartes: [{ cle: "registre" }, { cle: "fin-contrat" }, { cle: "reprise" }] },
    },
    select: { id: true },
  });
  ids.challenge = challenge.id;

  return { lien: `/apporteur/dossier/${a.id}/${jetonDossier(a.id, a.versionLien)}`, slug };
}

async function purger(): Promise<void> {
  const parIds = (liste: string[]) => ({ where: { id: { in: liste } } });
  // Dans l'ordre des dépendances. Chaque suppression est tentée même si la précédente échoue.
  const etapes: (() => Promise<unknown>)[] = [
    async () => ids.challenge && prisma.challengeApporteur.delete({ where: { id: ids.challenge } }),
    () => prisma.commissionApporteur.deleteMany(parIds(ids.commissions)),
    () => prisma.factureFormation.deleteMany(parIds(ids.factures)),
    () => prisma.devis.deleteMany(parIds(ids.devis)),
    () => prisma.client.deleteMany(parIds(ids.clients)),
    () =>
      prisma.presentationEtablissement.deleteMany({
        where: { presentationId: { in: ids.presentations } },
      }),
    () => prisma.presentationEntreprise.deleteMany(parIds(ids.presentations)),
    async () => ids.fiche && prisma.teamMemberEvent.deleteMany({ where: { memberId: ids.fiche } }),
    async () => ids.fiche && prisma.teamMember.delete({ where: { id: ids.fiche } }),
    async () => ids.apporteur && prisma.apporteurReseau.delete({ where: { id: ids.apporteur } }),
    () => prisma.city.deleteMany(parIds(ids.villes)),
  ];
  for (const etape of etapes) {
    try {
      await etape();
    } catch (e) {
      console.error("purge :", e instanceof Error ? e.message : e);
      process.exitCode = 1;
    }
  }
}

/** Attend polices et images visibles ; retire les outils de développement de Next et « Pour démarrer ». */
async function preparer(page: Page): Promise<void> {
  await page.waitForLoadState("networkidle").catch(() => undefined);
  await page.evaluate(async () => {
    await document.fonts.ready;
    const visibles = [...document.images].filter((i) => {
      const r = i.getBoundingClientRect();
      return r.width > 0 && r.top < innerHeight && r.bottom > 0;
    });
    await Promise.all(visibles.map((i) => i.decode().catch(() => undefined)));
    document.querySelectorAll("nextjs-portal, [data-pour-demarrer]").forEach((e) => e.remove());
  });
  await page.waitForTimeout(800);
}

async function main(): Promise<void> {
  const { lien, slug } = await semer();
  const ecrans = [
    ["page", `/fr/equipe/${slug}`],
    ["primes", `${lien}/challenge`],
    ["espace", lien],
  ] as const;
  const tailles = [
    ["tel", { width: 390, height: 844 }, true, 2],
    ["bureau", { width: 1440, height: 900 }, false, 2],
  ] as const;
  // Espace sur ordinateur : fenêtre 1536×960 à l’échelle 1,875 (toujours 2880×1800), pour couper moins
  // d’éléments en bas.
  const ESPACE_BUREAU = { width: 1536, height: 960 };
  const chromiumPath =
    process.env["CHROMIUM_PATH"] ?? (existsSync(CHROMIUM_LINUX) ? CHROMIUM_LINUX : undefined);
  const navigateur = await chromium.launch({
    ...(chromiumPath ? { executablePath: chromiumPath } : {}),
    args: ["--no-sandbox"],
  });
  try {
    for (const [taille, viewport, mobile, echelle] of tailles) {
      for (const [nom, chemin] of ecrans) {
        const grandBureau = nom !== "page" && !mobile;
        const contexte = await navigateur.newContext({
          viewport: grandBureau ? ESPACE_BUREAU : viewport,
          deviceScaleFactor: grandBureau ? 1.875 : echelle,
          isMobile: mobile,
          hasTouch: mobile,
          locale: "fr-FR",
          timezoneId: "Europe/Paris",
        });
        const page = await contexte.newPage();
        page.setDefaultNavigationTimeout(180_000);
        const r = await page.goto(BASE + chemin, { waitUntil: "load" });
        if (r?.status() !== 200) throw new Error(`${nom} : statut ${r?.status()}`);
        const refuser = page
          .getByRole("button", { name: /tout refuser|refuser|continuer sans accepter/i })
          .first();
        if (await refuser.isVisible({ timeout: 5000 }).catch(() => false)) {
          await refuser.click();
          await refuser.waitFor({ state: "hidden" });
          await page.reload({ waitUntil: "load" });
        }
        await preparer(page);
        // Challenge : on cadre sur « À venir », pour voir la prime, la condition et le calendrier sans
        // élément tronqué (en laissant la place du bandeau du haut, présent sur téléphone).
        if (nom === "primes") {
          await page
            .getByText("À venir", { exact: true })
            .first()
            .evaluate(
              (titre, marge) => {
                window.scrollTo(0, titre.getBoundingClientRect().top + window.scrollY - marge);
              },
              mobile ? 76 : 32,
            );
          await page.waitForTimeout(400);
        }
        const png = await page.screenshot({ fullPage: false, animations: "disabled" });
        const fichier = join(sortie!, `${nom}-${taille}.webp`);
        // Qualité 80, abaissée par pas de 4 seulement si le fichier dépasse 200 Ko.
        let qualite = 80;
        let info = await sharp(png).webp({ quality: qualite }).toFile(fichier);
        while (info.size >= 200_000 && qualite > 60) {
          qualite -= 4;
          info = await sharp(png).webp({ quality: qualite }).toFile(fichier);
        }
        process.stdout.write(
          `${fichier} ${info.width}x${info.height} ${info.size} o, qualité ${qualite}\n`,
        );
        await contexte.close();
      }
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
