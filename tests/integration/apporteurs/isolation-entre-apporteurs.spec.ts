/**
 * ISOLATION ENTRE APPORTEURS CONTRE UN VRAI POSTGRES (lot A1 du cahier V10 ; P1-01 de 23 ;
 * T-ROL-05, T-ROL-06, S-01, S-02 ; 21 § 3.3).
 *
 *     pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/isolation-entre-apporteurs.spec.ts
 *
 * Question posée : le jeton de l'apporteur A ouvre-t-il QUELQUE CHOSE de l'apporteur B ?
 * Des apporteurs complets sont semés (pièce, autofacture, avoir, relevé, fiche et photo d'équipe,
 * avenants, demandes, changement de compte) ; chaque route (`route.ts`), chaque page (`page.tsx`),
 * le layout du journal et chaque Server Action de l'espace sont appelés pour de vrai, contre la base.
 * Seuls les effets de bord externes sont simulés (R2, registre public, e-mail, débit, adresse IP,
 * rendu de navigation).
 *
 * La preuve n'est pas « ça répond 404 » mais « ça répond EXACTEMENT comme pour un objet absent » :
 * statut, corps et en-têtes identiques à ceux d'une requête portant un identifiant inexistant ; et,
 * pour une action, « RIEN n'a bougé en base » (instantané de toutes les tables qui portent
 * l'identifiant de B, avant et après). Aucune différence ne doit révéler que B existe.
 *
 * Cas, pour chaque route :
 *   1. identifiant de B + jeton de A ;
 *   2. identifiant de A + jeton de A + objet enfant de B (numéro de facture, de relevé) ;
 *   3. jeton altéré d'un caractère ;
 *   4. ancien jeton après « se déconnecter » (`versionLien`) ;
 *   5. dossier retiré du réseau ;
 *   6. lien mal formé : aucune requête en base (espion posé sur le singleton `@/lib/prisma`) ;
 *   7. dossier NON signé dont le lien a plus de 30 jours (date figée) ;
 * + un témoin : le lien légitime de A est bien servi (sinon la preuve serait creuse).
 * Mêmes cas pour chaque page, et pour chaque Server Action (liste vérifiée par `grep` plus bas).
 *
 * Une route qui FUIRAIT ne serait pas corrigée ici : son cas serait marqué `it.fails` avec « fuite à
 * corriger, PR séparée ». Aucune fuite n'a été relevée.
 *
 * Sans `DATABASE_URL`, ce fichier ÉCHOUE — il ne se saute pas. Et il REFUSE de tourner contre une
 * base qui n'est pas jetable (garde ci-dessous).
 *
 * Nettoyage : tout ce qui peut être supprimé l'est (`afterAll`, dans l'ordre des clés étrangères :
 * enfants des fiches d'équipe, fiches, tables de l'apporteur, journaux, apporteur, challenge,
 * interrupteurs posés, dossier de photos, variables d'environnement). Restent, par construction, les
 * lignes des tables EN AJOUT SEUL (déclencheur `no_delete` / « ne se supprime pas ») : relevés
 * mensuels, changements de compte, historique d'IBAN, primes de challenge, registre des numéros émis ;
 * et, derrière elles, les fiches d'apporteur qu'elles référencent. Ces lignes se reconnaissent à
 * leur préfixe de société `Isolation-A1-` ; les identifiants et les numéros viennent de `randomUUID()`
 * avec vérification en base : deux exécutions ne se chevauchent jamais. La base d'intégration est
 * jetable (la garde ci-dessus l'impose).
 */
// @vitest-environment node

import { createHash, randomUUID } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { decryptPii } from "@/lib/pii-crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * GARDE DE SÉCURITÉ — s'exécute AVANT tout import (`vi.hoisted`). Ce test écrit et supprime des
 * lignes : il ne tourne que contre une base locale jetable. Hôtes admis : localhost, 127.0.0.1 et
 * `postgres` (service du job d'intégration). Noms de base admis : ceux qui contiennent « test », et
 * `axion_ia_ci` (la base du job d'intégration de `ci.yml`, qui ne porte pas « test » dans son nom).
 */
const env = vi.hoisted(() => {
  const brut = process.env["DATABASE_URL"];
  if (!brut) throw new Error("DATABASE_URL absent : ce test exige Postgres");
  let hote = "";
  let base = "";
  try {
    const u = new URL(brut);
    hote = u.hostname;
    base = decodeURIComponent(u.pathname.replace(/^\//, ""));
  } catch {
    throw new Error("DATABASE_URL illisible : refus de lancer le test d'isolation.");
  }
  const hoteAdmis = ["localhost", "127.0.0.1", "postgres"].includes(hote);
  const baseAdmise = /test/i.test(base) || base === "axion_ia_ci";
  if (!hoteAdmis || !baseAdmise || process.env["NODE_ENV"] === "production") {
    throw new Error(
      `REFUS : ce test écrit et supprime des lignes. Il ne tourne que sur une base jetable ` +
        `(hôte localhost, 127.0.0.1 ou postgres ; nom de base contenant « test », ou axion_ia_ci). ` +
        `Reçu : hôte « ${hote} », base « ${base} ».`,
    );
  }
  const sauvegarde = { ...process.env } as Record<string, string | undefined>;
  // Les IBAN sont stockés chiffrés (CHECK `enc:v2:` en base) : sans clé, le test en poserait un en
  // clair et la base le refuserait. Clé jetable, tirée à l'exécution, retirée en partant.
  if (!process.env["PII_ENCRYPTION_KEY"]) {
    process.env["PII_ENCRYPTION_KEY"] = Array.from(
      globalThis.crypto.getRandomValues(new Uint8Array(32)),
    )
      .map((o) => o.toString(16).padStart(2, "0"))
      .join("");
  }
  return { sauvegarde };
});

vi.mock("server-only", () => ({}));
// Lot 5-G2 : le module des récompenses en nature est fermé par une constante ; un seul cas l'ouvre.
const nature = vi.hoisted(() => ({ ouverte: false }));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-nature", () => ({
  CIRCUIT_DE_PAIEMENT_DES_LOTS_PRET: false,
  challengesNatureActifs: () => nature.ouverte,
}));

const h = vi.hoisted(() => ({
  appelsR2: [] as string[],
  courriels: [] as { gabarit: string; entityId: string }[],
  registre: [] as string[],
  apres: [] as (() => Promise<void> | void)[],
}));

// Effets de bord externes : jamais le réseau. R2 rend un faux PDF qui PORTE sa clé, de sorte
// qu'un octet d'un autre apporteur serait visible dans le corps de la réponse.
vi.mock("@/lib/r2-storage", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  getObjectBufferR2: async (cle: string) => {
    h.appelsR2.push(cle);
    return Buffer.from(`%PDF-1.4 ${cle}`);
  },
  isR2Configured: () => true,
  putObjectR2: async () => undefined,
  uploadToR2: async () => undefined,
  deleteObjectR2: async () => undefined,
}));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: async () => ({ allowed: true }) }));
vi.mock("@/lib/client-ip", () => ({
  getClientIp: async () => "203.0.113.9",
  getClientUserAgent: async () => "vitest",
}));
vi.mock("@/lib/security/ip-hash", () => ({ hashIp: () => "hash-fixe" }));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined, revalidateTag: () => undefined }));
vi.mock("next/navigation", () => ({
  // Rendu complet d'une page (accueil V10) : les composants clients les demandent.
  useRouter: () => ({ push: () => undefined, replace: () => undefined, refresh: () => undefined }),
  useParams: () => ({}),
  RedirectType: { push: "push", replace: "replace" },
  usePathname: () => "/",
  // Comme Next : l'erreur porte un `digest` (les actions la relancent telle quelle).
  redirect: (url: string) => {
    throw Object.assign(new Error(`NEXT_REDIRECT:${url}`), { digest: `NEXT_REDIRECT;${url}` });
  },
  notFound: () => {
    throw Object.assign(new Error("NEXT_NOT_FOUND"), { digest: "NEXT_HTTP_ERROR_FALLBACK;404" });
  },
}));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-forwarded-for": "203.0.113.9", "user-agent": "vitest" }),
  cookies: async () => ({
    get: () => undefined,
    getAll: () => [],
    has: () => false,
    set: () => undefined,
  }),
}));
// `after()` n'existe qu'en requête réelle : on garde les tâches pour les jouer à la main (layout).
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  after: (tache: () => Promise<void> | void) => {
    h.apres.push(tache);
  },
}));
// Hors `[locale]/`, la page « aperçu » fournit elle-même le contexte next-intl ; on n'en exécute
// pas le rendu, seulement la décision d'accès (même doublure que le spec unitaire de la page).
vi.mock("next-intl/server", () => ({ getMessages: async () => ({}) }));
vi.mock("@/i18n/navigation", () => ({
  Link: () => null,
  usePathname: () => "/",
  useRouter: () => ({ push: () => undefined, replace: () => undefined }),
  redirect: () => undefined,
}));
vi.mock("@/features/apporteurs-reseau/signaler", () => ({ signalerErreurReseau: () => undefined }));
vi.mock("@/features/apporteurs-reseau/alerte-interne", () => ({
  alerteInterne: async () => undefined,
}));
// L'envoi d'e-mail : on le COMPTE (jamais d'envoi réel). `envoyer` est la seule sortie vers un tiers.
vi.mock("@/features/apporteurs-reseau/envois", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  envoyer: async (e: { gabarit: string; entityId: string }) => {
    h.courriels.push({ gabarit: e.gabarit, entityId: e.entityId });
    return "envoye";
  },
}));
// Antivirus (démon ClamAV) : jamais le réseau ; un fichier de test est « sain ».
vi.mock("@/server/careers/clamav", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  analyserOctets: async () => ({ issue: "sain" }),
}));
// Registre public (INSEE) : jamais le réseau ; on COMPTE les consultations.
vi.mock("@/features/apporteurs-reseau/annuaire", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  lireRegistre: async (siren: string) => {
    h.registre.push(siren);
    return { ok: false, raison: "introuvable" };
  },
  lireEtablissementParSiret: async (siret: string) => {
    h.registre.push(siret);
    return { ok: false, raison: "introuvable" };
  },
}));

import { PrismaClient } from "../../../prisma/generated/client";
import { encryptPii } from "../../../src/lib/pii-crypto";
import { hashEmailForLookup } from "../../../src/lib/security/email-hash";
import { prisma as prismaApp } from "../../../src/lib/prisma";
import { viderCacheInterrupteursEquipe } from "../../../src/server/equipe/interrupteurs";
import { jetonDossier } from "../../../src/features/apporteurs-reseau/jeton";
import { empreinteChallenge } from "../../../src/features/apporteurs-reseau/challenge-regles";
import { PIECES_POUR_SIGNER } from "../../../src/features/apporteurs-reseau/regles-dossier";
import {
  CLES_ACCEPTATIONS,
  CLES_DECLARATIONS,
} from "../../../src/features/apporteurs-reseau/signature-regles";
import { CONTRAT_V2_MARKDOWN } from "../../../src/features/apporteurs-reseau/contrat-v2";
import { empreinte, texteDuContrat } from "../../../src/features/apporteurs-reseau/contrat-pdf";
import { lireDossier } from "../../../src/features/apporteurs-reseau/donnees";
import { validerDeclaration } from "../../../src/features/apporteurs-reseau/declaration-champs";
import { ORIGINES_ADRESSE } from "../../../src/features/apporteurs-reseau/origines-adresse";
import { valeursDuContrat } from "../../../src/features/apporteurs-reseau/signature-regles";
import { CLES_CASES_AVENANT } from "../../../src/features/apporteurs-reseau/avenant/acceptation-regles";
import { CASE_AVENANT_PAGE } from "../../../src/features/apporteurs-reseau/avenant-page/regles";

const prisma = new PrismaClient();

/**
 * Nouveau design V10 : « Ma photo », « Photos récentes », la vignette et les actions photo ne s'ouvrent qu'allumé. Allumé
 * seulement autour des cas qui le portent (`v10: true`) : sinon les redirections des autres écrans changent de base.
 */
const INTERRUPTEUR_V10 = "APPORTEUR_ESPACE_V10_ENABLED";
const avecV10 = (porte: boolean | undefined) => {
  if (!porte) return;
  beforeAll(() => {
    process.env[INTERRUPTEUR_V10] = "true";
  });
  afterAll(() => {
    delete process.env[INTERRUPTEUR_V10];
  });
};

const INTERRUPTEURS = [
  "APPORTEUR_MES_COMMISSIONS_ENABLED",
  "APPORTEUR_SUPPORTS_FICHES_ENABLED",
  "APPORTEUR_KIT_RESEAUX_ENABLED",
  "APPORTEUR_CARTE_VISITE_ENABLED",
  "APPORTEUR_CHALLENGES_ESPACE_ENABLED",
  // Niveaux allumés : éteints, un challenge à accord demandé est tu (affiche non servie).
  "APPORTEUR_CHALLENGES_PALIERS_ENABLED",
] as const;

/** Interrupteurs d'équipe (table `site_settings`) à allumer pour que « Ma page » et les rappels s'ouvrent. */
const CLES_EQUIPE_ALLUMEES = [
  "equipe.ma_page_v2",
  "equipe.fenetre_rappel",
  "equipe.acces_demandes_contact",
  "equipe.accord_provisoire_signature",
  "equipe.avenant_appel",
] as const;

/** Instant figé des cas d'expiration : 70 jours après le dernier envoi (1er octobre 2026). */
const MAINTENANT_FIGE = new Date("2026-12-10T10:00:00.000Z");
const DERNIER_ENVOI_ANCIEN = new Date("2026-10-01T09:00:00.000Z");

type Apporteur = {
  id: string;
  versionLien: number;
  jeton: string;
  facture: string;
  avoir: string;
  releve: string;
  pieceId: string;
  /** Marque unique : elle ne doit JAMAIS apparaître dans une réponse faite à un autre apporteur. */
  marque: string;
  /** Fiche d'équipe (aperçu) et sa photo, pour les apporteurs signés. */
  ficheId: string | null;
  demandeId: string | null;
  changementId: string | null;
  avenantId: string | null;
  avenantPageId: string | null;
  etat: "signe" | "en_cours";
  /** Nom de famille semé (le nom tapé à la signature est « Test <court> »). */
  court: string;
};

type Cible = { id: string; jeton: string };

// ── Registre de ce que le test crée (nettoyage en `afterAll`) ───────────────────────────────────

const PREFIXE_SOCIETE = "Isolation-A1-";
const creees: string[] = [];
const challengesCrees: string[] = [];
const interrupteursPoses: string[] = [];
let dossierPhotos = "";
let CHALLENGE_ID = "";
/** La phrase qui demande l'accord (lot 5-E1) : sans elle, rien n'est exigé. */
const REGLEMENT_A_ACCEPTER =
  "Vous acceptez ce règlement dans votre espace avant le versement d’une prime.";
let A: Apporteur;
let B: Apporteur;
let AE: Apporteur;
let BE: Apporteur;
let AP: Apporteur; // signé, réservé aux actions qui dépendent de l'état de la fiche (aucune autre n'y touche)
let BP: Apporteur;
let AS: Apporteur; // signé, sans demande de changement de compte en attente
let BS: Apporteur;
let X: Apporteur; // non signé, lien expiré (30 jours), complet pour signer
let RETIRE: Apporteur;
const numerosPris = new Set<string>();

/**
 * Numéro à `chiffres` chiffres dans [debut, debut + etendue[, tiré d'un UUID (jamais `Math.random`)
 * et vérifié libre en base : aucun chevauchement possible, avec une exécution précédente non plus.
 */
async function numeroLibre(
  prefixe: string,
  debut: number,
  etendue: number,
  existe: (numero: string) => Promise<boolean>,
): Promise<string> {
  for (let essai = 0; essai < 50; essai += 1) {
    const brut = parseInt(randomUUID().replace(/-/g, "").slice(0, 10), 16);
    const numero = `${prefixe}${debut + (brut % etendue)}`;
    if (numerosPris.has(numero) || (await existe(numero))) continue;
    numerosPris.add(numero);
    return numero;
  }
  throw new Error(`aucun numéro libre pour ${prefixe}`);
}

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

/** Un SIRET valide (clé de Luhn) construit sur un SIREN valide. */
function siretValide(siren: string, nic: string): string {
  const base = siren + nic.slice(0, 4);
  for (let c = 0; c < 10; c += 1) {
    const candidat = `${base}${c}`;
    let somme = 0;
    for (let i = 0; i < candidat.length; i += 1) {
      let n = Number(candidat[candidat.length - 1 - i]);
      if (i % 2 === 1) {
        n *= 2;
        if (n > 9) n -= 9;
      }
      somme += n;
    }
    if (somme % 10 === 0) return candidat;
  }
  throw new Error("SIRET introuvable");
}
const SIREN_ESSAI = "123456782";
const SIRET_ESSAI = siretValide(SIREN_ESSAI, "0001");
// SIREN fictif valide et DIFFÉRENT de celui des entreprises présentées : un apporteur ne présente pas sa propre entreprise.
const SIREN_APPORTEUR = "987654324";

/**
 * Les champs d'une déclaration d'entreprise VALIDE, contrôlés par la règle réelle du produit
 * (`validerDeclaration`, partagée avec le formulaire) : si le formulaire évolue (champ ajouté,
 * rendu obligatoire), ce témoin échoue ICI, avec le message de la règle, au lieu de laisser croire
 * à une fuite d'isolation. L'origine d'adresse vient de la constante de production.
 */
function declarationValide(lien: { id: string; jeton: string }): Record<string, string> {
  const champs: Record<string, string> = {
    siret: SIRET_ESSAI,
    denomination: "Entreprise Fictive",
    adresseRue: "12 rue des Fleurs",
    adresseCodePostal: "75001",
    adresseVille: "Paris",
    adresseOrigine: ORIGINES_ADRESSE[0],
    personnePrenom: "Jean",
    personneNomFamille: "Dupont",
    personneFonction: "Dirigeant",
    personneEmail: "jean.dupont@exemple.invalid",
    // Différent du numéro de l'apporteur semé (0102030405) : sinon la règle « coordonnées de l'apporteur » refuse.
    personneTelephone: "0145678901",
    dateContact: new Date().toISOString().slice(0, 10),
  };
  const r = validerDeclaration(champs, new Date());
  if (!r.ok) throw new Error(`Le témoin de déclaration n'est plus valide : ${r.message}`);
  // Lot 4 : la case « Je l'ai prévenue… » est obligatoire (hors validerDeclaration) ; l'écran l'envoie.
  return { ...lien, ...champs, prevenue: "on" };
}
const IBAN_ESSAI = "FR7630006000011234567890189";
/** Un autre IBAN valide : le changement de compte refuse « c'est déjà le compte de votre fiche ». */
const IBAN_AUTRE = "FR1420041010050500013M02606";

