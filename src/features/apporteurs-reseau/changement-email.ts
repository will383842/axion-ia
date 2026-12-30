/**
 * Changement d'adresse e-mail d'un apporteur : le CŒUR SERVEUR (lot 2 du plan
 * `PLAN-CHANGEMENT-EMAIL-APPORTEUR-2026-12-12`).
 *
 * Demander, confirmer, s'opposer (« Ce n'est pas moi », y compris le retour en arrière pendant 7 jours), annuler,
 * lire un lien. Aucun écran, aucune route : les lots 3 (espace) et 4 (console) appellent ces fonctions.
 *
 * ⛔ Règles dures (plan §7) :
 *  - interrupteur éteint (`APPORTEUR_CHANGEMENT_EMAIL_ENABLED`) : rien n'est lu, écrit ni émis ; table absente
 *    (P2021) : service fermé ;
 *  - TOUTE transition passe par un `updateMany` dont le `where` porte le statut attendu, et exige `count === 1`
 *    (usage unique d'un lien, rejeu inoffensif) ;
 *  - une violation d'unicité (P2002) ou une fiche changée entre-temps annule la transaction ; la demande passe à
 *    `abandonnee` HORS de la transaction (dans la transaction, l'écriture serait annulée avec elle) ;
 *  - la fiche garde son adresse chiffrée en `enc:v1` SANS donnée liée (le worker la relit) ; la table d'historique
 *    chiffre en `enc:v2` AVEC donnée liée (`changement-email:<id>:ancien|nouvel`) ;
 *  - jamais d'adresse, de signature ni de lien dans un identifiant de tâche, une entrée de journal, une alerte
 *    ou un message d'erreur (Sentry) : seuls des identifiants de demande y figurent ;
 *  - l'adresse d'un destinataire vient TOUJOURS de la fiche ou de la ligne chiffrée, jamais d'une requête de lien ;
 *  - aucune suppression de ligne : la neutralisation RGPD se fait par `updateMany`.
 *
 * `appliquerNouvelleAdresse` est le SEUL écrivain de l'adresse de la fiche ajouté par ce chantier : il ferme, dans
 * la même transaction, les demandes de changement d'IBAN ouvertes (liste fermée des écrivains, voir
 * `l-adresse-e-mail-ne-change-pas-sans-fermer-les-demandes.spec.ts`).
 *
 * Pas de `server-only` : ce module reste importable par les tests et par `tsx`.
 */

import { randomUUID, timingSafeEqual } from "node:crypto";

