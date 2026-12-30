// « Monde » du bac à sable pour la campagne de tests par l'interface : crée directement en base LOCALE
// des apporteurs, des commandes payées, des avoirs… (données 100 % fictives), joue les passages du
// worker (commissions, autofacturation, réservations échues) et simule l'horloge en reculant des dates.
// Les écrans, eux, sont toujours pilotés par le navigateur dans les specs.
//
// Usage : tsx tests/e2e/apporteurs-ui/outillage/monde.ts <commande> '<json>'   (sortie : une ligne JSON)
// Garde : mêmes refus que `semer.ts` (APPORTEUR_BAC_A_SABLE=1, base locale, nom de base de test).
import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/auth-password";
import { chiffrerSecret2FA } from "@/lib/auth-2fa-secret";
import { ADMIN_DEV_TOTP_SECRET } from "../../../../prisma/seeds/identifiants-admin-dev";
import { createHash } from "node:crypto";
import { uploadToR2 } from "@/lib/r2-storage";
import { chiffrerContenuPiece } from "@/features/apporteurs-reseau/pieces-chiffrement";
import { decryptPii, encryptPii } from "@/lib/pii-crypto";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { jetonDossier } from "@/features/apporteurs-reseau/jeton";
import { calculerReleve } from "@/features/apporteurs-reseau/releve-mensuel/calcul";
import { empreinteContenu } from "@/features/apporteurs-reseau/releve-mensuel/empreinte";
import { rendreEtStockerPdfReleve } from "@/features/apporteurs-reseau/releve-mensuel/pdf";
import { bornesPeriode } from "@/features/apporteurs-reseau/releve-mensuel/periode";
import { setQualiopiConfig } from "@/server/qualiopi/config/site-settings";
import {
  passerFacturationApporteurs,
  passerReseauApporteurs,
} from "@/features/apporteurs-reseau/passage-quotidien";

if (process.env["APPORTEUR_BAC_A_SABLE"] !== "1") throw new Error("APPORTEUR_BAC_A_SABLE=1 requis");
const cible = new URL(process.env["DATABASE_URL"] ?? "postgresql://x@invalide/x");
if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(cible.hostname))
  throw new Error("base non locale : refus");
if (!/(e2e|test|bac)/i.test(cible.pathname))
  throw new Error("nom de base hors bac à sable : refus");

const [commande, brut] = [process.argv[2], process.argv[3] ?? "{}"];
const a = JSON.parse(brut) as Record<string, unknown>;
const JOUR = 86_400_000;
const uniq = (): string => `${Date.now()}${Math.floor(Math.random() * 1000)}`;

/** SIREN fictif unique à clé de Luhn valide. */
function sirenFictif(): string {
  const luhn = (x: string): boolean =>
    [...x].reverse().reduce((s, c, i) => {
      let d = Number(c);
      if (i % 2 === 1) {
        d *= 2;
        if (d > 9) d -= 9;
      }
      return s + d;
    }, 0) %
      10 ===
    0;
  for (;;) {
    const c = String(900_000_000 + Math.floor(Math.random() * 99_999_999));
    if (luhn(c)) return c;
  }
}
function siretDe(siren: string): string {
  const luhn = (x: string): boolean =>
    [...x].reverse().reduce((s, c, i) => {
      let d = Number(c);
      if (i % 2 === 1) {
        d *= 2;
        if (d > 9) d -= 9;
      }
      return s + d;
    }, 0) %
      10 ===
    0;
  for (let i = 1; i < 100000; i++) {
    const c = `${siren}${String(i).padStart(5, "0")}`;
    if (luhn(c)) return c;
  }
  throw new Error("pas de siret");
}