type OptionsSemis = {
  etat?: "signe" | "en_cours";
  /** Lien envoyé il y a longtemps (date figée) : expiré à `MAINTENANT_FIGE`. */
  ancien?: boolean;
  /** Dossier en cours complet : il pourrait être signé (rien ne manque). */
  complet?: boolean;
  /** Sans demande de changement de compte en attente (le compte ne peut en porter qu'une). */
  sansChangement?: boolean;
};

async function semer(court: string, o: OptionsSemis = {}): Promise<Apporteur> {
  const etat = o.etat ?? "signe";
  const signe = etat === "signe";
  const numeroFacture = await numeroLibre("AXI-APP-2026-", 100000, 400000, async (n) =>
    Boolean(await prisma.commissionApporteur.findFirst({ where: { autofactureNumero: n } })),
  );
  const avoir = await numeroLibre("AXI-APP-2026-", 500000, 400000, async (n) =>
    Boolean(await prisma.commissionApporteur.findFirst({ where: { avoirNumero: n } })),
  );
  const numeroReleve = await numeroLibre("REL-2026-11-", 1000, 9000, async (n) =>
    Boolean(await prisma.releveMensuelApporteur.findFirst({ where: { numero: n } })),
  );
  const email = `${court}.${randomUUID()}@exemple.invalid`;
  const maintenant = new Date();
  const creeAt = o.ancien ? DERNIER_ENVOI_ANCIEN : maintenant;
  const complet = signe || o.complet === true;
  const a = await prisma.apporteurReseau.create({
    data: {
      prenom: encryptPii("Test")!,
      nom: encryptPii(court)!,
      email: encryptPii(email)!,
      emailHash: hashEmailForLookup(email)!,
      statut: signe ? "signe" : "dossier_en_cours",
      creeAt,
      ...(complet
        ? {
            telephone: encryptPii("0102030405")!,
            siren: SIREN_APPORTEUR,
            denomination: `${PREFIXE_SOCIETE}${court}-${randomUUID()}`,
            adresse: "1 rue de l'Essai, 75001 Paris",
            statutJuridique: "micro_entrepreneur",
            regimeTva: "franchise_293b",
            iban: encryptPii(IBAN_ESSAI)!,
          }
        : { denomination: `${PREFIXE_SOCIETE}${court}-${randomUUID()}` }),
      ...(signe
        ? {
            signeParApporteurAt: maintenant,
            signeParSocieteAt: maintenant,
            signatureApporteur: { version: "2.6", nom: `Test ${court}` },
          }
        : {}),
    },
    select: { id: true, versionLien: true },
  });
  creees.push(a.id);
  // Lien envoyé : c'est lui qui fait courir (ou non) le délai de 30 jours.
  if (!signe) {
    await prisma.emailLog.create({
      data: {
        template: "apporteur-dossier-lien",
        recipient: email,
        entityType: "ApporteurReseau",
        entityId: a.id,
        status: "sent",
        sentAt: o.ancien ? DERNIER_ENVOI_ANCIEN : maintenant,
        createdAt: o.ancien ? DERNIER_ENVOI_ANCIEN : maintenant,
      },
    });
  }
  if (complet) {
    for (const type of PIECES_POUR_SIGNER) {
      await prisma.pieceApporteur.create({
        data: {
          apporteurId: a.id,
          type,
          nomFichier: `${type}-${court}.pdf`,
          typeMime: "application/pdf",
          taille: 10,
          sha256: "c".repeat(64),
        },
      });
    }
  }

  let pieceId = "";
  let ficheId: string | null = null;
  let demandeId: string | null = null;
  let changementId: string | null = null;
  let avenantId: string | null = null;
  let avenantPageId: string | null = null;
  if (signe) {
    await prisma.apporteurReseau.update({
      where: { id: a.id },
      data: { contratSigneCle: `apporteurs/contrats/${a.id}/contrat-signe.pdf` },
    });
    await prisma.commissionApporteur.create({
      data: {
        apporteurId: a.id,
        factureId: randomUUID(),
        activite: "formation",
        factureHtCents: 100000,
        montantCents: 10000,
        statut: "versee",
        autofactureNumero: numeroFacture,
        avoirNumero: avoir,
      },
    });
    await prisma.releveMensuelApporteur.create({
      data: {
        numero: numeroReleve,
        apporteurId: a.id,
        periode: "2026-11",
        statut: "envoye",
        coupureAt: maintenant,
        contenu: {},
        empreinteSha256: "a".repeat(64),
        pdfR2Key: `apporteurs/releves/${a.id}/${numeroReleve}-aaaaaaaa.pdf`,
        envoyeAt: maintenant,
        prisAt: maintenant,
        emailJobId: `job-${randomUUID()}`,
      },
    });
    const piece = await prisma.pieceApporteur.create({
      data: {
        apporteurId: a.id,
        type: "identite",
        nomFichier: `kbis-${court}.pdf`,
        typeMime: "application/pdf",
        taille: 10,
        sha256: "b".repeat(64),
      },
      select: { id: true },
    });
    pieceId = piece.id;

    // Fiche d'équipe (aperçu) + photo réelle dont le fichier PORTE l'identifiant : un octet d'un
    // autre apporteur serait visible dans le corps de la réponse.
    const jetonPhoto = randomUUID().replace(/-/g, "");
    const fiche = await prisma.teamMember.create({
      data: {
        slug: `iso-a1-${randomUUID()}`,
        category: "apporteur",
        status: "en_apercu",
        firstName: "Test",
        jobTitle: "Apporteur",
        apporteurReseauId: a.id,
        photoKind: "reelle",
        photoEtat: "validee",
        photoUrl256: `/api/equipe/photo/${jetonPhoto}/256`,
        photoUrl1024: `/api/equipe/photo/${jetonPhoto}/1024`,
      },
      select: { id: true },
    });
    ficheId = fiche.id;
    for (const taille of ["256", "1024"]) {
      writeFileSync(join(dossierPhotos, `${jetonPhoto}-${taille}.webp`), `RIFFfake ${a.id}`);
    }

    const demande = await prisma.teamMemberDemande.create({
      data: {
        submissionId: randomUUID(),
        memberId: fiche.id,
        apporteurId: a.id,
        informe: "avec_coordonnees",
      },
      select: { id: true },
    });
    demandeId = demande.id;

    // Avenant 2.8 en attente, aux empreintes VALIDES : si la vérification du jeton sautait, la
    // décision passerait et le statut changerait.
    const texteAvenant = `Avenant d'essai ${a.id}`;
    const avenant = await prisma.apporteurAvenant.create({
      data: {
        apporteurId: a.id,
        numero: 1,
        versionCible: "2.8",
        versionDepart: "2.6",
        texteAvenant,
        texteAvenantSha256: empreinte(texteAvenant),
        texteContratSha256: empreinte(CONTRAT_V2_MARKDOWN),
        statut: "propose",
      },
      select: { id: true },
    });
    avenantId = avenant.id;
    const texteAvenantPage = `Avenant « page » d'essai ${a.id}`;
    const avenantPage = await prisma.teamPageAvenant.create({
      data: {
        apporteurId: a.id,
        version: "demandes-page-v1",
        texte: texteAvenantPage,
        texteSha256: sha256(texteAvenantPage),
        statut: "propose",
      },
      select: { id: true },
    });
    avenantPageId = avenantPage.id;

    // Demande de changement de compte EN ATTENTE (annulable).
    const idChangement = randomUUID();
    const changement = o.sansChangement
      ? null
      : await prisma.apporteurChangementIban.create({
          data: {
            id: idChangement,
            apporteurId: a.id,
            statut: "a_confirmer",
            iban: encryptPii(IBAN_ESSAI, {
              aad: `changement-iban:${idChangement}`,
              cleExigee: true,
            }),
            ibanEmpreinte: sha256(`iban-${a.id}`),
            ibanFin4: "9189",
            origine: "espace",
          },
          select: { id: true },
        });
    changementId = changement?.id ?? null;
  }
  return {
    id: a.id,
    versionLien: a.versionLien,
    jeton: jetonDossier(a.id, a.versionLien)!,
    facture: numeroFacture,
    avoir,
    releve: numeroReleve,
    pieceId,
    marque: a.id,
    ficheId,
    demandeId,
    changementId,
    avenantId,
    avenantPageId,
    etat: signe ? "signe" : "en_cours",
    court,
  };
}

/** Une réponse HTTP réduite à ce qu'un client peut observer (date et longueur exclues). */
async function observer(r: Response) {
  const entetes: Record<string, string> = {};
  r.headers.forEach((v, k) => {
    if (k !== "date") entetes[k] = v;
  });
  return { statut: r.status, entetes, corps: await r.text() };
}

/** Une altération d'UN caractère du jeton, qui reste bien formée (43 caractères base64url). */
function alterer(jeton: string): string {
  return (jeton[0] === "A" ? "B" : "A") + jeton.slice(1);
}

type Params = { id: string; jeton: string } & Record<string, string>;
type Appel = (p: Params, requete?: string) => Promise<Response>;

const URL_BASE = "https://axion-ia.com/apporteur/test";
const faire =
  (charger: () => Promise<{ GET: (r: Request, c: never) => Promise<Response> }>): Appel =>
  async (p, requete = "") => {
    const { GET } = await charger();
    return GET(new Request(`${URL_BASE}${requete}`), { params: Promise.resolve(p) } as never);
  };

type Route = {
  nom: string;
  appel: Appel;
  /** Requête (query string) qui rend la route utile. */
  requete?: string;
  /** Paramètres propres à la route, pour l'apporteur donné (objet enfant lui appartenant). */
  enfant?: (a: Apporteur) => Record<string, string>;
  /** Paramètres d'URL qui ne désignent aucun objet d'un apporteur (clé de catalogue, identifiant de challenge). */
  fixe?: () => Record<string, string>;
  /** Un objet enfant bien formé, mais inexistant. */
  enfantAbsent?: Record<string, string>;
  /** Le lien légitime est-il servi avec un 200 dans ce bac à sable ? (toutes : oui, depuis la relecture) */
  temoin200: true;
  /** Route V10 : interrupteur du nouveau design allumé pour ce cas seulement. */
  v10?: true;
};

const ROUTES: Route[] = [
  {
    nom: "factures/[numero]",
    appel: faire(() => import("@/app/apporteur/dossier/[id]/[jeton]/factures/[numero]/route")),
    enfant: (a) => ({ numero: a.facture }),
    enfantAbsent: { numero: "AXI-APP-2026-8888" },
    temoin200: true,
  },
  {
    nom: "factures/[numero] (avoir)",
    appel: faire(() => import("@/app/apporteur/dossier/[id]/[jeton]/factures/[numero]/route")),
    enfant: (a) => ({ numero: a.avoir }),
    enfantAbsent: { numero: "AXI-APP-2026-8888" },
    temoin200: true,
  },
  {
    nom: "releves/[numero]",
    appel: faire(() => import("@/app/apporteur/dossier/[id]/[jeton]/releves/[numero]/route")),
    enfant: (a) => ({ numero: a.releve }),
    enfantAbsent: { numero: "REL-2026-11-8888" },
    temoin200: true,
  },
  {
    nom: "contrat",
    appel: faire(() => import("@/app/apporteur/dossier/[id]/[jeton]/contrat/route")),
    temoin200: true,
  },
  {
    nom: "guide",
    appel: faire(() => import("@/app/apporteur/dossier/[id]/[jeton]/guide/route")),
    temoin200: true,
  },
  {
    nom: "livret",
    appel: faire(() => import("@/app/apporteur/dossier/[id]/[jeton]/livret/route")),
    temoin200: true,
  },
  {
    nom: "fiche-commissions",
    appel: faire(() => import("@/app/apporteur/dossier/[id]/[jeton]/fiche-commissions/route")),
    temoin200: true,
  },
  {
    nom: "charte",
    appel: faire(() => import("@/app/apporteur/dossier/[id]/[jeton]/charte/route")),
    temoin200: true,
  },
  {
    nom: "supports/carte/pdf",
    appel: faire(() => import("@/app/apporteur/dossier/[id]/[jeton]/supports/carte/pdf/route")),
    requete: "?format=recto",
    temoin200: true,
  },
  {
    nom: "supports/fiche/[cle]/pdf",
    appel: faire(
      () => import("@/app/apporteur/dossier/[id]/[jeton]/supports/fiche/[cle]/pdf/route"),
    ),
    // « services » : fiche générique, toujours servie. La Journée IA est derrière son propre interrupteur (éteint).
    fixe: () => ({ cle: "services" }),
    temoin200: true,
  },
  {
    // Flyer 2027 : nouvel espace seulement ; le nom et le téléphone viennent du dossier du lien.
    nom: "supports/flyer/[cle]/pdf",
    v10: true,
    appel: faire(
      () => import("@/app/apporteur/dossier/[id]/[jeton]/supports/flyer/[cle]/pdf/route"),
    ),
    fixe: () => ({ cle: "formations" }),
    temoin200: true,
  },
  {
    nom: "challenge/affiche/[challengeId]",
    appel: faire(
      () => import("@/app/apporteur/dossier/[id]/[jeton]/challenge/affiche/[challengeId]/route"),
    ),
    fixe: () => ({ challengeId: CHALLENGE_ID }),
    temoin200: true,
  },
  {
    nom: "challenge/affiche/[challengeId]/pdf",
    appel: faire(
      () =>
        import("@/app/apporteur/dossier/[id]/[jeton]/challenge/affiche/[challengeId]/pdf/route"),
    ),
    fixe: () => ({ challengeId: CHALLENGE_ID }),
    temoin200: true,
  },
  {
    nom: "ma-page/photo/[taille]",
    appel: faire(() => import("@/app/apporteur/dossier/[id]/[jeton]/ma-page/photo/[taille]/route")),
    fixe: () => ({ taille: "256" }),
    temoin200: true,
  },
  {
    // Vignette du cadre V10 : la photo de la fiche DU dossier du lien, jamais un identifiant reçu du client.
    nom: "photo/vignette",
    v10: true,
    appel: faire(() => import("@/app/apporteur/dossier/[id]/[jeton]/photo/vignette/route")),
    temoin200: true,
  },
];

// ── Instantané de la base : tout ce qui porte l'identifiant d'un apporteur ──────────────────────

let colonnesApporteur: { table: string; colonne: string }[] | null = null;

async function lireColonnes(): Promise<{ table: string; colonne: string }[]> {
  if (colonnesApporteur) return colonnesApporteur;
  const lignes = await prisma.$queryRawUnsafe<{ table_name: string; column_name: string }[]>(
    `select table_name, column_name from information_schema.columns
       where table_schema = 'public'
         and ((column_name in ('apporteur_id', 'apporteur_reseau_id'))
           or (table_name = 'activity_logs' and column_name = 'target_id')
           or (table_name = 'email_logs' and column_name = 'entity_id'))
       order by 1, 2`,
  );
  colonnesApporteur = lignes.map((l) => ({ table: l.table_name, colonne: l.column_name }));
  return colonnesApporteur;
}

/** Les lignes de B, dans chaque table qui le référence, plus ses fiches d'équipe et leurs enfants. */
async function instantane(id: string): Promise<Record<string, unknown>> {
  const sortie: Record<string, unknown> = {};
  const lire = async (sql: string): Promise<unknown> => {
    const r = await prisma.$queryRawUnsafe<{ j: unknown }[]>(sql, id);
    return r[0]?.j ?? [];
  };
  sortie["apporteurs_reseau"] = await lire(
    `select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) as j from apporteurs_reseau t where id = $1::uuid`,
  );
  for (const { table, colonne } of await lireColonnes()) {
    sortie[`${table}.${colonne}`] = await lire(
      `select coalesce(jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text), '[]'::jsonb) as j
         from "${table}" t where "${colonne}"::text = $1::text`,
    );
  }
  const enfants = await prisma.$queryRawUnsafe<{ table_name: string }[]>(
    `select table_name from information_schema.columns
       where table_schema = 'public' and column_name = 'member_id' order by 1`,
  );
  for (const { table_name: table } of enfants) {
    sortie[`${table}.member_id`] = await lire(
      `select coalesce(jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text), '[]'::jsonb) as j
         from "${table}" t
        where member_id in (select id from team_members where apporteur_reseau_id = $1::uuid)`,
    );
  }
  return sortie;
}

/**
 * Compte les requêtes que le CODE (singleton `@/lib/prisma`) envoie aux dossiers pendant `fn`.
 * L'espion est un intergiciel `$use` posé sur ce singleton (les délégués Prisma sont des proxys :
 * `vi.spyOn` dessus les casse). Il compte les requêtes sur `ApporteurReseau` et
 * `ApporteurReseauRetrait`, et toute requête SQL brute.
 */
const compteur = { actif: false, n: 0 };
let intergicielPose = false;
function poserCompteur(): void {
  if (intergicielPose) return;
  intergicielPose = true;
  prismaApp.$use(async (params, next) => {
    if (
      compteur.actif &&
      (params.model === "ApporteurReseau" ||
        params.model === "ApporteurReseauRetrait" ||
        params.model === undefined)
    ) {
      compteur.n += 1;
    }
    return next(params);
  });
}

async function requetesEnBase(fn: () => Promise<unknown>): Promise<number> {
  poserCompteur();
  compteur.n = 0;
  compteur.actif = true;
  try {
    await fn();
    return compteur.n;
  } finally {
    compteur.actif = false;
  }
}

// ── Observation d'un appel de page ou d'action (issue réduite à du texte comparable) ────────────

/**
 * L'issue d'un appel : valeur rendue (JSON) ou erreur levée (redirection, introuvable). Les
 * identifiants et jetons passés sont remplacés par des repères, pour comparer « B + jeton de A » à
 * « identifiant inconnu + jeton de A » : seule une DIFFÉRENCE DE FOND ferait échouer l'égalité.
 */
async function issue(
  fn: () => Promise<unknown>,
  remplacer: { ids?: string[]; jetons?: string[] } = {},
): Promise<string> {
  let brut: string;
  try {
    const r = await fn();
    // Un élément React porte son composant dans `type` : on en garde le NOM (sinon `props: {}` ne dit rien).
    brut =
      r === undefined
        ? "undefined"
        : `OK:${JSON.stringify(r, (_k, v) => (typeof v === "function" ? `[composant ${v.name}]` : v))}`;
  } catch (e) {
    brut = `LEVE:${e instanceof Error ? e.message : String(e)}`;
  }
  for (const id of remplacer.ids ?? []) brut = brut.split(id).join("<ID>");
  for (const jeton of remplacer.jetons ?? []) brut = brut.split(jeton).join("<JETON>");
  return brut;
}