import { destinataireAlertesInternes } from "@/lib/destinataires-internes";
import { masquerAdresse } from "@/lib/email/templates/apporteur-coordonnees";
import { resumerNavigateur } from "@/lib/navigateur";
import { decryptPii, encryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { hashEmailForLookup, normalizeEmail } from "@/lib/security/email-hash";
import { hashIp } from "@/lib/security/ip-hash";
import { dateDeMiseAEcart } from "@/server/email/verdict-envoi";
import { journaliser, type ContexteJournal } from "@/server/journal/journaliser";
import { enqueueEmail } from "@/server/queue/queues";

import type { Prisma } from "../../../prisma/generated/client";
import {
  EMAIL_VALIDE,
  FENETRE_LIMITE_DEMANDES_MS,
  FENETRE_RETOUR_MS,
  LIMITES_DE_DEBIT,
  LONGUEUR_MAX_ADRESSE,
  MOTIF_OPPOSITION_SANS_RETOUR,
  confirmationExpiree,
  dateLisible,
  demandePermiseSurLaFenetre,
  nouvelleDemandePermiseA,
  oppositionTardiveRecevable,
  retourEnArrierePossible,
  seuilExpiration,
} from "./changement-email-regles";
import { dernierChangementAdresse, oppositionSansRetourActive } from "./changement-email-blocages";
import { changementEmailActif } from "./interrupteur-changement-email";
import {
  lienConfirmerChangementEmail,
  lienOpposerChangementEmail,
  signatureConfirmerEmailValide,
  signatureOpposerEmailValide,
  type EmpreintesDemande,
} from "./jeton-changement-email";
import { urlDossier } from "./jeton";
import { envoyer } from "./envois";
import { retraitDe } from "./retrait";
import { signalerErreurReseau } from "./signaler";

export type CodeRefusEmail =
  | "ferme"
  | "invalide"
  | "trop"
  | "iban-en-cours"
  | "deja"
  | "impossible"
  | "recent"
  | "plafond"
  | "technique"
  | "confirmee";
export type Refus = {
  readonly ok: false;
  readonly message: string;
  readonly code?: CodeRefusEmail;
};
export type Succes<T = object> = { readonly ok: true } & T;

const FERME: Refus = { ok: false, message: "Ce service est fermé pour le moment.", code: "ferme" };
/** La MÊME réponse pour toute erreur d'un lien : on ne dit jamais pourquoi (plan §2). */
const NEUTRE: Refus = { ok: false, message: "Ce lien n'est plus valable." };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const MESSAGE_ENVOYE =
  "C'est envoyé. Ouvrez le message reçu sur la nouvelle adresse (valable 24 h).";

const refus = (message: string, code?: CodeRefusEmail): Refus =>
  code ? { ok: false, message, code } : { ok: false, message };

function tableAbsente(err: unknown): boolean {
  return !!err && typeof err === "object" && (err as { code?: unknown }).code === "P2021";
}

function uniciteViolee(err: unknown): boolean {
  return !!err && typeof err === "object" && (err as { code?: unknown }).code === "P2002";
}

/** Le service est-il ouvert ? Vérifié AVANT toute lecture ou écriture. */
function ouvert(): boolean {
  return changementEmailActif();
}

type LimiteNom = keyof typeof LIMITES_DE_DEBIT;

/** Une limite de débit, FERMÉE en cas de panne : pas de compteur, pas d'action. */
async function limiteDetail(
  nom: LimiteNom,
  variable: string,
  surPanne: "refuser" | "laisser-passer" = "refuser",
): Promise<{ allowed: boolean; panne: boolean }> {
  const l = LIMITES_DE_DEBIT[nom];
  const cle = l.cle.replace("<ip>", variable).replace("<id>", variable).replace("<hash>", variable);
  const r = await checkRateLimit(cle, {
    limit: l.essais,
    windowSec: l.fenetreSecondes,
    surPanne,
  });
  return { allowed: r.allowed, panne: r.panne === true };
}

async function sousLaLimite(
  nom: LimiteNom,
  variable: string,
  surPanne: "refuser" | "laisser-passer" = "refuser",
): Promise<boolean> {
  return (await limiteDetail(nom, variable, surPanne)).allowed;
}

const empreinteIp = (ip: string | null | undefined): string => hashIp(ip) ?? "inconnue";

/** Le contexte du journal : IP HACHÉE et navigateur résumé, jamais l'IP ni le `User-Agent` entier. */
const contexteDe =
  (ip: string | null | undefined, userAgent: string | null | undefined) => (): ContexteJournal => ({
    ipAddress: hashIp(ip),
    userAgent: resumerNavigateur(userAgent),
  });

function memeEmpreinte(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false;
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

const aadAncien = (id: string) => `changement-email:${id}:ancien`;
const aadNouvel = (id: string) => `changement-email:${id}:nouvel`;

/** Le masque tient dans la colonne (120) ; il ne révèle que `n***@domaine`. */
const masque = (adresse: string): string => masquerAdresse(adresse).slice(0, 120);

/** Lit la demande ; `null` si absente OU si la table n'existe pas encore. */
async function lireDemande(demandeId: string) {
  if (!UUID.test(demandeId)) return null;
  try {
    return await prisma.apporteurChangementEmail.findUnique({ where: { id: demandeId } });
  } catch (err) {
    if (tableAbsente(err)) return null;
    throw err;
  }
}

type Demande = NonNullable<Awaited<ReturnType<typeof lireDemande>>>;

/** Les empreintes DE LA LIGNE : sans elles (ligne neutralisée), aucun lien ne peut être valide. */
function empreintesDe(d: Demande): EmpreintesDemande | null {
  if (!d.ancienEmailHash || !d.nouvelEmailHash) return null;
  return {
    demandeId: d.id,
    apporteurId: d.apporteurId,
    ancienEmailHash: d.ancienEmailHash,
    nouvelEmailHash: d.nouvelEmailHash,
  };
}

/** Ce qu'il faut de la fiche pour écrire à l'apporteur : TOUJOURS lu en base. */
async function coordonneesFiche(apporteurId: string) {
  const f = await prisma.apporteurReseau.findUnique({
    where: { id: apporteurId },
    select: { prenom: true, email: true, emailHash: true, versionLien: true },
  });
  if (!f) return null;
  const email = decryptPii(f.email);
  if (!email) return null;
  return {
    email,
    emailHash: f.emailHash,
    prenom: decryptPii(f.prenom) ?? "",
    versionLien: f.versionLien,
  };
}

/** Un envoi qui échoue ne défait jamais l'acte : seul le nom de l'erreur part à Sentry, sans adresse. */
async function envoyerSansEchec(e: Parameters<typeof envoyer>[0], contexte: string): Promise<void> {
  try {
    await envoyer(e);
  } catch (err) {
    signalerErreurReseau(contexte, err);
  }
}

/** Alerte interne : ni adresse, ni nom. Fail-soft. */
async function alerteInterne(
  niveau: "critique" | "important",
  code: string,
  titre: string,
  message: string,
  apporteurId: string,
  jobId: string,
): Promise<void> {
  try {
    await enqueueEmail(
      "qualiopi-alerte-interne",
      destinataireAlertesInternes(),
      "fr",
      {
        niveau,
        code,
        titre,
        message,
        cibleType: "ApporteurReseau",
        cibleId: apporteurId,
        createdAt: new Date().toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" }),
        rubrique: "apporteurs",
        chemin: `apporteurs/${apporteurId}`,
      },
      { jobId, entityType: "ApporteurReseau", entityId: apporteurId },
    );
  } catch (err) {
    signalerErreurReseau("alerte interne : changement d'adresse e-mail", err);
  }
}

/** Le compteur de débit est en panne pendant une opposition : une alerte par heure, sans apporteur ni adresse. */
async function alertePanneLimiteur(): Promise<void> {
  try {
    const heure = new Date().toISOString().slice(0, 13);
    await enqueueEmail(
      "qualiopi-alerte-interne",
      destinataireAlertesInternes(),
      "fr",
      {
        niveau: "important",
        code: "apporteur_changement_email_limiteur_en_panne",
        titre: "Compteur de limite en panne : liens « Ce n'est pas moi » refusés",
        message:
          "Le compteur de limite de débit (Redis) est injoignable : les liens « Ce n'est pas moi » des e-mails de changement d'adresse répondent « Réessayez dans quelques minutes » au lieu de couper l'accès. À rétablir vite : un apporteur victime d'un pirate ne peut pas se défendre tant que dure la panne.",
        cibleType: "Systeme",
        cibleId: "limite-de-debit",
        createdAt: new Date().toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" }),
        rubrique: "apporteurs",
        chemin: "apporteurs",
      },
      {
        jobId: "apporteur-email-limiteur-panne-" + heure,
        entityType: "Systeme",
        entityId: "limite-de-debit",
      },
    );
  } catch (err) {
    signalerErreurReseau("alerte interne : compteur de limite en panne", err);
  }
}

/** Journal HORS transaction : seuls l'identifiant de la demande (et l'origine) y figurent. */
async function journalChangement(
  action: string,
  apporteurId: string,
  changes: Record<string, unknown>,
  ip: string | null | undefined,
  userAgent: string | null | undefined,
): Promise<void> {
  await journaliser(
    prisma,
    {
      action: `apporteur.changement_email.${action}`,
      targetType: "ApporteurReseau",
      targetId: apporteurId,
      changes,
      session: null,
    },
    { contexte: contexteDe(ip, userAgent) },
  );
}

// ─────────────────────────────────────────────── l'écrivain de l'adresse

/** La fiche n'a plus l'adresse attendue : la transaction est annulée (jamais d'écrasement silencieux). */
export class FicheChangee extends Error {
  constructor() {
    super("fiche_changee");
  }
}

export interface EntreeApplication {
  readonly apporteurId: string;
  /** Empreinte de l'adresse que la fiche doit porter ENCORE (sinon `FicheChangee`). */
  readonly ancienHash: string;
  /** La nouvelle adresse, en clair, déjà normalisée. */
  readonly nouvelle: string;
  readonly nouvelHash: string;
  readonly demandeId: string;
  readonly acteurId: string | null;
  readonly origine: "espace" | "console" | "retour";
  readonly contexte: () => ContexteJournal | Promise<ContexteJournal>;
}

/**
 * LE SEUL ÉCRIVAIN de `email` / `emailHash` de la fiche ajouté par ce chantier. À appeler DANS une transaction.
 *  (1) la fiche, conditionnée à l'ancienne empreinte (`count === 1`, sinon `FicheChangee`) ;
 *  (2) les demandes de changement d'IBAN ouvertes sont FERMÉES (leur lien signé ne vaut plus) ;
 *  (3) la copie de la fiche Équipe ; (4) les invitations d'avis non utilisées ;
 *  (5) le journal, exigé : sans trace, pas de changement.
 * Rend le nombre de demandes d'IBAN fermées. `versionLien` n'est PAS touché ici (voir l'appelant).
 * Une violation d'unicité (adresse prise entre-temps) remonte en P2002 : l'appelant annule la transaction.
 */
export async function appliquerNouvelleAdresse(
  tx: Prisma.TransactionClient,
  e: EntreeApplication,
): Promise<number> {
  const maintenant = new Date();
  const maj = await tx.apporteurReseau.updateMany({
    where: { id: e.apporteurId, emailHash: e.ancienHash },
    data: { email: encryptPii(e.nouvelle), emailHash: e.nouvelHash },
  });
  if (maj.count !== 1) throw new FicheChangee();

  const iban = await tx.apporteurChangementIban.updateMany({
    where: { apporteurId: e.apporteurId, statut: { in: ["a_confirmer", "confirmee"] } },
    data: { statut: "annulee", annuleeAt: maintenant },
  });

  await tx.teamMember.updateMany({
    where: { apporteurReseauId: e.apporteurId },
    data: { contactEmailEnc: encryptPii(e.nouvelle), contactEmailHash: e.nouvelHash },
  });

  await tx.reviewInvitation.updateMany({
    where: { entiteType: "apporteur_reseau", entiteId: e.apporteurId, utiliseeAt: null },
    data: { emailEnc: encryptPii(e.nouvelle), emailHash: e.nouvelHash },
  });

  await journaliser(
    tx,
    {
      action: "apporteur.changement_email.applique",
      targetType: "ApporteurReseau",
      targetId: e.apporteurId,
      changes: { demandeId: e.demandeId, origine: e.origine },
      session: e.acteurId ? { userId: e.acteurId } : null,
    },
    { exiger: true, contexte: e.contexte },
  );
  return iban.count;
}

// ─────────────────────────────────────────────── demande

export interface EntreeDemandeEmail {
  readonly apporteurId: string;
  /** L'adresse saisie par l'apporteur : normalisée, chiffrée tout de suite, jamais rendue. */
  readonly nouvelleAdresse: string;
  readonly ip: string | null;
  readonly userAgent: string | null;
  readonly origine: "espace";
}

const REFUS_TECHNIQUE = "Un souci technique. Réessayez dans un instant.";
const REFUS_REESSAYER = "Réessayez dans quelques minutes.";

/**
 * Une erreur inattendue (lecture de la fiche, de la base…) ne remonte jamais en erreur 500 : seul le nom de
 * l'erreur part à Sentry (jamais d'adresse), l'apporteur lit un refus « technique ».
 */
export async function demanderChangementEmail(
  e: EntreeDemandeEmail,
): Promise<Succes<{ message: string }> | Refus> {
  try {
    return await demanderInterne(e);
  } catch (err) {
    signalerErreurReseau("demande de changement d'adresse e-mail", err);
    return refus(REFUS_TECHNIQUE, "technique");
  }
}

async function demanderInterne(
  e: EntreeDemandeEmail,
): Promise<Succes<{ message: string }> | Refus> {
  if (!ouvert()) return FERME;
  const maintenant = new Date();
  const ipH = empreinteIp(e.ip);
  if (!(await sousLaLimite("demandeParIp", ipH))) {
    return refus("Trop de demandes. Réessayez plus tard.", "trop");
  }

  const nouvelle = normalizeEmail(e.nouvelleAdresse ?? "");
  if (
    nouvelle.length === 0 ||
    nouvelle.length > LONGUEUR_MAX_ADRESSE ||
    !EMAIL_VALIDE.test(nouvelle)
  ) {
    return refus("Cette adresse e-mail n'est pas valide.", "invalide");
  }
  const nouvelHash = hashEmailForLookup(nouvelle);
  if (!nouvelHash) return refus("Cette adresse e-mail n'est pas valide.", "invalide");

  const fiche = await prisma.apporteurReseau.findUnique({
    where: { id: e.apporteurId },
    select: {
      statut: true,
      email: true,
      emailHash: true,
      prenom: true,
      resilieAt: true,
      refuseAt: true,
    },
  });
  // Refusée, résiliée, retirée du réseau (mode restreint) : l'adresse ne se change plus depuis l'espace.
  if (
    !fiche ||
    fiche.refuseAt ||
    fiche.resilieAt ||
    fiche.statut === "refuse" ||
    fiche.statut === "resilie" ||
    (await retraitDe(e.apporteurId))
  ) {
    return refus("Cette demande n'est pas possible pour ce dossier.", "impossible");
  }
  const ancienne = decryptPii(fiche.email);
  if (!ancienne || !fiche.emailHash) {
    return refus("Cette demande n'est pas possible pour ce dossier.", "impossible");
  }

  // Les messages à l'adresse actuelle sont tous retenus : l'alerte « Ce n'est pas moi » n'arriverait jamais.
  // Panne de lecture : l'erreur remonte, la demande est refusée.
  if ((await dateDeMiseAEcart(ancienne, "apporteur-email-alerte-ancienne")) !== null) {
    return refus("Cette demande n'est pas possible pour ce dossier.", "impossible");
  }

  // Une demande de changement de compte bancaire ouverte : l'adresse ne bouge pas pendant sa vie.
  const ibanOuverte = await prisma.apporteurChangementIban.findFirst({
    where: { apporteurId: e.apporteurId, statut: { in: ["a_confirmer", "confirmee"] } },
    select: { id: true },
  });
  if (ibanOuverte) {
    return refus(
      "Une demande de changement de compte bancaire est en cours. Réessayez après sa décision.",
      "iban-en-cours",
    );
  }

  if (memeEmpreinte(nouvelHash, fiche.emailHash)) {
    return refus("C'est déjà votre adresse.", "deja");
  }

  // Une opposition « sans retour » est active (contrôlée AVANT « recent », sinon un retour en arrière, daté par l'opposition, afficherait une date fausse) : l'adresse de la fiche est douteuse, l'équipe doit d'abord la corriger.
  if (await oppositionSansRetourActive(e.apporteurId)) {
    return refus("Cette demande n'est pas possible pour ce dossier.", "impossible");
  }

  // Une adresse qui vient de changer (par l'espace OU par la console, retours en arrière compris : datés par
  // l'opposition) ne se rechange pas avant 7 jours : sinon A→X confirmé puis X→Y rendrait le lien « Ce n'est pas
  // moi » du premier changement inopérant, et un retour en arrière ne protégerait plus rien.
  const dernier = await dernierChangementAdresse(
    e.apporteurId,
    new Date(maintenant.getTime() - FENETRE_RETOUR_MS),
  );
  if (dernier) {
    return refus(
      `Votre adresse vient de changer. Un nouveau changement sera possible à partir du ${dateLisible(nouvelleDemandePermiseA(dernier))}.`,
      "recent",
    );
  }

  let passees: Array<{ demandeeAt: Date }> = [];
  try {
    passees = await prisma.apporteurChangementEmail.findMany({
      where: {
        apporteurId: e.apporteurId,
        demandeeAt: { gt: new Date(maintenant.getTime() - FENETRE_LIMITE_DEMANDES_MS) },
      },
      select: { demandeeAt: true },
    });
  } catch (err) {
    if (tableAbsente(err)) return FERME;
    throw err;
  }
  if (
    !demandePermiseSurLaFenetre(
      passees.map((p) => p.demandeeAt),
      maintenant,
    )
  ) {
    return refus("Vous avez déjà fait trois demandes ce mois-ci. Écrivez-nous.", "plafond");
  }

  // Limite par adresse visée : on n'inonde pas une boîte tierce (message « déjà utilisée » compris).
  if (!(await sousLaLimite("demandeParCible", nouvelHash))) {
    return refus("Trop de demandes. Réessayez plus tard.", "trop");
  }

  const autre = await prisma.apporteurReseau.findUnique({
    where: { emailHash: nouvelHash },
    select: { id: true },
  });
  const adresseDejaPrise = autre !== null && autre.id !== e.apporteurId;

  const id = randomUUID();
  const empreintes: EmpreintesDemande = {
    demandeId: id,
    apporteurId: e.apporteurId,
    ancienEmailHash: fiche.emailHash,
    nouvelEmailHash: nouvelHash,
  };
  // Les liens d'abord : sans secret de signature, rien n'est écrit.
  const lienConfirmer = lienConfirmerChangementEmail(empreintes, maintenant);
  const lienOpposer = lienOpposerChangementEmail(empreintes);
  if (!lienConfirmer || !lienOpposer) return FERME;

  const ancienMasque = masque(ancienne);
  const nouveauMasque = masque(nouvelle);

  // Double clic : la MÊME demande (même apporteur, même nouvelle adresse) n'est traitée qu'une fois par 120 s ; la
  // seconde répond « envoyé » sans rien écrire ni envoyer. Passe en cas de panne du compteur (le double clic est un
  // confort, pas une sécurité : l'index unique partiel et la limite par apporteur restent). Contrepartie acceptée :
  // si la transaction qui suit échoue pour une raison technique, un nouvel essai identique répond « envoyé » à tort
  // pendant 2 minutes au plus.
  // La limite par apporteur passe AVANT la clé de doublon : un 1er clic refusé (« trop ») ne pose pas la clé, donc le
  // 2e clic n'obtient jamais un faux « envoyé ». Redis en panne : la limite par apporteur refuse (fermée), la clé de
  // doublon laisse passer ; on n'arrive donc jamais ici sans compteur.
  if (!(await sousLaLimite("demandeParApporteur", e.apporteurId))) {
    return refus("Trop de demandes. Réessayez plus tard.", "trop");
  }
  if (!(await sousLaLimite("doublonDemande", `${e.apporteurId}:${nouvelHash}`, "laisser-passer"))) {
    return { ok: true, message: MESSAGE_ENVOYE };
  }
  try {
    await prisma.$transaction(async (tx) => {
      // « Expirer avant d'insérer » : une demande jamais confirmée ne bloque pas l'apporteur.
      await tx.apporteurChangementEmail.updateMany({
        where: {
          apporteurId: e.apporteurId,
          statut: "a_confirmer",
          demandeeAt: { lt: seuilExpiration(maintenant) },
        },
        data: { statut: "expiree", expireeAt: maintenant },
      });
      // Une 2e demande REMPLACE la 1re : son lien ne vaut plus.
      await tx.apporteurChangementEmail.updateMany({
        where: { apporteurId: e.apporteurId, statut: "a_confirmer" },
        data: { statut: "remplacee", remplaceeAt: maintenant },
      });
      await tx.apporteurChangementEmail.create({
        data: {
          id,
          apporteurId: e.apporteurId,
          statut: "a_confirmer",
          origine: e.origine,
          ancienEmail: encryptPii(ancienne, { aad: aadAncien(id), cleExigee: true }),
          nouvelEmail: encryptPii(nouvelle, { aad: aadNouvel(id), cleExigee: true }),
          ancienEmailHash: fiche.emailHash,
          nouvelEmailHash: nouvelHash,
          ancienMasque,
          nouveauMasque,
          adresseDejaPrise,
          demandeeAt: maintenant,
          demandeIpHash: hashIp(e.ip),
          demandeNavigateur: resumerNavigateur(e.userAgent),
        },
      });
    });
  } catch (err) {
    if (tableAbsente(err)) return FERME;
    if (uniciteViolee(err)) {
      // Une autre demande vient d'être ouverte en même temps (index unique partiel).
      return refus("Une demande vient d'être faite. Réessayez dans un instant.", "trop");
    }
    signalerErreurReseau("demande de changement d'adresse e-mail", err);
    return refus("La demande n'a pas pu être enregistrée. Réessayez.", "technique");
  }

  const prenom = decryptPii(fiche.prenom) ?? "";
  // Vers l'ANCIENNE adresse (lue sur la fiche) : l'alerte, avec « Ce n'est pas moi ».
  await envoyerSansEchec(
    {
      gabarit: "apporteur-email-alerte-ancienne",
      destinataire: ancienne,
      payload: { prenom, lienOpposerEmail: lienOpposer, nouveauMasque },
      entityType: "ApporteurReseau",
      entityId: e.apporteurId,
      jobId: `apporteur-email-alerte-ancienne-${id}`,
    },
    "envoi apporteur-email-alerte-ancienne",
  );
  // Vers la NOUVELLE : le lien de confirmation, ou « déjà utilisée » (sans prénom ni lien). Réponse identique
  // pour l'apporteur dans les deux cas.
  if (adresseDejaPrise) {
    await envoyerSansEchec(
      {
        gabarit: "apporteur-email-deja-utilisee",
        destinataire: nouvelle,
        payload: {},
        entityType: "ApporteurReseau",
        entityId: e.apporteurId,
        jobId: `apporteur-email-deja-utilisee-${id}`,
      },
      "envoi apporteur-email-deja-utilisee",
    );
  } else {
    await envoyerSansEchec(
      {
        gabarit: "apporteur-email-a-confirmer",
        destinataire: nouvelle,
        payload: { prenom, lienConfirmerEmail: lienConfirmer },
        entityType: "ApporteurReseau",
        entityId: e.apporteurId,
        jobId: `apporteur-email-a-confirmer-${id}`,
      },
      "envoi apporteur-email-a-confirmer",
    );
  }
  await journalChangement("demandee", e.apporteurId, { demandeId: id }, e.ip, e.userAgent);
  return { ok: true, message: MESSAGE_ENVOYE };
}

// ─────────────────────────────────────────────── confirmation

/** Le lien a déjà servi (ou la demande a bougé) : la transaction est annulée, réponse neutre. */
class DemandeDejaDecidee extends Error {}

export async function confirmerChangementEmail(e: {
  demandeId: string;
  signature: string;
  ip: string | null;
  userAgent: string | null;
}): Promise<Succes | Refus> {
  if (!ouvert()) return FERME;
  try {
    return await confirmerInterne(e);
  } catch (err) {
    // Erreur inattendue : jamais d'erreur 500 sur un lien, la même réponse neutre ; Sentry sans adresse.
    signalerErreurReseau("confirmation de changement d'adresse e-mail", err);
    return NEUTRE;
  }
}

async function confirmerInterne(e: {
  demandeId: string;
  signature: string;
  ip: string | null;
  userAgent: string | null;
}): Promise<Succes | Refus> {
  if (!(await sousLaLimite("confirmerParIp", empreinteIp(e.ip)))) return NEUTRE;
  const d = await lireDemande(e.demandeId);
  if (!d) return NEUTRE;
  // La signature est RECALCULÉE depuis les empreintes de la ligne : une ligne modifiée ne valide plus rien.
  const empreintes = empreintesDe(d);
  if (!empreintes || !signatureConfirmerEmailValide(empreintes, e.signature)) return NEUTRE;
  const maintenant = new Date();
  if (d.statut !== "a_confirmer" || d.adresseDejaPrise) return NEUTRE;
  if (confirmationExpiree({ statut: "a_confirmer", demandeeAt: d.demandeeAt }, maintenant)) {
    return NEUTRE;
  }
  if (!d.ancienEmail || !d.nouvelEmail) return NEUTRE;
  const nouvelle = decryptPii(d.nouvelEmail, { aad: aadNouvel(d.id), cleExigee: true });
  const ancienne = decryptPii(d.ancienEmail, { aad: aadAncien(d.id), cleExigee: true });
  if (!nouvelle || !ancienne) return NEUTRE;
  // Même contrôle qu'à la demande : la mise à l'écart a pu être posée entre les deux.
  if ((await dateDeMiseAEcart(ancienne, "apporteur-email-change")) !== null) return NEUTRE;

  // Une fiche refusée, résiliée ou retirée entre-temps n'accepte plus de changement d'adresse.
  const fiche = await prisma.apporteurReseau.findUnique({
    where: { id: d.apporteurId },
    select: { statut: true, resilieAt: true, refuseAt: true },
  });
  if (
    !fiche ||
    fiche.refuseAt ||
    fiche.resilieAt ||
    fiche.statut === "refuse" ||
    fiche.statut === "resilie" ||
    (await retraitDe(d.apporteurId))
  ) {
    return NEUTRE;
  }
  // Une opposition « sans retour » est active : l'adresse de la fiche est douteuse, rien ne se confirme.
  if (await oppositionSansRetourActive(d.apporteurId)) return NEUTRE;

  let abandon: "fiche_changee" | "adresse_prise" | null = null;
  try {
    await prisma.$transaction(async (tx) => {
      const r = await tx.apporteurChangementEmail.updateMany({
        where: { id: d.id, statut: "a_confirmer" },
        data: {
          statut: "confirmee",
          confirmeeAt: maintenant,
          confirmationIpHash: hashIp(e.ip),
          confirmationNavigateur: resumerNavigateur(e.userAgent),
        },
      });
      // Usage unique : un lien rejoué (ou concurrent) ne passe pas.
      if (r.count !== 1) throw new DemandeDejaDecidee();
      await appliquerNouvelleAdresse(tx, {
        apporteurId: d.apporteurId,
        ancienHash: empreintes.ancienEmailHash,
        nouvelle,
        nouvelHash: empreintes.nouvelEmailHash,
        demandeId: d.id,
        acteurId: null,
        origine: "espace",
        contexte: contexteDe(e.ip, e.userAgent),
      });
    });
  } catch (err) {
    if (err instanceof DemandeDejaDecidee) return NEUTRE;
    if (err instanceof FicheChangee) abandon = "fiche_changee";
    else if (uniciteViolee(err)) abandon = "adresse_prise";
    else {
      signalerErreurReseau("confirmation de changement d'adresse e-mail", err);
      return NEUTRE;
    }
  }

  if (abandon !== null) {
    // HORS transaction : la transaction annulée a emporté ses écritures, la demande est encore « à confirmer ».
    try {
      await prisma.apporteurChangementEmail.updateMany({
        where: { id: d.id, statut: "a_confirmer" },
        data: { statut: "abandonnee", abandonneeAt: new Date(), motifAbandon: abandon },
      });
    } catch (err) {
      signalerErreurReseau("abandon d'un changement d'adresse e-mail", err);
    }
    return NEUTRE;
  }

  // Après la transaction : les deux messages. `versionLien` n'a PAS bougé : l'ancien lien d'accès reste valable.
  const lienOpposer = lienOpposerChangementEmail(empreintes);
  const prenom = await prenomDe(d.apporteurId);
  if (lienOpposer) {
    await envoyerSansEchec(
      {
        gabarit: "apporteur-email-change",
        destinataire: ancienne,
        payload: {
          prenom,
          pourAdresse: "ancienne",
          lienOpposerEmail: lienOpposer,
          nouveauMasque: d.nouveauMasque,
        },
        entityType: "ApporteurReseau",
        entityId: d.apporteurId,
        jobId: `apporteur-email-change-ancienne-${d.id}`,
      },
      "envoi apporteur-email-change (ancienne)",
    );
  }
  await envoyerSansEchec(
    {
      gabarit: "apporteur-email-change",
      destinataire: nouvelle,
      payload: { prenom, pourAdresse: "nouvelle", ancienMasque: d.ancienMasque },
      entityType: "ApporteurReseau",
      entityId: d.apporteurId,
      jobId: `apporteur-email-change-nouvelle-${d.id}`,
    },
    "envoi apporteur-email-change (nouvelle)",
  );
  await journalChangement("confirmee", d.apporteurId, { demandeId: d.id }, e.ip, e.userAgent);
  return { ok: true };
}

async function prenomDe(apporteurId: string): Promise<string> {
  const f = await prisma.apporteurReseau.findUnique({
    where: { id: apporteurId },
    select: { prenom: true },
  });
  return f ? (decryptPii(f.prenom) ?? "") : "";
}

// ─────────────────────────────────────────────── opposition (« Ce n'est pas moi »)

/** Réponse d'une opposition qui a coupé l'accès SANS écrire à la fiche : l'équipe rappelle l'apporteur. */
const OK_VERIFICATION = {
  ok: true,
  message:
    "C'est noté. Par sécurité, l'accès à votre espace est coupé. Nous allons vous appeler pour vérifier.",
} as const;

type EntreeOpposition = {
  demandeId: string;
  signature: string;
  ip: string | null;
  userAgent: string | null;
};
type ReponseOpposition = Succes<{ message?: string }> | Refus;

export async function opposerChangementEmail(e: EntreeOpposition): Promise<ReponseOpposition> {
  const ctx: { apporteurId: string | null; demandeId: string | null } = {
    apporteurId: null,
    demandeId: null,
  };
  try {
    return await opposerInterne(e, ctx);
  } catch (err) {
    // Erreur inattendue : jamais d'erreur 500 sur un lien ; l'équipe est prévenue (une signature valide a été lue).
    signalerErreurReseau("opposition à un changement d'adresse e-mail", err);
    if (ctx.apporteurId && ctx.demandeId) {
      await alerteInterne(
        "critique",
        "apporteur_changement_email_opposition_echec",
        "Opposition à un changement d'adresse e-mail : échec technique",
        "Un apporteur a cliqué « Ce n'est pas moi » sur un message de changement d'adresse e-mail, mais l'opération a échoué (erreur technique). Rien n'est garanti : le rappeler au numéro de sa fiche et couper son lien d'espace si besoin.",
        ctx.apporteurId,
        `apporteur-email-opposition-echec-${ctx.demandeId}`,
      );
    }
    return NEUTRE;
  }
}

async function opposerInterne(
  e: EntreeOpposition,
  ctx: { apporteurId: string | null; demandeId: string | null },
): Promise<ReponseOpposition> {
  // L'opposition reste OUVERTE interrupteur éteint : c'est la protection de l'apporteur (la confirmation, elle, se ferme).
  const parIp = await limiteDetail("opposerParIp", empreinteIp(e.ip));
  if (!parIp.allowed) {
    // Compteur en panne : on ne dit pas « lien périmé » à quelqu'un qui n'a rien fait de mal, et l'équipe est prévenue.
    if (parIp.panne) {
      await alertePanneLimiteur();
      return refus(REFUS_REESSAYER, "technique");
    }
    return NEUTRE;
  }
  let d = await lireDemande(e.demandeId);
  if (!d) return NEUTRE;
  let empreintes = empreintesDe(d);
  if (!empreintes || !signatureOpposerEmailValide(empreintes, e.signature)) return NEUTRE;
  ctx.apporteurId = d.apporteurId;
  ctx.demandeId = d.id;
  // Le plafond par demande ne se décompte QU'APRÈS une signature valide : un tiers qui connaît l'identifiant
  // (visible dans le chemin) ne peut pas épuiser le budget de l'apporteur légitime.
  // Décomptée seulement après une signature valide : en panne du compteur on LAISSE PASSER (un tiers ne peut pas
  // l'épuiser sans signature, et l'opposition protège l'apporteur) ; la limite par IP reste fermée en amont.
  if (!(await sousLaLimite("opposerParDemande", d.id, "laisser-passer"))) return NEUTRE;

  const maintenant = new Date();
  // Deux tours au plus : une transition concurrente (count !== 1) est relue puis rejouée une fois.
  for (let essai = 0; essai < 2; essai++) {
    if (essai > 0) {
      d = await lireDemande(e.demandeId);
      if (!d) return NEUTRE;
      empreintes = empreintesDe(d);
      if (!empreintes) return NEUTRE;
    }
    const r = await opposerUnTour(d, empreintes!, e, maintenant);
    if (r !== "rejouer") return r;
  }
  return { ok: true };
}

/** Un tour d'opposition. `"rejouer"` : la ligne a bougé entre la lecture et l'écriture, on la relit. */
async function opposerUnTour(
  d: Demande,
  empreintes: EmpreintesDemande,
  e: EntreeOpposition,
  maintenant: Date,
): Promise<ReponseOpposition | "rejouer"> {
  // Opposition déjà faite (ou retour déjà fait) : rejeu SANS effet. La marque « sans retour » rejoue le message.
  if (d.statut === "opposee" || d.statut === "annulee_retour" || d.opposeeAt) {
    return d.motifAbandon === MOTIF_OPPOSITION_SANS_RETOUR ? OK_VERIFICATION : { ok: true };
  }

  const opposition = {
    opposeeAt: maintenant,
    oppositionIpHash: hashIp(e.ip),
    oppositionNavigateur: resumerNavigateur(e.userAgent),
  };

  if (d.statut === "a_confirmer") {
    // Avant la confirmation : la demande tombe, le lien d'accès est coupé, les demandes d'IBAN s'arrêtent.
    const faite = await prisma.$transaction(async (tx) => {
      const r = await tx.apporteurChangementEmail.updateMany({
        where: { id: d.id, statut: "a_confirmer" },
        data: { statut: "opposee", ...opposition },
      });
      if (r.count !== 1) return false;
      await tx.apporteurReseau.update({
        where: { id: d.apporteurId },
        data: { versionLien: { increment: 1 } },
      });
      await tx.apporteurChangementIban.updateMany({
        where: { apporteurId: d.apporteurId, statut: { in: ["a_confirmer", "confirmee"] } },
        data: { statut: "annulee", annuleeAt: maintenant },
      });
      return true;
    });
    if (!faite) return "rejouer";
    return await apresOpposition(d, "demande", e);
  }

  if (
    d.statut === "confirmee" &&
    d.confirmeeAt &&
    retourEnArrierePossible(d.confirmeeAt, maintenant)
  ) {
    // Après la confirmation, dans les 7 jours : retour en arrière.
    if (!d.ancienEmail) return NEUTRE;
    const ancienne = decryptPii(d.ancienEmail, { aad: aadAncien(d.id), cleExigee: true });
    if (!ancienne) return NEUTRE;
    try {
      const faite = await prisma.$transaction(async (tx) => {
        const r = await tx.apporteurChangementEmail.updateMany({
          where: { id: d.id, statut: "confirmee" },
          data: { statut: "annulee_retour", ...opposition },
        });
        if (r.count !== 1) return false;
        await appliquerNouvelleAdresse(tx, {
          apporteurId: d.apporteurId,
          // En sens inverse : la fiche doit porter ENCORE la nouvelle adresse.
          ancienHash: empreintes.nouvelEmailHash,
          nouvelle: ancienne,
          nouvelHash: empreintes.ancienEmailHash,
          demandeId: d.id,
          acteurId: null,
          origine: "retour",
          contexte: contexteDe(e.ip, e.userAgent),
        });
        await tx.apporteurReseau.update({
          where: { id: d.apporteurId },
          data: { versionLien: { increment: 1 } },
        });
        return true;
      });
      if (!faite) return "rejouer";
    } catch (err) {
      if (err instanceof FicheChangee || uniciteViolee(err)) {
        // L'adresse de la fiche n'est plus celle qu'on peut remettre (correction faite depuis, ancienne adresse
        // reprise) : le retour est impossible, mais l'accès est COUPÉ quand même.
        return await coupureSansRetour(d, e, maintenant);
      }
      throw err;
    }
    return await apresOpposition(d, "retour", e);
  }

  // Opposition tardive (confirmée depuis 7 à 30 jours, remplacée, annulée, expirée, abandonnée) : recevable 30 jours.
  if (oppositionTardiveRecevable(d, maintenant)) return await coupureSansRetour(d, e, maintenant);

  // Au-delà : lien mort.
  return NEUTRE;
}

/** Pose la marque « opposition sans retour » (blocage jusqu'à une correction console). `false` si l'écriture échoue. */
async function poserMarqueSansRetour(d: Demande): Promise<boolean> {
  try {
    await prisma.apporteurChangementEmail.updateMany({
      where: { id: d.id },
      data: { motifAbandon: MOTIF_OPPOSITION_SANS_RETOUR },
    });
    return true;
  } catch (err) {
    signalerErreurReseau("marque d'une opposition sans retour", err);
    return false;
  }
}

/** Rien n'est écrit à la fiche : l'équipe rappelle l'apporteur. L'accès est déjà coupé. */
async function sansRetour(d: Demande, e: EntreeOpposition): Promise<ReponseOpposition> {
  // La marque : elle bloque l'espace (IBAN, adresse) jusqu'à une correction console, et fait rejouer le message de
  // vérification (écrasement du motif d'origine accepté, il reste au journal).
  const marqueEcrite = await poserMarqueSansRetour(d);
  await alerteInterne(
    "critique",
    "apporteur_changement_email_opposition_sans_retour",
    "Changement d'adresse e-mail contesté : accès coupé, adresse de la fiche douteuse",
    "Un apporteur conteste un changement d'adresse e-mail. Son accès à l'espace est coupé. L'adresse de la fiche n'est plus celle qui a contesté et peut être aux mains d'un tiers : aucun message ne lui est envoyé. Le changement de compte bancaire depuis l'espace est bloqué jusqu'à « Adresse vérifiée par appel » (ou une correction d'adresse) dans la console. Rappeler l'apporteur au numéro de sa fiche." +
      (marqueEcrite
        ? ""
        : " ⚠️ La marque de blocage n'a PAS pu être écrite (erreur technique) : le blocage du changement de compte bancaire et d'adresse depuis l'espace n'est pas actif ; refaire l'opposition ou bloquer à la main."),
    d.apporteurId,
    `apporteur-email-opposition-sans-retour-${d.id}`,
  );
  await journalChangement(
    "opposee_sans_retour",
    d.apporteurId,
    { demandeId: d.id },
    e.ip,
    e.userAgent,
  );
  return OK_VERIFICATION;
}

/**
 * Coupure de l'accès SANS remise de l'ancienne adresse : une seule fois par ligne (`opposeeAt: null` dans le
 * `where`). On n'écrit à la fiche QUE si elle porte encore l'adresse à laquelle le lien d'opposition a été envoyé ;
 * sinon (adresse corrigée depuis, peut-être aux mains d'un tiers) : aucun e-mail, marque `opposition_sans_retour`,
 * alerte critique.
 */
async function coupureSansRetour(
  d: Demande,
  e: EntreeOpposition,
  maintenant: Date,
): Promise<ReponseOpposition> {
  const opposition = {
    opposeeAt: maintenant,
    oppositionIpHash: hashIp(e.ip),
    oppositionNavigateur: resumerNavigateur(e.userAgent),
  };
  const r = await prisma.$transaction(async (tx) => {
    const m = await tx.apporteurChangementEmail.updateMany({
      where: { id: d.id, statut: d.statut, opposeeAt: null },
      data: opposition,
    });
    if (m.count !== 1) return "course" as const;
    // `versionLien` D'ABORD : l'écriture prend le verrou de ligne de la fiche jusqu'à la fin de la transaction, la
    // lecture de l'empreinte qui suit porte donc sur un état stable. Un changement d'adresse fait APRÈS la
    // transaction n'est pas vu ici : c'est la revérification de `ecrireALaFiche` (juste avant d'écrire) qui le
    // rattrape.
    await tx.apporteurReseau.update({
      where: { id: d.apporteurId },
      data: { versionLien: { increment: 1 } },
    });
    const f = await tx.apporteurReseau.findUnique({
      where: { id: d.apporteurId },
      select: { emailHash: true },
    });
    const surAncienne = memeEmpreinte(f?.emailHash, d.ancienEmailHash);
    if (!surAncienne) {
      await tx.apporteurChangementEmail.updateMany({
        where: { id: d.id },
        data: { motifAbandon: MOTIF_OPPOSITION_SANS_RETOUR },
      });
    }
    // Les autres demandes d'adresse ouvertes tombent ; les demandes d'IBAN ouvertes aussi.
    await tx.apporteurChangementEmail.updateMany({
      where: { apporteurId: d.apporteurId, statut: "a_confirmer" },
      data: { statut: "annulee", annuleeAt: maintenant },
    });
    await tx.apporteurChangementIban.updateMany({
      where: { apporteurId: d.apporteurId, statut: { in: ["a_confirmer", "confirmee"] } },
      data: { statut: "annulee", annuleeAt: maintenant },
    });
    return surAncienne ? ("ancienne" as const) : ("autre" as const);
  });
  if (r === "course") return { ok: true };
  if (r === "autre") return await sansRetour(d, e);

  // Revérification au moment d'écrire : la fiche peut avoir changé depuis la transaction.
  if (!(await ecrireALaFiche(d))) return await sansRetour(d, e);
  await alerteInterne(
    "important",
    "apporteur_changement_email_oppose",
    "Changement d'adresse e-mail contesté par l'apporteur",
    "Un apporteur conteste un changement d'adresse e-mail (opposition tardive). Son lien d'espace est coupé et un lien neuf lui est envoyé. Le rappeler au numéro de sa fiche.",
    d.apporteurId,
    `apporteur-email-opposition-alerte-${d.id}`,
  );
  await journalChangement("opposee", d.apporteurId, { demandeId: d.id }, e.ip, e.userAgent);
  return { ok: true };
}

/** Vers l'adresse ALORS sur la fiche : l'annulation, puis le lien neuf dans un message séparé. */
async function ecrireALaFiche(d: Demande): Promise<boolean> {
  const f = await coordonneesFiche(d.apporteurId);
  // N'écrit QUE si la fiche porte encore l'adresse à laquelle le lien d'opposition a été envoyé.
  if (!f || !memeEmpreinte(f.emailHash, d.ancienEmailHash)) return false;
  await envoyerSansEchec(
    {
      gabarit: "apporteur-email-demande-bloquee",
      destinataire: f.email,
      payload: { prenom: f.prenom },
      entityType: "ApporteurReseau",
      entityId: d.apporteurId,
      jobId: `apporteur-email-demande-bloquee-${d.id}`,
    },
    "envoi apporteur-email-demande-bloquee",
  );
  const lien = urlDossier(d.apporteurId, f.versionLien);
  if (lien) {
    await envoyerSansEchec(
      {
        gabarit: "apporteur-lien-espace",
        destinataire: f.email,
        payload: { prenom: f.prenom, lien, origine: "securite" },
        entityType: "ApporteurReseau",
        entityId: d.apporteurId,
        jobId: `apporteur-email-lien-opposition-${d.id}`,
      },
      "envoi apporteur-lien-espace (opposition changement d'adresse)",
    );
  }
  return true;
}

/** Après un retour en arrière : un message neutre, SANS lien, vers la nouvelle adresse (qui n'est plus sur la fiche). */
async function prevenirNouvelleAdresse(d: Demande): Promise<void> {
  if (!d.nouvelEmail) return;
  const nouvelle = decryptPii(d.nouvelEmail, { aad: aadNouvel(d.id), cleExigee: true });
  if (!nouvelle) return;
  await envoyerSansEchec(
    {
      gabarit: "apporteur-email-demande-bloquee",
      destinataire: nouvelle,
      payload: { cas: "nouvelle-adresse" },
      entityType: "ApporteurReseau",
      entityId: d.apporteurId,
      jobId: `apporteur-email-retour-nouvelle-${d.id}`,
    },
    "envoi apporteur-email-demande-bloquee (nouvelle adresse)",
  );
}

/** Après une opposition réussie (demande ou retour) : les messages, l'alerte, le journal. */
async function apresOpposition(
  d: Demande,
  cas: "demande" | "retour",
  e: EntreeOpposition,
): Promise<ReponseOpposition> {
  if (cas === "retour") {
    // L'ancienne adresse (peut-être compromise) vient d'être remise : AUCUN message ni lien d'espace vers elle,
    // vérification par appel d'abord (même marque que l'opposition sans retour). La nouvelle adresse est prévenue.
    const marqueEcrite = await poserMarqueSansRetour(d);
    await prevenirNouvelleAdresse(d);
    await alerteInterne(
      "critique",
      "apporteur_changement_email_oppose",
      "Changement d'adresse e-mail contesté par l'apporteur",
      "Un apporteur dit ne pas être à l'origine d'un changement d'adresse e-mail déjà confirmé. L'ancienne adresse est remise sur sa fiche et son lien d'espace est coupé. Aucun message ni lien neuf ne lui est envoyé (cette adresse est peut-être aux mains d'un tiers) : le changement de compte bancaire et d'adresse depuis l'espace est bloqué jusqu'à « Adresse vérifiée par appel » (ou une correction d'adresse) dans la console. Rappeler l'apporteur au numéro de sa fiche." +
        (marqueEcrite
          ? ""
          : " ⚠️ La marque de blocage n'a PAS pu être écrite (erreur technique) : le blocage depuis l'espace n'est pas actif ; refaire l'opposition ou bloquer à la main."),
      d.apporteurId,
      `apporteur-email-opposition-alerte-${d.id}`,
    );
    await journalChangement(
      "retour_en_arriere",
      d.apporteurId,
      { demandeId: d.id },
      e.ip,
      e.userAgent,
    );
    return OK_VERIFICATION;
  }
  // On n'écrit à la fiche que si elle porte encore l'adresse du lien d'opposition (sinon : marque, aucun message).
  if (!(await ecrireALaFiche(d))) return await sansRetour(d, e);
  await alerteInterne(
    "critique",
    "apporteur_changement_email_oppose",
    "Changement d'adresse e-mail contesté par l'apporteur",
    "Un apporteur dit ne pas être à l'origine d'une demande de changement d'adresse e-mail. La demande est annulée et son lien d'espace est coupé. Le rappeler au numéro de sa fiche.",
    d.apporteurId,
    `apporteur-email-opposition-alerte-${d.id}`,
  );
  await journalChangement("opposee", d.apporteurId, { demandeId: d.id }, e.ip, e.userAgent);
  return { ok: true };
}

// ─────────────────────────────────────────────── annulation (par l'apporteur, dans son espace)

export async function annulerChangementEmail(e: {
  apporteurId: string;
  demandeId: string;
  ip: string | null;
}): Promise<Succes | Refus> {
  if (!ouvert()) return FERME;
  try {
    return await annulerInterne(e);
  } catch (err) {
    signalerErreurReseau("annulation de changement d'adresse e-mail", err);
    return refus(REFUS_TECHNIQUE, "technique");
  }
}

async function annulerInterne(e: {
  apporteurId: string;
  demandeId: string;
  ip: string | null;
}): Promise<Succes | Refus> {
  if (!(await sousLaLimite("annulerParIp", empreinteIp(e.ip)))) {
    return refus("Trop d'essais. Réessayez dans un instant.", "trop");
  }
  if (!UUID.test(e.demandeId)) return NEUTRE;
  let r;
  try {
    r = await prisma.apporteurChangementEmail.updateMany({
      where: { id: e.demandeId, apporteurId: e.apporteurId, statut: "a_confirmer" },
      data: { statut: "annulee", annuleeAt: new Date() },
    });
    if (r.count !== 1) {
      // Pas de transition : dire pourquoi (sans révéler une demande d'un autre apporteur).
      const l = await prisma.apporteurChangementEmail.findFirst({
        where: { id: e.demandeId, apporteurId: e.apporteurId },
        select: { statut: true },
      });
      if (!l) return refus("Cette demande n'est pas possible.", "impossible");
      if (l.statut === "confirmee") {
        return refus("Trop tard : la nouvelle adresse est déjà confirmée.", "confirmee");
      }
      // Déjà annulée, remplacée, expirée…: rien à défaire, réponse inoffensive.
      return { ok: true };
    }
  } catch (err) {
    if (tableAbsente(err)) return FERME;
    throw err;
  }
  await journalChangement("annulee", e.apporteurId, { demandeId: e.demandeId }, e.ip, null);
  return { ok: true };
}

// ─────────────────────────────────────────────── lecture d'un lien (page des liens, sans effet)

export type LienEmail = { action: "confirmer"; nouveauMasque: string } | { action: "opposer" };

/**
 * Lecture SANS EFFET d'un lien de l'e-mail : de quelle action s'agit-il ? `null` pour tout lien faux, périmé,
 * déjà utilisé, d'une autre demande ou service fermé : une seule réponse neutre. N'écrit rien (les antivirus de
 * messagerie ouvrent les liens).
 */
export async function lireLienEmail(
  demandeId: string,
  signature: string,
): Promise<LienEmail | null> {
  if (!UUID.test(demandeId)) return null;
  try {
    const d = await lireDemande(demandeId);
    if (!d) return null;
    const empreintes = empreintesDe(d);
    if (!empreintes) return null;
    const maintenant = new Date();
    // « Confirmer » exige le service ouvert ; « Ce n'est pas moi » reste lisible interrupteur éteint.
    if (
      ouvert() &&
      d.statut === "a_confirmer" &&
      !d.adresseDejaPrise &&
      !confirmationExpiree({ statut: "a_confirmer", demandeeAt: d.demandeeAt }, maintenant) &&
      signatureConfirmerEmailValide(empreintes, signature)
    ) {
      return { action: "confirmer", nouveauMasque: d.nouveauMasque };
    }
    const dejaOpposee = d.statut === "opposee" || d.statut === "annulee_retour" || !!d.opposeeAt;
    const opposable =
      dejaOpposee ||
      d.statut === "a_confirmer" ||
      (d.statut === "confirmee" &&
        d.confirmeeAt !== null &&
        retourEnArrierePossible(d.confirmeeAt, maintenant)) ||
      oppositionTardiveRecevable(d, maintenant);
    if (opposable && signatureOpposerEmailValide(empreintes, signature)) {
      return { action: "opposer" };
    }
    return null;
  } catch (err) {
    if (!tableAbsente(err))
      signalerErreurReseau("lecture d'un lien de changement d'adresse e-mail", err);
    return null;
  }
}