async function apporteur(): Promise<unknown> {
  const court = String(a["court"] ?? "demo");
  const version = String(a["version"] ?? "2.8");
  const email = `${court}.${uniq()}@exemple.invalid`;
  const maintenant = new Date();
  const statutDemande =
    (["dossier_en_cours", "a_verifier", "a_completer", "refuse", "resilie"] as const).find(
      (x) => x === a["statut"],
    ) ?? "signe";
  const r = await prisma.apporteurReseau.create({
    data: {
      prenom: encryptPii("Test")!,
      nom: encryptPii(court)!,
      email: encryptPii(email)!,
      emailHash: hashEmailForLookup(email)!,
      statut: statutDemande,
      ...(statutDemande === "refuse" ? { refuseAt: maintenant } : {}),
      ...(statutDemande === "resilie" ? { resilieAt: maintenant } : {}),
      siren: String(a["siren"] ?? sirenFictif()),
      denomination: "Apporteur Fictif",
      statutJuridique: "micro_entrepreneur",
      regimeTva: (a["regime"] as "franchise_293b" | "assujetti" | undefined) ?? "franchise_293b",
      adresse: "12 rue de l'Exemple 69001 Lyon",
      iban: encryptPii(String(a["iban"] ?? "FR7630006000011234567890189"))!,
      // Sans téléphone, « Mon compte bancaire » se présente en « Changer de compte » (rappel impossible).
      ...(a["telephone"] ? { telephone: encryptPii(String(a["telephone"]))! } : {}),
      // Dossier d'ESSAI posé par l'équipe : note interne commençant par « ESSAI recette » (« voir en tant que »).
      ...(a["essai"] === true
        ? { noteInterne: "ESSAI recette 12/12/2026 : dossier fictif du bac à sable" }
        : {}),
      ...(statutDemande === "dossier_en_cours"
        ? {}
        : {
            signeParApporteurAt: maintenant,
            signeParSocieteAt: maintenant,
            signatureApporteur: { version, nom: `Test ${court}` },
          }),
    },
    select: { id: true, versionLien: true },
  });
  // Fiche d'équipe PUBLIÉE de l'apporteur (option `pagePubliee`) : sans elle, « Mon kit réseaux » répond
  // « pas de kit ». Sans photo (avatar) : le kit se rend sans fichier d'image. Prénom fictif, lieu Lyon.
  if (a["pagePubliee"] === true) {
    await prisma.teamMember.create({
      data: {
        slug: `kit-${uniq()}`.toLowerCase().replace(/[^a-z0-9-]/g, "-"),
        category: "apporteur",
        status: "publie",
        firstName: "Camille",
        jobTitle: "Je fais connaître Axion-IA.com aux dirigeants de PME",
        bioMd: "Je présente Axion-IA.com aux dirigeants de PME de ma région.",
        languages: ["français"],
        questionnaireVersion: "v2",
        categoryAnswers: {
          commun: { presenteeComme: "collaboratrice" },
          categorie: {
            etape_1_periode: "2009 – 2024",
            etape_1_texte: "Cheffe d'agence dans le négoce de matériaux, à Vénissieux",
          },
        },
        citySlug: "lyon",
        departmentCode: "69",
        locationLabel: "Lyon (69)",
        afficherVille: true,
        latitude: 45.76,
        longitude: 4.84,
        publicationConsentAt: new Date(),
        publicationConsentVersion: "e2e",
        consentSource: "console",
        publishedAt: new Date(),
        validatedAt: new Date(),
        apporteurReseauId: r.id,
      },
    });
  }
  return {
    id: r.id,
    email,
    lien: `/apporteur/dossier/${r.id}/${jetonDossier(r.id, r.versionLien)}`,
  };
}