const formulaire = (champs: Record<string, string | string[] | Blob>): FormData => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(champs)) {
    if (Array.isArray(v)) for (const x of v) fd.append(k, x);
    else fd.set(k, v);
  }
  return fd;
};

const fichier = (nom = "rib.pdf") =>
  new File([new Uint8Array([0x25, 0x50, 0x44, 0x46])], nom, { type: "application/pdf" });

beforeAll(async () => {
  for (const nom of INTERRUPTEURS) process.env[nom] = "true";
  // Changement de compte : service ouvert, et secret d'empreinte (jetable) présent.
  process.env["APPORTEUR_CHANGEMENT_IBAN_ENABLED"] = "true";
  process.env["IBAN_EMPREINTE_SECRET"] ||= randomUUID() + randomUUID();
  dossierPhotos = mkdtempSync(join(tmpdir(), "isolation-a1-photos-"));
  process.env["TEAM_PHOTO_PUBLIC_PATH"] = dossierPhotos;
  // Interrupteurs d'équipe : on ne touche que ce qui n'existe pas, et on le retire en partant.
  for (const cle of CLES_EQUIPE_ALLUMEES) {
    const deja = await prisma.siteSetting.findUnique({ where: { key: cle } });
    if (deja) continue;
    await prisma.siteSetting.create({
      data: { key: cle, value: { actif: true, depuis: "2026-01-01T00:00:00.000Z" } },
    });
    interrupteursPoses.push(cle);
  }
  A = await semer("alice");
  B = await semer("bruno");
  AE = await semer("alice-en-cours", { etat: "en_cours", complet: true });
  BE = await semer("bruno-en-cours", { etat: "en_cours", complet: true });
  AP = await semer("alice-propre");
  BP = await semer("bruno-propre");
  AS = await semer("alice-sans-changement", { sansChangement: true });
  BS = await semer("bruno-sans-changement", { sansChangement: true });
  X = await semer("xavier-expire", { etat: "en_cours", complet: true, ancien: true });
  RETIRE = await semer("retire");
  await prisma.apporteurReseauRetrait.create({ data: { apporteurId: RETIRE.id, motif: "test" } });
  // « Retiré » sans argent en jeu : la page est neutre (aucun mode restreint).
  await prisma.commissionApporteur.updateMany({
    where: { apporteurId: RETIRE.id },
    data: { statut: "versee" },
  });
  // Un challenge publié, avec un résultat (prime) pour A et pour B.
  const challenge = await prisma.challengeApporteur.create({
    data: {
      titre: `${PREFIXE_SOCIETE}challenge`,
      debutLe: new Date("2026-01-01"),
      finLe: new Date("2099-12-31"),
      produit: "journee-ia",
      critere: "facturees_dans_la_periode",
      seuil: 3,
      primeHtCents: 50000,
      reglement: REGLEMENT_A_ACCEPTER,
      reglementSha256: sha256(REGLEMENT_A_ACCEPTER),
      statut: "publie",
      publieAt: new Date("2026-01-01T00:00:00Z"),
      // Lot 5-E1 : ne compte que challenges à paliers allumés.
      acceptationRequise: true,
    },
    select: { id: true },
  });
  CHALLENGE_ID = challenge.id;
  challengesCrees.push(challenge.id);
  for (const a of [A, B]) {
    await prisma.challengePrime.create({
      data: {
        challengeId: challenge.id,
        apporteurId: a.id,
        statut: "a_valider",
        atteintLe: new Date("2026-06-01"),
        nbJournees: 3,
        preuves: [{ numero: a.facture, apporteur: a.id }],
      },
    });
  }
}, 120_000);

afterAll(async () => {
  // Ordre des clés étrangères : enfants de la fiche, fiche, tables de l'apporteur, puis l'apporteur.
  // Les tables en AJOUT SEUL (déclencheur) refusent la suppression : on les laisse (voir l'en-tête).
  const ids = creees;
  try {
    for (const id of ids) {
      const fiches = await prisma.$queryRawUnsafe<{ id: string }[]>(
        `select id from team_members where apporteur_reseau_id = $1::uuid`,
        id,
      );
      const enfants = await prisma.$queryRawUnsafe<{ table_name: string }[]>(
        `select table_name from information_schema.columns
           where table_schema = 'public' and column_name = 'member_id'`,
      );
      for (const f of fiches) {
        for (const { table_name: t } of enfants) {
          await prisma
            .$executeRawUnsafe(`delete from "${t}" where member_id = $1::uuid`, f.id)
            .catch(() => undefined);
        }
      }
      for (const { table, colonne } of await lireColonnes()) {
        if (table === "apporteurs_reseau" || table === "activity_logs" || table === "email_logs")
          continue;
        await prisma
          .$executeRawUnsafe(`delete from "${table}" where "${colonne}"::text = $1::text`, id)
          .catch(() => undefined);
      }
      await prisma
        .$executeRawUnsafe(`delete from activity_logs where target_id::text = $1::text`, id)
        .catch(() => undefined);
      await prisma
        .$executeRawUnsafe(`delete from email_logs where entity_id = $1`, id)
        .catch(() => undefined);
      await prisma.apporteurReseau.delete({ where: { id } }).catch(() => undefined);
    }
    for (const c of challengesCrees) {
      await prisma.challengePrime.deleteMany({ where: { challengeId: c } }).catch(() => undefined);
      await prisma.challengeApporteur.delete({ where: { id: c } }).catch(() => undefined);
    }
    for (const cle of interrupteursPoses) {
      await prisma.siteSetting.delete({ where: { key: cle } }).catch(() => undefined);
    }
  } finally {
    if (dossierPhotos) rmSync(dossierPhotos, { recursive: true, force: true });
    // Restaure l'environnement tel qu'il était avant le fichier.
    for (const k of Object.keys(process.env)) {
      if (!(k in env.sauvegarde)) delete process.env[k];
    }
    for (const [k, v] of Object.entries(env.sauvegarde)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    vi.useRealTimers();
    await prisma.$disconnect();
    await prismaApp.$disconnect();
  }
}, 120_000);

beforeEach(() => {
  h.appelsR2.length = 0;
  h.courriels.length = 0;
  h.registre.length = 0;
  h.apres.length = 0;
});

// ═════════════════════════════════════════════════════════════════════════════════════════════════
// 1. ROUTES
// ═════════════════════════════════════════════════════════════════════════════════════════════════

describe("isolation A/B : routes de l'espace", () => {
  for (const route of ROUTES) {
    describe(route.nom, () => {
      avecV10(route.v10);
      const ref = (id: string, jeton: string, extra: Record<string, string> = {}): Params => ({
        id,
        jeton,
        ...extra,
      });
      const enfantA = (a: Apporteur) => ({
        ...(route.fixe ? route.fixe() : {}),
        ...(route.enfant ? route.enfant(a) : {}),
      });

      it("témoin : le lien légitime de A est servi, et rien de B n'y figure", async () => {
        const r = await route.appel(ref(A.id, A.jeton, enfantA(A)), route.requete);
        expect(r.status).toBe(200);
        const corps = await r.text();
        expect(corps).not.toContain(B.id);
        expect(corps).not.toContain(B.facture);
        expect(corps).not.toContain(B.releve);
      });

      it("1. id de B + jeton de A : même réponse qu'un dossier inexistant", async () => {
        const attaque = await observer(
          await route.appel(ref(B.id, A.jeton, enfantA(B)), route.requete),
        );
        const absent = await observer(
          await route.appel(ref(randomUUID(), A.jeton, enfantA(B)), route.requete),
        );
        expect(attaque).toEqual(absent);
        expect(attaque.statut).toBe(404);
        expect(attaque.corps).not.toContain(B.marque);
        expect(attaque.corps).not.toContain(B.facture);
        expect(attaque.corps).not.toContain(B.releve);
        expect(h.appelsR2).toEqual([]);
      });

      if (route.enfant) {
        it("2. id de A + jeton de A + objet enfant de B : même réponse qu'un objet absent", async () => {
          const attaque = await observer(
            await route.appel(ref(A.id, A.jeton, enfantA(B)), route.requete),
          );
          h.appelsR2.length = 0;
          const absent = await observer(
            await route.appel(
              ref(A.id, A.jeton, { ...(route.fixe ? route.fixe() : {}), ...route.enfantAbsent }),
              route.requete,
            ),
          );
          expect(attaque).toEqual(absent);
          expect(attaque.statut).toBe(404);
          expect(attaque.corps).not.toContain(B.marque);
          // R2 n'a jamais été interrogé sur une clé de B.
          expect(h.appelsR2.filter((c) => c.includes(B.id))).toEqual([]);
        });
      }

      it("3. jeton altéré d'un caractère : même réponse qu'un dossier inexistant", async () => {
        const attaque = await observer(
          await route.appel(ref(A.id, alterer(A.jeton), enfantA(A)), route.requete),
        );
        const absent = await observer(
          await route.appel(ref(randomUUID(), A.jeton, enfantA(A)), route.requete),
        );
        expect(attaque).toEqual(absent);
        expect(attaque.statut).toBe(404);
        expect(attaque.corps).not.toContain(A.marque);
      });

      it("4. ancien jeton après déconnexion (versionLien) : refusé", async () => {
        const c = await semer("revoque");
        const ancien = c.jeton;
        // Avant la déconnexion, le lien sert.
        const avant = await route.appel(ref(c.id, ancien, enfantA(c)), route.requete);
        expect(avant.status).toBe(200);
        await prisma.apporteurReseau.update({
          where: { id: c.id },
          data: { versionLien: { increment: 1 } },
        });
        const apres = await observer(
          await route.appel(ref(c.id, ancien, enfantA(c)), route.requete),
        );
        const absent = await observer(
          await route.appel(ref(randomUUID(), ancien, enfantA(c)), route.requete),
        );
        expect(apres).toEqual(absent);
        expect(apres.statut).toBe(404);
        expect(apres.corps).not.toContain(c.marque);
      });

      it("5. dossier retiré du réseau (sans argent en jeu) : refusé, même réponse neutre", async () => {
        const attaque = await observer(
          await route.appel(ref(RETIRE.id, RETIRE.jeton, enfantA(RETIRE)), route.requete),
        );
        const absent = await observer(
          await route.appel(ref(randomUUID(), RETIRE.jeton, enfantA(RETIRE)), route.requete),
        );
        expect(attaque).toEqual(absent);
        expect(attaque.statut).toBe(404);
      });

      it("6. lien mal formé : même réponse neutre, aucune requête sur les dossiers", async () => {
        // Témoin : l'espion COMPTE bien (sinon le « 0 » ne prouverait rien) — un lien valide
        // fait des requêtes sur les dossiers, via le même singleton que le code.
        const temoin = await requetesEnBase(async () => {
          await route.appel(ref(A.id, A.jeton, enfantA(A)), route.requete);
        });
        expect(temoin).toBeGreaterThan(0);

        let r: Response | undefined;
        const n = await requetesEnBase(async () => {
          r = await route.appel(ref("pas-un-uuid", "court", enfantA(A)), route.requete);
        });
        expect(r!.status).toBe(404);
        expect(n).toBe(0);
        const mal = await observer(r!);
        const absent = await observer(
          await route.appel(ref(randomUUID(), A.jeton, enfantA(A)), route.requete),
        );
        expect(mal).toEqual(absent);
      });

      describe("7. dossier non signé, lien de plus de 30 jours (date figée)", () => {
        beforeAll(() => {
          vi.useFakeTimers({ toFake: ["Date"] });
          vi.setSystemTime(MAINTENANT_FIGE);
        });
        afterAll(() => {
          vi.useRealTimers();
        });

        // PDF nommés dans l'e-mail de bienvenue : avec SON jeton, l'accueil du dossier (il propose un lien neuf).
        const versSonAccueil = ["guide", "livret", "fiche-commissions"].includes(route.nom);
        it("jeton de A sur l'id d'un dossier expiré : réponse d'un dossier absent ; son propre jeton : rien n'est servi", async () => {
          const absent = await observer(
            await route.appel(ref(randomUUID(), A.jeton, enfantA(X)), route.requete),
          );
          const parA = await observer(
            await route.appel(ref(X.id, A.jeton, enfantA(X)), route.requete),
          );
          const parLuiMeme = await observer(
            await route.appel(ref(X.id, X.jeton, enfantA(X)), route.requete),
          );
          expect(parA).toEqual(absent);
          expect(absent.statut).toBe(404);
          if (versSonAccueil) {
            expect(parLuiMeme.statut).toBe(307);
            expect(parLuiMeme.entetes["location"]).toBe(BASE(X));
            expect(parLuiMeme.corps).toBe("");
          } else expect(parLuiMeme).toEqual(absent);
          expect(parLuiMeme.corps).not.toContain(X.id);
        });
      });
    });
  }
});

// ═════════════════════════════════════════════════════════════════════════════════════════════════
// 2. PAGES (page.tsx) ET LAYOUT
// ═════════════════════════════════════════════════════════════════════════════════════════════════

type PageDef = {
  /** Page ouverte aux seuls contrats en vigueur 2.13. */
  contrat213?: true;
  nom: string;
  charger: () => Promise<{ default: (p: never) => Promise<unknown> }>;
  /** Paramètres propres à la page (hors id et jeton). */
  extra?: () => Record<string, string>;
  /**
   * Pour un apporteur signé sans rien de plus, la page de A sert-elle ? Sinon, redirection attendue ;
   * `404` : l'adresse n'existe pour personne, lien bon compris.
   */
  temoin: "rend" | "404" | { redirige: string };
  /**
   * Ce que la page rend quand le lien ne désigne aucun dossier : `404` (NEXT_NOT_FOUND) ou
   * `reserve` (l'écran neutre « Réservé » : « Ce lien ne permet pas d'ouvrir cette page. Utilisez le lien personnel… », le même
   * pour un identifiant inconnu : il ne dit rien de B).
   */
  neutre: "404" | "reserve" | "invalide";
  /** Écran V10 : interrupteur du nouveau design allumé pour ce cas seulement. */
  v10?: true;
  /** La même page dans le nouveau design : hors du compte « un cas par page.tsx », et sa vue est rendue. */
  nouvelEspace?: true;
};

const BASE = (a: { id: string; jeton: string }) => `/apporteur/dossier/${a.id}/${a.jeton}`;

const PAGES: PageDef[] = [
  {
    nom: "accueil",
    charger: () => import("@/app/apporteur/dossier/[id]/[jeton]/page") as never,
    temoin: "rend",
    neutre: "404",
  },
  {
    nom: "documents",
    charger: () => import("@/app/apporteur/dossier/[id]/[jeton]/documents/page") as never,
    temoin: "rend",
    neutre: "reserve",
  },
  {
    nom: "factures",
    charger: () => import("@/app/apporteur/dossier/[id]/[jeton]/factures/page") as never,
    temoin: "rend",
    neutre: "404",
  },
  {
    nom: "mes-commissions",
    charger: () => import("@/app/apporteur/dossier/[id]/[jeton]/mes-commissions/page") as never,
    temoin: "rend",
    neutre: "404",
  },
  {
    nom: "commissions",
    charger: () => import("@/app/apporteur/dossier/[id]/[jeton]/commissions/page") as never,
    temoin: "rend",
    neutre: "reserve",
  },
  {
    nom: "stats",
    charger: () => import("@/app/apporteur/dossier/[id]/[jeton]/stats/page") as never,
    temoin: "rend",
    neutre: "404",
  },
  {
    nom: "entreprises",
    charger: () => import("@/app/apporteur/dossier/[id]/[jeton]/entreprises/page") as never,
    temoin: "rend",
    neutre: "404",
  },
  {
    nom: "demandes",
    charger: () => import("@/app/apporteur/dossier/[id]/[jeton]/demandes/page") as never,
    temoin: "rend",
    neutre: "404",
  },
  {
    nom: "outils",
    charger: () => import("@/app/apporteur/dossier/[id]/[jeton]/outils/page") as never,
    temoin: "rend",
    neutre: "reserve",
  },
  {
    nom: "supports",
    charger: () => import("@/app/apporteur/dossier/[id]/[jeton]/supports/page") as never,
    temoin: "rend",
    neutre: "reserve",
  },
  {
    nom: "supports/kit-reseaux",
    charger: () =>
      import("@/app/apporteur/dossier/[id]/[jeton]/supports/kit-reseaux/page") as never,
    temoin: "rend",
    neutre: "reserve",
  },
  {
    nom: "aide",
    charger: () => import("@/app/apporteur/dossier/[id]/[jeton]/aide/page") as never,
    temoin: "rend",
    neutre: "invalide",
  },
  {
    nom: "avenant",
    charger: () => import("@/app/apporteur/dossier/[id]/[jeton]/avenant/page") as never,
    temoin: "rend",
    neutre: "404",
  },
  {
    nom: "avenant-appel",
    charger: () => import("@/app/apporteur/dossier/[id]/[jeton]/avenant-appel/page") as never,
    temoin: "rend",
    neutre: "404",
  },
  {
    nom: "avenant-page",
    charger: () => import("@/app/apporteur/dossier/[id]/[jeton]/avenant-page/page") as never,
    temoin: "rend",
    neutre: "404",
  },
  {
    nom: "challenge",
    charger: () => import("@/app/apporteur/dossier/[id]/[jeton]/challenge/page") as never,
    temoin: "rend",
    neutre: "404",
  },
  {
    nom: "challenge/reglements",
    charger: () =>
      import("@/app/apporteur/dossier/[id]/[jeton]/challenge/reglements/page") as never,
    temoin: "rend",
    neutre: "404",
  },
  {
    nom: "challenge/reglement/[challengeId]",
    charger: () =>
      import("@/app/apporteur/dossier/[id]/[jeton]/challenge/reglement/[challengeId]/page") as never,
    extra: () => ({ challengeId: CHALLENGE_ID }),
    temoin: "rend",
    neutre: "404",
  },
  {
    nom: "entreprises/echanges",
    v10: true,
    contrat213: true,
    charger: () => {
      process.env["APPORTEUR_ANNUAIRE_ENABLED"] = "true";
      return import("@/app/apporteur/dossier/[id]/[jeton]/entreprises/echanges/page") as never;
    },
    temoin: "rend",
    neutre: "404",
  },
  {
    nom: "entreprises/trouver",
    v10: true,
    contrat213: true,
    charger: () => {
      // Annuaire allumé pour ces cas ; sans cookie de recherche, rien n'est demandé au CRM.
      process.env["APPORTEUR_ANNUAIRE_ENABLED"] = "true";
      return import("@/app/apporteur/dossier/[id]/[jeton]/entreprises/trouver/page") as never;
    },
    temoin: "rend",
    neutre: "404",
  },
  {
    nom: "photo",
    v10: true,
    charger: () => import("@/app/apporteur/dossier/[id]/[jeton]/photo/page") as never,
    temoin: "rend",
    neutre: "404",
  },
  {
    nom: "photo/recentes",
    v10: true,
    charger: () => import("@/app/apporteur/dossier/[id]/[jeton]/photo/recentes/page") as never,
    temoin: "rend",
    neutre: "404",
  },
  {
    nom: "ma-page",
    charger: () => import("@/app/apporteur/dossier/[id]/[jeton]/ma-page/page") as never,
    temoin: "rend",
    neutre: "invalide",
  },
  {
    nom: "ma-page/apercu",
    charger: () => import("@/app/apporteur/dossier/[id]/[jeton]/ma-page/apercu/page") as never,
    temoin: "rend",
    neutre: "invalide",
  },
  {
    // La fiche seule, chargée dans l'iframe « Mobile » de l'aperçu : mêmes gardes que l'aperçu.
    nom: "ma-page/apercu/cadre",
    charger: () =>
      import("@/app/apporteur/dossier/[id]/[jeton]/ma-page/apercu/cadre/page") as never,
    temoin: "rend",
    neutre: "invalide",
  },
  {
    nom: "ma-page/corriger",
    charger: () => import("@/app/apporteur/dossier/[id]/[jeton]/ma-page/corriger/page") as never,
    temoin: "rend",
    neutre: "invalide",
  },
  {
    nom: "ma-page/retirer",
    charger: () => import("@/app/apporteur/dossier/[id]/[jeton]/ma-page/retirer/page") as never,
    // A n'a aucune page à retirer : « Ma page web » dit où elle en est.
    temoin: { redirige: "/ma-page" },
    neutre: "invalide",
  },
  {
    // Droit d'accès aux demandes de contact (H3) : lien qui n'ouvre rien ⇒ 404 neutre.
    nom: "ma-page/demandes-contact",
    charger: () =>
      import("@/app/apporteur/dossier/[id]/[jeton]/ma-page/demandes-contact/page") as never,
    temoin: "rend",
    neutre: "404",
  },
  {
    nom: "ma-page/sur-le-site",
    charger: () => import("@/app/apporteur/dossier/[id]/[jeton]/ma-page/sur-le-site/page") as never,
    temoin: "rend",
    neutre: "invalide",
  },
  {
    // Adresse inconnue : rien n'est lu, la réponse est la même pour tous.
    nom: "[...reste]",
    charger: () => import("@/app/apporteur/dossier/[id]/[jeton]/[...reste]/page") as never,
    temoin: "404",
    neutre: "404",
  },
];

for (const nom of ["accueil", "entreprises", "demandes"]) {
  const actuel = PAGES.find((p) => p.nom === nom)!;
  PAGES.push({ ...actuel, v10: true, nouvelEspace: true });
}

/** Le carnet et l'annuaire exigent un contrat en vigueur 2.13 : version posée le temps de l'essai. */
const poserVersionContrat = (v: string) =>
  prisma.$executeRaw`UPDATE apporteurs_reseau SET signature_apporteur = jsonb_set(signature_apporteur::jsonb, '{version}', to_jsonb(${v}::text)) WHERE signature_apporteur IS NOT NULL`;

describe("isolation A/B : pages de l'espace", () => {
  it("la liste des pages couvre chaque page.tsx de l'espace (aucune oubliée)", async () => {
    const { readdirSync } = await import("node:fs");
    const trouvees = readdirSync("src/app/apporteur/dossier/[id]/[jeton]", {
      recursive: true,
      encoding: "utf8",
    })
      .filter((f) => f === "page.tsx" || f.endsWith("/page.tsx"))
      .map((f) => f.replace(/\/?page\.tsx$/, ""))
      .map((f) => (f === "" ? "accueil" : f))
      .sort();
    expect(
      PAGES.filter((p) => !p.nouvelEspace)
        .map((p) => p.nom)
        .sort(),
    ).toEqual(trouvees);
  });

  const appeler = (def: PageDef, id: string, jeton: string) => async () => {
    const mod = await def.charger();
    return mod.default({
      params: Promise.resolve({ id, jeton, ...(def.extra ? def.extra() : {}) }),
      searchParams: Promise.resolve({}),
    } as never);
  };

  for (const def of PAGES) {
    describe(def.nouvelEspace ? `${def.nom} (nouvel espace)` : def.nom, () => {
      avecV10(def.v10);
      if (def.contrat213) {
        beforeAll(async () => {
          await poserVersionContrat("2.13");
        });
        afterAll(async () => {
          await poserVersionContrat("2.6");
        });
      }
      it("témoin : la page de A, avec son propre jeton, se rend sans erreur et sans rien de B", async () => {
        const mod = await def.charger();
        let sortie: unknown;
        let leve: unknown;
        try {
          sortie = await mod.default({
            params: Promise.resolve({
              id: A.id,
              jeton: A.jeton,
              ...(def.extra ? def.extra() : {}),
            }),
            searchParams: Promise.resolve({}),
          } as never);
        } catch (e) {
          leve = e;
        }
        if (typeof def.temoin === "object") {
          expect(leve).toBeInstanceOf(Error);
          expect((leve as Error).message).toBe(`NEXT_REDIRECT:${BASE(A)}${def.temoin.redirige}`);
        } else if (def.temoin === "404") {
          expect(sortie).toBeUndefined();
          expect(leve).toBeInstanceOf(Error);
          expect((leve as Error).message).toBe("NEXT_NOT_FOUND");
        } else {
          expect(leve, `la page « ${def.nom} » de A ne doit pas lever`).toBeUndefined();
          expect(sortie).toBeDefined();
          const texte = JSON.stringify(sortie, (_k, v) => (typeof v === "bigint" ? String(v) : v));
          expect(texte).not.toContain(B.id);
          expect(texte).not.toContain(B.facture);
        }
        if (def.nouvelEspace) {
          // La page ne rend que « <Vue …/> » : sans rendre la vue, ses lectures ne seraient pas jouées.
          const vue = sortie as { type: (props: unknown) => Promise<unknown>; props: unknown };
          // Le cadre est asynchrone (il lit si « Trouver » est ouvert) : on attend tout le flux.
          const { renderToReadableStream } = await import("react-dom/server");
          const flux = await renderToReadableStream((await vue.type(vue.props)) as never);
          await flux.allReady;
          const html = await new Response(flux).text();
          expect(html).toContain(BASE(A));
          expect(html).not.toContain(B.id);
          expect(html).not.toContain(B.facture);
          expect(html).not.toContain(B.jeton);
        }
      });

      it("id de B + jeton de A : NEXT_NOT_FOUND, comme un dossier inexistant", async () => {
        const absentId = randomUUID();
        const attaque = await issue(appeler(def, B.id, A.jeton), {
          ids: [B.id],
          jetons: [A.jeton],
        });
        const absent = await issue(appeler(def, absentId, A.jeton), {
          ids: [absentId],
          jetons: [A.jeton],
        });
        if (def.neutre === "404") expect(attaque).toBe("LEVE:NEXT_NOT_FOUND");
        else if (def.neutre === "reserve") {
          expect(attaque).toMatch(/^OK:/);
          expect(attaque).toContain("Réservé");
        } else {
          // Écran « lien invalide » : le même pour un identifiant inconnu (égalité ci-dessous).
          expect(attaque).toMatch(/^OK:/);
          expect(attaque).toContain("[composant EcranInvalide]");
        }
        expect(attaque).toBe(absent);
      });

      it("jeton de B altéré, ou de A sur le dossier retiré : même issue qu'un dossier inexistant", async () => {
        const absentId = randomUUID();
        const absent = await issue(appeler(def, absentId, A.jeton), {
          ids: [absentId],
          jetons: [A.jeton],
        });
        expect(
          await issue(appeler(def, B.id, alterer(B.jeton)), {
            ids: [B.id],
            jetons: [alterer(B.jeton), A.jeton],
          }),
        ).toBe(absent);
        expect(
          await issue(appeler(def, RETIRE.id, RETIRE.jeton), {
            ids: [RETIRE.id],
            jetons: [RETIRE.jeton, A.jeton],
          }),
        ).toBe(absent);
      });

      describe("dossier non signé, lien de plus de 30 jours (date figée)", () => {
        beforeAll(() => {
          vi.useFakeTimers({ toFake: ["Date"] });
          vi.setSystemTime(MAINTENANT_FIGE);
        });
        afterAll(() => {
          vi.useRealTimers();
        });

        it("jeton de A sur l'id d'un dossier expiré : la réponse d'un dossier absent, pas l'écran « expiré »", async () => {
          const absentId = randomUUID();
          const absent = await issue(appeler(def, absentId, A.jeton), {
            ids: [absentId],
            jetons: [A.jeton],
          });
          const attaque = await issue(appeler(def, X.id, A.jeton), {
            ids: [X.id],
            jetons: [A.jeton],
          });
          expect(attaque).toBe(absent);
        });
      });
    });
  }

  describe("page d'accueil : l'écran « lien expiré » n'est servi qu'à son propre jeton", () => {
    beforeAll(() => {
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(MAINTENANT_FIGE);
    });
    afterAll(() => {
      vi.useRealTimers();
    });

    it("témoin : avec son jeton, le dossier expiré rend l'écran de renouvellement ; avec celui de A, 404", async () => {
      const mod = await PAGES[0]!.charger();
      const propre = await mod.default({
        params: Promise.resolve({ id: X.id, jeton: X.jeton }),
      } as never);
      expect(propre).toBeDefined();
      // L'écran de renouvellement porte l'identifiant et le jeton DE SON propriétaire seulement.
      const texte = JSON.stringify(propre);
      expect(texte).toContain(X.id);
      expect(texte).not.toContain(A.id);
      await expect(
        mod.default({ params: Promise.resolve({ id: X.id, jeton: A.jeton }) } as never),
      ).rejects.toThrow("NEXT_NOT_FOUND");
    });

    it("la sous-page d'un dossier expiré renvoie à l'accueil pour son propre jeton, 404 pour celui de A", async () => {
      const mod = await PAGES.find((p) => p.nom === "factures")!.charger();
      await expect(
        mod.default({ params: Promise.resolve({ id: X.id, jeton: X.jeton }) } as never),
      ).rejects.toThrow(`NEXT_REDIRECT:${BASE(X)}`);
      await expect(
        mod.default({ params: Promise.resolve({ id: X.id, jeton: A.jeton }) } as never),
      ).rejects.toThrow("NEXT_NOT_FOUND");
    });
  });
});

describe("isolation A/B : clic de garde, interrupteur « garde_demandes » ALLUMÉ", () => {
  const CLE = "equipe.garde_demandes";
  const demandesDe = (apporteurId: string) =>
    prisma.teamMemberDemande.findFirstOrThrow({
      where: { apporteurId },
      select: { id: true, regime: true, gardeJusquAt: true, rappelPersonneAt: true },
    });

  it("la demande de B, avec le lien de A : refus, rien ne bouge chez B ; la demande de A passe (témoin)", async () => {
    const poseIci = !(await prisma.siteSetting.findUnique({ where: { key: CLE } }));
    if (poseIci) {
      await prisma.siteSetting.create({
        data: { key: CLE, value: { actif: true, depuis: "2026-01-01T00:00:00.000Z" } },
      });
    }
    // Verdict n° 4 (point 3) : `interrupteurs.ts` garde l'état « éteint » en cache ; sans ce vidage, `gardeActive()` reste faux.
    viderCacheInterrupteursEquipe();
    const dA = await demandesDe(A.id);
    const dB = await demandesDe(B.id);
    const limite = new Date(Date.now() + 3 * 3_600_000);
    await prisma.teamMemberDemande.updateMany({
      where: { id: { in: [dA.id, dB.id] } },
      data: {
        regime: "garde_v3",
        gardeJusquAt: limite,
        // Une vraie offre porte sa promesse client ; sans elle, la ligne est un doublon (clic refusé).
        promesseClientAt: new Date(limite.getTime() + 3_600_000),
      },
    });
    try {
      const { formulaireGarde } = await import(`${D}/demandes/garde-actions`);
      const avantB = await instantane(B.id);
      const avantLigneB = await demandesDe(B.id);

      await formulaireGarde(
        formulaire({ id: A.id, jeton: A.jeton, demandeId: dB.id, choix: "acceptee" }),
      );
      expect(await instantane(B.id)).toEqual(avantB);
      expect(await demandesDe(B.id)).toEqual(avantLigneB);
      expect((await demandesDe(B.id)).rappelPersonneAt).toBeNull();

      // Témoin : avec SA demande, le clic écrit (sinon la preuve ci-dessus serait creuse).
      await formulaireGarde(
        formulaire({ id: A.id, jeton: A.jeton, demandeId: dA.id, choix: "acceptee" }),
      );
      expect((await demandesDe(A.id)).rappelPersonneAt).not.toBeNull();
    } finally {
      await prisma.teamMemberDemande.updateMany({
        where: { id: { in: [dA.id, dB.id] } },
        data: {
          regime: dA.regime,
          gardeJusquAt: null,
          promesseClientAt: null,
          rappelPersonneAt: null,
        },
      });
      if (poseIci) await prisma.siteSetting.delete({ where: { key: CLE } });
      // Le cache de 30 s garderait « allumé » pour le test suivant.
      viderCacheInterrupteursEquipe();
    }
  });
});

describe("isolation A/B : lien valide de A + demandeId de B (rappel et essai)", () => {
  const demandesDe = (apporteurId: string) =>
    prisma.teamMemberDemande.findFirstOrThrow({ where: { apporteurId } });

  it("« J'ai parlé » et « J'ai essayé » : refus neutre, rien ne bouge chez B ; témoin sur la demande de A", async () => {
    const dA = await demandesDe(A.id);
    const dB = await demandesDe(B.id);
    const { indiquerEssaiPersonneAction, indiquerRappelPersonneAction } = await import(
      `${D}/demandes/actions`
    );
    const avantB = await instantane(B.id);
    const avantLigneB = await demandesDe(B.id);

    for (const action of [indiquerRappelPersonneAction, indiquerEssaiPersonneAction]) {
      const r = await action(formulaire({ id: A.id, jeton: A.jeton, demandeId: dB.id }));
      expect(r.ok).toBe(false);
      expect(await instantane(B.id)).toEqual(avantB);
      expect(await demandesDe(B.id)).toEqual(avantLigneB);
    }

    // Témoin : avec SA demande, l'essai écrit (sinon la preuve ci-dessus serait creuse).
    const avantA = await instantane(A.id);
    const t = await indiquerEssaiPersonneAction(
      formulaire({ id: A.id, jeton: A.jeton, demandeId: dA.id }),
    );
    expect(t).toEqual({ ok: true });
    expect(await instantane(A.id)).not.toEqual(avantA);
  });
});

describe("isolation A/B : layout du journal des connexions", () => {
  async function connexions(
    id: string,
  ): Promise<{ evenement: string; version_lien: number | null }[]> {
    return prisma.$queryRawUnsafe(
      `select evenement, version_lien from apporteur_connexions where apporteur_id = $1::uuid order by 1, 2`,
      id,
    );
  }

  async function jouerLayout(id: string, jeton: string): Promise<void> {
    const { default: Layout } = await import("@/app/apporteur/dossier/[id]/[jeton]/layout");
    await Layout({ children: null, params: Promise.resolve({ id, jeton }) } as never);
    for (const t of h.apres.splice(0)) await t();
  }

  it("témoin : avec son propre lien, A voit une connexion « ouverture » notée à son nom (le journal n'est pas simulé)", async () => {
    const avant = (await connexions(A.id)).length;
    await jouerLayout(A.id, A.jeton);
    const apres = await connexions(A.id);
    expect(apres.length).toBe(avant + 1);
    expect(apres.filter((c) => c.evenement === "ouverture").length).toBeGreaterThan(0);
  });

  it("id de B + jeton de A : aucune connexion n'est notée sur B, ni ouverture ni espace fermé", async () => {
    const avantB = await connexions(B.id);
    const avantA = await connexions(A.id);
    await jouerLayout(B.id, A.jeton);
    const apresB = await connexions(B.id);
    // Les seules traces admises : une tentative ÉCHOUÉE, sans version de lien (le jeton de A n'est
    // d'aucune version de B). Jamais une ouverture : B n'a pas été « ouvert ».
    const nouvelles = apresB.slice(avantB.length);
    expect(apresB.filter((c) => c.evenement === "ouverture").length).toBe(
      avantB.filter((c) => c.evenement === "ouverture").length,
    );
    expect(apresB.filter((c) => c.evenement === "echec_espace_ferme").length).toBe(
      avantB.filter((c) => c.evenement === "echec_espace_ferme").length,
    );
    for (const n of apresB.filter((c) => !avantB.some((x) => x.evenement === c.evenement))) {
      expect(n).toEqual({ evenement: "echec_lien_invalide", version_lien: null });
    }
    expect(nouvelles.length).toBeLessThanOrEqual(1);
    // Et rien n'a été attribué à A.
    expect((await connexions(A.id)).length).toBe(avantA.length);
  });

  it("id inconnu + jeton de A : aucune ligne écrite nulle part (une URL au hasard ne remplit pas la table)", async () => {
    const compter = async () =>
      (
        await prisma.$queryRawUnsafe<{ n: bigint }[]>(
          `select count(*)::bigint as n from apporteur_connexions`,
        )
      )[0]!.n;
    const avant = await compter();
    await jouerLayout(randomUUID(), A.jeton);
    expect(await compter()).toBe(avant);
  });
});

// ═════════════════════════════════════════════════════════════════════════════════════════════════
// 3. SERVER ACTIONS
// ═════════════════════════════════════════════════════════════════════════════════════════════════

const D = "@/app/apporteur/dossier/[id]/[jeton]";

/** Un geste de « Mon carnet » (lot 10-D3), interrupteur allumé le temps de l'appel. */
async function gesteCarnet(cible: Cible, action: string, champs: Record<string, string>) {
  const actions = (await import(`${D}/_v10/carnet/actions`)) as unknown as Record<
    string,
    (fd: FormData) => Promise<void>
  >;
  process.env["APPORTEUR_CARNET_ENABLED"] = "true";
  await poserVersionContrat("2.13");
  try {
    return await actions[action]!(formulaire({ id: cible.id, jeton: cible.jeton, ...champs }));
  } finally {
    await poserVersionContrat("2.6");
    delete process.env["APPORTEUR_CARNET_ENABLED"];
  }
}

/** Un geste de « Trouver » (lot 10-F3), annuaire allumé le temps de l'appel. */
async function gesteAnnuaire(cible: Cible, action: string) {
  const actions = (await import(`${D}/_v10/annuaire/actions`)) as unknown as Record<
    string,
    (fd: FormData) => Promise<void>
  >;
  process.env["APPORTEUR_ANNUAIRE_ENABLED"] = "true";
  await poserVersionContrat("2.13");
  try {
    return await actions[action]!(formulaire({ id: cible.id, jeton: cible.jeton, siret: "123" }));
  } finally {
    await poserVersionContrat("2.6");
    delete process.env["APPORTEUR_ANNUAIRE_ENABLED"];
  }
}

type Action = {
  nom: string;
  /** Sujet attaqué : « signe » (A/B) ou « en_cours » (AE/BE, complet pour signer). */
  famille: "signe" | "en_cours" | "signe-sans-changement" | "signe-propre";
  /** L'appel, avec les données de `donnees` et le lien de `cible`. */
  appel: (cible: Cible, donnees: Apporteur) => Promise<unknown>;
  /** Le témoin (lien légitime d'un sujet neuf) : l'issue attendue, PRÉCISE. */
  attendu: (issue: string, sujet: Apporteur) => void;
  /** Le témoin écrit-il en base ? (sinon l'instantané doit rester égal) */
  ecrit: boolean;
  /** Action V10 : interrupteur du nouveau design allumé pour ce cas seulement. */
  v10?: true;
};

/** Les refus « neutres » d'un lien qui n'ouvre rien : un témoin ne doit JAMAIS s'y arrêter. */
const ECHEC_NEUTRE_ACTION =
  /Ce lien ne fonctionne plus|lien .*(invalide|expiré)|n'est plus utilisable/i;

/** Un PDF minimal, accepté par le contrôle de dépôt (signature, taille et structure de base). */
const PDF_VALIDE = () =>
  new File(
    [
      "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n" +
        "3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\n" +
        "trailer<</Root 1 0 R/Size 4>>\n%%EOF\n",
    ],
    "rib.pdf",
    { type: "application/pdf" },
  );

/** L'empreinte du contrat tel que la page l'AFFICHE aujourd'hui (le texte lu que signe la personne). */
async function empreinteContratAffiche(sujet: Apporteur): Promise<string> {
  const d = await lireDossier(sujet.id);
  if (!d) throw new Error("dossier introuvable pour l'empreinte");
  return empreinte(texteDuContrat(valeursDuContrat(d, new Date())));
}

const ACTIONS: Action[] = [
  // ── actions.ts ─────────────────────────────────────────────────────────────
  {
    nom: "rechercherSirenAction",
    famille: "en_cours",
    appel: async (c) => {
      const { rechercherSirenAction } = await import(`${D}/actions`);
      return rechercherSirenAction(c.id, c.jeton, SIREN_ESSAI);
    },
    attendu: (i) => {
      // Le lien passe ; c'est ensuite le registre (simulé : « introuvable ») qui répond.
      expect(i).toBe(
        'OK:{"ok":false,"raison":"introuvable","message":"Entreprise introuvable dans le registre : indiquez-la ci-dessous."}',
      );
      expect(h.registre).toEqual([SIREN_ESSAI]);
    },
    ecrit: false,
  },
  {
    nom: "enregistrerCoordonneesAction",
    famille: "en_cours",
    appel: async (c) => {
      const { enregistrerCoordonneesAction } = await import(`${D}/actions`);
      return enregistrerCoordonneesAction(
        formulaire({ id: c.id, jeton: c.jeton, telephone: "0611223344" }),
      );
    },
    attendu: (i) => expect(i).toBe('OK:{"ok":true}'),
    ecrit: true,
  },
  {
    nom: "enregistrerActiviteAction",
    famille: "en_cours",
    appel: async (c) => {
      const { enregistrerActiviteAction } = await import(`${D}/actions`);
      return enregistrerActiviteAction(
        formulaire({
          id: c.id,
          jeton: c.jeton,
          siren: SIRET_ESSAI,
          denomination: "Entreprise Fictive",
          adresse: "2 rue de l'Attaque, 75002 Paris",
          statutJuridique: "micro_entrepreneur",
          regimeTva: "franchise_293b",
          iban: IBAN_ESSAI,
          telephone: "0611223344",
        }),
      );
    },
    attendu: (i) => {
      expect(i).toBe('OK:{"ok":true}');
      expect(h.registre).toEqual([SIRET_ESSAI]);
    },
    ecrit: true,
  },
  {
    nom: "signerAction",
    famille: "en_cours",
    appel: async (c, donnees) => {
      const { signerAction } = await import(`${D}/actions`);
      // Dossier COMPLET, cases cochées, nom exact, empreinte du texte affiché : seule la vérification
      // du lien empêche la signature. Si elle sautait, le dossier de B passerait « à vérifier ».
      return signerAction(
        formulaire({
          id: c.id,
          jeton: c.jeton,
          nomTape: `Test ${donnees.court}`,
          declarations: [...CLES_DECLARATIONS],
          acceptations: [...CLES_ACCEPTATIONS],
          empreinteLue: await empreinteContratAffiche(donnees),
        }),
      );
    },
    attendu: (i) => expect(i).toBe('OK:{"ok":true}'),
    ecrit: true,
  },
  {
    nom: "deposerPieceAction",
    famille: "signe",
    appel: async (c) => {
      const { deposerPieceAction } = await import(`${D}/actions`);
      return deposerPieceAction(
        formulaire({
          id: c.id,
          jeton: c.jeton,
          type: "vigilance",
          dateDelivrance: new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10),
          fichier: PDF_VALIDE(),
        }),
      );
    },
    attendu: (i) => expect(i).toBe('OK:{"ok":true}'),
    ecrit: true,
  },
  // ── challenge/actions.ts (lot 5-E1 ; réglage à paliers allumé le temps de l'appel) ──
  {
    nom: "accepterReglementAction",
    famille: "signe",
    appel: async (c) => {
      const { accepterReglementAction } = await import(`${D}/challenge/actions`);
      const avant = process.env["APPORTEUR_CHALLENGES_PALIERS_ENABLED"];
      process.env["APPORTEUR_CHALLENGES_PALIERS_ENABLED"] = "true";
      try {
        return await accepterReglementAction(
          formulaire({
            id: c.id,
            jeton: c.jeton,
            challengeId: CHALLENGE_ID,
            accepte: "oui",
            empreinte: sha256(REGLEMENT_A_ACCEPTER),
          }),
        );
      } finally {
        if (avant === undefined) delete process.env["APPORTEUR_CHALLENGES_PALIERS_ENABLED"];
        else process.env["APPORTEUR_CHALLENGES_PALIERS_ENABLED"] = avant;
      }
    },
    attendu: (i) =>
      expect(i).toBe(
        `LEVE:NEXT_REDIRECT:/apporteur/dossier/<ID>/<JETON>/challenge/reglement/${CHALLENGE_ID}#accord`,
      ),
    ecrit: true,
  },
  // ── mes-commissions/actions-accord-facture.ts (accord « faites la facture » ; réglage allumé le temps de l'appel) ──
  {
    nom: "autoriserFactureDePrimeAction",
    famille: "signe",
    appel: async (c) => {
      const { autoriserFactureDePrimeAction } = await import(
        `${D}/mes-commissions/actions-accord-facture`
      );
      const avant = process.env["APPORTEUR_PRIMES_ACCORD_FACTURE_ENABLED"];
      process.env["APPORTEUR_PRIMES_ACCORD_FACTURE_ENABLED"] = "true";
      try {
        return await autoriserFactureDePrimeAction(
          formulaire({ id: c.id, jeton: c.jeton, challengeId: CHALLENGE_ID, empreinte: "0" }),
        );
      } finally {
        if (avant === undefined) delete process.env["APPORTEUR_PRIMES_ACCORD_FACTURE_ENABLED"];
        else process.env["APPORTEUR_PRIMES_ACCORD_FACTURE_ENABLED"] = avant;
      }
    },
    // Empreinte fausse : la page se recharge, rien n'est enregistré.
    attendu: (i) =>
      expect(i).toBe(`LEVE:NEXT_REDIRECT:/apporteur/dossier/<ID>/<JETON>/mes-commissions#accord`),
    ecrit: false,
  },
  // ── actions-declaration.ts ─────────────────────────────────────────────────
  {
    nom: "rechercherEntrepriseDeclarationAction",
    famille: "signe",
    appel: async (c) => {
      const { rechercherEntrepriseDeclarationAction } = await import(`${D}/actions-declaration`);
      return rechercherEntrepriseDeclarationAction(c.id, c.jeton, SIRET_ESSAI);
    },
    // Lien accepté, SIRET valide : la consultation du registre a lieu (simulée : introuvable).
    attendu: (i) => {
      expect(i).toBe('OK:{"ok":false}');
      expect(h.registre).toEqual([SIRET_ESSAI]);
    },
    ecrit: false,
  },
  {
    nom: "declarerEntrepriseAction",
    famille: "signe",
    appel: async (c) => {
      const { declarerEntrepriseAction } = await import(`${D}/actions-declaration`);
      return declarerEntrepriseAction(formulaire(declarationValide({ id: c.id, jeton: c.jeton })));
    },
    attendu: (i) => expect(i).toBe('OK:{"ok":true}'),
    ecrit: true,
  },
  // ── _v10/annuaire/actions.ts (lot 10-F3) ───────────────────────────────────
  {
    nom: "chercherEntreprisesAction",
    v10: true,
    famille: "signe",
    appel: (c) => gesteAnnuaire(c, "chercherEntreprisesAction"),
    attendu: (i) =>
      expect(i).toBe(
        "LEVE:NEXT_REDIRECT:/apporteur/dossier/<ID>/<JETON>/entreprises/trouver#resultats",
      ),
    ecrit: false,
  },
  {
    nom: "voirFicheAction",
    v10: true,
    famille: "signe",
    appel: (c) => gesteAnnuaire(c, "voirFicheAction"),
    attendu: (i) =>
      expect(i).toBe(
        "LEVE:NEXT_REDIRECT:/apporteur/dossier/<ID>/<JETON>/entreprises/trouver?vue=fiche",
      ),
    ecrit: false,
  },
  {
    nom: "effacerRechercheAction",
    v10: true,
    famille: "signe",
    appel: (c) => gesteAnnuaire(c, "effacerRechercheAction"),
    // « Tout effacer » : retour à la page nue, sans ancre ni rien de saisi.
    attendu: (i) =>
      expect(i).toBe("LEVE:NEXT_REDIRECT:/apporteur/dossier/<ID>/<JETON>/entreprises/trouver"),
    ecrit: false,
  },
  // ── _v10/verifier/actions.ts (lot 10-B) ────────────────────────────────────
  {
    nom: "verifierEntrepriseAction",
    v10: true,
    famille: "signe",
    appel: async (c) => {
      const { verifierEntrepriseAction } = await import(`${D}/_v10/verifier/actions`);
      process.env["APPORTEUR_VERIFIER_ENABLED"] = "true";
      try {
        // SIRET invalide : le lien est contrôlé AVANT, aucune vérification n'est faite.
        return await verifierEntrepriseAction(
          formulaire({ id: c.id, jeton: c.jeton, siret: "123" }),
        );
      } finally {
        delete process.env["APPORTEUR_VERIFIER_ENABLED"];
      }
    },
    attendu: (i) =>
      expect(i).toBe(
        "LEVE:NEXT_REDIRECT:/apporteur/dossier/<ID>/<JETON>/entreprises?verification=siret#verifier-reponse",
      ),
    ecrit: false,
  },
  // ── _v10/declarer/actions.ts (ESPACE COUV 2) ───────────────────────────────
  {
    nom: "declarerDepuisAction",
    v10: true,
    famille: "signe",
    // Sans SIRET ni demande : le lien est contrôlé AVANT, aucun cookie n'est posé, rien n'est écrit.
    appel: async (c) => {
      const { declarerDepuisAction } = await import(`${D}/_v10/declarer/actions`);
      return declarerDepuisAction(formulaire({ id: c.id, jeton: c.jeton }));
    },
    attendu: (i) =>
      expect(i).toBe(
        "LEVE:NEXT_REDIRECT:/apporteur/dossier/<ID>/<JETON>/entreprises?declarer=vide#declarer",
      ),
    ecrit: false,
  },
  // ── _v10/carnet/actions.ts (lot 10-D3) ─────────────────────────────────────
  {
    nom: "ajouterContactAction",
    v10: true,
    famille: "signe",
    appel: (c) => gesteCarnet(c, "ajouterContactAction", { entreprise: "Atelier inventé" }),
    attendu: (i) =>
      expect(i).toBe(
        "LEVE:NEXT_REDIRECT:/apporteur/dossier/<ID>/<JETON>/entreprises?vue=carnet&carnet=ajoutee",
      ),
    ecrit: true,
  },
  {
    nom: "ajouterDepuisAnnuaireAction",
    v10: true,
    famille: "signe",
    appel: (c) => gesteCarnet(c, "ajouterDepuisAnnuaireAction", { entreprise: "Atelier annuaire" }),
    attendu: (i) =>
      expect(i).toBe(
        "LEVE:NEXT_REDIRECT:/apporteur/dossier/<ID>/<JETON>/entreprises?vue=carnet&carnet=ajoutee",
      ),
    ecrit: true,
  },
  {
    nom: "modifierEntrepriseAction",
    v10: true,
    famille: "signe",
    appel: (c) =>
      gesteCarnet(c, "modifierEntrepriseAction", { ligne: "ligne-inexistante", entreprise: "X" }),
    attendu: (i) =>
      expect(i).toBe(
        "LEVE:NEXT_REDIRECT:/apporteur/dossier/<ID>/<JETON>/entreprises?vue=carnet&carnet=indisponible",
      ),
    ecrit: false,
  },
  {
    nom: "ajouterPersonneAction",
    v10: true,
    famille: "signe",
    appel: (c) => gesteCarnet(c, "ajouterPersonneAction", { ligne: "ligne-inexistante", nom: "X" }),
    attendu: (i) =>
      expect(i).toBe(
        "LEVE:NEXT_REDIRECT:/apporteur/dossier/<ID>/<JETON>/entreprises?vue=carnet&carnet=indisponible",
      ),
    ecrit: false,
  },
  {
    nom: "modifierPersonneAction",
    v10: true,
    famille: "signe",
    appel: (c) =>
      gesteCarnet(c, "modifierPersonneAction", { personne: "fiche-inexistante", nom: "X" }),
    attendu: (i) =>
      expect(i).toBe(
        "LEVE:NEXT_REDIRECT:/apporteur/dossier/<ID>/<JETON>/entreprises?vue=carnet&carnet=indisponible",
      ),
    ecrit: false,
  },
  {
    nom: "effacerPersonneAction",
    v10: true,
    famille: "signe",
    appel: (c) => gesteCarnet(c, "effacerPersonneAction", { personne: "fiche-inexistante" }),
    attendu: (i) =>
      expect(i).toBe(
        "LEVE:NEXT_REDIRECT:/apporteur/dossier/<ID>/<JETON>/entreprises?vue=carnet&carnet=indisponible",
      ),
    ecrit: false,
  },
  {
    nom: "retirerEntrepriseAction",
    v10: true,
    famille: "signe",
    appel: (c) => gesteCarnet(c, "retirerEntrepriseAction", { ligne: "ligne-inexistante" }),
    attendu: (i) =>
      expect(i).toBe(
        "LEVE:NEXT_REDIRECT:/apporteur/dossier/<ID>/<JETON>/entreprises?vue=carnet&carnet=indisponible",
      ),
    ecrit: false,
  },
  {
    nom: "transmettreContactAction",
    v10: true,
    famille: "signe",
    // Lot 10-E2 : la fiche d'un autre reste introuvable, rien n'est figé.
    appel: async (c) => {
      process.env["APPORTEUR_CARNET_TRANSMISSION_ENABLED"] = "true";
      process.env["SITE_SYNC_HMAC_SECRET"] = "z".repeat(40);
      process.env["CRM_INBOUND_RESEAU_ENABLED"] = "true";
      try {
        return await gesteCarnet(c, "transmettreContactAction", {
          personne: "fiche-inexistante",
          informee: "oui",
        });
      } finally {
        delete process.env["APPORTEUR_CARNET_TRANSMISSION_ENABLED"];
        delete process.env["SITE_SYNC_HMAC_SECRET"];
        delete process.env["CRM_INBOUND_RESEAU_ENABLED"];
      }
    },
    attendu: (i) =>
      expect(i).toBe(
        "LEVE:NEXT_REDIRECT:/apporteur/dossier/<ID>/<JETON>/entreprises?vue=carnet&carnet=indisponible",
      ),
    ecrit: false,
  },
  {
    nom: "chercherCarnetAction",
    v10: true,
    famille: "signe",
    // La recherche ne va que dans un cookie lié au dossier : rien n'est écrit en base.
    appel: (c) => gesteCarnet(c, "chercherCarnetAction", { q: "Atelier" }),
    attendu: (i) =>
      expect(i).toBe(
        "LEVE:NEXT_REDIRECT:/apporteur/dossier/<ID>/<JETON>/entreprises?vue=carnet&cherche=1#carnet",
      ),
    ecrit: false,
  },
  {
    nom: "effacerCarnetAction",
    v10: true,
    famille: "signe",
    appel: (c) => gesteCarnet(c, "effacerCarnetAction", { confirme: "oui" }),
    attendu: (i) =>
      expect(i).toBe(
        "LEVE:NEXT_REDIRECT:/apporteur/dossier/<ID>/<JETON>/entreprises?vue=carnet&carnet=toutEfface",
      ),
    ecrit: true,
  },
  // ── _v10/entreprises/completer-action.ts (lot 10-C3) ───────────────────────
  {
    nom: "proposerComplementAction",
    v10: true,
    famille: "signe",
    appel: async (c) => {
      const { proposerComplementAction } = await import(`${D}/_v10/entreprises/completer-action`);
      process.env["APPORTEUR_COMPLETER_ENABLED"] = "true";
      try {
        // Valeur refusée par la règle : le lien est contrôlé AVANT, rien n'est écrit.
        return await proposerComplementAction(
          formulaire({
            id: c.id,
            jeton: c.jeton,
            presentation: "00000000-0000-4000-8000-000000000000",
            type: "code_postal",
            valeur: "123",
          }),
        );
      } finally {
        delete process.env["APPORTEUR_COMPLETER_ENABLED"];
      }
    },
    attendu: (i) =>
      expect(i).toMatch(
        /^LEVE:NEXT_REDIRECT:\/apporteur\/dossier\/<ID>\/<JETON>\/entreprises#completer-/,
      ),
    ecrit: false,
  },
  // ── actions-compte.ts ──────────────────────────────────────────────────────
  {
    nom: "demanderChangementCompteAction",
    famille: "signe-sans-changement",
    appel: async (c) => {
      const { demanderChangementCompteAction } = await import(`${D}/actions-compte`);
      return demanderChangementCompteAction(
        formulaire({ id: c.id, jeton: c.jeton, iban: IBAN_AUTRE, rib: PDF_VALIDE() }),
      );
    },
    attendu: (i) => expect(i).toBe('OK:{"ok":true}'),
    ecrit: true,
  },
  {
    nom: "annulerChangementCompteAction",
    famille: "signe",
    appel: async (c, donnees) => {
      const { annulerChangementCompteAction } = await import(`${D}/actions-compte`);
      return annulerChangementCompteAction(
        formulaire({ id: c.id, jeton: c.jeton, demandeId: donnees.changementId! }),
      );
    },
    // La demande EN ATTENTE du sujet est annulée par son propriétaire : c'est le témoin.
    attendu: (i) => expect(i).toBe('OK:{"ok":true}'),
    ecrit: true,
  },
  // ── actions-email.ts (changement d'adresse e-mail ; interrupteur allumé le temps de l'appel) ──
  {
    nom: "demanderChangementEmailAction",
    famille: "signe-sans-changement",
    appel: async (c) => {
      const { demanderChangementEmailAction } = await import(`${D}/actions-email`);
      const ancien = process.env["APPORTEUR_CHANGEMENT_EMAIL_ENABLED"];
      process.env["APPORTEUR_CHANGEMENT_EMAIL_ENABLED"] = "true";
      try {
        return await demanderChangementEmailAction(
          formulaire({ id: c.id, jeton: c.jeton, email: "nouvelle-isolation@exemple.test" }),
        );
      } finally {
        if (ancien === undefined) delete process.env["APPORTEUR_CHANGEMENT_EMAIL_ENABLED"];
        else process.env["APPORTEUR_CHANGEMENT_EMAIL_ENABLED"] = ancien;
      }
    },
    attendu: (i) =>
      expect(i).toBe("LEVE:NEXT_REDIRECT:/apporteur/dossier/<ID>/<JETON>?email=envoye#email"),
    ecrit: true,
  },
  {
    nom: "annulerChangementEmailAction",
    famille: "signe",
    appel: async (c) => {
      const { annulerChangementEmailAction } = await import(`${D}/actions-email`);
      const ancien = process.env["APPORTEUR_CHANGEMENT_EMAIL_ENABLED"];
      process.env["APPORTEUR_CHANGEMENT_EMAIL_ENABLED"] = "true";
      try {
        // Aucune demande d'adresse n'est semée : le témoin atteint le cœur (lien franchi) et reçoit « impossible ».
        return await annulerChangementEmailAction(
          formulaire({ id: c.id, jeton: c.jeton, demandeId: randomUUID() }),
        );
      } finally {
        if (ancien === undefined) delete process.env["APPORTEUR_CHANGEMENT_EMAIL_ENABLED"];
        else process.env["APPORTEUR_CHANGEMENT_EMAIL_ENABLED"] = ancien;
      }
    },
    attendu: (i) =>
      expect(i).toBe("LEVE:NEXT_REDIRECT:/apporteur/dossier/<ID>/<JETON>?email=impossible#email"),
    ecrit: false,
  },
  // ── actions-deconnexion.ts ─────────────────────────────────────────────────
  {
    nom: "seDeconnecterAction",
    famille: "signe",
    appel: async (c) => {
      const { seDeconnecterAction } = await import(`${D}/actions-deconnexion`);
      return seDeconnecterAction(formulaire({ id: c.id, jeton: c.jeton }));
    },
    attendu: (i) => expect(i).toBe("LEVE:NEXT_REDIRECT:/apporteur/dossier/retrouver?deconnecte=1"),
    ecrit: true,
  },
  {
    // La même coupure, sans redirection : le navigateur sort ensuite par un vrai chargement.
    nom: "couperLeLienAction",
    famille: "signe",
    appel: async (c) => {
      const { couperLeLienAction } = await import(`${D}/actions-deconnexion`);
      return couperLeLienAction(formulaire({ id: c.id, jeton: c.jeton }));
    },
    attendu: (i) => expect(i).toBe("undefined"),
    ecrit: true,
  },
  // ── actions-lien-expire.ts : voir le bloc dédié plus bas (e-mail compté) ──────
  // ── avenant/actions.ts (avenant 2.8 : table `apporteurAvenant`) ────────────
  {
    nom: "accepterAvenantAction",
    famille: "signe",
    appel: async (c, donnees) => {
      const { accepterAvenantAction } = await import(`${D}/avenant/actions`);
      const av = await prisma.apporteurAvenant.findFirst({ where: { apporteurId: donnees.id } });
      return accepterAvenantAction(
        formulaire({
          id: c.id,
          jeton: c.jeton,
          cases: [...CLES_CASES_AVENANT],
          empreinteLue: av!.texteAvenantSha256,
        }),
      );
    },
    attendu: (i) => expect(i).toBe('OK:{"ok":true}'),
    ecrit: true,
  },
  {
    nom: "declinerAvenantAction",
    famille: "signe",
    appel: async (c, donnees) => {
      const { declinerAvenantAction } = await import(`${D}/avenant/actions`);
      const av = await prisma.apporteurAvenant.findFirst({ where: { apporteurId: donnees.id } });
      return declinerAvenantAction(
        formulaire({ id: c.id, jeton: c.jeton, empreinteLue: av!.texteAvenantSha256 }),
      );
    },
    attendu: (i) => expect(i).toBe('OK:{"ok":true}'),
    ecrit: true,
  },
  // ── avenant-appel/actions.ts (table `team_page_avenants`, version option-appel-v1) ─────
  {
    nom: "accepterAvenantAppelAction",
    famille: "signe",
    appel: async (c) => {
      const { accepterAvenantAppelAction } = await import(`${D}/avenant-appel/actions`);
      return accepterAvenantAppelAction(
        formulaire({ id: c.id, jeton: c.jeton, empreinteLue: "0".repeat(64) }),
      );
    },
    // Le lien passe ; aucune proposition de l'avenant d'appel n'existe : refus PRÉCIS, rien n'est écrit.
    attendu: (i) =>
      expect(i).toBe(
        "LEVE:NEXT_REDIRECT:/apporteur/dossier/<ID>/<JETON>/avenant-appel?refus=rien_a_accepter",
      ),
    ecrit: false,
  },
  {
    nom: "refuserAvenantAppelAction",
    famille: "signe",
    appel: async (c) => {
      const { refuserAvenantAppelAction } = await import(`${D}/avenant-appel/actions`);
      return refuserAvenantAppelAction(formulaire({ id: c.id, jeton: c.jeton }));
    },
    attendu: (i) =>
      expect(i).toBe(
        "LEVE:NEXT_REDIRECT:/apporteur/dossier/<ID>/<JETON>/avenant-appel?refus=rien_a_accepter",
      ),
    ecrit: false,
  },
  // ── avenant-page/actions.ts (table `team_page_avenants`) ───────────────────
  {
    nom: "accepterAvenantPageAction",
    famille: "signe",
    appel: async (c, donnees) => {
      const { accepterAvenantPageAction } = await import(`${D}/avenant-page/actions`);
      const l = await prisma.teamPageAvenant.findFirst({ where: { apporteurId: donnees.id } });
      return accepterAvenantPageAction(
        formulaire({
          id: c.id,
          jeton: c.jeton,
          cases: CASE_AVENANT_PAGE.cle,
          empreinteLue: l!.texteSha256,
        }),
      );
    },
    // Le lien passe ; l'éligibilité de l'avenant « page » (autre règle) refuse, avec un code PRÉCIS.
    attendu: (i) =>
      expect(i).toBe(
        "LEVE:NEXT_REDIRECT:/apporteur/dossier/<ID>/<JETON>/avenant-page?refus=non_eligible",
      ),
    ecrit: false,
  },
  {
    nom: "declinerAvenantPageAction",
    famille: "signe",
    appel: async (c, donnees) => {
      const { declinerAvenantPageAction } = await import(`${D}/avenant-page/actions`);
      const l = await prisma.teamPageAvenant.findFirst({ where: { apporteurId: donnees.id } });
      return declinerAvenantPageAction(
        formulaire({ id: c.id, jeton: c.jeton, empreinteLue: l!.texteSha256 }),
      );
    },
    attendu: (i) =>
      expect(i).toBe("LEVE:NEXT_REDIRECT:/apporteur/dossier/<ID>/<JETON>/avenant-page"),
    ecrit: true,
  },
  // ── demandes/actions.ts ────────────────────────────────────────────────────
  {
    nom: "indiquerRappelPersonneAction",
    famille: "signe",
    appel: async (c, donnees) => {
      const { indiquerRappelPersonneAction } = await import(`${D}/demandes/actions`);
      return indiquerRappelPersonneAction(
        formulaire({ id: c.id, jeton: c.jeton, demandeId: donnees.demandeId! }),
      );
    },
    attendu: (i) => expect(i).toBe('OK:{"ok":true}'),
    ecrit: true,
  },
  {
    nom: "formulaireRappelPersonne",
    famille: "signe-propre",
    appel: async (c, donnees) => {
      const { formulaireRappelPersonne } = await import(`${D}/demandes/actions`);
      return formulaireRappelPersonne(
        formulaire({ id: c.id, jeton: c.jeton, demandeId: donnees.demandeId! }),
      );
    },
    // Réussite : retour à la page, sur la carte de la demande (sans `?geste=`).
    attendu: (i) =>
      expect(i).toMatch(
        /^LEVE:NEXT_REDIRECT:\/apporteur\/dossier\/<ID>\/<JETON>\/demandes#demande-[0-9a-f-]{36}$/,
      ),
    ecrit: true,
  },
  // « J'ai essayé, pas de réponse » : n'écrit qu'un événement de journal (table enfant de la fiche, couverte par l'instantané).
  {
    nom: "indiquerEssaiPersonneAction",
    famille: "signe",
    appel: async (c, donnees) => {
      const { indiquerEssaiPersonneAction } = await import(`${D}/demandes/actions`);
      return indiquerEssaiPersonneAction(
        formulaire({ id: c.id, jeton: c.jeton, demandeId: donnees.demandeId! }),
      );
    },
    attendu: (i) => expect(i).toBe('OK:{"ok":true}'),
    ecrit: true,
  },
  {
    nom: "formulaireEssaiPersonne",
    famille: "signe-propre",
    appel: async (c, donnees) => {
      const { formulaireEssaiPersonne } = await import(`${D}/demandes/actions`);
      return formulaireEssaiPersonne(
        formulaire({ id: c.id, jeton: c.jeton, demandeId: donnees.demandeId! }),
      );
    },
    // Réussite : retour à la page, sur la carte de la demande (sans `?geste=`).
    attendu: (i) =>
      expect(i).toMatch(
        /^LEVE:NEXT_REDIRECT:\/apporteur\/dossier\/<ID>\/<JETON>\/demandes#demande-[0-9a-f-]{36}$/,
      ),
    ecrit: true,
  },
  // Régime garde (lot L3) : interrupteur éteint dans ce test, donc refus neutre et aucune écriture.
  {
    nom: "indiquerClicGardeAction",
    famille: "signe",
    appel: async (c, donnees) => {
      const { indiquerClicGardeAction } = await import(`${D}/demandes/actions`);
      return indiquerClicGardeAction(
        formulaire({ id: c.id, jeton: c.jeton, demandeId: donnees.demandeId!, issue: "acceptee" }),
      );
    },
    attendu: (i) =>
      expect(i).toBe('OK:{"ok":false,"message":"Cette réponse n\'a pas pu être enregistrée."}'),
    ecrit: false,
  },
  {
    nom: "formulaireClicGarde",
    famille: "signe-propre",
    appel: async (c, donnees) => {
      const { formulaireClicGarde } = await import(`${D}/demandes/actions`);
      return formulaireClicGarde(
        formulaire({ id: c.id, jeton: c.jeton, demandeId: donnees.demandeId!, issue: "acceptee" }),
      );
    },
    attendu: (i) => expect(i).toBe("undefined"),
    ecrit: false,
  },
  // ── demandes/garde-actions.ts (lot L6) ──────────────
  {
    // Régime « garde » éteint dans ce banc : le témoin passe le contrôle du lien, rien n'est écrit.
    nom: "formulaireGarde",
    famille: "signe",
    appel: async (c, donnees) => {
      const { formulaireGarde } = await import(`${D}/demandes/garde-actions`);
      return formulaireGarde(
        formulaire({ id: c.id, jeton: c.jeton, demandeId: donnees.demandeId!, choix: "acceptee" }),
      );
    },
    // Le lien passe ; la demande du sujet neuf n'est pas une offre posée : le moteur refuse (code « refus »), la
    // carte l'affiche, rien n'est écrit. Le refus NEUTRE (lien ou demande étrangers) reste silencieux : voir 1499.
    attendu: (i, sujet) =>
      expect(i).toBe(
        `LEVE:NEXT_REDIRECT:/apporteur/dossier/<ID>/<JETON>/demandes?refus=refus&demande=${sujet.demandeId}#demande-${sujet.demandeId}`,
      ),
    ecrit: false,
  },
  {
    // Écrit (choix de rappel de l'apporteur) quand le régime est allumé ; éteint dans ce banc : le témoin passe le
    // contrôle du lien, rien n'est écrit, et le jeton de B ne peut rien écrire chez A (verdict n° 2, B5).
    nom: "formulaireRappelGarde",
    famille: "signe",
    appel: async (c) => {
      const { formulaireRappelGarde } = await import(`${D}/demandes/garde-actions`);
      return formulaireRappelGarde(formulaire({ id: c.id, jeton: c.jeton, rappel: "1" }));
    },
    attendu: (i) => expect(i).toBe("undefined"),
    ecrit: false,
  },
  {
    // Vrai moteur : cette demande n'est pas du régime « appel_v4 », il la refuse (non_prenable), rien n'est écrit ; le témoin franchit le contrôle du lien et de la demande.
    nom: "prendreAppel",
    famille: "signe",
    appel: async (c, donnees) => {
      const { prendreAppel } = await import(`${D}/demandes/appel/appel-actions`);
      return prendreAppel(formulaire({ id: c.id, jeton: c.jeton, demandeId: donnees.demandeId! }));
    },
    attendu: (i, sujet) =>
      expect(i).toBe(
        `LEVE:NEXT_REDIRECT:/apporteur/dossier/<ID>/<JETON>/demandes?refus=non_prenable&demande=${sujet.demandeId}`,
      ),
    ecrit: false,
  },
  {
    // Vrai moteur : cette demande n'est pas du régime « appel_v4 », il la refuse (non_prenable), rien n'est écrit ; le témoin franchit le contrôle du lien et de la demande.
    nom: "noterEssaiAppel",
    famille: "signe",
    appel: async (c, donnees) => {
      const { noterEssaiAppel } = await import(`${D}/demandes/appel/appel-actions`);
      return noterEssaiAppel(
        formulaire({
          id: c.id,
          jeton: c.jeton,
          demandeId: donnees.demandeId!,
          cleEnvoi: "22222222-2222-4222-8222-222222222222",
          prolongationsVues: "0",
          comment: "telephone",
          quand: "maintenant",
        }),
      );
    },
    attendu: (i, sujet) =>
      expect(i).toBe(
        `LEVE:NEXT_REDIRECT:/apporteur/dossier/<ID>/<JETON>/demandes?refus=non_prenable&demande=${sujet.demandeId}`,
      ),
    ecrit: false,
  },
  {
    // Vrai moteur : cette demande n'est pas du régime « appel_v4 », il la refuse (non_prenable), rien n'est écrit ; le témoin franchit le contrôle du lien et de la demande.
    nom: "noterContactAppel",
    famille: "signe",
    appel: async (c, donnees) => {
      const { noterContactAppel } = await import(`${D}/demandes/appel/appel-actions`);
      return noterContactAppel(
        formulaire({
          id: c.id,
          jeton: c.jeton,
          demandeId: donnees.demandeId!,
          cleEnvoi: "22222222-2222-4222-8222-222222222222",
          comment: "telephone",
          quand: "maintenant",
          souhait: "rdv",
          certifie: "oui",
        }),
      );
    },
    attendu: (i, sujet) =>
      expect(i).toBe(
        `LEVE:NEXT_REDIRECT:/apporteur/dossier/<ID>/<JETON>/demandes?refus=non_prenable&demande=${sujet.demandeId}`,
      ),
    ecrit: false,
  },
  {
    // Le geste est réel : une demande sans essai est « non_prenable », rien n'est écrit ; le témoin franchit le contrôle du lien et de la demande.
    nom: "demanderMessageAppel",
    famille: "signe",
    appel: async (c, donnees) => {
      const { demanderMessageAppel } = await import(`${D}/demandes/appel/appel-actions`);
      return demanderMessageAppel(
        formulaire({ id: c.id, jeton: c.jeton, demandeId: donnees.demandeId! }),
      );
    },
    attendu: (i, sujet) =>
      expect(i).toBe(
        `LEVE:NEXT_REDIRECT:/apporteur/dossier/<ID>/<JETON>/demandes?refus=non_prenable&demande=${sujet.demandeId}`,
      ),
    ecrit: false,
  },
  // ── ma-page/actions.ts ─────────────────────────────────────────────────────
  {
    nom: "demanderMaPageAction",
    famille: "signe",
    appel: async (c) => {
      const { demanderMaPageAction } = await import(`${D}/ma-page/actions`);
      return demanderMaPageAction(
        formulaire({
          id: c.id,
          jeton: c.jeton,
          prenom: "Test",
          presentation: "Bonjour.",
          accord: "oui",
        }),
      );
    },
    attendu: (i) =>
      expect(i).toBe(
        'OK:{"ok":false,"message":"Certaines réponses sont incomplètes ou invalides. Vérifiez le formulaire."}',
      ),
    ecrit: false,
  },
  // ── ma-page/actions-v2.ts ──────────────────────────────────────────────────
  {
    nom: "enregistrerBrouillonAction",
    famille: "signe",
    appel: async (c) => {
      const { enregistrerBrouillonAction } = await import(`${D}/ma-page/actions-v2`);
      return enregistrerBrouillonAction(
        formulaire({
          id: c.id,
          jeton: c.jeton,
          q_prenom: "Test",
          q_presentation: "Bonjour, je recommande.",
        }),
      );
    },
    attendu: (i) =>
      expect(i).toBe("LEVE:NEXT_REDIRECT:/apporteur/dossier/<ID>/<JETON>/ma-page?ok=brouillon"),
    ecrit: true,
  },
  {
    nom: "enregistrerBrouillonAutoAction",
    famille: "signe",
    appel: async (c) => {
      const { enregistrerBrouillonAutoAction } = await import(`${D}/ma-page/actions-v2`);
      return enregistrerBrouillonAutoAction(
        formulaire({
          id: c.id,
          jeton: c.jeton,
          q_prenom: "Test",
          q_presentation: "Bonjour, je recommande.",
        }),
      );
    },
    // Sans redirection : renvoie un objet. L'heure (Paris) varie, d'où le motif.
    attendu: (i) => expect(i).toMatch(/^OK:\{"ok":true,"heure":"\d{1,2} h \d{2}"\}$/),
    ecrit: true,
  },
  {
    nom: "preparerMaPageAction",
    famille: "signe",
    appel: async (c) => {
      const { preparerMaPageAction } = await import(`${D}/ma-page/actions-v2`);
      return preparerMaPageAction(formulaire({ id: c.id, jeton: c.jeton }));
    },
    // Formulaire vide : le lien passe, les champs obligatoires manquent → `?e=…` PRÉCIS.
    attendu: (i) =>
      expect(i).toBe(
        "LEVE:NEXT_REDIRECT:/apporteur/dossier/<ID>/<JETON>/ma-page?e=prenom,presenteeComme,lieu,intitule,presentation,etape,secteur,chemin_ia,pourquoi_axion,photo_manque,accord#erreurs",
      ),
    ecrit: true,
  },
  {
    nom: "retirerMaPageAction",
    famille: "signe",
    appel: async (c) => {
      const { retirerMaPageAction } = await import(`${D}/ma-page/actions-v2`);
      return retirerMaPageAction(formulaire({ id: c.id, jeton: c.jeton }));
    },
    attendu: (i) =>
      expect(i).toBe("LEVE:NEXT_REDIRECT:/apporteur/dossier/<ID>/<JETON>/ma-page?ok=retiree"),
    ecrit: true,
  },
  {
    nom: "accorderSurLeSiteAction",
    famille: "signe-propre",
    appel: async (c) => {
      const { accorderSurLeSiteAction } = await import(`${D}/ma-page/sur-le-site/actions`);
      return accorderSurLeSiteAction(
        formulaire({
          id: c.id,
          jeton: c.jeton,
          pageProvisoire: "1",
          provisoireDepartement: "38",
        }),
      );
    },
    // Seul le chemin `deja` est testé ici : chaque apporteur semé a déjà une fiche liée (l'accord n'est plus
    // proposable, rien n'est écrit). L'écriture réelle exigerait de délier la fiche d'un apporteur partagé par
    // tout le fichier, ce qui fausserait les autres cas ; l'id issu du lien (jamais du formulaire) est couvert
    // par `sur-le-site.spec.tsx`.
    attendu: (i) =>
      expect(i).toBe(
        "LEVE:NEXT_REDIRECT:/apporteur/dossier/<ID>/<JETON>/ma-page/sur-le-site?e=deja",
      ),
    ecrit: false,
  },
  {
    nom: "refuserMaPageAction",
    famille: "signe",
    appel: async (c) => {
      const { refuserMaPageAction } = await import(`${D}/ma-page/actions-v2`);
      return refuserMaPageAction(formulaire({ id: c.id, jeton: c.jeton }));
    },
    attendu: (i) => expect(i).toBe("LEVE:NEXT_REDIRECT:/apporteur/dossier/<ID>/<JETON>/ma-page"),
    ecrit: true,
  },
  {
    nom: "annulerRefusAction",
    famille: "signe",
    appel: async (c) => {
      const { annulerRefusAction } = await import(`${D}/ma-page/actions-v2`);
      return annulerRefusAction(formulaire({ id: c.id, jeton: c.jeton }));
    },
    attendu: (i) => expect(i).toBe("LEVE:NEXT_REDIRECT:/apporteur/dossier/<ID>/<JETON>/ma-page"),
    ecrit: false,
  },
  {
    nom: "validerApercuAction",
    famille: "signe",
    appel: async (c) => {
      const { validerApercuAction } = await import(`${D}/ma-page/actions-v2`);
      return validerApercuAction(formulaire({ id: c.id, jeton: c.jeton }));
    },
    attendu: (i) =>
      expect(i).toBe("LEVE:NEXT_REDIRECT:/apporteur/dossier/<ID>/<JETON>/ma-page?ok=envoye"),
    ecrit: true,
  },
  // ── _communs/retirer-photo-action.ts ───────────────────────────────────────
  {
    nom: "retirerPhotoCommuneAction",
    famille: "signe",
    appel: async (c) => {
      const { retirerPhotoCommuneAction } = await import(`${D}/_communs/retirer-photo-action`);
      return retirerPhotoCommuneAction(formulaire({ id: c.id, jeton: c.jeton }));
    },
    // Nouvel espace éteint : la photo de la fiche DU dossier est retirée, retour à « Mes documents ».
    attendu: (i) => expect(i).toBe("LEVE:NEXT_REDIRECT:/apporteur/dossier/<ID>/<JETON>/documents"),
    ecrit: true,
  },
  // ── _v10/photo/actions-photo.ts ────────────────────────────────────────────
  {
    nom: "changerPhotoAction",
    v10: true,
    famille: "signe",
    appel: async (c) => {
      const { changerPhotoAction } = await import(`${D}/_v10/photo/actions-photo`);
      // Sans fichier : le lien est contrôlé AVANT, puis l'écran demande une photo à refaire.
      return changerPhotoAction(formulaire({ id: c.id, jeton: c.jeton }));
    },
    attendu: (i) =>
      expect(i).toBe("LEVE:NEXT_REDIRECT:/apporteur/dossier/<ID>/<JETON>/photo?r=a_refaire"),
    ecrit: false,
  },
  {
    nom: "revenirPhotoAction",
    v10: true,
    famille: "signe",
    appel: async (c) => {
      const { revenirPhotoAction } = await import(`${D}/_v10/photo/actions-photo`);
      return revenirPhotoAction(formulaire({ id: c.id, jeton: c.jeton }));
    },
    // Circuit photo éteint dans ce bac à sable : « vérification indisponible », après le contrôle du lien.
    attendu: (i) =>
      expect(i).toBe(
        "LEVE:NEXT_REDIRECT:/apporteur/dossier/<ID>/<JETON>/photo?r=verification_indisponible",
      ),
    ecrit: false,
  },
  {
    nom: "retirerPhotoAction",
    v10: true,
    famille: "signe",
    appel: async (c) => {
      const { retirerPhotoAction } = await import(`${D}/_v10/photo/actions-photo`);
      return retirerPhotoAction(formulaire({ id: c.id, jeton: c.jeton }));
    },
    // Le lien passe : la photo de la fiche DU dossier est retirée (jamais une autre), retour à l'écran.
    attendu: (i) =>
      expect(i).toBe("LEVE:NEXT_REDIRECT:/apporteur/dossier/<ID>/<JETON>/photo?r=retiree_par_moi"),
    ecrit: true,
  },
  // ── ma-page/actions-corriger.ts ────────────────────────────────────────────
  {
    nom: "corrigerTextesAction",
    famille: "signe-propre",
    appel: async (c) => {
      const { corrigerTextesAction } = await import(`${D}/ma-page/actions-corriger`);
      return corrigerTextesAction(
        formulaire({ id: c.id, jeton: c.jeton, q_presentation: "Un texte corrigé." }),
      );
    },
    attendu: (i) =>
      expect(i).toBe("LEVE:NEXT_REDIRECT:/apporteur/dossier/<ID>/<JETON>/ma-page/apercu"),
    ecrit: false,
  },
  // ── ma-page/demandes-contact/actions.ts (H3, interrupteur allumé au semis) ──
  {
    nom: "demanderEffacementDemandesContactAction",
    famille: "signe",
    appel: async (c) => {
      const { demanderEffacementDemandesContactAction } = await import(
        `${D}/ma-page/demandes-contact/actions`
      );
      // Sans case de confirmation : le témoin s'arrête avant toute écriture.
      return demanderEffacementDemandesContactAction(formulaire({ id: c.id, jeton: c.jeton }));
    },
    attendu: (i) =>
      expect(i).toBe(
        "LEVE:NEXT_REDIRECT:/apporteur/dossier/<ID>/<JETON>/ma-page/demandes-contact?e=confirmer",
      ),
    ecrit: false,
  },
  // ── ma-page/actions-amelioration.ts ────────────────────────────────────────
  {
    nom: "redemanderAmeliorationAction",
    famille: "signe-propre",
    appel: async (c) => {
      const { redemanderAmeliorationAction } = await import(`${D}/ma-page/actions-amelioration`);
      return redemanderAmeliorationAction(formulaire({ id: c.id, jeton: c.jeton }));
    },
    // Le lien et la fiche passent ; la « redemande » est éteinte (interrupteur) : code PRÉCIS.
    attendu: (i) =>
      expect(i).toBe(
        "LEVE:NEXT_REDIRECT:/apporteur/dossier/<ID>/<JETON>/ma-page?amelioration=eteinte",
      ),
    ecrit: false,
  },
];