/** Une entreprise présentée, protégée (confirmée), avec sa commande payée à 100 % (ou non). */
async function commande_(): Promise<unknown> {
  const apporteurId = String(a["apporteurId"]);
  const siren = String(a["siren"] ?? sirenFictif());
  const siret = siretDe(siren);
  const activite = a["activite"] === null ? null : String(a["activite"] ?? "formation");
  const montant = Number(a["montantHtCents"] ?? 149_000);
  const journeeIa = a["journeeIa"] === true;
  const payee = a["payee"] !== false;
  const u = uniq();
  const nom = a["denomination"] ? String(a["denomination"]) : `Client Fictif ${u}`;
  const maintenant = new Date();
  const client = await prisma.client.create({
    data: { numero: `CLI-E2E-${u}`, raisonSociale: nom, siren, siret },
  });
  let presentationId = a["presentationId"] ? String(a["presentationId"]) : null;
  if (!presentationId) {
    const p = await prisma.presentationEntreprise.create({
      data: {
        apporteurId,
        siren,
        denomination: nom,
        personneNom: encryptPii("Dupont Fictif")!,
        personneEmail: encryptPii(`contact.${u}@exemple.invalid`)!,
        // Toujours AVANT la signature du devis : une commande signée avant la présentation n'est pas
        // rattachée à l'apporteur (rouge le 30/12/2026, 40 jours après la date fixe de l'essai 5.6).
        recueAt: new Date(
          maintenant.getTime() - Math.max(40, Number(a["accepteIlYAJours"] ?? 5) + 5) * JOUR,
        ),
        statut: "confirmee",
        confirmeeAt: new Date(maintenant.getTime() - 20 * JOUR),
        protegeeJusquAt: new Date(maintenant.getTime() + 150 * JOUR),
      },
    });
    presentationId = p.id;
    await prisma.presentationEtablissement.create({
      data: { presentationId, siret, entreprise: true },
    });
  }
  const lignes = journeeIa
    ? [
        {
          designation: "Journée IA",
          offreCode: "journee-ia",
          quantite: 1,
          prixUnitaireHtCents: montant,
        },
      ]
    : [
        {
          designation: String(a["designation"] ?? "Prestation fictive"),
          quantite: 1,
          prixUnitaireHtCents: montant,
        },
      ];
  const devis = await prisma.devis.create({
    data: {
      numero: `DEV-E2E-${u}`,
      activite: activite as "formation" | null,
      clientId: client.id,
      lignes,
      montantTotalHtCents: montant,
      mentionTva: "TVA 20 %",
      statut: "accepte",
      dateValidite: new Date(maintenant.getTime() + 30 * JOUR),
      sentAt: new Date(maintenant.getTime() - 10 * JOUR),
      acceptedAt: new Date(maintenant.getTime() - Number(a["accepteIlYAJours"] ?? 5) * JOUR),
      journeeIa,
    },
  });
  const facture = await prisma.factureFormation.create({
    data: {
      numero: `FAC-E2E-${u}`,
      activite: activite as "formation" | null,
      clientId: client.id,
      devisId: devis.id,
      destinataire: "entreprise",
      destinataireNom: client.raisonSociale,
      montantHtCents: montant,
      montantTvaCents: Math.round(montant * 0.2),
      montantTtcCents: Math.round(montant * 1.2),
      lignes,
      statut: payee ? "payee" : "emise",
      emiseAt: new Date(maintenant.getTime() - 4 * JOUR),
      paidAt: payee ? new Date(maintenant.getTime() - 1 * JOUR) : null,
    },
  });
  return {
    presentationId,
    clientId: client.id,
    devisId: devis.id,
    factureId: facture.id,
    siren,
    denomination: client.raisonSociale,
  };
}

/** Un avoir total ou partiel sur une facture (créé « emis »). */
async function avoir(): Promise<unknown> {
  const f = await prisma.factureFormation.findUniqueOrThrow({
    where: { id: String(a["factureId"]) },
  });
  const montant = Number(a["montantHtCents"] ?? f.montantHtCents);
  const av = await prisma.factureFormation.create({
    data: {
      numero: `AV-E2E-${uniq()}`,
      activite: f.activite,
      clientId: f.clientId,
      devisId: f.devisId,
      destinataire: f.destinataire,
      destinataireNom: f.destinataireNom,
      montantHtCents: montant,
      montantTvaCents: Math.round(montant * 0.2),
      montantTtcCents: Math.round(montant * 1.2),
      lignes: f.lignes ?? [],
      statut: "emise",
      avoirDeId: f.id,
      emiseAt: new Date(),
    },
  });
  return { avoirId: av.id };
}