describe("isolation A/B : Server Actions de l'espace", () => {
  it("la liste des actions couvre chaque action exportée sous [id]/[jeton] (aucune oubliée)", async () => {
    const { readdirSync, readFileSync } = await import("node:fs");
    const racine = "src/app/apporteur/dossier/[id]/[jeton]";
    const fichiers = readdirSync(racine, { recursive: true, encoding: "utf8" })
      .filter((f) => f.endsWith(".ts") && !/\.spec\.|__tests__|route\.ts$/.test(f))
      .map((f) => join(racine, f))
      .filter((f) => readFileSync(f, "utf8").includes('"use server"'));
    const exportees: string[] = [];
    for (const f of fichiers) {
      for (const m of readFileSync(f, "utf8").matchAll(/^export async function (\w+)/gm)) {
        exportees.push(m[1]!);
      }
    }
    const couvertes = [...ACTIONS.map((a) => a.nom), "demanderNouveauLien"];
    expect(couvertes.sort()).toEqual([...new Set(exportees)].sort());
  });

  for (const action of ACTIONS) {
    describe(action.nom, () => {
      avecV10(action.v10);
      const [pa, pb] =
        action.famille === "signe"
          ? [() => A, () => B]
          : action.famille === "signe-sans-changement"
            ? [() => AS, () => BS]
            : action.famille === "signe-propre"
              ? [() => AP, () => BP]
              : [() => AE, () => BE];

      it("témoin : le lien légitime d'un dossier neuf passe le contrôle, avec l'issue précise attendue", async () => {
        const sujet =
          action.famille === "signe"
            ? await semer("temoin")
            : action.famille === "signe-sans-changement"
              ? await semer("temoin-sans-changement", { sansChangement: true })
              : action.famille === "signe-propre"
                ? await semer("temoin-propre")
                : await semer("temoin-en-cours", { etat: "en_cours", complet: true });
        const avant = await instantane(sujet.id);
        const i = await issue(() => action.appel({ id: sujet.id, jeton: sujet.jeton }, sujet), {
          ids: [sujet.id],
          jetons: [sujet.jeton],
        });
        // Un témoin ne s'arrête jamais sur le refus NEUTRE du lien : il a franchi ce contrôle.
        expect(i).not.toMatch(ECHEC_NEUTRE_ACTION);
        action.attendu(i, sujet);
        const apres = await instantane(sujet.id);
        if (action.ecrit) expect(apres).not.toEqual(avant);
        else expect(apres).toEqual(avant);
      });

      it("id de B + jeton de A : même issue qu'un dossier inexistant, et RIEN n'a bougé chez B", async () => {
        const cible = pb();
        const avant = await instantane(cible.id);
        const absentId = randomUUID();
        const absent = await issue(() => action.appel({ id: absentId, jeton: pa().jeton }, cible), {
          ids: [absentId],
          jetons: [pa().jeton],
        });
        h.courriels.length = 0;
        h.registre.length = 0;
        const attaque = await issue(
          () => action.appel({ id: cible.id, jeton: pa().jeton }, cible),
          { ids: [cible.id], jetons: [pa().jeton] },
        );
        expect(attaque).toBe(absent);
        expect(await instantane(cible.id)).toEqual(avant);
        // Aucun effet de bord : ni e-mail, ni consultation du registre public, ni lecture R2.
        expect(h.courriels).toEqual([]);
        expect(h.registre).toEqual([]);
        expect(h.appelsR2).toEqual([]);
      });

      it("jeton de B altéré d'un caractère, ou ancienne version : même issue, rien n'a bougé", async () => {
        const cible = pb();
        const avant = await instantane(cible.id);
        const absentId = randomUUID();
        const absent = await issue(
          () => action.appel({ id: absentId, jeton: alterer(cible.jeton) }, cible),
          { ids: [absentId], jetons: [alterer(cible.jeton)] },
        );
        const altere = await issue(
          () => action.appel({ id: cible.id, jeton: alterer(cible.jeton) }, cible),
          { ids: [cible.id], jetons: [alterer(cible.jeton)] },
        );
        expect(altere).toBe(absent);
        expect(await instantane(cible.id)).toEqual(avant);
      });

      describe("dossier non signé, lien de plus de 30 jours (date figée)", () => {
        beforeAll(() => {
          vi.useFakeTimers({ toFake: ["Date"] });
          vi.setSystemTime(MAINTENANT_FIGE);
        });
        afterAll(() => {
          vi.useRealTimers();
        });

        it("jeton de A, ou son propre jeton : refusée comme pour un dossier absent, sans écriture ni e-mail", async () => {
          const avant = await instantane(X.id);
          const absentId = randomUUID();
          const absent = await issue(() => action.appel({ id: absentId, jeton: A.jeton }, X), {
            ids: [absentId],
            jetons: [A.jeton],
          });
          const parA = await issue(() => action.appel({ id: X.id, jeton: A.jeton }, X), {
            ids: [X.id],
            jetons: [A.jeton],
          });
          const parLuiMeme = await issue(() => action.appel({ id: X.id, jeton: X.jeton }, X), {
            ids: [X.id],
            jetons: [X.jeton, A.jeton],
          });
          expect(parA).toBe(absent);
          // Son propre jeton, mais expiré : ni écriture, ni signature, quoi qu'il demande.
          expect(parLuiMeme).toBe(absent.split(A.jeton).join("<JETON>"));
          expect(await instantane(X.id)).toEqual(avant);
          expect(h.courriels).toEqual([]);
        });
      });
    });
  }

  // ── Précisions demandées par la relecture ───────────────────────────────────────────────────

  describe("changement de compte : la demande en attente de B survit", () => {
    it("annuler avec l'id de B, le jeton de A et la demande de B : refus neutre, la demande existe toujours, le compte des demandes ne bouge pas", async () => {
      const { annulerChangementCompteAction } = await import(`${D}/actions-compte`);
      const compter = () => prisma.apporteurChangementIban.count({ where: { apporteurId: B.id } });
      const avant = await compter();
      expect(avant).toBeGreaterThan(0);
      const absent = await annulerChangementCompteAction(
        formulaire({ id: randomUUID(), jeton: A.jeton, demandeId: B.changementId! }),
      );
      const attaque = await annulerChangementCompteAction(
        formulaire({ id: B.id, jeton: A.jeton, demandeId: B.changementId! }),
      );
      expect(attaque).toEqual(absent);
      expect(attaque.ok).toBe(false);
      const demande = await prisma.apporteurChangementIban.findUniqueOrThrow({
        where: { id: B.changementId! },
      });
      expect(demande.statut).toBe("a_confirmer");
      expect(demande.annuleeAt).toBeNull();
      expect(await compter()).toBe(avant);
    });

    it("demander un nouveau compte au nom de B avec le jeton de A : aucune demande n'est ajoutée à B", async () => {
      const { demanderChangementCompteAction } = await import(`${D}/actions-compte`);
      const avant = await prisma.apporteurChangementIban.count({ where: { apporteurId: B.id } });
      const r = await demanderChangementCompteAction(
        formulaire({ id: B.id, jeton: A.jeton, iban: IBAN_ESSAI, rib: fichier() }),
      );
      expect(r.ok).toBe(false);
      expect(await prisma.apporteurChangementIban.count({ where: { apporteurId: B.id } })).toBe(
        avant,
      );
    });
  });

  describe("avenant 2.8 : la décision s'écrit dans `apporteurAvenant`", () => {
    it("accepter ou décliner avec l'id de B et le jeton de A : le statut de l'avenant de B reste « propose »", async () => {
      const { accepterAvenantAction, declinerAvenantAction } = await import(`${D}/avenant/actions`);
      const av = await prisma.apporteurAvenant.findFirstOrThrow({ where: { apporteurId: B.id } });
      expect(av.statut).toBe("propose");
      for (const action of [accepterAvenantAction, declinerAvenantAction]) {
        const champs = {
          jeton: A.jeton,
          cases: [...CLES_CASES_AVENANT],
          empreinteLue: av.texteAvenantSha256,
        };
        const absent = await action(formulaire({ id: randomUUID(), ...champs }));
        const attaque = await action(formulaire({ id: B.id, ...champs }));
        expect(attaque).toEqual(absent);
        expect(attaque).toEqual({ ok: false, message: "Ce lien ne fonctionne plus." });
      }
      const apres = await prisma.apporteurAvenant.findFirstOrThrow({
        where: { apporteurId: B.id },
      });
      expect(apres.statut).toBe("propose");
      expect(apres.accepteAt).toBeNull();
      expect(apres.preuve).toBeNull();
      // Et la signature du contrat, elle, n'a pas bougé non plus.
      const b = await prisma.apporteurReseau.findUniqueOrThrow({ where: { id: B.id } });
      expect(JSON.stringify(b.signatureApporteur)).not.toContain("avenant");
    });

    it("témoin : avec son propre lien, A est refusée pour un motif PRÉCIS (cases non cochées), pas pour le lien", async () => {
      const { accepterAvenantAction } = await import(`${D}/avenant/actions`);
      const { LIBELLE_REFUS_AVENANT } =
        await import("../../../src/features/apporteurs-reseau/avenant/acceptation-regles");
      const sujet = await semer("avenant-temoin");
      const r = await accepterAvenantAction(
        formulaire({ id: sujet.id, jeton: sujet.jeton, empreinteLue: "ab" }),
      );
      expect(r).toEqual({ ok: false, message: LIBELLE_REFUS_AVENANT.cases });
    });
  });

  describe("se déconnecter : la version du lien de B ne bouge pas", () => {
    it("avec l'id de B et le jeton de A, le lien de B reste valide", async () => {
      const { couperLeLienAction, seDeconnecterAction } = await import(`${D}/actions-deconnexion`);
      const avant = await prisma.apporteurReseau.findUniqueOrThrow({
        where: { id: B.id },
        select: { versionLien: true },
      });
      const attaque = await issue(() =>
        seDeconnecterAction(formulaire({ id: B.id, jeton: A.jeton })),
      );
      expect(attaque).toBe("LEVE:NEXT_REDIRECT:/apporteur/dossier/retrouver?deconnecte=1");
      // Sans redirection : la même réponse muette, et le lien de B reste valide lui aussi.
      expect(await issue(() => couperLeLienAction(formulaire({ id: B.id, jeton: A.jeton })))).toBe(
        "undefined",
      );
      const apres = await prisma.apporteurReseau.findUniqueOrThrow({
        where: { id: B.id },
        select: { versionLien: true },
      });
      expect(apres.versionLien).toBe(avant.versionLien);
      const { lireDossierParLien } = await import("@/features/apporteurs-reseau/donnees");
      expect(await lireDossierParLien(B.id, B.jeton)).not.toBeNull();
    });
  });
});