async function main(): Promise<void> {
  let sortie: unknown;
  switch (commande) {
    case "apporteur":
      sortie = await apporteur();
      break;
    case "candidat-demande-contrat": {
      // Fiche candidat fictive + lien signé du bouton de l'e-mail « après notre échange ».
      const { lienDemandeContrat } =
        await import("@/features/commercial-application/jeton-demande-contrat");
      const email = `candidat.${uniq()}@exemple.invalid`;
      const f = await prisma.submission.create({
        data: {
          type: "contact",
          locale: "fr",
          companyName: "—",
          contactName: encryptPii("Test Candidat")!,
          contactEmail: encryptPii(email)!,
          contactEmailHash: hashEmailForLookup(email)!,
          details: { unifiedType: "recrutement", subType: "candidature-commerciale" },
        },
        select: { id: true },
      });
      // `lienDemandeContrat` rend une URL ABSOLUE sur `SITE_URL` (https://axion-ia.com en CI) : un
      // `page.goto` dessus partirait vers la production. On ne garde que le chemin, résolu par la
      // `baseURL` du serveur de test (comme les autres liens de ce fichier).
      const complet = lienDemandeContrat(f.id, new Date());
      sortie = { id: f.id, lien: complet === null ? null : new URL(complet).pathname };
      break;
    }
    case "demande-contrat-enregistree": {
      const f = await prisma.submission.findUnique({
        where: { id: String(a["id"]) },
        select: { details: true },
      });
      const d = (f?.details ?? {}) as Record<string, unknown>;
      sortie = {
        demandee: typeof d["contratDemande"] === "object" && d["contratDemande"] !== null,
      };
      break;
    }
    case "commande":
      sortie = await commande_();
      break;
    case "admin-role": {
      // Compte d'administration FICTIF du rôle demandé (mot de passe connu, 2FA active, secret fictif) : sert aux specs
      // qui vérifient ce que chaque rôle voit et peut faire. Base locale seulement (gardes ci-dessus).
      const role = String(a["role"]) as
        "super_admin" | "admin" | "responsable_qualite" | "secretaire" | "editor" | "reader";
      const email = `role-${role}-e2e@exemple.invalid`;
      const motDePasse = "RoleE2e!2026-fictif";
      const passwordHash = await hashPassword(motDePasse);
      const compte = await prisma.adminUser.upsert({
        where: { email },
        update: { passwordHash, role, status: "active" },
        create: { name: `Test ${role}`, email, passwordHash, role, status: "active" },
      });
      await prisma.adminUser.update({
        where: { id: compte.id },
        data: {
          twoFactorEnabled: true,
          twoFactorVerified: true,
          twoFactorSecret: chiffrerSecret2FA(compte.id, ADMIN_DEV_TOTP_SECRET),
        },
      });
      sortie = { email, motDePasse, role };
      break;
    }
    case "identite-of": {
      // Identité FICTIVE de l'organisme (SIRET + adresse du siège), requise pour émettre une facture/un avoir.
      const admin = await prisma.adminUser.findFirstOrThrow({ select: { id: true } });
      const session = {
        userId: admin.id,
        role: "super_admin",
        email: "admin@exemple.invalid",
      } as never;
      await setQualiopiConfig("siret", siretDe(sirenFictif()) as never, session);
      await setQualiopiConfig("adresse_siege", "1 rue Fictive 75001 Paris" as never, session);
      sortie = { ok: true };
      break;
    }
    case "semer-villes": {
      // Deux villes de test (la table `cities` est vide dans un bac à sable neuf ; le géocodage du lieu en dépend).
      // Écrit via Prisma APRÈS les gardes de tête de fichier (APPORTEUR_BAC_A_SABLE=1, base locale, nom de test).
      const ville = (
        slug: string,
        name: string,
        departmentCode: string,
        departmentName: string,
        regionSlug: string,
        regionName: string,
        inseeCode: string,
        latitude: number,
        longitude: number,
      ) => ({
        id: `essai-${slug}`,
        slug,
        name,
        population: 500000,
        departmentCode,
        departmentName,
        regionSlug,
        regionName,
        inseeCode,
        latitude,
        longitude,
        populationTier: 1,
        priority: 1,
      });
      const r = await prisma.city.createMany({
        data: [
          ville(
            "lyon",
            "Lyon",
            "69",
            "Rhône",
            "auvergne-rhone-alpes",
            "Auvergne-Rhône-Alpes",
            "69123",
            45.76,
            4.84,
          ),
          ville(
            "bordeaux",
            "Bordeaux",
            "33",
            "Gironde",
            "nouvelle-aquitaine",
            "Nouvelle-Aquitaine",
            "33063",
            44.84,
            -0.58,
          ),
        ],
        skipDuplicates: true,
      });
      sortie = { semees: r.count };
      break;
    }
    case "supprimer-fiche-equipe": {
      // Nettoyage ciblé d'une fiche d'équipe créée par un test (base LOCALE de test) : la fiche liée
      // au dossier de l'apporteur `apporteurId`, événements d'abord (`TeamMemberEvent.member`), puis fiche.
      const apporteurId = String(a["apporteurId"]);
      const fiche = await prisma.teamMember.findUnique({
        where: { apporteurReseauId: apporteurId },
        select: { id: true },
      });
      if (fiche) {
        await prisma.teamMemberEvent.deleteMany({ where: { memberId: fiche.id } });
        await prisma.teamMember.delete({ where: { id: fiche.id } });
      }
      sortie = { supprimee: Boolean(fiche) };
      break;
    }
    case "purger-challenges": {
      // Base de test LOCALE : ne purge que les challenges de la spec appelante (titre commençant par `prefixe`),
      // jamais ceux des autres specs qui tournent en parallèle sur la même base.
      const prefixe = String(a["prefixe"] ?? "");
      if (prefixe.length < 4)
        throw new Error("purger-challenges : `prefixe` propre à la spec requis");
      sortie = await prisma.challengeApporteur.deleteMany({
        where: { titre: { startsWith: prefixe } },
      });
      break;
    }
    case "releve": {
      // Relevé mensuel FICTIF d'un apporteur (état « préparé » ; `envoye: true` = déjà remis, le seul état qui
      // porte « Établir un relevé rectificatif » ; rien n'est jamais réellement envoyé) : contenu calculé par le code
      // de production sur une commission fictive, PDF rendu et déposé dans le faux R2.
      const periode = String(a["periode"] ?? "2026-10");
      const apporteurId = String(a["apporteurId"]);
      const { debut } = bornesPeriode(periode);
      const emise = new Date(debut.getTime() + 10 * JOUR);
      const u = uniq();
      const numeroAuto = `AXI-APP-2026-9${u.slice(-3)}`;
      const entree = {
        periode,
        preparationAt: new Date(),
        commissions: [
          {
            id: randomUUID(),
            activite: "formation",
            palier: "journee-ia",
            parrainage: false,
            statut: "due",
            montantCents: Number(a["montantCents"] ?? 50_000),
            factureHtCents: 149_000,
            prixPublicHtCents: 149_000,
            entreprise: `Société fictive ${u}`,
            factureClientNumero: `F-E2E-${u}`,
            factureClientDate: new Date(emise.getTime() - 20 * JOUR),
            encaissementIntegralAt: new Date(emise.getTime() - 1 * JOUR),
            autofactureNumero: numeroAuto,
            autofactureEmiseAt: emise,
            avoirNumero: null,
            autofactureAttenteMotif: null,
            autofactureAttenteDepuis: null,
            litigeDepuis: null,
            verseeAt: null,
            creeAt: new Date(emise.getTime() - 2 * JOUR),
            majAt: emise,
            regleAppliquee: "journee_ia",
            versionContrat: "2.8",
          },
        ],
        pieces: [
          {
            numero: numeroAuto,
            genre: "facture",
            regimeTva: "franchise_293b",
            totalHtCents: Number(a["montantCents"] ?? 50_000),
            totalTvaCents: 0,
            totalTtcCents: Number(a["montantCents"] ?? 50_000),
            factureRectifiee: null,
            emiseAt: emise,
          },
        ],
      } as never;
      const { contenu } = calculerReleve(entree);
      const numero = `REL-${periode}-${u.slice(-4)}`;
      // Sans faux R2 (CI : aucun service de stockage), le PDF n'est pas déposé : la ligne porte une
      // clé et une empreinte fictives. Les écrans de la fiche n'ont besoin que de la ligne ; le
      // téléchargement du PDF reste couvert là où le faux R2 existe (bac à sable local).
      // Sous le dossier de CET apporteur, comme en production : l'espace refuse toute autre clé.
      const cleR2 = `apporteurs/releves/${apporteurId}/${numero}.pdf`;
      const r2Present =
        Boolean(process.env["R2_ACCESS_KEY_ID"]) && Boolean(process.env["R2_SECRET_ACCESS_KEY"]);
      const pdf = r2Present
        ? await rendreEtStockerPdfReleve(contenu, cleR2, {
            numero,
            destinataire: "Apporteur Fictif",
          })
        : { r2Key: cleR2, sha256: "0".repeat(64) };
      const r = await prisma.releveMensuelApporteur.create({
        data: {
          numero,
          apporteurId,
          periode,
          statut: a["envoye"] === true ? "envoye" : "prepare",
          ...(a["envoye"] === true
            ? {
                prisAt: new Date(),
                envoyeAt: new Date(),
                envoyePar: "e2e",
                emailJobId: `e2e-${numero}`,
              }
            : {}),
          coupureAt: new Date(contenu.coupureAt),
          contenu: contenu as never,
          empreinteSha256: empreinteContenu(contenu),
          pdfR2Key: pdf.r2Key,
          pdfSha256: pdf.sha256,
          nbLignes: 1,
          facturesHtCents: contenu.totaux.factureHtCents,
          viresTtcCents: contenu.totaux.vireTtcCents,
        },
        select: { id: true, numero: true },
      });
      sortie = { id: r.id, numero: r.numero, periode };
      break;
    }
    case "releves-de": {
      sortie = await prisma.releveMensuelApporteur.findMany({
        where: { apporteurId: String(a["apporteurId"]) },
        select: { numero: true, statut: true, envoyeAt: true },
      });
      break;
    }
    case "iban-brut": {
      // Lecture de la colonne telle qu'elle est stockée (doit être chiffrée, jamais l'IBAN en clair).
      const r = await prisma.apporteurReseau.findUniqueOrThrow({
        where: { id: String(a["apporteurId"]) },
        select: { iban: true },
      });
      sortie = { brut: r.iban };
      break;
    }
    case "commission-due": {
      // Une commission « due » directement en base (de l'argent encore dû à l'apporteur) : sert à ouvrir le
      // mode restreint de l'espace d'un apporteur dont le contrat est résilié.
      const c = (await commande_()) as { presentationId: string; factureId: string };
      const r = await prisma.commissionApporteur.create({
        data: {
          apporteurId: String(a["apporteurId"]),
          presentationId: c.presentationId,
          factureId: c.factureId,
          activite: "formation",
          factureHtCents: 149_000,
          montantCents: 50_000,
          statut: "due",
        },
        select: { id: true },
      });
      sortie = { id: r.id };
      break;
    }
    case "statut": {
      // Change le statut d'un apporteur (écran déjà ouvert devenu périmé : le serveur doit refuser seul).
      await prisma.apporteurReseau.update({
        where: { id: String(a["apporteurId"]) },
        data: {
          statut: String(a["statut"]) as never,
          // Comme un vrai refus : le garde des coordonnées lit `refuseAt`.
          ...(a["statut"] === "refuse" ? { refuseAt: new Date() } : {}),
        },
      });
      sortie = { ok: true };
      break;
    }
    case "changement-iban-ouvert": {
      // Une demande de changement de compte OUVERTE (« a_confirmer »), IBAN fictif chiffré comme à la production.
      const id = randomUUID();
      const iban = "FR7630004000031234567890143";
      const r = await prisma.apporteurChangementIban.create({
        data: {
          id,
          apporteurId: String(a["apporteurId"]),
          statut: "a_confirmer",
          iban: encryptPii(iban, { aad: `changement-iban:${id}`, cleExigee: true })!,
          ibanEmpreinte: createHash("sha256").update(`e2e-${id}`).digest("hex"),
          ibanFin4: iban.slice(-4),
          origine: "espace",
        },
        select: { id: true },
      });
      sortie = { id: r.id };
      break;
    }
    case "contrat": {
      // Contrat signé FICTIF (un PDF minimal) déposé dans le faux R2 du bac à sable, et ses références en base.
      const id = String(a["apporteurId"]);
      const octets = Buffer.from(`%PDF-1.4\n% contrat fictif e2e ${id}\n%%EOF\n`);
      const cle = `e2e/contrats/${id}.pdf`;
      await uploadToR2(cle, octets, "application/pdf");
      await prisma.apporteurReseau.update({
        where: { id },
        data: {
          contratCle: cle,
          contratSigneCle: cle,
          contratSigneSha256: createHash("sha256").update(octets).digest("hex"),
        },
      });
      sortie = { ok: true, cle };
      break;
    }
    case "piece": {
      // Pièce FICTIVE déposée directement en base (octets chiffrés comme à la production).
      const octets = Buffer.from("%PDF-1.4\n% piece fictive e2e\n%%EOF\n");
      const p = await prisma.pieceApporteur.create({
        data: {
          apporteurId: String(a["apporteurId"]),
          type: (a["type"] as "identite" | "rib") ?? "identite",
          nomFichier: "piece-fictive.pdf",
          typeMime: "application/pdf",
          taille: octets.length,
          sha256: createHash("sha256").update(octets).digest("hex"),
          contenu: { create: { octets: chiffrerContenuPiece(octets) } },
        },
        select: { id: true },
      });
      sortie = { id: p.id };
      break;
    }
    case "email-demande": {
      // Une demande de changement d'adresse e-mail FICTIVE, posée directement en base locale, avec ses vrais
      // liens signés (chemins seulement : `SITE_URL` vise la production, jamais ouvert). `statut` :
      // « a_confirmer » (défaut) ou « confirmee » (la fiche porte alors DÉJÀ la nouvelle adresse).
      // `ageMs` : âge de la demande (a_confirmer) ou de la confirmation (confirmee).
      const { lienConfirmerChangementEmail, lienOpposerChangementEmail } =
        await import("@/features/apporteurs-reseau/jeton-changement-email");
      const apporteurId = String(a["apporteurId"]);
      const statut = a["statut"] === "confirmee" ? "confirmee" : "a_confirmer";
      const age = Number(a["ageMs"] ?? 0);
      const nouvelle = String(a["nouvelle"]).trim().toLowerCase();
      if (!nouvelle.endsWith("@exemple.invalid"))
        throw new Error("adresse hors @exemple.invalid : refus");
      const fiche = await prisma.apporteurReseau.findUniqueOrThrow({
        where: { id: apporteurId },
        select: { email: true, emailHash: true },
      });
      const ancienne = decryptPii(fiche.email)!;
      const ancienHash = fiche.emailHash!;
      const nouvelHash = hashEmailForLookup(nouvelle)!;
      const id = randomUUID();
      const maintenant = Date.now();
      const demandeeAt = new Date(
        statut === "confirmee" ? maintenant - age - 60_000 : maintenant - age,
      );
      const masque = (x: string): string => `${x.slice(0, 1)}***@${x.split("@")[1]}`;
      await prisma.apporteurChangementEmail.create({
        data: {
          id,
          apporteurId,
          statut,
          origine: "espace",
          ancienEmail: encryptPii(ancienne, {
            aad: `changement-email:${id}:ancien`,
            cleExigee: true,
          })!,
          nouvelEmail: encryptPii(nouvelle, {
            aad: `changement-email:${id}:nouvel`,
            cleExigee: true,
          })!,
          ancienEmailHash: ancienHash,
          nouvelEmailHash: nouvelHash,
          ancienMasque: masque(ancienne),
          nouveauMasque: masque(nouvelle),
          demandeeAt,
          ...(statut === "confirmee" ? { confirmeeAt: new Date(maintenant - age) } : {}),
        },
      });
      if (statut === "confirmee") {
        await prisma.apporteurReseau.update({
          where: { id: apporteurId },
          data: { email: encryptPii(nouvelle)!, emailHash: nouvelHash },
        });
      }
      const empreintes = {
        demandeId: id,
        apporteurId,
        ancienEmailHash: ancienHash,
        nouvelEmailHash: nouvelHash,
      };
      const chemin = (u: string | null): string | null => (u === null ? null : new URL(u).pathname);
      sortie = {
        id,
        lienConfirmer: chemin(lienConfirmerChangementEmail(empreintes, demandeeAt)),
        lienOpposer: chemin(lienOpposerChangementEmail(empreintes)),
      };
      break;
    }
    case "email-etat": {
      // Adresse déchiffrée de la fiche, `versionLien` et toutes les demandes de changement d'adresse.
      const apporteurId = String(a["apporteurId"]);
      const f = await prisma.apporteurReseau.findUniqueOrThrow({
        where: { id: apporteurId },
        select: { email: true, versionLien: true },
      });
      const lignes = await prisma.apporteurChangementEmail.findMany({
        where: { apporteurId },
        orderBy: { demandeeAt: "asc" },
        select: {
          id: true,
          statut: true,
          origine: true,
          adresseDejaPrise: true,
          nouveauMasque: true,
          confirmeeAt: true,
        },
      });
      sortie = {
        email: decryptPii(f.email),
        versionLien: f.versionLien,
        demandes: lignes.map((l) => ({ ...l, confirmeeAt: l.confirmeeAt?.toISOString() ?? null })),
      };
      break;
    }
    case "etat": {
      const id = String(a["apporteurId"]);
      const r = await prisma.apporteurReseau.findUniqueOrThrow({
        where: { id },
        select: {
          statut: true,
          email: true,
          telephone: true,
          adresse: true,
          versionLien: true,
          _count: { select: { pieces: true } },
          pieces: { select: { type: true, statut: true, motif: true } },
        },
      });
      const lire = (v: string | null): string | null => (v === null ? null : decryptPii(v));
      sortie = {
        statut: r.statut,
        email: lire(r.email),
        telephone: lire(r.telephone),
        adresse: lire(r.adresse),
        nbPieces: r._count.pieces,
        pieces: r.pieces.map((p) => `${p.type}:${p.statut}`),
        versionLien: r.versionLien,
        nbChangementsIbanOuverts: await prisma.apporteurChangementIban.count({
          where: { apporteurId: id, statut: { in: ["a_confirmer", "confirmee"] } },
        }),
      };
      break;
    }
    case "avoir":
      sortie = await avoir();
      break;
    case "passage-horaire":
      sortie = await passerFacturationApporteurs(new Date());
      break;
    case "passage-quotidien": {
      // Le passage traite TOUTE la base (les données des autres specs en parallèle aussi) et son bilan ne porte
      // qu'un compteur d'erreurs global. `erreursSpec` ne retient que celles de la donnée de la spec : une erreur
      // sur une ligne n'écrit rien pour elle (elle « revient au passage suivant »), donc une présentation de la
      // spec (`presentationId`) restée « reservee » après le passage est la trace d'une erreur qui la concerne.
      const bilan = await passerReseauApporteurs(
        new Date(a["maintenant"] ? String(a["maintenant"]) : Date.now()),
      );
      let erreursSpec = 0;
      if (a["presentationId"] && bilan.erreurs > 0) {
        const reste = await prisma.presentationEntreprise.findFirst({
          where: { id: String(a["presentationId"]), statut: "reservee" },
          select: { id: true },
        });
        erreursSpec = reste ? bilan.erreurs : 0;
      }
      sortie = { ...bilan, erreursSpec };
      break;
    }
    case "reculer-reservation": {
      // Horloge simulée : on recule d'autant la saisie et les bornes de la réservation.
      const jours = Number(a["jours"]);
      const id = String(a["presentationId"]);
      const p = await prisma.presentationEntreprise.findUniqueOrThrow({ where: { id } });
      await prisma.presentationEntreprise.update({
        where: { id },
        data: { recueAt: new Date(p.recueAt.getTime() - jours * JOUR) },
      });
      const r = await prisma.presentationReservation.findUnique({ where: { presentationId: id } });
      if (r)
        await prisma.presentationReservation.update({
          where: { presentationId: id },
          data: {
            reserveeJusquAt: new Date(r.reserveeJusquAt.getTime() - jours * JOUR),
            creeAt: new Date(r.creeAt.getTime() - jours * JOUR),
          },
        });
      sortie = { ok: true };
      break;
    }
    case "lire-presentation": {
      const id = String(a["presentationId"]);
      sortie = {
        presentation: await prisma.presentationEntreprise.findUnique({
          where: { id },
          select: { statut: true, recueAt: true, confirmeeAt: true, protegeeJusquAt: true },
        }),
        reservation: await prisma.presentationReservation.findUnique({
          where: { presentationId: id },
        }),
      };
      break;
    }
    case "presentation-de": {
      const p = await prisma.presentationEntreprise.findFirst({
        where: { apporteurId: String(a["apporteurId"]) },
        orderBy: { creeAt: "desc" },
        select: { id: true, siren: true },
      });
      sortie = p;
      break;
    }
    case "declaration-ancienne": {
      // Une déclaration d'AVANT le 10/12/2026 : un seul nom (« Prénom Nom »), aucune ligne de coordonnées.
      const siren = sirenFictif();
      const u = uniq();
      const p = await prisma.presentationEntreprise.create({
        data: {
          apporteurId: String(a["apporteurId"]),
          siren,
          denomination: String(a["denomination"]),
          personneNom: encryptPii(String(a["personneNom"]))!,
          personneFonction: "Directeur",
          personneEmail: encryptPii(`ancienne.${u}@exemple.invalid`)!,
          recueAt: new Date(),
        },
      });
      sortie = { id: p.id, siren };
      break;
    }
    case "coordonnees-de": {
      // La ligne des coordonnées séparées de la déclaration de cette entreprise, DÉCHIFFRÉE (aucune ligne : null),
      // avec la valeur BRUTE stockée (preuve du chiffrement) et l'ancien `personneNom` déchiffré.
      const p = await prisma.presentationEntreprise.findFirst({
        where: { apporteurId: String(a["apporteurId"]), denomination: String(a["denomination"]) },
        select: { id: true, personneNom: true },
      });
      const l = p
        ? await prisma.presentationCoordonnees.findUnique({ where: { presentationId: p.id } })
        : null;
      sortie = p
        ? {
            personneNom: decryptPii(p.personneNom),
            coordonnees: l
              ? {
                  prenom: decryptPii(l.personnePrenom),
                  nomFamille: decryptPii(l.personneNomFamille),
                  adresse: decryptPii(l.adresse),
                  origine: l.adresseOrigine,
                  adresseBrute: l.adresse,
                }
              : null,
          }
        : null;
      break;
    }
    case "commissions": {
      const ls = await prisma.commissionApporteur.findMany({
        where: { apporteurId: String(a["apporteurId"]) },
        select: {
          id: true,
          statut: true,
          montantCents: true,
          activite: true,
          palier: true,
          autofactureNumero: true,
          avoirNumero: true,
          factureId: true,
        },
      });
      sortie = ls;
      break;
    }
    default:
      throw new Error(`commande inconnue : ${commande}`);
  }
  process.stdout.write(`${JSON.stringify(sortie)}\n`);
  void randomUUID;
  await prisma.$disconnect();
}
await main();
// Les clients Redis/BullMQ importés par le worker gardent le processus ouvert : sortie explicite.
process.exit(0);