// ── demanderNouveauLien : le seul chemin qui ENVOIE un e-mail à partir d'un lien expiré ─────────

describe("isolation A/B : « recevoir un nouveau lien » (lien expiré, 30 jours)", () => {
  beforeAll(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(MAINTENANT_FIGE);
  });
  afterAll(() => {
    vi.useRealTimers();
  });

  const demander = async (id: string, jeton: string) => {
    const { demanderNouveauLien } = await import(`${D}/actions-lien-expire`);
    return demanderNouveauLien(undefined, formulaire({ id, jeton }));
  };

  it("l'état du lien : propre jeton « expiré », jeton de A « invalide » (rien ne dit que X existe)", async () => {
    const { etatLienDossier } = await import("@/features/apporteurs-reseau/donnees");
    expect(await etatLienDossier(X.id, X.jeton)).toEqual({
      expire: true,
      versionLien: X.versionLien,
    });
    expect(await etatLienDossier(X.id, A.jeton)).toBe("invalide");
    expect(await etatLienDossier(randomUUID(), A.jeton)).toBe("invalide");
  });

  it("témoin : avec son propre jeton, un dossier expiré reçoit un nouveau lien (l'e-mail part, UNE fois, à lui)", async () => {
    const sujet = await semer("renouvelle", { etat: "en_cours", complet: true, ancien: true });
    const r = await demander(sujet.id, sujet.jeton);
    expect(r.envoye).toBe(true);
    expect(h.courriels).toEqual([{ gabarit: "apporteur-dossier-lien", entityId: sujet.id }]);
  });

  it("id d'un dossier expiré + jeton de A : aucun e-mail n'est envoyé à B, même réponse qu'un dossier absent, rien d'écrit", async () => {
    const avant = await instantane(X.id);
    const absent = await demander(randomUUID(), A.jeton);
    const attaque = await demander(X.id, A.jeton);
    expect(attaque).toEqual(absent);
    expect(attaque.envoye).toBe(false);
    expect(h.courriels).toEqual([]);
    expect(await instantane(X.id)).toEqual(avant);
  });

  it("id de B (signé) + jeton de A : aucun e-mail non plus", async () => {
    const avant = await instantane(B.id);
    const attaque = await demander(B.id, A.jeton);
    expect(await demander(randomUUID(), A.jeton)).toEqual(attaque);
    expect(h.courriels).toEqual([]);
    expect(await instantane(B.id)).toEqual(avant);
  });
});

describe("acceptation d'un règlement (lot 5-E1) : preuve, export et effacement", () => {
  it("la preuve reste, l'empreinte d'adresse IP est vidée une seule fois, et rien ne passe à l'autre", async () => {
    const [{ accepterReglement }, { eraseReseauApporteurForEmail }, rgpd] = await Promise.all([
      import("@/features/apporteurs-reseau/acceptation-reglement"),
      import("@/lib/rgpd-erase"),
      import("@/lib/rgpd-reseau-apporteur"),
    ]);
    const moi = await semer("accord");
    const autre = await semer("accord-autre");
    const avant = process.env["APPORTEUR_CHALLENGES_PALIERS_ENABLED"];
    process.env["APPORTEUR_CHALLENGES_PALIERS_ENABLED"] = "true";
    try {
      for (const a of [moi, autre]) {
        await accepterReglement({
          challengeId: CHALLENGE_ID,
          apporteurId: a.id,
          ipHash: "h",
          empreinte: sha256(REGLEMENT_A_ACCEPTER),
        });
      }
    } finally {
      if (avant === undefined) delete process.env["APPORTEUR_CHALLENGES_PALIERS_ENABLED"];
      else process.env["APPORTEUR_CHALLENGES_PALIERS_ENABLED"] = avant;
    }
    const lire = (id: string) =>
      prisma.challengeAcceptation.findFirstOrThrow({ where: { apporteurId: id } });
    const { emailHash, email } = await prisma.apporteurReseau.findUniqueOrThrow({
      where: { id: moi.id },
      select: { emailHash: true, email: true },
    });
    const adresse = decryptPii(email)!;
    expect(emailHash).toBe(hashEmailForLookup(adresse));

    const exporte = await rgpd.exporterReseauApporteurPour(adresse);
    expect(exporte.apporteur?.reglementsAcceptes).toHaveLength(1);
    expect(exporte.apporteur?.reglementsAcceptes?.[0]?.challengeId).toBe(CHALLENGE_ID);

    await eraseReseauApporteurForEmail(adresse);
    const efface = await lire(moi.id);
    expect(efface.ipHash).toBeNull();
    expect(efface.ipVideeLe).not.toBeNull();
    expect((await lire(autre.id)).ipHash).toBe("h");

    await eraseReseauApporteurForEmail(adresse);
    expect((await lire(moi.id)).ipVideeLe).toEqual(efface.ipVideeLe);
  });
});

describe("page d'accueil V10 à paliers allumés (lot 5-E5) : deux apporteurs, un accord et une Journée chacun", () => {
  const REGLAGES = [
    "APPORTEUR_ESPACE_V10_ENABLED",
    "APPORTEUR_CHALLENGES_ESPACE_ENABLED",
    "APPORTEUR_CHALLENGES_PALIERS_ENABLED",
  ] as const;
  const factures: string[] = [];
  const miennes: string[] = [];
  const devisCrees: string[] = [];
  const clientsCrees: string[] = [];
  let avant: Array<string | undefined> = [];

  beforeAll(() => {
    avant = REGLAGES.map((r) => process.env[r]);
    for (const r of REGLAGES) process.env[r] = "true";
  });
  afterAll(async () => {
    REGLAGES.forEach((r, i) => {
      if (avant[i] === undefined) delete process.env[r];
      else process.env[r] = avant[i];
    });
    await prisma.commissionApporteur.deleteMany({ where: { factureId: { in: miennes } } });
    await prisma.factureFormation.deleteMany({ where: { id: { in: factures } } });
    await prisma.devis.deleteMany({ where: { id: { in: devisCrees } } });
    await prisma.client.deleteMany({ where: { id: { in: clientsCrees } } });
  });

  // Les lots sont en ajout seul (déclencheur) : rien à nettoyer sur cette base jetable.
  afterAll(() => {
    nature.ouverte = false;
  });

  it("chacun voit sa Journée, son accord à donner et son lot, rien de l'autre", async () => {
    const moi = await semer("accueil-moi");
    const autre = await semer("accueil-autre");
    const reglement =
      "Vous acceptez ce règlement dans votre espace avant le versement d’une prime.";
    const challenge = await prisma.challengeApporteur.create({
      data: {
        titre: `${PREFIXE_SOCIETE}accueil`,
        niveau: "temps_fort",
        debutLe: new Date("2026-12-01"),
        finLe: new Date("2099-12-31"),
        produit: "journee-ia",
        critere: "facturees_dans_la_periode",
        seuil: 1,
        primeHtCents: 11100,
        reglement,
        // L'empreinte de publication : sans elle, l'avancement est « indisponible ».
        reglementSha256: empreinteChallenge({
          titre: `${PREFIXE_SOCIETE}accueil`,
          debutLe: "2026-12-01",
          finLe: "2099-12-31",
          paiementJusquAu: null,
          produit: "journee-ia",
          critere: "facturees_dans_la_periode",
          seuil: 1,
          primeHtCents: 11100,
          reglement,
        }),
        statut: "publie",
        publieAt: new Date("2026-11-25T00:00:00Z"),
        acceptationRequise: true,
      },
      select: { id: true },
    });
    challengesCrees.push(challenge.id);
    await prisma.challengePalier.create({
      data: {
        challengeId: challenge.id,
        rang: 1,
        seuilJournees: 1,
        montantHtCents: 11100,
        libelle: "Niveau d'essai",
      },
    });
    // Le recompte lit toutes les commissions de la base : celles semées plus haut avec une facture
    // fictive en reçoivent une le temps de ce cas (sinon : « paiements incomplets », carte indisponible).
    const toutes = await prisma.commissionApporteur.findMany({ select: { factureId: true } });
    const connues = await prisma.factureFormation.findMany({ select: { id: true } });
    const avecFacture = new Set(connues.map((x) => x.id));
    const orphelines = [...new Set(toutes.map((x) => x.factureId))].filter(
      (x): x is string => !!x && !avecFacture.has(x),
    );
    for (const id of orphelines) {
      const clientId = randomUUID();
      clientsCrees.push(clientId);
      factures.push(id);
      await prisma.client.create({
        data: { id: clientId, numero: `CLI-${clientId.slice(0, 8)}`, raisonSociale: "Essai" },
      });
      await prisma.factureFormation.create({
        data: {
          id,
          numero: `FAC-${randomUUID().slice(0, 12)}`,
          clientId,
          destinataire: "entreprise",
          destinataireNom: "Essai",
          montantHtCents: 100,
          statut: "emise",
        },
      });
    }
    const noms = new Map<string, string>();
    for (const a of [moi, autre]) {
      const [clientId, devisId, factureId] = [randomUUID(), randomUUID(), randomUUID()];
      const nom = `Client-Accueil-${a.marque}`;
      noms.set(a.id, nom);
      clientsCrees.push(clientId);
      devisCrees.push(devisId);
      factures.push(factureId);
      miennes.push(factureId);
      await prisma.apporteurReseau.update({
        where: { id: a.id },
        data: { signeParSocieteAt: new Date("2026-01-02T10:00:00Z") },
      });
      // Une entreprise déclarée : sans elle, l'Accueil est celui du premier jour (aucun challenge).
      await prisma.presentationEntreprise.create({
        data: {
          apporteurId: a.id,
          siren: SIREN_ESSAI,
          denomination: `Declaree-${a.marque}`,
          personneNom: "x",
          personneEmail: "x",
          recueAt: new Date("2026-11-02T10:00:00Z"),
        },
      });
      await prisma.client.create({
        data: { id: clientId, numero: `CLI-${clientId.slice(0, 8)}`, raisonSociale: nom },
      });
      await prisma.devis.create({
        data: {
          id: devisId,
          numero: `DEV-${devisId.slice(0, 8)}`,
          clientId,
          journeeIa: true,
          montantTotalHtCents: 298_000,
          lignes: [{ designation: "Journée IA", quantite: 2, prixUnitaireHtCents: 149_000 }],
          mentionTva: "essai",
          dateValidite: new Date("2026-12-31T00:00:00Z"),
        },
      });
      await prisma.factureFormation.create({
        data: {
          id: factureId,
          numero: `FAC-${factureId.slice(0, 8)}`,
          clientId,
          destinataire: "entreprise",
          destinataireNom: nom,
          montantHtCents: 298_000,
          statut: "payee",
          devisId,
          emiseAt: new Date("2026-12-02T10:00:00Z"),
          paidAt: new Date("2026-12-03T10:00:00Z"),
        },
      });
      await prisma.commissionApporteur.create({
        data: {
          apporteurId: a.id,
          factureId,
          activite: "journee-ia",
          factureHtCents: 298_000,
          statut: "due",
        },
      });
    }

    // Lot 5-G2 : une prime validée par apporteur, réglée par un lot à son nom.
    nature.ouverte = true;
    for (const a of [moi, autre]) {
      const commission = await prisma.commissionApporteur.update({
        where: {
          id: (
            await prisma.commissionApporteur.findFirstOrThrow({
              where: { apporteurId: a.id, factureId: { in: miennes } },
              select: { id: true },
            })
          ).id,
        },
        data: { montantCents: 11100 },
        select: { id: true },
      });
      const prime = await prisma.challengePrime.create({
        data: {
          challengeId: challenge.id,
          apporteurId: a.id,
          statut: "validee",
          commissionId: commission.id,
          montantHtCents: 11100,
          palierRang: 1,
          atteintLe: new Date("2026-12-03"),
          nbJournees: 2,
          preuves: [],
        },
        select: { id: true },
      });
      await prisma.challengeRemiseLot.create({
        data: {
          primeId: prime.id,
          palierRang: 1,
          typeRecompense: "coffret",
          libelle: `Lot-Accueil-${a.marque}`,
          valeurHtCents: 11100,
        },
      });
    }

    // L'Accueil montre le challenge en bref ; la carte complète est sur la page « Challenge ».
    const { default: Accueil } = await import("@/app/apporteur/dossier/[id]/[jeton]/page");
    const { default: Challenge } =
      await import("@/app/apporteur/dossier/[id]/[jeton]/challenge/page");
    const { renderToStaticMarkup } = await import("react-dom/server");
    for (const [a, b] of [
      [moi, autre],
      [autre, moi],
    ] as const) {
      const params = Promise.resolve({ id: a.id, jeton: a.jeton });
      const accueil = renderToStaticMarkup((await Accueil({ params })) as React.ReactElement);
      const html = renderToStaticMarkup((await Challenge({ params })) as React.ReactElement);
      expect(accueil).toContain(`data-challenge-court="${challenge.id}"`);
      const carte = html.split(`data-challenge="${challenge.id}"`)[1]!.split("</section>")[0]!;
      expect(carte).toContain(noms.get(a.id)!);
      expect(carte).toContain("Accepter le règlement");
      expect(carte).toContain(`Lot-Accueil-${a.marque}`);
      for (const ecran of [accueil, html]) {
        expect(ecran).not.toContain(noms.get(b.id)!);
        expect(ecran).not.toContain(b.id);
        expect(ecran).not.toContain(`Lot-Accueil-${b.marque}`);
      }
    }
  });
});

describe("« Mes commissions » V10 à paliers allumés (lot 5-E8) : des primes facturées, deux apporteurs", () => {
  const REGLAGES = [
    "APPORTEUR_ESPACE_V10_ENABLED",
    "APPORTEUR_CHALLENGES_ESPACE_ENABLED",
    "APPORTEUR_CHALLENGES_PALIERS_ENABLED",
    // L'explication d'une prime (lot 5-C5) exige aussi la console des challenges.
    "APPORTEUR_CHALLENGES_CONSOLE_ENABLED",
  ] as const;
  let avant: Array<string | undefined> = [];

  beforeAll(() => {
    avant = REGLAGES.map((r) => process.env[r]);
    for (const r of REGLAGES) process.env[r] = "true";
  });
  afterAll(() => {
    REGLAGES.forEach((r, i) => {
      if (avant[i] === undefined) delete process.env[r];
      else process.env[r] = avant[i];
    });
  });

  it("chacun lit le titre de ses challenges, même groupés sur une facture, rien de l'autre", async () => {
    const moi = await semer("primes-moi");
    const autre = await semer("primes-autre");
    const titres = new Map<string, string[]>();
    // Deux primes pour `moi` sur UNE facture (la facturation groupe tout ce qui est dû), une pour l'autre.
    for (const [a, combien] of [
      [moi, 2],
      [autre, 1],
    ] as const) {
      const numero = await numeroLibre("AXI-APP-2027-", 100000, 400000, async (n) =>
        Boolean(await prisma.commissionApporteur.findFirst({ where: { autofactureNumero: n } })),
      );
      for (let i = 0; i < combien; i++) {
        const titre = `${PREFIXE_SOCIETE}prime-${a.court}-${i}`;
        titres.set(a.id, [...(titres.get(a.id) ?? []), titre]);
        const reglement = `Règlement d'essai ${titre}.`;
        const challenge = await prisma.challengeApporteur.create({
          data: {
            titre,
            niveau: "temps_fort",
            // Une seule prime par apporteur et par période : un mois par challenge.
            debutLe: new Date(`2027-0${i + 2}-01`),
            finLe: new Date(`2027-0${i + 2}-28`),
            produit: "journee-ia",
            critere: "facturees_dans_la_periode",
            seuil: 1,
            primeHtCents: 11100,
            reglement,
            reglementSha256: sha256(reglement),
            statut: "publie",
            publieAt: new Date("2027-01-25T00:00:00Z"),
            acceptationRequise: true,
          },
          select: { id: true },
        });
        challengesCrees.push(challenge.id);
        const commission = await prisma.commissionApporteur.create({
          data: {
            apporteurId: a.id,
            factureId: randomUUID(),
            activite: "prime_challenge",
            factureHtCents: 0,
            montantCents: 11100,
            statut: "due",
            autofactureNumero: numero,
            autofactureEmiseAt: new Date("2027-03-10T10:00:00Z"),
          },
          select: { id: true },
        });
        await prisma.challengePrime.create({
          data: {
            challengeId: challenge.id,
            apporteurId: a.id,
            statut: "validee",
            atteintLe: new Date(`2027-0${i + 2}-03`),
            nbJournees: 1,
            preuves: [],
            montantHtCents: 11100,
            commissionId: commission.id,
          },
        });
      }
    }

    const { default: Page } =
      await import("@/app/apporteur/dossier/[id]/[jeton]/mes-commissions/page");
    const { renderToStaticMarkup } = await import("react-dom/server");
    for (const [a, b] of [
      [moi, autre],
      [autre, moi],
    ] as const) {
      const html = renderToStaticMarkup(
        (await Page({
          params: Promise.resolve({ id: a.id, jeton: a.jeton }),
        })) as React.ReactElement,
      );
      for (const titre of titres.get(a.id)!) expect(html).toContain(titre);
      for (const titre of titres.get(b.id)!) expect(html).not.toContain(titre);
      expect(html).not.toContain(b.id);
    }
  });
});
