/**
 * RGPD art. 17 (droit à l'effacement) — Helpers d'anonymisation par email.
 *
 * Sprint Correctif S+1 (2026-05-16) — P0-S1-2.
 *
 * Doctrine :
 * - Submission : anonymisation in-place (PII → vide / hash) pour préserver
 *   l'audit trail business (compta, RGPD art. 30) sans données identifiantes.
 *   Les lignes ne sont PAS supprimées (legal hold pour la facturation +
 *   l'historique anti-fraude).
 * - NewsletterSubscriber : suppression hard (consent retiré, pas d'historique
 *   à conserver).
 * - KB bookmarks : géré par `src/lib/knowledge/rgpd-export.ts` → `eraseKbDataForEmail`.
 * - Journaux d'e-mail (`email_logs`) : PSEUDONYMISATION de l'adresse, la ligne
 *   est conservée. C'est la preuve que le bénéficiaire a été informé — pièce
 *   exigée par Qualiopi (critère 2) et couverte par l'art. 17(3)(b) et (e).
 *   Ce qui compte pour un auditeur est « CE DOSSIER a reçu sa convocation le
 *   JJ/MM », pas l'adresse : la preuve survit, l'identifiant disparaît.
 * - Corbeille d'envoi (`email_outbox`) : SUPPRESSION. Un message NON ENVOYÉ ne
 *   prouve rien, et rien ne justifie de conserver sa charge utile — laquelle
 *   porte le nom, la formation, les dates et les liens personnels.
 *
 * Tous les appels génèrent un ActivityLog `gdpr.erase.<table>` (forensique).
 */

import { SUJET_EFFACE } from "@/features/apporteurs-reseau/retours/modele";
import { peutEtreLaMeme } from "@/features/apporteurs-reseau/carnet/meme-personne";
import { empreinteTelephone } from "@/features/apporteurs-reseau/ma-liste";
import {
  viderOriginesVentes,
  viderOriginesVentesClients,
} from "@/features/apporteurs-reseau/origine-vente-rgpd";
import {
  MERCI_STATUT_ECARTE,
  MERCI_STATUTS_ECARTES_LUS,
} from "@/server/guides-reseau/merci-statut";
import { createHash } from "node:crypto";
import type {
  CibleEffacement,
  MotifEffacement,
  Prisma,
  PrismaClient,
} from "../../prisma/generated/client";
import { Prisma as PrismaRuntime } from "../../prisma/generated/client";
import { capturerException } from "@/lib/observability/sentry-capture";
import { PREFIXE_NOTE_ESSAI } from "@/features/apporteurs-reseau/dossier-essai";
import { jugerConservation } from "@/lib/rgpd-apporteur-conservation";
import { viderIdentiteProfessionnelle } from "@/lib/rgpd-apporteur-sans-contrat";
import {
  envoisDuDirigeant,
  questionnairesDuDirigeant,
} from "@/features/questionnaire-preaudit/portee-rgpd";
import {
  retirerPersonnesEspaceClient,
  verrouillerFichesDesPersonnes,
} from "@/features/dossier-client/couper-acces-espace-client";
import { prisma } from "@/lib/prisma";
import {
  ecrireTrace,
  preparerTrace,
  preparerTraces,
  type LigneTrace,
} from "@/server/email-manuel/trace-effacement";
import {
  ErreurTraceNonPreparee,
  journaliserTraceImpossible,
  MESSAGE_MENAGE_REFUSE,
} from "@/server/email-manuel/trace-refus";
import { PERSONNE_EFFACEE } from "@/lib/rgpd-marqueurs";
import { masquerAdresseDansJetonOp1 } from "@/server/email/opposition-jeton";
import { neutraliserChangementsEmail } from "@/features/apporteurs-reseau/changement-email-effacement";
import { MOTIF_EFFACEMENT_RGPD } from "@/features/apporteurs-reseau/prime-challenge";
import { couperPresentations } from "@/lib/rgpd-presentation-coupure";
import { neutraliserLotsDe } from "@/features/apporteurs-reseau/challenge-recompenses";
import { neutraliserRappelGarde } from "@/server/equipe/demandes/rappel-garde";
import { chargeClientAvant, emettreFaitClient } from "@/server/partners-sync/producteurs/client";
import { hashEmailForLookup, normalizeEmail } from "@/lib/security/email-hash";
import { decryptPii, encryptPii, PII_DECRYPT_PLACEHOLDER } from "@/lib/pii-crypto";
import { deleteFromR2 } from "@/lib/r2-storage";
import { prefixesStockageEmail } from "@/lib/email-manuel/pieces-jointes";
import {
  ADRESSE_EFFACEE,
  CATEGORIE_SANS_TEXTE as CATEGORIE_NON_RANGE_RESERVEE,
} from "@/features/emails-non-ranges/valeurs";
import { CONSENT_FORM_REFS } from "@/lib/consents";
import { CONSERVATION_VISIO } from "@/content/visio-annonce-textes";
import {
  type AncresDossier,
  echeancesAvecFusions,
  finConservationDossier,
  finConservationPreuve,
  finConservationRencontreOrpheline,
  plusAns,
} from "@/server/visio/conservation";
import { ETATS_ENREGISTREMENT_ACTIFS } from "@/server/visio/etats";
import { planifierDans } from "@/server/visio/prise-d-etape";
import { estActifPour } from "@/server/qualiopi/socle/interrupteurs";
import { lireEtatDossierSession } from "@/server/qualiopi/dossier-session/interrupteur";
import {
  rattacherEnvoisAUneSession,
  type EnvoiARattacher,
} from "@/server/qualiopi/dossier-session/rattachement-emails";

export const ERASED_PLACEHOLDER = "[erased-rgpd-art17]";

function hashEmail(email: string): string {
  const salt = process.env.IP_HASH_SALT ?? "axion-ia-rgpd-erase";
  return createHash("sha256").update(`${salt}::${email}`).digest("hex").slice(0, 16);
}

export interface EraseSubmissionsResult {
  readonly anonymized: number;
}

export interface EraseNewsletterResult {
  readonly deleted: number;
  /** Demandes du guide IA supprimées (lot L2, 2026-09-24). */
  readonly guideDeleted: number;
}

/**
 * Trace durable d'un geste par adresse, écrite AVANT le premier `update` : ces fonctions n'ont pas
 * de transaction d'ensemble, et une trace posée pour un effacement interrompu est sans danger.
 */
async function tracerAvantEffacement(emails: readonly string[], origine: string): Promise<void> {
  const [premiere] = emails.flatMap((e) => hashEmailForLookup(e) ?? []);
  if (premiere === undefined) return;
  const lignes = await preparerTrace(
    { adresses: emails },
    { regle: "toujours", origine, cibleId: premiere },
  );
  await ecrireTrace(prisma, lignes);
}

/**
 * Anonymise toutes les Submission ayant `contactEmail = email`.
 *
 * Remplace : contactName, contactRole, contactPhone, address, internalNotes,
 * ipAddress, userAgent, referer, details. Conserve : id, type, status,
 * companyName (data business non personnelle), sector, employeesCount,
 * submittedAt + relations bookings/contracts pour l'audit comptable.
 *
 * `contactEmail` est remplacé par un hash déterministe pour permettre la
 * dédup et empêcher un nouveau profilage croisé.
 */
export async function eraseSubmissionsForEmail(email: string): Promise<EraseSubmissionsResult> {
  await tracerAvantEffacement([email], "demandes_adresse");
  const hashedEmail = `erased:${hashEmail(email)}@erased.local`;
  // 🔴 On interroge l'EMPREINTE, jamais `contactEmail`. Cette colonne est
  // chiffrée avec un IV aléatoire : l'égalité SQL qui se trouvait ici
  // n'anonymisait JAMAIS aucune ligne, tout en renvoyant « succès ».
  // Le repli sur `contactEmail` couvre les lignes en clair (chatbot,
  // candidatures, podcast) et celles antérieures au remplissage rétroactif.
  const lookupHash = hashEmailForLookup(email);
  const ouFiche = {
    OR: [...(lookupHash ? [{ contactEmailHash: lookupHash }] : []), { contactEmail: email }],
  };
  // Les identifiants des fiches se lisent AVANT l'anonymisation : elle remet `contactEmailHash` à NULL, et la
  // recherche par empreinte ne retrouverait plus rien pour atteindre les demandes et leur journal d'appel.
  const fiches = await prisma.submission.findMany({ where: ouFiche, select: { id: true } });
  // Le journal d'appel est neutralisé AVANT l'anonymisation (elle coupe le chemin vers les fiches) : si la
  // neutralisation échoue, une seconde exécution de la procédure retrouve encore les fiches. Les demandes se lisent
  // une fois, par fiche ET par empreinte d'affectation (une demande dont la fiche n'a pas d'empreinte n'est atteinte
  // que par elle, et l'empreinte est remise à NULL plus bas).
  const demandes = await lireDemandesDesFiches(
    fiches.map((f) => f.id),
    lookupHash,
  );
  if (demandes.length > 0) {
    await neutraliserAppelsDesDemandes({ id: { in: demandes } });
  }
  // « Présenté par » : le lien est coupé AVANT l'anonymisation (même raison que le journal d'appel).
  if (fiches.length > 0) {
    await couperPresentations(
      { submissionId: { in: fiches.map((f) => f.id) } },
      { submissionId: null, presenteId: null },
    );
  }
  // Fiche « candidat » au CRM (ADR 0051 § m) : la clé et le lien sont coupés ; la ligne reste, et
  // le passage suivant du worker clôt la fiche (nom vidé) si le CRM l'a reçue.
  try {
    await prisma.crmReseauCandidatSynchro.updateMany({
      where: {
        OR: [
          ...(lookupHash ? [{ clePersonne: lookupHash }] : []),
          { submissionId: { in: fiches.map((f) => f.id) } },
        ],
      },
      data: { clePersonne: null, submissionId: null },
    });
  } catch (e) {
    // Table pas encore migrée (fenêtre app/worker) : rien à couper.
    if ((e as { code?: unknown } | null)?.code !== "P2021") throw e;
  }
  const result = await prisma.submission.updateMany({
    where: ouFiche,
    data: {
      contactName: ERASED_PLACEHOLDER,
      contactRole: null,
      contactEmail: hashedEmail,
      // Remise à NULL : sans cela, une seconde demande d'effacement — ou un
      // export ultérieur — retrouverait encore la ligne anonymisée.
      contactEmailHash: null,
      // Peut porter une empreinte de la demande (anti-doublon du formulaire de contact).
      idempotencyKey: null,
      contactPhone: null,
      address: null,
      internalNotes: null,
      ipAddress: null,
      userAgent: null,
      referer: null,
      details: {},
    },
  });
  // L'empreinte de l'e-mail de l'interlocuteur posée à l'affectation d'une demande de page est une donnée
  // personnelle pseudonymisée : même empreinte, même sort que `contactEmailHash`.
  if (lookupHash) {
    await prisma.teamMemberDemande.updateMany({
      where: { affectationEmpreinteEmail: lookupHash },
      data: { affectationEmpreinteEmail: null },
    });
    // Régime garde (L2/L3) : l'empreinte d'e-mail d'un blocage de déclaration (posée quand le SIREN manque) suit
    // le même sort. La ligne reste (preuve contractuelle : motif, dates) ; seule l'empreinte est mise à NULL.
    try {
      await prisma.apporteurBlocageDeclaration.updateMany({
        where: { empreinteEmail: lookupHash },
        data: { empreinteEmail: null },
      });
    } catch (e) {
      // Table pas encore migrée (fenêtre app/worker) : rien à effacer.
      const code = (e as { code?: unknown } | null)?.code;
      if (code !== "P2021" && code !== "P2022") throw e;
    }
  }
  return { anonymized: result.count };
}

const CODES_MIGRATION_PAS_JOUEE = new Set(["P2021", "P2022"]);

/** Identifiants des demandes d'une personne : par fiche, ou par empreinte d'affectation. Table pas migrée : aucune. */
async function lireDemandesDesFiches(
  idsFiches: readonly string[],
  lookupHash: string | null,
): Promise<string[]> {
  const ou = [
    ...(idsFiches.length > 0 ? [{ submissionId: { in: [...idsFiches] } }] : []),
    ...(lookupHash ? [{ affectationEmpreinteEmail: lookupHash }] : []),
  ];
  if (ou.length === 0) return [];
  try {
    const lignes = await prisma.teamMemberDemande.findMany({
      where: { OR: ou },
      select: { id: true },
    });
    return lignes.map((d) => d.id);
  } catch (e) {
    if (!CODES_MIGRATION_PAS_JOUEE.has(String((e as { code?: unknown } | null)?.code))) throw e;
    return [];
  }
}

/**
 * Journal des déclarations d'appel (`team_member_demande_appels`) : « on ne purge pas les personnes ». Pour les
 * demandes désignées, la personne jointe, la note et le motif de contrôle (chiffrés) sont remis à NULL ; la ligne
 * (dates, moyen, suite, motif en codes) reste. Les demandes sont mises à l'écart de la campagne (motif
 * « effacement »). JAMAIS de suppression. Table ou colonne pas encore migrée (fenêtre app/worker) : rien à faire.
 * Appelée seulement par la procédure d'effacement existante.
 */
async function neutraliserAppelsDesDemandes(
  ouDemande: Prisma.TeamMemberDemandeWhereInput,
): Promise<void> {
  try {
    const demandes = await prisma.teamMemberDemande.findMany({
      where: ouDemande,
      select: { id: true },
    });
    if (demandes.length > 0) {
      await prisma.teamMemberDemandeAppel.updateMany({
        where: { demandeId: { in: demandes.map((d) => d.id) } },
        data: JOURNAL_APPEL_NEUTRALISE,
      });
    }
  } catch (e) {
    if (!CODES_MIGRATION_PAS_JOUEE.has(String((e as { code?: unknown } | null)?.code))) throw e;
  }
  try {
    await prisma.teamMemberDemande.updateMany({
      where: ouDemande,
      data: {
        campagneExclueAt: new Date(),
        campagneExclueMotif: "effacement",
        campagneExcluePar: null,
      },
    });
  } catch (e) {
    if (!CODES_MIGRATION_PAS_JOUEE.has(String((e as { code?: unknown } | null)?.code))) throw e;
  }
}

const JOURNAL_APPEL_NEUTRALISE = { note: null, personneJointe: null, controleMotif: null } as const;

/**
 * Supprime les RÉPONSES que la personne a envoyées par e-mail à son invitation
 * d'apporteur, relevées dans la boîte Zoho (`submission_inbound_replies`,
 * 2026-09-27) : objet et extrait de SES messages.
 *
 * Suppression hard : la ligne ne prouve rien (le message lui-même vit dans la
 * boîte Zoho, hors de ce système), et l'anonymisation in-place de la fiche ne
 * la toucherait pas — elle survivrait, rattachée à une fiche « effacée ».
 *
 * 🔑 Par l'EMPREINTE DE L'EXPÉDITEUR, jamais par la fiche : cette fonction
 * tourne EN MÊME TEMPS que `eraseSubmissionsForEmail`, qui remet
 * `contactEmailHash` à NULL — une jointure sur la fiche pourrait ne plus rien
 * trouver. L'empreinte de l'expéditeur, elle, est posée à l'enregistrement et
 * ne bouge pas (le relevé n'enregistre qu'un expéditeur dont l'empreinte est
 * celle de la fiche).
 */
export async function eraseReponsesEntrantesForEmail(
  email: string,
): Promise<{ readonly supprimees: number }> {
  const empreinte = hashEmailForLookup(email);
  if (!empreinte) return { supprimees: 0 };
  const r = await prisma.submissionInboundReply.deleteMany({
    where: { fromEmailHash: empreinte },
  });
  return { supprimees: r.count };
}

/**
 * Supprime les PIÈCES JOINTES envoyées avec le formulaire de contact
 * (`submission_attachments`, 2026-10-15) : l'objet dans le compartiment R2
 * privé, puis la ligne. Elles sont du contenu fourni par la personne (cahier
 * des charges, devis…) ; l'anonymisation in-place de la demande ne les
 * toucherait pas.
 *
 * 🔑 Par l'EMPREINTE de la demande — donc à appeler AVANT
 * `eraseSubmissionsForEmail`, qui la remet à NULL. Un objet R2 qui résiste à
 * la suppression part à Sentry ; sa ligne est supprimée quand même, ce qui le
 * rend inatteignable depuis la console.
 */
export async function erasePiecesJointesContactForEmail(
  email: string,
): Promise<{ readonly supprimees: number }> {
  const empreinte = hashEmailForLookup(email);
  const lignes = await prisma.submissionAttachment.findMany({
    where: {
      submission: {
        OR: [...(empreinte ? [{ contactEmailHash: empreinte }] : []), { contactEmail: email }],
      },
    },
    select: { id: true, cleStockage: true },
  });
  if (lignes.length === 0) return { supprimees: 0 };
  await prisma.submissionAttachment.deleteMany({ where: { id: { in: lignes.map((l) => l.id) } } });
  for (const l of lignes) {
    try {
      await deleteFromR2(l.cleStockage);
    } catch (err) {
      capturerException(err, { tags: { rgpd: "art17", etape: "pieces-jointes-contact" } });
    }
  }
  return { supprimees: lignes.length };
}

/**
 * Supprime hard le NewsletterSubscriber ayant `email`. Si consent retiré,
 * aucune raison de conserver la ligne (pas d'audit business).
 */
export async function eraseNewsletterForEmail(email: string): Promise<EraseNewsletterResult> {
  const result = await prisma.newsletterSubscriber.deleteMany({ where: { email } });
  // Lot L2 (2026-09-24) — les demandes du guide IA suivent la lettre : même
  // point de collecte, même personne. Suppression hard : la demande n'est la
  // preuve de rien (le consentement à la lettre, lui, vit dans le registre de
  // preuve, sous empreinte). Par l'adresse ET par l'empreinte, pour qu'une
  // différence de casse ne laisse pas une ligne derrière.
  const empreinte = hashEmailForLookup(email);
  const guide = await prisma.guideRequest.deleteMany({
    where: { OR: [{ email }, ...(empreinte ? [{ emailKey: empreinte }] : [])] },
  });
  return { deleted: result.count, guideDeleted: guide.count };
}

export interface EraseSignatureTokensResult {
  /** Jetons encore vivants qui ont été révoqués. */
  readonly revoques: number;
  /** Jetons dont l'adresse en clair a été pseudonymisée. */
  readonly pseudonymises: number;
}

/**
 * Traite les JETONS d'invitation à signer — pas les signatures elles-mêmes.
 *
 * ## La distinction, qui est tout le sujet
 *
 * `DocumentSignature.signataireEmail` est **scellé** dans le tuple haché
 * (`COLONNES_SCELLEES_DOCUMENT`) — comme `signataireNom` et, pour le devis à formules (V4),
 * `declarationNom` et `declarationFonction` (la déclaration de pouvoir saisie par le signataire) :
 * l'écraser ferait rendre `empreinte_invalide`
 * à la vérification de chaîne, c'est-à-dire, dans un dossier présenté à un
 * contrôle, le verdict « ces pièces ont été modifiées après coup » sur des
 * pièces intactes. Ce dépôt a déjà payé ce défaut exact côté émargement. On n'y
 * touche pas — c'est une exception déclarée, pas un oubli.
 *
 * Le JETON, lui, ne prouve rien. C'est un artefact d'émission éphémère
 * (`expiresAt`), sans tuple haché : `tokenHash` est l'empreinte du jeton, pas
 * d'un tuple de preuve. Une fois la pièce signée, l'identité vit — scellée —
 * dans `DocumentSignature`. L'adresse en clair conservée ici n'ajoute rien à la
 * valeur probante : c'est un reliquat d'envoi.
 *
 * ## Pourquoi révoquer AVANT de pseudonymiser
 *
 * Un lien de signature encore valide survivant à l'effacement permettrait de
 * signer au nom d'une personne « supprimée » — **et de resceller son adresse en
 * clair dans un `DocumentSignature` neuf**, ce qui annulerait l'effacement
 * qu'on vient de faire. Même raisonnement que la révocation des jetons
 * d'émargement dans `portail/rgpd-service.ts`.
 *
 * ## Pourquoi effacer AUSSI `destinataireEmailSha256`
 *
 * Ce n'est pas un pseudonyme suffisant : c'est un `sha256Hex(email)` **nu, non
 * salé**. L'espace des adresses plausibles est petit et des tables précalculées
 * existent — le laisser reviendrait à conserver l'adresse sous un déguisement.
 * C'est exactement pourquoi `hashEmailForLookup` est un HMAC clé, et pourquoi
 * `eraseSubmissionsForEmail` efface déjà `contactEmailHash`.
 */
export async function eraseSignatureTokensForEmail(
  email: string,
): Promise<EraseSignatureTokensResult> {
  const cible = email.trim().toLowerCase();
  if (cible === "") return { revoques: 0, pseudonymises: 0 };
  // Le seul émetteur (`creerTokenDocument`) écrit l'adresse élaguée et en minuscules : égalité
  // exacte sur ces formes, jamais `mode: "insensitive"` (ILIKE, `_` et `%` non échappés).
  const formes = [...new Set([email, cible])];

  const revocation = await prisma.documentSignatureToken.updateMany({
    where: { signataireEmail: { in: formes }, revokedAt: null, usedAt: null },
    data: { revokedAt: new Date(), revokedMotif: "Effacement RGPD (art. 17)" },
  });

  const pseudonymisation = await prisma.documentSignatureToken.updateMany({
    where: { signataireEmail: { in: formes } },
    data: {
      signataireEmail: `erased:${hashEmail(email)}@erased.local`,
      destinataireEmailSha256: null,
    },
  });

  return { revoques: revocation.count, pseudonymises: pseudonymisation.count };
}

export interface EraseEmailTracesResult {
  /** Lignes de `email_logs` dont l'adresse a été pseudonymisée. */
  readonly logsPseudonymises: number;
  /** Lignes de `email_outbox` neutralisées (plan 39-3 : vidées et datées, jamais supprimées). */
  readonly outboxNeutralises: number;
  /** Copies d'e-mails envoyés (`email_log_contents`) supprimées. */
  readonly copiesSupprimees: number;
  /**
   * Chantier QNC, L11 — copies d'e-mails DE FORMATION gardées (5 ans), leur
   * adresse masquée. Zéro tant que `qualiopi.dossier_session.actif` est éteint.
   */
  readonly copiesConserveesFormation: number;
}

/** Ce qui remplace l'adresse dans une copie d'e-mail de formation conservée. */
export const ADRESSE_MASQUEE = "[adresse masquée]";

/** Durée de conservation d'une copie d'e-mail de formation, en années (décision de Will). */
export const CONSERVATION_COPIES_FORMATION_ANS = 5;

function echapperRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * PUR — masque une adresse dans un texte (objet, HTML ou version texte d'une
 * copie), sans la casse (l'adresse est en `citext`), sous ses trois écritures
 * courantes : telle quelle, encodée dans un lien (`mailto:a%40b`), et avec
 * l'arobase en entité HTML (`&#64;`). S'y ajoute l'adresse en base64url dans un ancien lien
 * d'opposition `op1.<adresse>.<signature>`, et là seulement.
 */
export function masquerAdresseDansTexte(texte: string, adresse: string): string {
  const a = adresse.trim();
  if (a === "") return texte;
  const formes = [...new Set([a, encodeURIComponent(a), a.replace("@", "&#64;")])];
  const sansEcritures = formes.reduce(
    (t, forme) => t.replace(new RegExp(echapperRegex(forme), "gi"), ADRESSE_MASQUEE),
    texte,
  );
  return masquerAdresseDansJetonOp1(sansEcritures, a, ADRESSE_MASQUEE);
}

/**
 * Chantier QNC, L11 — les copies d'e-mails DE FORMATION à GARDER à l'effacement.
 *
 * Décision de Will : la copie d'un e-mail de formation est une preuve de ce
 * que l'organisme a remis (convocation, liens, attestation…) ; elle est gardée
 * 5 ans, son adresse masquée — art. 17 §3 b et e, comme les signatures.
 *
 * Est « de formation » un envoi rattaché à UNE session par son entité, hors
 * facturation, rémunération et employeur (`rattachement-emails.ts`). Le reste
 * est supprimé comme avant. Interrupteur éteint (ou illisible) : rien n'est
 * gardé — c'est le comportement d'avant ce lot. En `essai` : seulement les
 * envois d'une session ou d'une inscription du banc d'essai.
 */
async function copiesDeFormationAGarder(envois: readonly EnvoiARattacher[]): Promise<Set<string>> {
  const garder = new Set<string>();
  if (envois.length === 0) return garder;
  const etat = await lireEtatDossierSession();
  if (etat === "eteint") return garder;
  const rattachements = await rattacherEnvoisAUneSession(envois);
  for (const [id, r] of rattachements) {
    if (!r.horsDossier && estActifPour(etat, { estTestInterne: r.essai })) garder.add(id);
  }
  return garder;
}

/**
 * 🔴 `D5-5-01` (2026-08-24) — LES DEUX TABLES D'E-MAIL ÉCHAPPAIENT À L'EFFACEMENT.
 *
 * `email_logs.recipient` et `email_outbox.recipient` portent l'adresse **en
 * clair** (`@db.Citext`), et `email_outbox.payload` porte la charge utile
 * complète du message : nom, intitulé de formation, dates, liens personnels.
 * Ni l'une ni l'autre n'était touchée par la route d'effacement — et elles ne
 * figuraient pas davantage parmi les exceptions de rétention déclarées.
 *
 * 🔑 C'est le défaut exact de `D5-5-03`, une table plus loin : les candidatures
 * étaient hors de portée, et le courriel de confirmation ÉNUMÉRAIT ce qui avait
 * été effacé. Le commentaire écrit alors vaut mot pour mot ici — « une liste qui
 * se donne pour exhaustive et qui omet le CV est pire qu'une absence de liste ».
 * La personne recevait « vos données identifiantes ont été effacées » pendant
 * que son adresse et le contenu de ses messages survivaient.
 *
 * ## Pourquoi les deux tables ne se traitent PAS pareil
 *
 * `email_logs` est une PREUVE. Qualiopi exige de démontrer que le bénéficiaire a
 * été informé (convocation, convention, attestation) ; l'art. 17(3)(b) et (e) du
 * RGPD couvre cette conservation. Mais la preuve utile est « ce DOSSIER a reçu
 * sa convocation le JJ/MM » — le rattachement se fait par `entityType`/`entityId`,
 * pas par l'adresse. On pseudonymise donc l'adresse et on garde la ligne : un
 * auditeur peut toujours vérifier qu'un envoi a eu lieu, plus à qui.
 *
 * `email_outbox` ne prouve RIEN : ce sont des messages en attente ou garés en
 * corbeille de validation, jamais partis. Aucune base légale ne justifie de
 * conserver la charge utile d'un courrier qu'on n'a pas envoyé. Suppression.
 *
 * ⚠️ `bounceReason` est vidé au passage : c'est du texte libre renvoyé par le
 * transporteur, qui contient l'adresse et parfois davantage.
 */
const DONNEES_ZOHO_NEUTRALISEES = {
  objet: "",
  extraitChiffre: null,
  internetMessageId: null,
} as const;

/**
 * La table des envois Zoho existe-t-elle ? Vérifié AVANT toute écriture : dans une transaction, un
 * P2021 levé par l'`updateMany` fait passer la transaction en 25P02 (« transaction avortée ») et
 * bloque tout ce qui suit — il ne peut pas être rattrapé après coup. `to_regclass` ne lève jamais.
 */
async function tableEnvoisZohoPresente(
  db: Pick<Prisma.TransactionClient, "$queryRaw">,
): Promise<boolean> {
  const r = await db.$queryRaw<Array<{ ok: boolean | null }>>`
    SELECT to_regclass('public.emails_zoho_envoyes') IS NOT NULL AS ok`;
  return r[0]?.ok === true;
}

/**
 * E-mails écrits à la main dans Zoho (`emails_zoho_envoyes`, 2026-12) : NEUTRALISÉS, jamais
 * supprimés (règle S8). Par l'empreinte du destinataire : l'objet et l'extrait sont vidés, le
 * `Message-ID` aussi, la ligne est datée. La clé unique (message × destinataire) reste en place :
 * le passage suivant (`skipDuplicates`) ne recrée donc rien. Table absente (fenêtre où l'app n'a pas
 * encore migré) : rien à faire.
 */
export async function neutraliserEnvoisZohoPour(
  email: string,
): Promise<{ readonly neutralises: number }> {
  const destinataireHash = hashEmailForLookup(email);
  if (!destinataireHash) return { neutralises: 0 };
  return neutraliserEnvoisZohoParEmpreintes([destinataireHash]);
}

/**
 * Même neutralisation que `neutraliserEnvoisZohoPour`, par EMPREINTES (toutes les adresses d'une
 * personne : une adresse pro, une perso…). Jamais de `delete` : rien n'est supprimé. `db` permet de
 * la jouer dans la transaction de l'effacement ou du rejeu : l'existence de la table est donc
 * vérifiée par `to_regclass` AVANT l'écriture (un P2021 dans une transaction ne se rattrape pas).
 * `effaceLe: null` : la date du PREMIER effacement est gardée (idempotent, rien n'est réécrit).
 */
export async function neutraliserEnvoisZohoParEmpreintes(
  empreintes: readonly string[],
  db: Pick<
    Prisma.TransactionClient,
    "emailZohoEnvoye" | "effacementJournal" | "$queryRaw"
  > = prisma,
  options: {
    readonly journaliser?: boolean;
    /** Motif inscrit au journal d'effacement (défaut `art17`). */
    readonly motif?: MotifEffacement;
    /**
     * `true` : l'appelant est DÉJÀ dans une transaction (`db` en est le client) ; rien n'est ouvert
     * ici. Sinon (défaut) : une transaction est ouverte, journal et neutralisation passent ensemble.
     */
    readonly dansTransaction?: boolean;
    /**
     * Rejeu : inscrit au journal (identifiants seulement) les lignes de ces empreintes qui n'y ont
     * PAS d'entrée, neutralisées avant ou maintenant ; celles déjà au journal ne sont pas réinscrites.
     */
    readonly rattraperJournal?: boolean;
  } = {},
): Promise<{ readonly neutralises: number }> {
  const liste = [...new Set(empreintes.filter((h) => h !== ""))];
  if (liste.length === 0) return { neutralises: 0 };
  if (!(await tableEnvoisZohoPresente(db))) return { neutralises: 0 };
  const journaliser = options.journaliser !== false;
  const motif = options.motif ?? "art17";
  const rattraper = options.rattraperJournal === true;
  const neutraliser = async (
    tx: Pick<Prisma.TransactionClient, "emailZohoEnvoye" | "effacementJournal">,
  ): Promise<{ readonly neutralises: number }> => {
    // Les lignes sont lues AVANT l'écriture : leur identifiant va au journal d'effacement (le rejeu
    // d'une restauration les retrouve par là, sans adresse). Jamais de `delete`.
    const lues = await tx.emailZohoEnvoye.findMany({
      where: rattraper
        ? { destinataireHash: { in: liste } }
        : { destinataireHash: { in: liste }, effaceLe: null },
      select: { id: true, effaceLe: true },
    });
    const ids = lues.filter((l) => l.effaceLe === null).map((l) => l.id);
    if (rattraper) {
      const tous = lues.map((l) => l.id);
      if (tous.length > 0) {
        const deja = new Set(
          (
            await tx.effacementJournal.findMany({
              where: { tableCible: "emails_zoho_envoyes", ligneId: { in: tous } },
              select: { ligneId: true },
            })
          ).map((j) => j.ligneId),
        );
        await journaliserEffacements(
          tx,
          "emails_zoho_envoyes",
          tous.filter((i) => !deja.has(i)),
          motif,
        );
      }
    } else if (journaliser) {
      await journaliserEffacements(tx, "emails_zoho_envoyes", ids, motif);
    }
    if (ids.length === 0) return { neutralises: 0 };
    const r = await tx.emailZohoEnvoye.updateMany({
      where: { id: { in: ids }, effaceLe: null },
      data: { ...DONNEES_ZOHO_NEUTRALISEES, effaceLe: new Date() },
    });
    return { neutralises: r.count };
  };
  // Hors transaction de l'appelant : journal et neutralisation passent ENSEMBLE ou pas du tout.
  if (options.dansTransaction === true) return neutraliser(db);
  return prisma.$transaction((tx) => neutraliser(tx));
}

/** Même contrôle que `tableEnvoisZohoPresente`, pour `emails_non_ranges`. */
async function tableEmailsNonRangesPresente(
  db: Pick<Prisma.TransactionClient, "$queryRaw">,
): Promise<boolean> {
  const r = await db.$queryRaw<Array<{ ok: boolean | null }>>`
    SELECT to_regclass('public.emails_non_ranges') IS NOT NULL AS ok`;
  return r[0]?.ok === true;
}

/** Ce qui reste d'une demande réservée ouverte : sa date, sa boîte, son lien Zoho. Ni nom ni adresse. */
function masqueNonRange(): { nomChiffre: null; adresseChiffree: string } {
  return { nomChiffre: null, adresseChiffree: encryptPii(ADRESSE_EFFACEE) };
}

/**
 * E-mails reçus « non rangés » (`emails_non_ranges`, 2026-12-28) : MIS À L'ÉCART par l'empreinte de
 * l'expéditeur, JAMAIS supprimés. La ligne quitte les écrans et les compteurs ; ses textes restent
 * chiffrés. `ecarteLe: null` : la date du premier écart est gardée (idempotent). Table absente : rien.
 *
 * EXCEPTION : une demande réservée ouverte reste visible et à traiter, son nom et son adresse masqués
 * (`masqueNonRange` ; ces boîtes n'ont jamais de texte). L'écarter la ferait disparaître sans réponse.
 * Toutes les réservées sont masquées AVANT l'écart : « Traité » cliqué entre les deux écritures ne laisse
 * ni nom ni adresse.
 */
export async function ecarterEmailsNonRangesParEmpreintes(
  empreintes: readonly string[],
  tx: Pick<Prisma.TransactionClient, "emailNonRange" | "$queryRaw"> = prisma,
  maintenant: Date = new Date(),
): Promise<{ readonly ecartes: number }> {
  const liste = [...new Set(empreintes.filter((h) => h !== ""))];
  if (liste.length === 0 || !(await tableEmailsNonRangesPresente(tx))) return { ecartes: 0 };
  await tx.emailNonRange.updateMany({
    where: {
      fromEmailHash: { in: liste },
      ecarteLe: null,
      categorie: CATEGORIE_NON_RANGE_RESERVEE,
    },
    data: masqueNonRange(),
  });
  const r = await tx.emailNonRange.updateMany({
    where: {
      fromEmailHash: { in: liste },
      ecarteLe: null,
      OR: [
        { categorie: { not: CATEGORIE_NON_RANGE_RESERVEE } },
        { traiteLe: { not: null } },
        { rangeLe: { not: null } },
      ],
    },
    data: { ecarteLe: maintenant },
  });
  return { ecartes: r.count };
}

/** Par l'adresse : appelée par la demande d'effacement (`ecarter-au-lieu-d-effacer.ts`). */
export async function ecarterEmailsNonRangesPour(
  email: string,
  maintenant: Date = new Date(),
): Promise<{ readonly ecartes: number }> {
  const empreinte = hashEmailForLookup(email);
  return ecarterEmailsNonRangesParEmpreintes(empreinte ? [empreinte] : [], prisma, maintenant);
}

/** Origine de la trace posée par `effacerCibleParAdresses`. */
const ORIGINE_CIBLE_ADRESSES = "cible_adresses";

/**
 * Origines de trace (`empreintes_interdites`) qui PROUVENT une demande d'effacement ayant écarté les e-mails
 * « non rangés ». Liste de ce qui est permis : les autres gestes (suppression d'une candidature, d'une demande,
 * d'un stagiaire, ménage…) laissent la même nature `effacement` sans toucher à ces e-mails.
 */
const ORIGINES_QUI_ECARTENT: ReadonlySet<string> = new Set([ORIGINE_CIBLE_ADRESSES]);

interface EmpreintesDEffacement {
  /** Empreinte → date de la demande d'effacement (la plus récente). */
  readonly demandes: ReadonlyMap<string, Date>;
  /** Toutes les empreintes lues, y compris celles des traces qui ne prouvent pas une demande. */
  readonly toutes: readonly string[];
}

/**
 * Rejeu : les empreintes dont les e-mails « non rangés » doivent être à l'écart, et depuis quand. Trois sources,
 * lues seulement :
 *   · les adresses des personnes effacées du journal ;
 *   · `email_oppositions`, marque « effacement demandé » : la demande normale passe par là, avec ou sans
 *     fiche, et ne laisse rien au journal des effacements ;
 *   · `empreintes_interdites`, nature `effacement`, trace non levée, d'une origine de `ORIGINES_QUI_ECARTENT`.
 * Une opposition simple ou une trace levée n'écarte rien. Lecture impossible : LÈVE (jamais un faux zéro).
 */
async function empreintesDEffacement(
  db: Pick<
    Prisma.TransactionClient,
    "clientContactAdresse" | "emailOpposition" | "empreinteInterdite"
  >,
  contactsEffaces: ReadonlyMap<string, Date>,
): Promise<EmpreintesDEffacement> {
  const adresses =
    contactsEffaces.size === 0
      ? []
      : await db.clientContactAdresse.findMany({
          where: { contactId: { in: [...contactsEffaces.keys()] } },
          select: { contactId: true, emailHash: true },
        });
  const demandes = await db.emailOpposition.findMany({
    where: { effacementDemandeLe: { not: null } },
    select: { emailHash: true, effacementDemandeLe: true },
  });
  const traces = await db.empreinteInterdite.findMany({
    where: { nature: "effacement", leveeLe: null },
    select: { empreinte: true, origine: true, creeLe: true },
  });
  const dates = new Map<string, Date>();
  const demander = (empreinte: string, le: Date | null | undefined): void => {
    const deja = dates.get(empreinte);
    if (empreinte !== "" && le && (!deja || le > deja)) dates.set(empreinte, le);
  };
  for (const a of adresses) demander(a.emailHash, contactsEffaces.get(a.contactId));
  for (const d of demandes) demander(d.emailHash, d.effacementDemandeLe);
  for (const t of traces) if (ORIGINES_QUI_ECARTENT.has(t.origine)) demander(t.empreinte, t.creeLe);
  const toutes = new Set([...dates.keys(), ...traces.map((t) => t.empreinte)]);
  return { demandes: dates, toutes: [...toutes].filter((h) => h !== "") };
}

const TAILLE_LOT_EMPREINTES = 1000;

/** Rejeu : seulement les messages reçus AVANT la demande ; un message écrit après elle est un nouveau message. */
function emailsNonRangesARejouer(
  demandes: ReadonlyMap<string, Date>,
): Prisma.EmailNonRangeWhereInput[] {
  const parLigne = [...demandes].map(([fromEmailHash, le]) => ({
    fromEmailHash,
    recuLe: { lt: le },
  }));
  const lots: Prisma.EmailNonRangeWhereInput[] = [];
  for (let i = 0; i < parLigne.length; i += TAILLE_LOT_EMPREINTES) {
    lots.push({ ecarteLe: null, OR: parLigne.slice(i, i + TAILLE_LOT_EMPREINTES) });
  }
  return lots;
}

/** Déjà masquée : illisible ou autre adresse, non. */
function adresseNonRangeMasquee(chiffre: string): boolean {
  try {
    return decryptPii(chiffre) === ADRESSE_EFFACEE;
  } catch {
    return false;
  }
}

/** Rejeu : ce qui est à écarter, à masquer (demande réservée ouverte), ou déjà masqué. */
async function trierEmailsNonRangesDuRejeu(
  db: Pick<Prisma.TransactionClient, "emailNonRange">,
  demandes: ReadonlyMap<string, Date>,
): Promise<{ readonly ecarter: string[]; readonly masquer: string[] }> {
  const ecarter: string[] = [];
  const masquer: string[] = [];
  for (const where of emailsNonRangesARejouer(demandes)) {
    const lignes = await db.emailNonRange.findMany({
      where,
      select: { id: true, categorie: true, traiteLe: true, rangeLe: true, adresseChiffree: true },
    });
    for (const l of lignes) {
      const reservee = l.categorie === CATEGORIE_NON_RANGE_RESERVEE;
      if (reservee && adresseNonRangeMasquee(l.adresseChiffree)) continue;
      if (reservee && !l.traiteLe && !l.rangeLe) masquer.push(l.id);
      else ecarter.push(l.id);
    }
  }
  return { ecarter, masquer };
}

/**
 * Rejeu : lignes `emails_non_ranges` à remettre à l'écart ou à masquer, et lignes de ces mêmes empreintes
 * laissées VISIBLES (reçues après la demande, ou trace dont l'origine ne prouve pas que ces e-mails avaient
 * été écartés). Une demande réservée déjà masquée, avant ou après la demande, n'est ni l'une ni l'autre.
 */
async function compterEmailsNonRangesDuRejeu(
  db: Pick<Prisma.TransactionClient, "emailNonRange" | "$queryRaw">,
  empreintes: EmpreintesDEffacement,
): Promise<{ readonly aEcarter: number; readonly aVerifier: number }> {
  if (empreintes.toutes.length === 0 || !(await tableEmailsNonRangesPresente(db))) {
    return { aEcarter: 0, aVerifier: 0 };
  }
  const tri = await trierEmailsNonRangesDuRejeu(db, empreintes.demandes);
  const aEcarter = tri.ecarter.length + tri.masquer.length;
  const visibles = { fromEmailHash: { in: [...empreintes.toutes] }, ecarteLe: null };
  const presents = await db.emailNonRange.count({ where: visibles });
  // Toutes dates : une réservée reçue APRÈS la demande est inscrite déjà masquée.
  const reservees = await db.emailNonRange.findMany({
    where: { ...visibles, categorie: CATEGORIE_NON_RANGE_RESERVEE },
    select: { adresseChiffree: true },
  });
  const masques = reservees.filter((l) => adresseNonRangeMasquee(l.adresseChiffree)).length;
  return { aEcarter, aVerifier: presents - aEcarter - masques };
}

/** Rejeu : l'écriture, sur les mêmes conditions que le compte. Jamais de suppression. */
async function rejouerEcartEmailsNonRanges(
  tx: Pick<Prisma.TransactionClient, "emailNonRange" | "$queryRaw">,
  demandes: ReadonlyMap<string, Date>,
): Promise<void> {
  if (demandes.size === 0 || !(await tableEmailsNonRangesPresente(tx))) return;
  const { ecarter, masquer } = await trierEmailsNonRangesDuRejeu(tx, demandes);
  if (ecarter.length > 0) {
    await tx.emailNonRange.updateMany({
      where: { id: { in: ecarter }, ecarteLe: null },
      data: { ecarteLe: new Date() },
    });
  }
  if (masquer.length > 0) {
    await tx.emailNonRange.updateMany({
      where: { id: { in: masquer } },
      data: masqueNonRange(),
    });
  }
}

/**
 * Rejeu : lignes `emails_zoho_envoyes` encore à neutraliser pour les personnes effacées (adresses
 * lues avant leur retrait ; une fois retirées, plus rien à compter — idempotent).
 */
async function compterEnvoisZohoANeutraliser(
  db: Pick<Prisma.TransactionClient, "clientContactAdresse" | "emailZohoEnvoye" | "$queryRaw">,
  contactsEffaces: readonly string[],
  idsJournalises: readonly string[],
): Promise<number> {
  const adresses =
    contactsEffaces.length === 0
      ? []
      : await db.clientContactAdresse.findMany({
          where: { contactId: { in: [...contactsEffaces] } },
          select: { emailHash: true },
        });
  const empreintes = [...new Set(adresses.map((a) => a.emailHash).filter((h) => h !== ""))];
  if (
    (empreintes.length === 0 && idsJournalises.length === 0) ||
    !(await tableEnvoisZohoPresente(db))
  ) {
    return 0;
  }
  return db.emailZohoEnvoye.count({
    where: {
      effaceLe: null,
      OR: [{ destinataireHash: { in: empreintes } }, { id: { in: [...idsJournalises] } }],
    },
  });
}

/**
 * Rejeu (39-3) : neutralise les lignes `email_outbox` inscrites au journal. L'adresse d'origine
 * n'est plus lue : l'identifiant de la ligne tient lieu de pseudonyme. Ce qui n'était pas parti
 * est refusé. Idempotent (`effaceLe: null`). Jamais de suppression.
 */
async function rejouerNeutralisationCorbeille(
  tx: Pick<Prisma.TransactionClient, "emailOutbox">,
  ids: readonly string[],
): Promise<void> {
  if (ids.length === 0) return;
  const maintenant = new Date();
  for (const id of ids) {
    await tx.emailOutbox.updateMany({
      where: { id, effaceLe: null },
      data: donneesOutboxNeutralisees(`erased:${id}@erased.local`, maintenant),
    });
  }
  await tx.emailOutbox.updateMany({
    where: { id: { in: [...ids] }, statut: { in: ["a_valider", "approuve"] } },
    data: { statut: "refuse", refuseAt: maintenant },
  });
}

/**
 * Plan 39-4 — `client_contact_adresses` : NEUTRALISATION (jamais de suppression). L'adresse est
 * remplacée par `erased:<empreinte>@erased.local`, la ligne est datée (`effaceLe`). L'empreinte est
 * GARDÉE : elle permet de retrouver une personne déjà effacée (idempotence, Zoho, rejeu) et
 * d'honorer l'opposition. La personne elle-même est inscrite au journal des effacements par sa
 * cible `client_contacts` ; une base restaurée la ramène, et le rejeu rappelle cette fonction.
 * Partagée par l'effacement et le rejeu. Idempotente (`effaceLe: null`).
 */
async function neutraliserAdressesDe(
  tx: Pick<Prisma.TransactionClient, "clientContactAdresse">,
  contactIds: readonly string[],
): Promise<number> {
  if (contactIds.length === 0) return 0;
  const lignes = await tx.clientContactAdresse.findMany({
    where: { contactId: { in: [...contactIds] }, effaceLe: null },
    select: { id: true, emailHash: true },
  });
  const maintenant = new Date();
  for (const l of lignes) {
    await tx.clientContactAdresse.updateMany({
      where: { id: l.id, effaceLe: null },
      data: { email: `erased:${l.emailHash}@erased.local`, effaceLe: maintenant },
    });
  }
  return lignes.length;
}

/**
 * Plan 39-3 — `email_outbox` : NEUTRALISATION par l'adresse. Adresse, objet, charge, message libre
 * et pièces jointes sont vidés, la ligne est datée (`effaceLe`) et inscrite au journal des
 * effacements (cible `email_outbox`) dans la même transaction. `jobId` est gardé : la clé
 * d'idempotence des campagnes voit toujours l'envoi comme déjà garé. Ce qui n'était pas parti
 * (`a_valider`, `approuve`) passe `refuse` et ne partira jamais. Les clés R2 des pièces jointes ne
 * sont PAS supprimées (décision du 03/12). `effaceLe: null` : second passage sans effet.
 */
function donneesOutboxNeutralisees(pseudonyme: string, maintenant: Date) {
  return {
    recipient: pseudonyme,
    sujet: "[effacé]",
    payload: {},
    messagePersonnalise: null,
    attachments: PrismaRuntime.DbNull,
    refuseMotif: "Effacement RGPD (art. 17)",
    effaceLe: maintenant,
  };
}

async function neutraliserCorbeilleEnvoi(email: string, pseudonyme: string): Promise<number> {
  return prisma.$transaction(async (tx) => {
    const lues = await tx.emailOutbox.findMany({
      where: { recipient: email, effaceLe: null },
      select: { id: true },
    });
    const ids = lues.map((l) => l.id);
    if (ids.length === 0) return 0;
    await journaliserEffacements(tx, "email_outbox", ids, "art17");
    const maintenant = new Date();
    const r = await tx.emailOutbox.updateMany({
      where: { id: { in: ids }, effaceLe: null },
      data: donneesOutboxNeutralisees(pseudonyme, maintenant),
    });
    // Ce qui n'est pas parti ne partira jamais.
    await tx.emailOutbox.updateMany({
      where: { id: { in: ids }, statut: { in: ["a_valider", "approuve"] } },
      data: { statut: "refuse", refuseAt: maintenant },
    });
    return r.count;
  });
}

export async function eraseEmailTracesForEmail(email: string): Promise<EraseEmailTracesResult> {
  // Même forme que `eraseSubmissionsForEmail` : `erased:<empreinte>@erased.local`.
  // Une SEULE écriture de ce format dans le module — un format recopié diverge.
  const pseudonyme = `erased:${hashEmail(email)}@erased.local`;

  // 2026-09-27 — LA COPIE DES E-MAILS ENVOYÉS, D'ABORD, et hors du
  // `Promise.all` : elle se retrouve par l'adresse de sa ligne de journal, que
  // la pseudonymisation ci-dessous va réécrire. Lancées ensemble, la
  // suppression pourrait ne plus rien trouver.
  //
  // Supprimée, pas pseudonymisée : la PREUVE d'envoi est la ligne du journal
  // (qui reste) ; la copie porte le CONTENU — nom, formation, dates, montants —
  // et rien ne justifie de le garder pour une personne qui a demandé l'oubli.
  // Exception (chantier QNC, L11, décision de Will) : la copie d'un e-mail DE
  // FORMATION est gardée 5 ans, adresse masquée — `copiesDeFormationAGarder`.
  //
  // Deux requêtes plutôt qu'un filtre de relation : les identifiants d'abord,
  // la suppression ensuite — une personne n'a que quelques envois.
  const sesEnvois = await prisma.emailLog.findMany({
    where: { recipient: email },
    select: { id: true, template: true, entityType: true, entityId: true },
  });
  // Chantier QNC, L11 — les copies de FORMATION sont gardées, adresse masquée.
  // La décision est prise ici, AVANT la pseudonymisation, pour la même raison
  // que la suppression : elle part de l'adresse.
  const aGarder = await copiesDeFormationAGarder(sesEnvois);
  const aSupprimer = sesEnvois.filter((l) => !aGarder.has(l.id)).map((l) => l.id);
  const copies =
    aSupprimer.length > 0
      ? await prisma.emailLogContent.deleteMany({
          where: { emailLogId: { in: aSupprimer } },
        })
      : { count: 0 };
  // ⚠️ Le SEUL réécrit d'une copie gardée : l'adresse, et rien d'autre. Le
  // reste du contenu est la preuve, il ne se touche pas (création seule,
  // `copie-envoi.ts`).
  let copiesConserveesFormation = 0;
  if (aGarder.size > 0) {
    const gardees = await prisma.emailLogContent.findMany({
      where: { emailLogId: { in: [...aGarder] } },
      select: { emailLogId: true, subject: true, html: true, text: true },
    });
    for (const c of gardees) {
      const masquee = {
        subject: masquerAdresseDansTexte(c.subject, email),
        html: masquerAdresseDansTexte(c.html, email),
        text: masquerAdresseDansTexte(c.text, email),
      };
      if (masquee.subject !== c.subject || masquee.html !== c.html || masquee.text !== c.text) {
        await prisma.emailLogContent.updateMany({
          where: { emailLogId: c.emailLogId },
          data: masquee,
        });
      }
      copiesConserveesFormation += 1;
    }
  }

  // Plan 39-3 — la corbeille d'envoi est NEUTRALISÉE (jamais supprimée), AVANT le `Promise.all`.
  const outbox = await neutraliserCorbeilleEnvoi(email, pseudonyme);
  const [logs] = await Promise.all([
    prisma.emailLog.updateMany({
      where: { recipient: email },
      data: { recipient: pseudonyme, bounceReason: null },
    }),
    // 2026-12 : les e-mails écrits à la main dans Zoho (neutralisés, jamais supprimés).
    neutraliserEnvoisZohoPour(email),
    // 2026-12-28 : ses messages « non rangés » (mis à l'écart, jamais supprimés).
    ecarterEmailsNonRangesPour(email),
  ]);

  return {
    logsPseudonymises: logs.count,
    outboxNeutralises: outbox,
    copiesSupprimees: copies.count,
    copiesConserveesFormation,
  };
}

export interface MasquageAlertesResult {
  /** Alertes de la cloche dont l'adresse a été masquée (mise à jour, aucune suppression). */
  readonly alertesMasquees: number;
}

/**
 * Geste humain, APRÈS un effacement accepté : masque l'adresse dans les alertes de la cloche
 * (`rgpd_effacement_a_traiter`, `email_retenu_*`). Depuis la décision du 11/11/2026, une demande
 * d'effacement MET LA PERSONNE À L'ÉCART au lieu de supprimer (`src/server/rgpd/ecarter-au-lieu-d-effacer.ts`)
 * et lève une alerte `critique` SANS adresse (ni motif libre) : la personne se retrouve par la
 * référence de la trace et l'empreinte de l'alerte, et la réponse est due AVANT l'échéance d'un
 * mois (art. 12.3 RGPD). Ce passage ne sert donc plus qu'aux alertes plus anciennes, qui portent
 * encore l'adresse en clair ; sans lui elles la gardent sans limite de durée. MISE À JOUR
 * seulement : l'alerte reste, son adresse devient `[adresse masquée]`.
 *
 * À LANCER À LA MAIN avec les autres effaceurs, une fois l'effacement passé : la procédure est
 * écrite dans `docs/dpo-templates/03-effacement-art-17.md` (aucun automate ne l'appelle, voulu).
 */
export async function masquerAdresseDansAlertes(email: string): Promise<MasquageAlertesResult> {
  const adresse = email.trim();
  if (adresse === "") return { alertesMasquees: 0 };
  const lignes = await prisma.alerteSysteme.findMany({
    where: {
      OR: [{ code: "rgpd_effacement_a_traiter" }, { code: { startsWith: "email_retenu_" } }],
      message: { contains: adresse, mode: "insensitive" },
    },
    select: { id: true, message: true, titre: true },
  });
  let alertesMasquees = 0;
  for (const l of lignes) {
    await prisma.alerteSysteme.update({
      where: { id: l.id },
      data: {
        message: masquerAdresseDansTexte(l.message, adresse),
        titre: masquerAdresseDansTexte(l.titre, adresse),
      },
      select: { id: true },
    });
    alertesMasquees += 1;
  }
  return { alertesMasquees };
}

export interface EraseCrmOutboxResult {
  /** Lignes de `crm_sync_outbox` supprimées (tous statuts). */
  readonly supprimees: number;
}

/**
 * Lot L6 (relecture du 2026-09-25) — `crm_sync_outbox` GARDAIT L'ADRESSE EN CLAIR.
 *
 * La charge (`payload`) est le corps exact envoyé au CRM, « PII déchiffrées au
 * moment de la construction » : adresse, nom, téléphone. L'effacement ne la
 * touchait pas. On SUPPRIME les lignes de la personne, quel que soit leur
 * statut :
 *   · `sent` — le CRM les a reçues ; leur effacement côté CRM passe par
 *     `propagateGdprToCrm` (appel direct, pas cette table) ;
 *   · `pending` / `failed` — les garder ferait REPARTIR ses données vers le CRM
 *     après l'effacement, au prochain balayage : c'est le pire des cas ;
 *   · `gave_up` — ne repartira plus, mais la charge porte toujours l'adresse.
 *
 * 🔑 Comment on les retrouve : la table n'a PAS de colonne d'empreinte. Chaque
 * événement porte en revanche `person.person_key` (= `hashEmailForLookup`,
 * normalisé : insensible à la casse), posé par tous les producteurs
 * (`crm-sync/index.ts`). On cherche donc DANS LA CHARGE, par ce chemin JSON —
 * et, en second filet, par `person.email` tel que saisi (comparaison JSON,
 * sensible à la casse), pour une ligne dont la clé aurait manqué.
 *
 * ⚠️ Recherche non indexée (filtre `jsonb` sur toute la table). Acceptable :
 * l'effacement est un geste rare, et la purge garde la table courte (lignes
 * `sent` à 30 jours, `newsletter/retention.ts`).
 */
export async function eraseCrmOutboxForEmail(email: string): Promise<EraseCrmOutboxResult> {
  const empreinte = hashEmailForLookup(email);
  // L'adresse telle que saisie ET sa forme normalisée : le filtre JSON est
  // sensible à la casse, contrairement aux colonnes `citext`.
  const formes = [...new Set([email, email.trim().toLowerCase()])];
  // 🔴 AVANT de vider la file : ferme la porte du CRM pour cette adresse (l'opposition, elle, est
  // gardée — jamais de suppression). Sans cette marque, un réessai renverrait l'adresse au CRM.
  // Son échec ne bloque jamais l'effacement.
  if (empreinte) {
    try {
      await prisma.emailOpposition.updateMany({
        where: { emailHash: empreinte },
        data: { crmInterditLe: new Date() },
      });
    } catch (e) {
      capturerException(
        { name: e instanceof Error ? e.name : "erreur" },
        { tags: { rgpd: "art17", etape: "interdire-crm-opposition" } },
      );
    }
  }
  const r = await prisma.crmSyncOutbox.deleteMany({
    where: {
      OR: [
        ...(empreinte ? [{ payload: { path: ["person", "person_key"], equals: empreinte } }] : []),
        ...formes.map((f) => ({ payload: { path: ["person", "email"], equals: f } })),
        // Dossier client (`dossier_client_synchro`) : pas de `person`, les
        // interlocuteurs sont dans `payload.payload.dossier.contacts[]`.
        ...(empreinte
          ? [
              {
                payload: {
                  path: ["payload", "dossier", "contacts"],
                  array_contains: [{ person_key: empreinte }],
                },
              },
            ]
          : []),
        ...formes.map((f) => ({
          payload: { path: ["payload", "dossier", "contacts"], array_contains: [{ email: f }] },
        })),
      ],
    },
  });
  return { supprimees: r.count };
}

export interface EraseChatResult {
  /** Conversations chatbot supprimées (messages cascade). */
  readonly conversationsDeleted: number;
  /** Escalades dont l'email a été anonymisé. */
  readonly escalationsAnonymized: number;
}

/**
 * Efface les données chatbot (`chat_*`) liées à une personne (RGPD art. 17).
 *
 * Doctrine chatbot (≠ Submission) : pas de legal-hold business sur le contenu
 * conversationnel → **hard-delete** des conversations rattachées aux leads
 * (Submissions) de cette personne ; `chat_messages` (contenu = PII) part en
 * cascade via la FK `ON DELETE CASCADE`. Le lead lui-même reste dans Submission
 * (anonymisé par `eraseSubmissionsForEmail`) pour l'audit comptable.
 *
 * Les `chat_escalations` portant l'email en clair sont anonymisées (email hashé,
 * contexte libre vidé) — l'escalade reste pour l'analyse des trous de KB.
 *
 * ⚠️ À appeler AVANT `eraseSubmissionsForEmail` (qui hashe le `contactEmail`),
 * sinon le rattachement conversation↔lead par email serait déjà rompu.
 */
export async function eraseChatDataForEmail(email: string): Promise<EraseChatResult> {
  const hashedEmail = `erased:${hashEmail(email)}@erased.local`;

  // Ancres pour rattacher une conversation à la personne :
  //  - leads (Submission) de cet email → conversations via submissionId (backlink) ;
  //  - escalades de cet email → conversation référencée (conversation_id).
  // Empreinte : `contactEmail` est chiffré avec un IV aléatoire, l'égalité SQL
  // ne peut jamais correspondre (cf. `lib/security/email-hash.ts`).
  const lookupHash = hashEmailForLookup(email);
  const subs = await prisma.submission.findMany({
    where: {
      OR: [...(lookupHash ? [{ contactEmailHash: lookupHash }] : []), { contactEmail: email }],
    },
    select: { id: true },
  });
  const subIds = subs.map((s) => s.id);

  const escs = await prisma.chatEscalation.findMany({
    where: { contactEmail: email, conversationId: { not: null } },
    select: { conversationId: true },
  });
  const escConvIds = escs.map((e) => e.conversationId).filter((id): id is string => id !== null);

  const orClauses: Array<Record<string, unknown>> = [];
  if (subIds.length > 0) orClauses.push({ submissionId: { in: subIds } });
  if (escConvIds.length > 0) orClauses.push({ id: { in: escConvIds } });

  let conversationsDeleted = 0;
  if (orClauses.length > 0) {
    const del = await prisma.chatConversation.deleteMany({ where: { OR: orClauses } });
    conversationsDeleted = del.count;
  }

  const esc = await prisma.chatEscalation.updateMany({
    where: { contactEmail: email },
    data: { contactEmail: hashedEmail, contexte: null },
  });

  return { conversationsDeleted, escalationsAnonymized: esc.count };
}

// ─────────────────────────────────────────────────────────────────────────────
// LES TROIS DERNIÈRES TABLES DE L'INVENTAIRE (2026-08-25)
//
// Le cliquet `rgpd-aucune-table-n-echappe-en-silence.spec.ts` en portait trois
// « à instruire », chacune bloquée sur une décision. Elles sont tranchées ici,
// et la raison de chaque arbitrage est écrite au-dessus de son effaceur.
//
// 🔑 LA CLÉ QUI A DÉBLOQUÉ LES TROIS : cette route est **déclenchée par une
// DEMANDE** (adresse + jeton HMAC + confirmation littérale), pas par une purge
// automatique. Or les blocages écrits dans le cliquet supposaient tous une
// purge : « aucune date de fin de relation, donc les 5 ans sont incalculables »
// ne s'oppose qu'à un traitement périodique. **Une personne qui exerce son
// droit n'a besoin d'aucune échéance** — la seule question est de savoir si une
// obligation légale justifie de garder, au sens de l'art. 17(3).
//
// Et la purge automatique, elle, a été écartée par le propriétaire en
// connaissance de cause (« garder 5 ans sans purger ») : le blocage portait
// donc sur une voie qui ne sera pas prise.
// ─────────────────────────────────────────────────────────────────────────────

export interface EraseClientsResult {
  /** Fiches dont les coordonnées de contact ont été pseudonymisées. */
  readonly anonymises: number;
  /** Fiches gardées intactes parce qu'une pièce comptable les retient. */
  readonly retenusObligationComptable: number;
}

/**
 * `Client` — les coordonnées du CONTACT, pas la fiche de l'entreprise.
 *
 * ## Ce qui est effacé, et ce qui ne l'est pas
 *
 * Une fiche `Client` mélange deux natures de données. La **personne morale**
 * (raison sociale, SIRET, adresse de l'établissement, code NAF) n'est pas une
 * donnée à caractère personnel : l'art. 17 ne porte pas dessus. Le **contact**
 * — nom, adresse électronique, téléphone, fonction — en est une, et c'est lui
 * qu'on efface.
 *
 * ⚠️ **Sauf pour un `particulier`.** Quand `type === "particulier"`, la
 * « raison sociale » EST le nom de la personne : elle est alors pseudonymisée
 * comme le reste. C'est le piège du champ dont le sens dépend d'une colonne
 * voisine — ce dépôt l'a déjà payé sur la facture qui appelait « OPCO » un
 * client qui n'en était pas un.
 *
 * ## La rétention opposable, et sa borne
 *
 * Une fiche rattachée à une **facture** est retenue : l'art. L.123-22 du code
 * de commerce impose dix ans aux pièces justificatives comptables, et
 * l'art. 17(3)(b) du RGPD réserve explicitement ce cas. **On le DÉCLARE au lieu
 * de le taire** : le compte rendu distingue les fiches effacées de celles
 * retenues, parce qu'une réponse qui annonce un effacement total alors qu'une
 * ligne survit est précisément le défaut que cette famille de correctifs
 * corrige depuis quatre occurrences.
 *
 * 🔑 Le critère est la **pièce comptable émise**, pas le statut commercial. Un
 * `prospect` sans facture ne retient rien ; un `perdu` qui a été facturé une
 * fois, si. Raisonner sur `statut` aurait laissé filer le second.
 */
export async function eraseClientsForEmail(email: string): Promise<EraseClientsResult> {
  const hashedEmail = `erased:${hashEmail(email)}@erased.local`;

  const fiches = await prisma.client.findMany({
    where: { contactEmail: email },
    select: { id: true, type: true, _count: { select: { facturesFormation: true } } },
  });
  if (fiches.length === 0) return { anonymises: 0, retenusObligationComptable: 0 };

  const retenus = fiches.filter((c) => c._count.facturesFormation > 0);
  const effacables = fiches.filter((c) => c._count.facturesFormation === 0);

  // Effacement DEMANDÉ : la personne est tracée même si toutes ses fiches sont retenues.
  const empreinte = hashEmailForLookup(email);
  const trace =
    empreinte === null
      ? []
      : await preparerTrace(
          { adresses: [email] },
          { regle: "toujours", origine: "client_adresse", cibleId: empreinte },
        );
  if (effacables.length === 0) await ecrireTrace(prisma, trace);

  let anonymises = 0;
  for (const fiche of effacables) {
    // INT-T03 (émission unique) : l'effacement écrit `raisonSociale`, une colonne que surveille
    // le cliquet des écrivains, donc il passe par `emettreFaitClient`, dans la même transaction.
    // Aucun champ effacé n'est transmis : la charge d'un particulier porte déjà une raison
    // sociale nulle, et les contacts n'y sont pas. L'émission le CONSTATE (charges égales) et
    // n'écrit aucun fait.
    await prisma.$transaction(async (tx) => {
      await ecrireTrace(tx, trace);
      const avant = await chargeClientAvant(tx, fiche.id);
      await tx.client.update({
        where: { id: fiche.id },
        data: {
          contactEmail: hashedEmail,
          contactNom: null,
          // Identité de salutation (B4) : elle suit le contact dans l'effacement.
          contactCivilite: null,
          contactPrenom: null,
          contactNomFamille: null,
          contactTelephone: null,
          contactFonction: null,
          // Champs de saisie libre : ils portent régulièrement le nom et le
          // contexte de la personne. On ne peut pas les trier, donc on les vide.
          notes: null,
          contexteIa: null,
          // Le nom de la personne physique se cache dans la « raison sociale ».
          ...(fiche.type === "particulier" ? { raisonSociale: "Personne effacée" } : {}),
        },
      });
      await emettreFaitClient(tx, fiche.id, { avant });
    });
    anonymises += 1;
  }
  // Origine des ventes d'apporteurs (lot 5-C1) : preuve et motif, texte libre, peuvent nommer le contact. Vidés
  // aussi sur une fiche retenue : ce ne sont pas des pièces comptables.
  await viderOriginesVentesClients(fiches.map((c) => c.id));

  return { anonymises, retenusObligationComptable: retenus.length };
}

export interface EraseDocumentRecipientsResult {
  /** Destinataires pseudonymisés et désactivés. */
  readonly anonymises: number;
  /** Accusés de téléchargement PRÉSERVÉS (preuve de diffusion Qualiopi). */
  readonly telechargementsPreserves: number;
}

/**
 * `DocumentRecipient` — pseudonymiser SANS supprimer, et c'est tout l'arbitrage.
 *
 * ## L'effet de bord qui bloquait
 *
 * Un `deleteMany` emporterait en cascade `RessourceTelechargement`, l'accusé de
 * lecture des supports. Or cette trace peut valoir **preuve de diffusion** dans
 * un dossier Qualiopi : elle établit qu'un document a été mis à disposition et
 * consulté. La détruire pour honorer un droit à l'effacement reviendrait à
 * détruire la preuve d'un autre engagement.
 *
 * ## La sortie : l'anonymisation n'est pas un demi-effacement
 *
 * Le RGPD ne réclame pas la destruction de la LIGNE, il réclame que la personne
 * ne soit plus identifiable. En écrasant l'adresse et le nom, l'accusé de
 * téléchargement survit **rattaché à personne** : il prouve encore qu'une
 * diffusion a eu lieu, sans plus désigner quiconque.
 *
 * On coupe aussi l'accès : `actif: false`, et les liens magiques encore vivants
 * sont supprimés. Un lien passwordless survivant à l'effacement rouvrirait
 * l'espace ressources au nom d'une personne effacée — même raisonnement que la
 * révocation des jetons de signature plus haut dans ce fichier.
 */
export async function eraseDocumentRecipientsForEmail(
  email: string,
): Promise<EraseDocumentRecipientsResult> {
  await tracerAvantEffacement([email], "annuaire_adresse");
  const hashedEmail = `erased:${hashEmail(email)}@erased.local`;

  const destinataires = await prisma.documentRecipient.findMany({
    where: { email },
    select: { id: true, _count: { select: { telechargements: true } } },
  });
  if (destinataires.length === 0) return { anonymises: 0, telechargementsPreserves: 0 };

  const ids = destinataires.map((d) => d.id);
  const telechargementsPreserves = destinataires.reduce((n, d) => n + d._count.telechargements, 0);

  // Les liens d'accès d'abord : révoquer avant de pseudonymiser.
  await prisma.ressourcesMagicLink.deleteMany({ where: { recipientId: { in: ids } } });

  const maj = await prisma.documentRecipient.updateMany({
    where: { id: { in: ids } },
    data: { email: hashedEmail, nom: null, actif: false },
  });

  return { anonymises: maj.count, telechargementsPreserves };
}

export interface EraseCoachingSignaturesResult {
  readonly anonymises: number;
}

/**
 * `CoachingSeanceSignature` — la table dont la vraie question était « pourquoi
 * existe-t-elle encore ».
 *
 * ## Pourquoi l'argument du tuple scellé ne s'applique PAS ici
 *
 * Les signatures de documents et d'émargement sont exclues de l'effacement
 * parce que l'adresse est scellée dans un tuple haché : l'écraser ferait rendre
 * `empreinte_invalide` à la vérification de chaîne, c'est-à-dire, dans un
 * dossier présenté à un contrôle, le verdict « ces pièces ont été modifiées
 * après coup » sur des pièces intactes.
 *
 * Cette table porte bien un `prevHash`/`selfHash` — **mais plus aucun code ne
 * les recalcule.** Mesuré le 2026-08-25 : plus une ligne de `src/` ne lit ni
 * n'écrit `coachingSeanceSignature`, le module AFEST 1-to-1 ayant été retiré le
 * 2026-08-10 ; et la table compte **zéro ligne en production**. Une chaîne que
 * personne ne vérifie ne prouve rien : elle ne peut donc pas être opposée à une
 * demande d'effacement.
 *
 * 🔑 **Une table morte qui porte de la donnée personnelle en clair est le pire
 * des deux mondes** — aucune valeur d'usage, tout le risque. L'effacement est
 * ici un no-op en pratique, et il existe pour que la liste soit VRAIE : c'est
 * l'exhaustivité qui est le sujet de cette famille de correctifs, pas le volume.
 *
 * ⚠️ La question « faut-il retirer la table du schéma » reste ouverte et n'est
 * pas tranchée ici : supprimer un modèle est irréversible et se décide à froid.
 */
export async function eraseCoachingSignaturesForEmail(
  email: string,
): Promise<EraseCoachingSignaturesResult> {
  const hashedEmail = `erased:${hashEmail(email)}@erased.local`;

  // Ici l'adresse était écrite telle que saisie sur la fiche. `contains` ne fait que présélectionner
  // (ILIKE : `_` et `%` y sont des jokers) ; l'égalité se décide dans le code, l'écriture par id.
  const cible = email.trim().toLowerCase();
  if (cible === "") return { anonymises: 0 };
  const candidats = await prisma.coachingSeanceSignature.findMany({
    where: { signataireEmail: { contains: cible, mode: "insensitive" } },
    select: { id: true, signataireEmail: true },
  });
  const ids = candidats
    .filter((c) => c.signataireEmail?.trim().toLowerCase() === cible)
    .map((c) => c.id);

  const maj = await prisma.coachingSeanceSignature.updateMany({
    where: { id: { in: ids } },
    data: { signataireEmail: hashedEmail, signataireNom: "Personne effacée" },
  });

  return { anonymises: maj.count };
}

export interface EraseCalendlyResult {
  readonly anonymized: number;
}

/**
 * Anonymise les réservations d'appel d'une personne (art. 17).
 *
 * ## Le défaut que cette fonction ferme
 *
 * Mesuré le 2026-08-27. `calendly_events` porte `inviteeName`, `inviteeEmail`
 * (en clair, indexé), `inviteePhone`, `location`, `notes` et `rawPayload` — qui
 * contient les réponses libres du formulaire Calendly. La table n'apparaissait
 * dans AUCUN des trois mécanismes : ni effacement, ni export, ni purge. Une
 * personne qui exerçait son droit à l'effacement recevait une confirmation, et
 * ses données de rendez-vous survivaient intactes.
 *
 * Contrairement aux candidatures ou aux demandes de podcast — dont l'adresse est
 * chiffrée avec un IV aléatoire et exige un module dédié — `inviteeEmail` est en
 * clair. L'omission n'avait aucune excuse technique.
 *
 * ## 🔴 POURQUOI ON ANONYMISE ET POURQUOI ON NE SUPPRIME PAS
 *
 * Un `DELETE` serait **recréé au passage suivant**. `discoverNewCalendlyEvents`
 * balaie une fenêtre de [-2 h, +60 j] et dédoublonne sur `eventUri` : effacer la
 * ligne, c'est la voir revenir dans la minute, avec les données en clair
 * reprises chez Calendly. C'est pour cela que `eventUri` est le seul champ
 * conservé tel quel — il est notre clé de dédoublonnage, et il n'identifie
 * personne.
 *
 * ## 🔴 ET POURQUOI `rawPayload` DOIT ÊTRE ÉCRASÉ DANS LA MÊME INSTRUCTION
 *
 * C'est le piège de ce lot, et il est invisible à la lecture des colonnes.
 * `enrichCalendlyEvent` ne réécrit PAS les champs déjà remplis — `setIfEmpty`
 * n'écrit que sur `null`, donc les colonnes anonymisées seraient respectées.
 * Mais il **remplace `rawPayload` en entier** à chaque passage, et le nom,
 * l'adresse et le téléphone reviennent de Calendly, en clair. Le cron `refresh`
 * repasse toutes les 10 minutes sur toute ligne encore `scheduled`. Et le
 * commentaire de `enrich.ts` dit explicitement que `rawPayload` est absent du
 * journal des champs modifiés : **le retour de la donnée ne produit ni trace,
 * ni alerte.**
 *
 * Une anonymisation qui ne traite que les colonnes serait donc défaite en dix
 * minutes, en silence. Deux verrous, tous deux nécessaires :
 *
 *   1. cette instruction écrase `rawPayload` par un marqueur `_erasedAt` ;
 *   2. `refreshUpcomingCalendlyEvents` EXCLUT les lignes qui le portent
 *      (`refresh.ts`) — sans quoi le marqueur serait écrasé au passage suivant.
 *
 * Les deux vivent dans le même lot, et le test `l-effacement-resiste-au-cron`
 * rougit si l'un des deux disparaît.
 *
 * ⚠️ `_ipHash` est abandonné avec le reste, à dessein : c'est une empreinte de
 * l'adresse IP de la personne, donc une donnée dérivée d'elle. Il servait au
 * dédoublonnage anti-abus de `client-event` sur une fenêtre de 60 SECONDES —
 * fenêtre depuis longtemps close pour toute ligne assez ancienne pour faire
 * l'objet d'une demande d'effacement.
 */
export async function eraseCalendlyEventsForEmail(email: string): Promise<EraseCalendlyResult> {
  await tracerAvantEffacement([email], "rendez_vous_adresse");
  const hashedEmail = `erased:${hashEmail(email)}@erased.local`;

  /**
   * 🔴 ON NE CHERCHE **PAS** L'ADRESSE DANS LA CHARGE BRUTE. Révoqué le
   * 2026-08-31, le jour même où ce chemin avait été élargi.
   *
   * L'élargissement (`WHERE position(lower($email) in lower(raw_payload::text))`)
   * visait une réservation captée mais jamais enrichie, dont la colonne serait
   * nulle pendant que le JSON porterait l'adresse. **Ce cas n'existe pas, et il
   * ne peut pas exister** — mesuré sur les 18 lignes de production :
   *   · colonne nulle ET adresse dans le payload → **0 ligne** ;
   *   · les 5 captures navigateur ne contiennent aucune arobase (le
   *     `postMessage` de Calendly ne transporte que deux URI, jamais de PII) ;
   *   · une ligne enrichie par l'API a toujours sa colonne remplie.
   *
   * ⚠️ Ce que l'élargissement ouvrait, en revanche, était réel : `rawPayload`
   * contient `event_guests`, les personnes que le prospect ajoute lui-même au
   * rendez-vous. Un invité s'authentifie légitimement (le jeton part à SA
   * propre adresse) et obtenait alors l'anonymisation de TOUTE la ligne — donc
   * la destruction de la réservation d'autrui. Symétriquement à l'export, qui
   * lui livrait la fiche du prospect, liens d'annulation compris.
   *
   * 🔑 Le filtre par colonne est donc le bon, et il l'était depuis le début :
   * `inviteeEmail` désigne le TITULAIRE de la réservation, jamais ses invités.
   * Verrou : `src/lib/__tests__/un-invite-ne-voit-pas-la-fiche-du-prospect.spec.ts`.
   */

  // La note du suivi après l'appel (2026-09-27) est une appréciation écrite
  // SUR la personne : elle part avec le reste. AVANT l'anonymisation
  // ci-dessous, qui remplace l'adresse par laquelle on retrouve la ligne. Le
  // constat (a eu lieu / absent) reste, comme le statut du rendez-vous.
  await prisma.rendezVousSuivi.updateMany({
    where: { calendlyEvent: { inviteeEmail: email } },
    // 2026-09-28 — la note /20 d'un échange apporteur part avec sa phrase.
    data: { note: null, noteSur20: null },
  });
  // 2026-09-29 (chantier visio, PR 4) — l'ÉQUIVALENT pour `rencontre_suivis`,
  // le suivi de la rencontre du dossier client (autorité, écrit par la même
  // fonction `enregistrerSuivi()`) : il n'y a RIEN à y vider. Cette table n'a
  // pas de note libre, à dessein — une appréciation sur la personne y devient
  // un FAIT `saisie_manuelle`, effacé par `effacerCibleParAdresses` avec les
  // autres faits dont elle est sujet. Elle ne porte que l'issue, la suite et
  // leur date (annotation `rgpd: technique`), et part avec sa rencontre.

  // Questionnaire de pré-audit (2026-10-24) : les réponses sont des paroles de la personne
  // (chiffrées, `rgpd: dossier-client`) ; elles partent avec elle, AVANT l'anonymisation
  // ci-dessous qui remplace l'adresse par laquelle on les retrouve. Le questionnaire lui-même
  // (le HTML de Will) ne porte aucune donnée personnelle : on le garde.
  // Seules les réponses du DIRIGEANT partent avec lui (celles d'un salarié sont les siennes :
  // `eraseQuestionnairePreauditMembre`). Retrouvé par la réservation OU l'adresse d'envoi du lien.
  const empreintePreaudit = hashEmailForLookup(email);
  // Son brouillon en cours (2026-10-24, `rgpd: dossier-client`) part avec ses réponses, dans la
  // MÊME transaction : jamais l'un sans l'autre.
  // Le journal de ses courriers de suivi (relances, confirmations : 2026-10-26) est ANONYMISÉ,
  // jamais supprimé : l'empreinte part, ce qui restait à envoyer est annulé.
  await prisma.$transaction([
    ...(empreintePreaudit === null
      ? []
      : [
          prisma.questionnaireAvantAuditCourrier.updateMany({
            where: { destinataireHash: empreintePreaudit, statut: "prevu" },
            data: { statut: "annule", motif: "effacement RGPD" },
          }),
          prisma.questionnaireAvantAuditCourrier.updateMany({
            where: { destinataireHash: empreintePreaudit },
            data: { destinataireHash: null, motif: "effacement RGPD" },
          }),
        ]),
    // Ses relances encore prévues (elles ne portent pas d'empreinte : elles visent l'adresse du
    // questionnaire) sont ANNULÉES, jamais supprimées : plus rien ne part après l'effacement.
    prisma.questionnaireAvantAuditCourrier.updateMany({
      where: {
        nature: { in: ["relance_1", "relance_2", "relance_3"] },
        statut: "prevu",
        questionnaire: { is: questionnairesDuDirigeant(email, empreintePreaudit) },
      },
      data: { statut: "annule", motif: "effacement RGPD" },
    }),
    prisma.questionnaireAvantAuditEnvoi.deleteMany({
      where: envoisDuDirigeant(email, empreintePreaudit),
    }),
    prisma.questionnaireAvantAuditBrouillon.deleteMany({
      where: envoisDuDirigeant(email, empreintePreaudit),
    }),
  ]);
  await prisma.questionnaireAvantAudit.updateMany({
    where: questionnairesDuDirigeant(email, empreintePreaudit),
    data: { luLe: null, luParId: null, destinataire: null, destinataireHash: null },
  });

  // C7a — la page et le canal d'arrivée de SES rendez-vous (`rendez_vous_arrivees`, `rgpd: dossier-client`) :
  // vidés AVANT l'anonymisation ci-dessous, qui ne touche pas `event_uri` mais ne doit pas laisser
  // une provenance que l'on pourrait recoller. Retrouvés par les rendez-vous DU TITULAIRE (jamais d'un invité).
  const evenementsArrivee = await prisma.calendlyEvent.findMany({
    where: { inviteeEmail: email },
    select: { eventUri: true },
  });
  const urisArrivee = evenementsArrivee.map((e) => e.eventUri).filter((u): u is string => !!u);
  if (urisArrivee.length > 0) {
    // NEUTRALISÉE, pas supprimée (cliquet « les suppressions ne font que baisser ») : la ligne reste,
    // la page et le canal sont vidés ; l'URI seule ne dit rien de la personne.
    await prisma.rendezVousArrivee.updateMany({
      where: { eventUri: { in: urisArrivee } },
      data: { pageArrivee: null, canalArrivee: null },
    });
  }

  // Ce que la personne a écrit dans le formulaire de rendez-vous (`rendez_vous_demandes`, `rgpd: dossier-client`) :
  // l'entreprise et « un mot » (chiffrés) sont vidés AVANT l'anonymisation ci-dessous. NEUTRALISÉE, pas supprimée
  // (cliquet « les suppressions ne font que baisser ») : la ligne reste, la porte (liste fermée) ne dit rien de la personne.
  if (urisArrivee.length > 0) {
    await prisma.rendezVousDemande.updateMany({
      where: { eventUri: { in: urisArrivee } },
      data: { entrepriseChiffree: null, unMotChiffre: null },
    });
  }

  // UNE SEULE instruction, donc atomique : la ligne perd ses coordonnées ET
  // sort de la fenêtre du cron au même instant. En deux temps, un passage de
  // `refresh` glissé entre les deux réécrirait la charge brute.
  const result = await prisma.calendlyEvent.updateMany({
    where: { inviteeEmail: email },
    data: {
      inviteeName: ERASED_PLACEHOLDER,
      inviteeEmail: hashedEmail,
      inviteePhone: null,
      location: null,
      notes: null,
      // Provenance : elle décrit le parcours d'une personne identifiée.
      pageUrl: null,
      utmSource: null,
      utmCampaign: null,
      utmMedium: null,
      utmContent: null,
      referrer: null,
      // Les liens d'annulation et de report sont des URL-CAPACITÉS nominatives :
      // elles permettent d'agir sur le rendez-vous de la personne sans aucune
      // authentification. Elles partent avec le reste.
      cancelUrl: null,
      rescheduleUrl: null,
      // Le marqueur qui tient le cron à distance — voir le bloc ci-dessus.
      rawPayload: { _erasedAt: new Date().toISOString() } as never,
    },
  });

  return { anonymized: result.count };
}

// ═════════════════════════════════════════════════════════════════════════════
// DOSSIER CLIENT ET ENREGISTREMENT DES VISIOS (chantier visio, 2026-09-29)
//
// ADR 0056 ; plan §3.15. Ce module est le SEUL à poser le drapeau de session
// `axion.effacement_rgpd` (garde `tests/unit/ci/seul-rgpd-erase-pose-le-drapeau-d-effacement.spec.ts`).
// Sans lui, le trigger `faits_contenu_immuable` refuse de vider un énoncé ou
// une citation, et `enregistrement_consentements_ajout_seul` de toucher une
// preuve d'accord. Le drapeau est posé en `SET LOCAL` : il meurt avec la
// transaction et ne peut pas fuir sur la connexion suivante du pool (vérifié
// sur une vraie base par `scripts/ci/gate-d-visio.ts`).
//
// Tout appelant — conservation, pilote, « Réextraire », retrait d'accord —
// passe par les fonctions ci-dessous ; aucun ne pose le drapeau lui-même.
// ═════════════════════════════════════════════════════════════════════════════

export { PERSONNE_EFFACEE };

/** Ce dont `executerSousDrapeauEffacement` a besoin : un client qui ouvre une transaction. */
export type OuvreurDeTransaction = Pick<PrismaClient, "$transaction">;

/**
 * Exécute `fn` dans UNE transaction où le drapeau d'effacement est posé.
 *
 * `SET LOCAL` : la valeur disparaît au COMMIT comme au ROLLBACK. Une simple
 * `SET` survivrait sur la connexion rendue au pool, et la requête suivante —
 * n'importe laquelle, de n'importe quel écran — pourrait réécrire un fait.
 */
export async function executerSousDrapeauEffacement<R>(
  client: OuvreurDeTransaction,
  fn: (tx: Prisma.TransactionClient) => Promise<R>,
): Promise<R> {
  return client.$transaction(
    async (tx) => {
      await tx.$executeRawUnsafe("SET LOCAL axion.effacement_rgpd = 'on'");
      return fn(tx);
    },
    { timeout: 60_000 },
  );
}

/** Colonnes de CONTENU d'un fait vidées par un effacement (le journal reste). */
const FAIT_CONTENU_VIDE = {
  enonce: "",
  expressionTemporelle: null,
  texteCourt: null,
  citation: null,
  confirmationCitation: null,
  ambiguite: null,
} as const;

// Les données d'effacement ci-dessous sont écrites UNE fois et reprises par
// l'effacement (`effacerCibleParAdresses`) comme par le rejeu après
// restauration (`rejouerEffacements`) : si l'art. 17 vide un champ de plus, le
// rejeu le vide aussi. Verrouillé par
// `src/lib/__tests__/le-rejeu-reprend-les-regles-de-l-effacement.spec.ts`.

/** Participation d'une personne effacée : nom pseudonymisé, voix et adresse oubliées. */
const PARTICIPANT_PSEUDONYMISE = {
  nomAffiche: PERSONNE_EFFACEE,
  emailHash: null,
  etiquetteVoix: null,
} as const;

/** Fiche personne effacée : nom pseudonymisé ; fonction, téléphone et identité de salutation vidés. */
const CONTACT_PSEUDONYMISE = {
  nom: PERSONNE_EFFACEE,
  fonction: null,
  telephone: null,
  civilite: null,
  prenom: null,
  nomFamille: null,
} as const;

/** Compte rendu partagé avec d'autres voix : vidé, une réécriture sans elle est proposée. */
const COMPTE_RENDU_A_REGENERER = {
  statut: "a_regenerer",
  contenu: "",
  verification: null,
} as const;

/** Case pré-remplie qui portait ses propos : vidée. */
const PRE_REMPLISSAGE_VIDE = { valeurProposee: "", valeurRetenue: null } as const;

/** Question qu'on lui a adressée : vidée, jamais supprimée (un fait peut la citer). */
const QUESTION_VIDEE = { texte: "", reponse: null } as const;

/**
 * Rencontres où les participations `siens` étaient la SEULE voix côté client :
 * tous les participants `client` en font partie (et il y en a au moins un).
 * Le compte rendu de ces rencontres est supprimé, pas vidé.
 */
async function rencontresOuSeuleVoixClient(
  db: Pick<Prisma.TransactionClient, "rencontreParticipant">,
  rencontreIds: readonly string[],
  siens: ReadonlySet<string>,
): Promise<string[]> {
  const cotesClient = await db.rencontreParticipant.findMany({
    where: { rencontreId: { in: [...rencontreIds] }, role: "client" },
    select: { id: true, rencontreId: true },
  });
  return rencontreIds.filter((rid) => {
    const cote = cotesClient.filter((p) => p.rencontreId === rid);
    return cote.length > 0 && cote.every((p) => siens.has(p.id));
  });
}

/** Intitulé d'une tâche de fiche dont la personne a été effacée. */
const TACHE_NEUTRALISEE = "Tâche d'une personne effacée";

/**
 * Ce qui suit une personne effacée sans être journalisé ligne à ligne : les
 * questions qu'on lui a adressées (vidées), le corps pré-rempli de ses e-mails
 * de suivi (vidé avant que le lien ne parte), ses e-mails de suivi et ses rôles
 * dans les projets (supprimés), ses tâches de fiche (neutralisées). Rend le nombre de questions vidées.
 */
async function effacerCeQuiSuitLesPersonnes(
  tx: Prisma.TransactionClient,
  contactIds: readonly string[],
): Promise<number> {
  const ids = [...contactIds];
  const questionnaires = await tx.questionnaireCadrage.findMany({
    where: { contactDestinataireId: { in: ids } },
    select: { id: true },
  });
  const questions = await tx.questionnaireQuestion.updateMany({
    where: { questionnaireId: { in: questionnaires.map((q) => q.id) } },
    data: QUESTION_VIDEE,
  });
  const emailsSuivi = await tx.emailSuivi.findMany({
    where: { contactId: { in: ids } },
    select: { id: true },
  });
  await tx.preRemplissage.updateMany({
    where: { cible: "email_suivi", cibleId: { in: emailsSuivi.map((e) => e.id) } },
    data: PRE_REMPLISSAGE_VIDE,
  });
  // Ses tâches de fiche (2026-10-29, lot A1) : neutralisées, jamais supprimées — la tâche (date,
  // état, responsable interne) reste, sans la personne ni ce que l'intitulé pouvait dire d'elle.
  await tx.clientTache.updateMany({
    where: { contactId: { in: ids } },
    data: { contactId: null, intitule: TACHE_NEUTRALISEE },
  });
  await tx.emailSuivi.deleteMany({ where: { contactId: { in: ids } } });
  await tx.projetContact.deleteMany({ where: { contactId: { in: ids } } });
  // Espace client (ADR 0086) : la personne effacée perd son accès. Idempotent (rejeu).
  await retirerPersonnesEspaceClient(tx, ids, "effacement");
  return questions.count;
}

/** Nom pseudonymisé dans ses participations et dans sa fiche. Rend le nombre de fiches. */
async function pseudonymiserPersonnes(
  tx: Prisma.TransactionClient,
  participantIds: readonly string[],
  contactIds: readonly string[],
): Promise<number> {
  await tx.rencontreParticipant.updateMany({
    where: { id: { in: [...participantIds] } },
    data: PARTICIPANT_PSEUDONYMISE,
  });
  const personnes = await tx.clientContact.updateMany({
    where: { id: { in: [...contactIds] } },
    data: CONTACT_PSEUDONYMISE,
  });
  return personnes.count;
}

/** Ce que `neutraliserEmailsManuelsPour` a fait, pour le compte rendu du fondateur. */
export interface NeutralisationEmailsManuels {
  readonly emailsNeutralises: number;
  readonly piecesJointesNeutralisees: number;
  /**
   * Clés R2 des pièces jointes de ces e-mails. Aucun objet n'est supprimé ici : le fondateur
   * décide, avec cette liste, de ce qui part du stockage.
   */
  readonly clesStockage: readonly string[];
  /**
   * Dossiers à lister dans le stockage ; rien n'y est supprimé ici. Trois par e-mail (définitif,
   * temporaire, refusées), triés et sans doublon : ils retrouvent aussi les copies qu'aucune ligne
   * n'indexe (copie définitive orpheline après un échec d'envoi).
   */
  readonly prefixesStockage: readonly string[];
  /**
   * E-mails écrits depuis la fiche de la personne mais envoyés à UNE AUTRE adresse (assistante,
   * collègue). Listés, jamais touchés sauf option `aussiRattachesAutreAdresse` (le fondateur décide).
   */
  readonly rattachesAutreAdresse: readonly string[];
}

export const OBJET_EMAIL_MANUEL_EFFACE = "[contenu effacé]";
export const NOM_PIECE_JOINTE_EFFACE = "[nom effacé]";
/** Motif posé sur un e-mail écrit à la main dont l'envoi est arrêté par une neutralisation. */
export const MOTIF_EMAIL_MANUEL_NEUTRALISE = "envoi arrêté : effacement demandé";

interface LigneEmailManuelANeutraliser {
  readonly id: string;
  readonly entiteType: string;
  readonly destinataireChiffre: string;
  readonly destinataireHash: string;
  readonly objet: string;
  readonly corpsSource: string;
  readonly corpsTexte: string | null;
  readonly statut: string;
  readonly motif: string | null;
  readonly inReplyTo: string | null;
  readonly referencesEntete: string | null;
  readonly idRelais: string | null;
  readonly corpsHtml: string | null;
  /** Texte libre : il peut nommer la personne. */
  readonly origineAdresse: string | null;
}

const SELECTION_EMAIL_MANUEL = {
  id: true,
  entiteType: true,
  destinataireChiffre: true,
  destinataireHash: true,
  objet: true,
  corpsSource: true,
  corpsHtml: true,
  corpsTexte: true,
  statut: true,
  motif: true,
  inReplyTo: true,
  referencesEntete: true,
  idRelais: true,
  origineAdresse: true,
} as const;

/** Adresse en clair d'une ligne (null si illisible : la ligne n'est alors pas touchée). */
function adresseDeLaLigne(l: { readonly destinataireChiffre: string }): string | null {
  try {
    const a = decryptPii(l.destinataireChiffre);
    return typeof a === "string" && a !== "" && a !== PII_DECRYPT_PLACEHOLDER ? a : null;
  } catch {
    return null;
  }
}

/** Contenu déjà vidé (ligne non stagiaire, ou mode « contenu »). */
function contenuDejaVide(l: LigneEmailManuelANeutraliser): boolean {
  return l.objet === OBJET_EMAIL_MANUEL_EFFACE && l.corpsSource === "" && l.corpsTexte === null;
}

/**
 * Déjà neutralisée ? Mode « contenu » : le contenu est vide. Mode « destinataire » : l'adresse est
 * déjà le pseudonyme ET (hors stagiaire) le contenu est vide.
 */
function emailManuelDejaNeutralise(
  l: LigneEmailManuelANeutraliser,
  mode: "destinataire" | "contenu",
): boolean {
  // Ligne neutralisée avant que l'origine ne soit vidée aussi : à reprendre.
  if ((l.origineAdresse ?? null) !== null) return false;
  if (mode === "contenu") return contenuDejaVide(l);
  const adresseEffacee = adresseDeLaLigne(l)?.startsWith("erased:") === true;
  // Mode « destinataire » : un contenu déjà vidé (par le mode « contenu », pour une autre personne)
  // ne suffit pas, l'adresse et le nom du destinataire restent à neutraliser.
  if (l.entiteType !== "Trainee") return contenuDejaVide(l) && adresseEffacee;
  return adresseEffacee;
}

/**
 * Neutralise des lignes d'`emails_manuels` EN PLACE (rien n'est supprimé : clés RESTRICT). Commune à
 * `neutraliserEmailsManuelsPour` et au rejeu après restauration, pour qu'ils fassent la même chose.
 *   · `destinataire` : l'adresse devient `erased:<empreinte>@erased.local` (empreinte gardée) et le
 *     contenu est vidé (stagiaire : seulement masqué, règle formation) ;
 *   · `contenu` : lignes rattachées à la fiche mais envoyées à une autre adresse ; l'adresse et le nom
 *     du destinataire (un tiers) sont GARDÉS, seul le contenu est vidé.
 * L'origine de l'adresse (texte libre) est vidée dans tous les cas ; `premier_contact` est gardé.
 * Un e-mail `en_file` ou `echec` passe `retenu` (il ne doit plus partir) ; un brouillon reste brouillon
 * (le CHECK `rendu_si_parti` interdit `retenu` sans rendu). Les lignes déjà neutralisées sont sautées.
 * `adressesDe` rend les adresses à masquer ; `null` = illisible, la ligne n'est pas touchée.
 */
async function neutraliserLignesEmailsManuels(
  tx: Prisma.TransactionClient,
  lignes: readonly LigneEmailManuelANeutraliser[],
  mode: "destinataire" | "contenu",
  adressesDe: (l: LigneEmailManuelANeutraliser) => readonly string[] | null,
): Promise<{ readonly modifies: string[]; readonly illisibles: number }> {
  const modifies: string[] = [];
  let illisibles = 0;
  for (const brute of lignes) {
    // Les colonnes facultatives non lues valent `null` (jamais `undefined`).
    const l: LigneEmailManuelANeutraliser = {
      ...brute,
      corpsHtml: brute.corpsHtml ?? null,
      corpsTexte: brute.corpsTexte ?? null,
      motif: brute.motif ?? null,
      inReplyTo: brute.inReplyTo ?? null,
      referencesEntete: brute.referencesEntete ?? null,
      idRelais: brute.idRelais ?? null,
      origineAdresse: brute.origineAdresse ?? null,
    };
    if (emailManuelDejaNeutralise(l, mode)) continue;
    const stagiaire = mode === "destinataire" && l.entiteType === "Trainee";
    const adresses = mode === "destinataire" ? adressesDe(l) : [];
    if (adresses === null) {
      illisibles += 1;
      continue;
    }
    const masquer = (t: string): string =>
      adresses.reduce((acc, a) => masquerAdresseDansTexte(acc, a), t);
    const bascule = l.statut === "en_file" || l.statut === "echec";
    const destinataire =
      mode === "destinataire"
        ? { destinataireChiffre: encryptPii(`erased:${l.destinataireHash}@erased.local`) }
        : {};
    const statut = bascule ? { statut: "retenu" } : {};
    await tx.emailManuel.updateMany({
      where: { id: l.id },
      data: stagiaire
        ? {
            ...destinataire,
            ...statut,
            origineAdresse: null,
            objet: masquer(l.objet).slice(0, 500),
            corpsSource: masquer(l.corpsSource),
            corpsHtml: l.corpsHtml === null ? null : masquer(l.corpsHtml),
            corpsTexte: l.corpsTexte === null ? null : masquer(l.corpsTexte),
            motif: bascule
              ? MOTIF_EMAIL_MANUEL_NEUTRALISE
              : l.motif === null
                ? null
                : masquer(l.motif),
            inReplyTo: l.inReplyTo === null ? null : masquer(l.inReplyTo).slice(0, 300),
            referencesEntete: l.referencesEntete === null ? null : masquer(l.referencesEntete),
            idRelais: l.idRelais === null ? null : masquer(l.idRelais).slice(0, 500),
            modifieLe: new Date(),
          }
        : {
            ...destinataire,
            ...statut,
            origineAdresse: null,
            ...(mode === "destinataire" ? { destinataireNom: null } : {}),
            objet: OBJET_EMAIL_MANUEL_EFFACE,
            corpsSource: "",
            corpsHtml: "",
            corpsTexte: null,
            motif: bascule ? MOTIF_EMAIL_MANUEL_NEUTRALISE : null,
            inReplyTo: null,
            referencesEntete: null,
            // Gardé (masqué) : le webhook du relais retrouve la ligne par cet identifiant.
            idRelais: l.idRelais === null ? null : masquer(l.idRelais).slice(0, 500),
            modifieLe: new Date(),
          },
    });
    modifies.push(l.id);
  }
  return { modifies, illisibles };
}

/**
 * GESTE MANUEL du fondateur (art. 17), jamais appelé par `/api/gdpr-erase` ni par un automate :
 * neutralise les e-mails écrits à la main dont le destinataire a cette adresse (`destinataire_hash`).
 * Les lignes et les pièces jointes sont GARDÉES et mises à jour en place — rien n'est supprimé
 * (clés RESTRICT) ; voir `neutraliserLignesEmailsManuels` pour le détail champ par champ.
 *   · pièces jointes : lignes gardées, `nom_fichier` neutralisé. Les objets R2 ne sont JAMAIS
 *     supprimés ici : leurs clés sont rendues au fondateur.
 *   · chaque ligne modifiée est journalisée (`emails_manuels`, art17) pour que le rejeu après
 *     restauration la refasse (procédure R33).
 * Les lignes verrouillées d'abord (`FOR UPDATE`) : un envoi en cours ne passe pas entre la lecture et
 * l'écriture. Idempotente : une seconde passe ne modifie ni n'écrit rien. À appeler AVANT tout geste
 * qui retire les adresses de la fiche personne : l'option se fonde sur elles.
 *
 * Les e-mails écrits depuis la fiche de la personne mais envoyés à une AUTRE adresse sont LISTÉS
 * (`rattachesAutreAdresse`) et laissés intacts ; avec `aussiRattachesAutreAdresse: true`, leur contenu
 * est vidé (l'adresse du tiers est gardée) et le journal reçoit `<id>:contenu`.
 *
 * Rend aussi `prefixesStockage` : le fondateur liste les objets sous ces dossiers dans le stockage
 * avant de décider ; rien n'est supprimé automatiquement.
 */
export async function neutraliserEmailsManuelsPour(
  email: string,
  options: { readonly aussiRattachesAutreAdresse?: boolean } = {},
): Promise<NeutralisationEmailsManuels> {
  await tracerAvantEffacement([email], "emails_manuels_adresse");
  const empreinte = hashEmailForLookup(email);
  if (!empreinte) {
    return {
      emailsNeutralises: 0,
      piecesJointesNeutralisees: 0,
      clesStockage: [],
      prefixesStockage: [],
      rattachesAutreAdresse: [],
    };
  }
  const adresses = [...new Set([email.trim(), normalizeEmail(email)])].filter((a) => a !== "");

  return prisma.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT id FROM "emails_manuels" WHERE "destinataire_hash" = ${empreinte} FOR UPDATE`;
      const lignes = await tx.emailManuel.findMany({
        where: { destinataireHash: empreinte },
        select: SELECTION_EMAIL_MANUEL,
      });
      const { modifies } = await neutraliserLignesEmailsManuels(
        tx,
        lignes,
        "destinataire",
        () => adresses,
      );
      await journaliserEffacements(tx, "emails_manuels", modifies, "art17");

      const ids = lignes.map((l) => l.id);
      const pieces =
        ids.length === 0
          ? []
          : await tx.emailManuelPieceJointe.findMany({
              where: { emailManuelId: { in: ids } },
              select: { cleStockage: true },
            });
      if (ids.length > 0) {
        await tx.emailManuelPieceJointe.updateMany({
          where: { emailManuelId: { in: ids } },
          data: { nomFichier: NOM_PIECE_JOINTE_EFFACE },
        });
      }

      // Défaut 7 : écrits depuis SA fiche, envoyés à une autre adresse.
      const fiches = await tx.clientContactAdresse.findMany({
        where: { emailHash: empreinte },
        select: { contactId: true },
      });
      const ficheIds = [...new Set(fiches.map((f) => f.contactId))];
      const autres =
        ficheIds.length === 0
          ? []
          : await tx.emailManuel.findMany({
              where: { contactId: { in: ficheIds }, destinataireHash: { not: empreinte } },
              select: SELECTION_EMAIL_MANUEL,
            });
      let piecesContenu: { cleStockage: string }[] = [];
      if (options.aussiRattachesAutreAdresse === true && autres.length > 0) {
        const { modifies: contenus } = await neutraliserLignesEmailsManuels(
          tx,
          autres,
          "contenu",
          () => [],
        );
        await journaliserEffacements(
          tx,
          "emails_manuels",
          contenus.map((i) => `${i}:contenu`),
          "art17",
        );
        // Pièces jointes : même traitement que le mode « destinataire » (nom neutralisé, clés rendues).
        if (contenus.length > 0) {
          piecesContenu = await tx.emailManuelPieceJointe.findMany({
            where: { emailManuelId: { in: contenus } },
            select: { cleStockage: true },
          });
          await tx.emailManuelPieceJointe.updateMany({
            where: { emailManuelId: { in: contenus } },
            data: { nomFichier: NOM_PIECE_JOINTE_EFFACE },
          });
        }
      }
      const toutesPieces = [...pieces, ...piecesContenu];
      // Dossiers de TOUS les e-mails touchés (déjà neutralisés ou non), pour que la seconde passe
      // rende la même liste ; les « autres » seulement si l'option les efface.
      const idsConcernes = [
        ...ids,
        ...(options.aussiRattachesAutreAdresse === true ? autres.map((l) => l.id) : []),
      ];
      const prefixesStockage = [
        ...new Set(idsConcernes.flatMap((id) => prefixesStockageEmail(id))),
      ].sort();
      return {
        emailsNeutralises: modifies.length,
        piecesJointesNeutralisees: toutesPieces.length,
        clesStockage: toutesPieces.map((x) => x.cleStockage),
        prefixesStockage,
        rattachesAutreAdresse: autres.map((l) => l.id),
      };
    },
    { timeout: 30_000 },
  );
}

/** Périmètre d'une suppression du pilote. */
interface PerimetrePilote {
  /** Fiches inscrites dans `clients_test_interne`. */
  readonly clientIds: readonly string[];
  readonly rencontreIds: readonly string[];
  readonly projetIds: readonly string[];
  readonly contactIds: readonly string[];
  /** ADR 0063 — documents de projet journalisés `pilote` (rejeu) ; ceux des projets ci-dessus partent aussi. */
  readonly documentIds: readonly string[];
}

/**
 * Personnes d'essai GARDÉES par la purge du pilote : visées par au moins un e-mail écrit à la main
 * (`contact_id`, RESTRICT), ou ayant eu un accès à l'espace client, même retiré (ADR 0086 : la trace de
 * qui avait accès ne se supprime pas).
 */
async function personnesPiloteAGarder(
  db: Pick<Prisma.TransactionClient, "emailManuel" | "espaceClientMembre">,
  contactIds: readonly string[],
): Promise<Set<string>> {
  if (contactIds.length === 0) return new Set();
  const visees = { where: { contactId: { in: [...contactIds] } }, select: { contactId: true } };
  const [emails, acces] = [
    await db.emailManuel.findMany(visees),
    await db.espaceClientMembre.findMany(visees),
  ];
  return new Set([...emails, ...acces].flatMap((l) => (l.contactId === null ? [] : [l.contactId])));
}

/**
 * Projets d'essai visés par au moins un e-mail écrit à la main (`projet_id`, RESTRICT) : comme les
 * personnes, ils ne sont pas supprimés par la purge du pilote.
 */
async function projetsPiloteAvecEmailManuel(
  db: Pick<Prisma.TransactionClient, "emailManuel">,
  projetIds: readonly string[],
): Promise<Set<string>> {
  if (projetIds.length === 0) return new Set();
  const lignes = await db.emailManuel.findMany({
    where: { projetId: { in: [...projetIds] } },
    select: { projetId: true },
  });
  return new Set(lignes.flatMap((l) => (l.projetId === null ? [] : [l.projetId])));
}

/**
 * Supprime les données du pilote dans l'ordre imposé par les clés : les faits
 * d'abord (ils retiennent les questions de questionnaire ; un fait de projet
 * porte toujours le client du projet, CHECK `faits_projet_exige_client`), puis
 * les preuves d'accord (sous le drapeau), les questionnaires, les rencontres
 * (le reste suit en cascade), les documents des projets (ADR 0063 : octets puis
 * lignes, sous le drapeau — `projets` est RESTRICT envers eux), les projets,
 * les personnes. Reprise telle quelle par `purgerPilote` et par `rejouerEffacements`.
 */
async function supprimerDonneesPilote(
  tx: Prisma.TransactionClient,
  p: PerimetrePilote,
): Promise<{
  readonly faits: number;
  readonly preuvesAccord: number;
  readonly documentIds: readonly string[];
  readonly personnesGardees: readonly string[];
  readonly projetsGardes: readonly string[];
}> {
  // Fiche F1b : seule la clé `contact_id` (RESTRICT) d'un e-mail écrit à la main compte ici ; aucune
  // fiche n'est supprimée, donc `client_id` ne bloque rien. Une personne d'essai visée par au moins un
  // e-mail écrit à la main, ou qui a eu un accès à l'espace client, est GARDÉE, mise à l'écart de la suppression et signalée au fondateur :
  // la purge et le rejeu ne lèvent jamais à cause d'elle.
  await verrouillerFichesDesPersonnes(tx, p.contactIds);
  const gardees = await personnesPiloteAGarder(tx, p.contactIds);
  const contactsASupprimer = p.contactIds.filter((id) => !gardees.has(id));
  // Même règle pour un PROJET visé par un e-mail (`projet_id`, RESTRICT) : la ligne du projet est
  // gardée et signalée ; ses documents et son suivi d'essai partent comme ceux des autres.
  const projetsGardes = await projetsPiloteAvecEmailManuel(tx, p.projetIds);
  const projetsASupprimer = p.projetIds.filter((id) => !projetsGardes.has(id));
  const faits = await tx.fait.deleteMany({
    where: {
      OR: [{ clientId: { in: [...p.clientIds] } }, { rencontreId: { in: [...p.rencontreIds] } }],
    },
  });
  const preuves = await tx.enregistrementConsentement.deleteMany({
    where: { rencontreId: { in: [...p.rencontreIds] } },
  });
  await tx.questionnaireCadrage.deleteMany({ where: { clientId: { in: [...p.clientIds] } } });
  await tx.rencontre.deleteMany({ where: { id: { in: [...p.rencontreIds] } } });
  // ADR 0063 — les documents des projets du pilote. Les triggers de
  // `documents_projet*` refusent toute suppression SAUF sous le drapeau
  // d'effacement, posé par l'appelant (`executerSousDrapeauEffacement`).
  const documents = await tx.documentProjet.findMany({
    where: {
      OR: [{ projetId: { in: [...p.projetIds] } }, { id: { in: [...p.documentIds] } }],
    },
    select: { id: true },
  });
  const documentIds = documents.map((d) => d.id);
  await tx.documentProjetContenu.deleteMany({ where: { documentId: { in: documentIds } } });
  await tx.documentProjet.deleteMany({ where: { id: { in: documentIds } } });
  // Suivi de prestation (type, étape, montant) : données de test, purgées sur ordre.
  await tx.projetSuivi.deleteMany({ where: { projetId: { in: [...p.projetIds] } } });
  await tx.projet.deleteMany({ where: { id: { in: projetsASupprimer } } });
  // Espace client (ADR 0086) : une personne qui a eu un accès est gardée ; elle le perd, la trace reste.
  await retirerPersonnesEspaceClient(tx, [...gardees], "acces_coupes");
  await tx.clientContact.deleteMany({ where: { id: { in: contactsASupprimer } } });
  return {
    faits: faits.count,
    preuvesAccord: preuves.count,
    documentIds,
    personnesGardees: [...gardees],
    projetsGardes: [...projetsGardes],
  };
}

async function journaliserEffacements(
  tx: Pick<Prisma.TransactionClient, "effacementJournal">,
  tableCible: CibleEffacement,
  ids: readonly string[],
  motif: MotifEffacement,
): Promise<void> {
  if (ids.length === 0) return;
  await tx.effacementJournal.createMany({
    data: ids.map((ligneId) => ({ tableCible, ligneId, motif })),
  });
}

async function journaliserFaitsEffaces(
  tx: Prisma.TransactionClient,
  faitIds: readonly string[],
  parAdminId: string | null,
): Promise<void> {
  if (faitIds.length === 0) return;
  await tx.faitEvenement.createMany({
    data: faitIds.map((faitId) => ({ faitId, action: "efface" as const, parAdminId })),
  });
}

/**
 * VIDE des faits — l'aide UNIQUE de l'effacement ciblé (art. 17) et du retrait
 * de l'accord (B2) : contenu vidé et statut `efface`, journal du fait et
 * journal d'effacement, cases pré-remplies depuis eux vidées, et LIENS des
 * autres faits vers eux retirés (relation, résolution, remplacement,
 * doublon) — sinon un fait restant continuerait de désigner un fait effacé.
 */
async function viderFaits(
  tx: Prisma.TransactionClient,
  faitIds: readonly string[],
  parAdminId: string | null,
  motif: MotifEffacement,
): Promise<void> {
  if (faitIds.length === 0) return;
  const ids = [...faitIds];
  await tx.fait.updateMany({
    where: { id: { in: ids } },
    data: { ...FAIT_CONTENU_VIDE, statut: "efface" },
  });
  await journaliserFaitsEffaces(tx, ids, parAdminId);
  await journaliserEffacements(tx, "faits", ids, motif);
  await tx.preRemplissage.updateMany({
    where: { faitId: { in: ids } },
    data: PRE_REMPLISSAGE_VIDE,
  });
  await tx.fait.updateMany({
    where: { relationAvecFaitId: { in: ids } },
    data: { relationAvecFaitId: null, relation: null },
  });
  await tx.fait.updateMany({
    where: { resoluParFaitId: { in: ids } },
    data: { resoluParFaitId: null },
  });
  await tx.fait.updateMany({
    where: { remplaceParId: { in: ids } },
    data: { remplaceParId: null },
  });
  await tx.fait.updateMany({
    where: { doublonDeFaitId: { in: ids } },
    data: { doublonDeFaitId: null },
  });
}

/**
 * Passe des comptes rendus à `a_regenerer` (contenu et vérification vidés : le
 * bloc chiffré contient les phrases effacées), les journalise, et PROGRAMME
 * leur réécriture (P5 relit les faits restants, jamais la transcription).
 * L'aide UNIQUE de l'effacement ciblé et du retrait de l'accord.
 */
async function mettreARegenerer(
  tx: Prisma.TransactionClient,
  comptesRendus: ReadonlyArray<{ readonly id: string; readonly rencontreId: string }>,
  motif: MotifEffacement,
): Promise<void> {
  if (comptesRendus.length === 0) return;
  const ids = comptesRendus.map((c) => c.id);
  await tx.compteRendu.updateMany({
    where: { id: { in: ids } },
    data: COMPTE_RENDU_A_REGENERER,
  });
  await journaliserEffacements(tx, "comptes_rendus", ids, motif);
  await programmerReecritures(tx, comptesRendus);
}

// Un `type` et non une `interface` : le résultat est versé tel quel dans le
// journal d'activité (colonne JSON), qui exige un type sans signature fermée.
export type EffacementCibleResultat = {
  /** Personnes du dossier (`client_contacts`) pseudonymisées. */
  readonly personnes: number;
  /** Segments de SA voix supprimés. */
  readonly segments: number;
  /** Faits dont elle est sujet ou locutrice, contenu vidé (statut `efface`). */
  readonly faits: number;
  /** Comptes rendus vidés (`a_regenerer`) : une réécriture sans elle est proposée. */
  readonly comptesRendusARegenerer: number;
  /** Comptes rendus supprimés : elle était la seule interlocutrice côté client. */
  readonly comptesRendusSupprimes: number;
  /** Questions de questionnaire reçues, texte et réponse vidés (la ligne reste). */
  readonly questions: number;
};

/**
 * `contacts_guide_reseau` (page « Recevoir le guide », lot S2) — MISE À L'ÉCART, jamais suppression.
 *
 * Décision de Williams : aucune suppression de données de personnes sans sa décision. La ligne reste
 * (prénom chiffré, preuve du consentement : art. 17(3)(e) pour la preuve) ; elle passe
 * `merci_statut = 'ecarte'`, état que le remerciement (lot S4) ne traite jamais. Retirer l'envoi
 * est le rôle de l'opposition (`email_oppositions`), posée par la voie de la demande ; ici on ne
 * touche à aucun envoi. Idempotent. Le prénom chiffré reste en base jusqu'à décision de Williams.
 */
async function mettreAEcartContactsGuideReseau(empreintes: readonly string[]): Promise<number> {
  const r = await prisma.contactGuideReseau.updateMany({
    where: {
      emailKey: { in: [...empreintes] },
      merciStatut: { notIn: [...MERCI_STATUTS_ECARTES_LUS] },
    },
    data: { merciStatut: MERCI_STATUT_ECARTE },
  });
  if (r.count > 0) {
    console.warn(JSON.stringify({ event: "rgpd_guide_reseau_mis_a_l_ecart", lignes: r.count }));
  }
  return r.count;
}

const EFFACEMENT_VIDE: EffacementCibleResultat = {
  personnes: 0,
  segments: 0,
  faits: 0,
  comptesRendusARegenerer: 0,
  comptesRendusSupprimes: 0,
  questions: 0,
};

/**
 * EFFACEMENT CIBLÉ (art. 17) d'une personne dans le dossier client, par
 * TOUTES ses adresses (plan §3.15, ADR 0056 §6).
 *
 * Ce qui part : ses segments de voix, le contenu des faits dont elle est
 * sujet ou locutrice (y compris ceux repris du formulaire Calendly), les
 * questions qu'on lui a adressées (texte et réponse vidés, la ligne reste :
 * un fait peut la citer comme source), ses e-mails de suivi (le lien ; le
 * message lui-même est traité avec `email_outbox`), ses rôles dans les
 * projets, ses adresses ; son nom est remplacé dans la fiche et dans les
 * participations.
 *
 * Les comptes rendus des rencontres où elle a parlé ou été citée passent
 * `a_regenerer` — contenu vidé, car le bloc chiffré contient ses phrases —
 * sauf si elle y était la SEULE interlocutrice côté client : ils sont alors
 * supprimés.
 *
 * La personne est retrouvée par ses fiches personne (`client_contact_adresses`)
 * ET par ses participations (`rencontre_participants.email_hash`), même sans
 * fiche personne : un rendez-vous resté « à classer » (A4, aucun rattachement
 * automatique) porte son empreinte d'adresse mais `contact_id` NULL. L'export
 * la retrouve ainsi (`rgpd-dossier-client.ts`) ; l'effacement doit la
 * retrouver pareil, sinon il confirmerait un effacement qui n'a rien effacé.
 *
 * Ses segments de voix : ceux qui lui sont attribués (`participantId`) ; et,
 * dans une rencontre où elle était la SEULE voix côté client, aussi les
 * segments de la piste client pas encore attribués (ils ne peuvent être que
 * les siens).
 *
 * Ce qui RESTE, et pourquoi : les preuves d'accord
 * (`enregistrement_consentements`) — art. 17(3)(e), elles établissent que
 * l'enregistrement était licite ; les journaux (sans donnée personnelle) ;
 * la fiche de l'entreprise.
 *
 * ANGLES MORTS DÉCLARÉS (aucune garde ne les couvre) :
 *   · dans une rencontre PARTAGÉE avec d'autres voix côté client, un segment
 *     de la piste client pas encore attribué (voix non validée) reste : on ne
 *     sait pas qui parle. Il reste chiffré et part avec la purge des segments
 *     (ADR 0056) ; la réécriture d'un compte rendu `a_regenerer` ne doit pas
 *     s'en servir (à tenir dans la PR du circuit, PR 6) ;
 *   · un texte libre saisi par Will qui NOMMERAIT la personne (titre de
 *     projet, note de fiche `client_notes`, intitulé d'une tâche qui n'est pas
 *     rattachée à elle, motif d'un journal) n'est pas réécrit : l'effaceur ne
 *     peut pas savoir quel nom y figure. Un titre de projet, une note ou un
 *     intitulé de tâche, Will le corrige à la main ; le motif d'un journal, lui, ne se réécrit PAS (trigger
 *     `visio_journal_ajout_seul`, ajout seul sans exception, même sous le
 *     drapeau) : il reste tel quel.
 */
export async function effacerCibleParAdresses(
  emails: readonly string[],
  options: { readonly parAdminId?: string | null; readonly motif?: MotifEffacement } = {},
): Promise<EffacementCibleResultat> {
  await tracerAvantEffacement(emails, ORIGINE_CIBLE_ADRESSES);
  const motif = options.motif ?? "art17_cible";
  const parAdminId = options.parAdminId ?? null;
  const empreintes = [
    ...new Set(emails.map((e) => hashEmailForLookup(e)).filter((h): h is string => !!h)),
  ];
  if (empreintes.length === 0) return EFFACEMENT_VIDE;

  // Page « Recevoir le guide » (lot S2) : MISE À L'ÉCART, avant toute sortie à vide (cette table se
  // retrouve par l'empreinte d'adresse, sans fiche personne).
  await mettreAEcartContactsGuideReseau(empreintes);
  // Envois Zoho écrits à la main : neutralisés (jamais supprimés) AUSSI quand l'adresse n'a ni fiche
  // ni participation (sortie à vide plus bas) — ils se retrouvent par l'empreinte seule.
  await neutraliserEnvoisZohoParEmpreintes(empreintes, prisma, { motif });
  // E-mails reçus « non rangés » : mis à l'écart, même raison (la plupart n'ont aucune fiche).
  await ecarterEmailsNonRangesParEmpreintes(empreintes);

  // La personne, puis TOUTES ses adresses (une adresse pro, une perso…).
  const trouvees = await prisma.clientContactAdresse.findMany({
    where: { emailHash: { in: empreintes } },
    select: { contactId: true },
  });
  const contactIds = [...new Set(trouvees.map((a) => a.contactId))];
  const toutes =
    contactIds.length === 0
      ? []
      : await prisma.clientContactAdresse.findMany({
          where: { contactId: { in: contactIds } },
          select: { emailHash: true },
        });
  const toutesEmpreintes = [...new Set([...empreintes, ...toutes.map((a) => a.emailHash)])];
  // Sans fiche personne, elle peut encore exister par ses seules
  // participations (rendez-vous « à classer ») : on ne sort à vide que si
  // AUCUNE des deux voies ne la trouve.
  if (contactIds.length === 0) {
    const participationsSansFiche = await prisma.rencontreParticipant.findMany({
      where: { emailHash: { in: toutesEmpreintes } },
      select: { id: true },
    });
    if (participationsSansFiche.length === 0) return EFFACEMENT_VIDE;
  }

  const resultat = await executerSousDrapeauEffacement(prisma, async (tx) => {
    // Les fiches d'abord (ADR 0086) : une invitation à l'espace client en cours est attendue, et la
    // fermeture plus bas la voit.
    await verrouillerFichesDesPersonnes(tx, contactIds);
    const participants = await tx.rencontreParticipant.findMany({
      where: {
        OR: [{ emailHash: { in: toutesEmpreintes } }, { contactId: { in: contactIds } }],
      },
      select: { id: true, rencontreId: true },
    });
    const participantIds = participants.map((p) => p.id);

    // 1. Sa voix : les segments qui lui sont attribués.
    const segmentsAttribues = await tx.transcriptionSegment.findMany({
      where: { participantId: { in: participantIds } },
      select: { transcriptionId: true, ordre: true },
    });
    await tx.transcriptionSegment.deleteMany({ where: { participantId: { in: participantIds } } });

    // 2. Les faits dont elle est sujet ou locutrice.
    const faits = await tx.fait.findMany({
      where: {
        statut: { not: "efface" },
        OR: [
          { contactSujetId: { in: contactIds } },
          { contactLocuteurId: { in: contactIds } },
          { participantLocuteurId: { in: participantIds } },
        ],
      },
      select: { id: true, rencontreId: true },
    });
    const faitIds = faits.map((f) => f.id);
    // Contenu, journaux, cases pré-remplies et liens : l'aide partagée.
    await viderFaits(tx, faitIds, parAdminId, motif);

    // 3. Les comptes rendus des rencontres où elle a parlé ou été citée.
    const rencontreIds = [
      ...new Set([
        ...participants.map((p) => p.rencontreId),
        ...faits.map((f) => f.rencontreId).filter((id): id is string => id !== null),
      ]),
    ];
    const seuleInterlocutrice = await rencontresOuSeuleVoixClient(
      tx,
      rencontreIds,
      new Set(participantIds),
    );
    const aReecrire = rencontreIds.filter((rid) => !seuleInterlocutrice.includes(rid));

    // 1 bis. Là où elle était la SEULE voix côté client, les segments de la
    //    piste client encore non attribués sont forcément les siens.
    const enregistrementsSeule = await tx.enregistrement.findMany({
      where: { rencontreId: { in: seuleInterlocutrice } },
      select: { id: true },
    });
    const transcriptionsSeule = await tx.transcription.findMany({
      where: { enregistrementId: { in: enregistrementsSeule.map((e) => e.id) } },
      select: { id: true },
    });
    const ouNonAttribues = {
      transcriptionId: { in: transcriptionsSeule.map((t) => t.id) },
      piste: "client" as const,
      participantId: null,
    };
    const segmentsNonAttribues = await tx.transcriptionSegment.findMany({
      where: ouNonAttribues,
      select: { transcriptionId: true, ordre: true },
    });
    await tx.transcriptionSegment.deleteMany({ where: ouNonAttribues });
    const segments = [...segmentsAttribues, ...segmentsNonAttribues];
    await journaliserEffacements(
      tx,
      "transcription_segments",
      segments.map((s) => `${s.transcriptionId}:${s.ordre}`),
      motif,
    );

    const crSupprimes = await tx.compteRendu.findMany({
      where: { rencontreId: { in: seuleInterlocutrice } },
      select: { id: true },
    });
    await tx.compteRendu.deleteMany({ where: { rencontreId: { in: seuleInterlocutrice } } });
    await journaliserEffacements(
      tx,
      "comptes_rendus",
      crSupprimes.map((c) => c.id),
      motif,
    );
    const crVides = await tx.compteRendu.findMany({
      where: { rencontreId: { in: aReecrire }, statut: { not: "a_regenerer" } },
      select: { id: true, rencontreId: true },
    });
    // ⛔ Vidés, et une réécriture SANS la personne est programmée (PR 6) : P5
    // relit les faits restants, jamais la transcription — ses faits sont vidés
    // ci-dessus.
    await mettreARegenerer(tx, crVides, motif);

    // 4-5. Les questions qu'on lui a adressées (vidées, jamais supprimées : un
    //    fait peut les citer comme source — clé RESTRICT), ses e-mails de suivi
    //    (corps pré-rempli vidé avant que le lien ne parte), ses rôles dans les
    //    projets. Fonction partagée avec le rejeu.
    const questions = await effacerCeQuiSuitLesPersonnes(tx, contactIds);

    // 6. Son nom : pseudonymisé dans ses participations et dans la fiche.
    const personnes = await pseudonymiserPersonnes(tx, participantIds, contactIds);
    await journaliserEffacements(tx, "client_contacts", contactIds, motif);

    return {
      personnes,
      segments: segments.length,
      faits: faitIds.length,
      comptesRendusARegenerer: crVides.length,
      comptesRendusSupprimes: crSupprimes.length,
      questions,
    };
  });

  // 7. Ses adresses EN DERNIER : si la transaction ci-dessus avait échoué, une
  //    nouvelle demande la retrouverait encore par elles.
  // E-mails écrits à la main dans Zoho : TOUTES les adresses de la personne (neutralisés, jamais
  // supprimés), avant que ses adresses ne soient retirées.
  await neutraliserEnvoisZohoParEmpreintes(toutesEmpreintes, prisma, { motif });
  // Fiches verrouillées, adresses neutralisées, puis espace client refermé, dans la MÊME transaction :
  // une invitation acceptée depuis la fermeture ci-dessus tombe ; la suivante ne trouve plus d'adresse.
  await prisma.$transaction(
    async (tx) => {
      await verrouillerFichesDesPersonnes(tx, contactIds);
      await neutraliserAdressesDe(tx, contactIds);
      await retirerPersonnesEspaceClient(tx, contactIds, "effacement");
    },
    // Elle attend un verrou : le délai des autres transactions verrouillées, pas les 5 s de Prisma.
    { timeout: 30_000 },
  );
  // Relancée APRÈS la neutralisation : un passage Zoho concurrent a pu enregistrer une ligne entre les deux
  // (adresse encore connue). Idempotent : les lignes déjà neutralisées ne sont pas touchées.
  await neutraliserEnvoisZohoParEmpreintes(toutesEmpreintes, prisma, { motif });
  await ecarterEmailsNonRangesParEmpreintes(toutesEmpreintes);

  return resultat;
}

/**
 * Programme la RÉÉCRITURE (P5) de comptes rendus vidés (`a_regenerer`) : le
 * worker en produira une nouvelle version depuis les faits RESTANTS de leur
 * rencontre — jamais depuis la transcription.
 */
async function programmerReecritures(
  tx: Prisma.TransactionClient,
  comptesRendus: ReadonlyArray<{ readonly id: string; readonly rencontreId: string }>,
): Promise<void> {
  for (const cr of comptesRendus) {
    await planifierDans(tx, cr.rencontreId, {
      etape: "rediger",
      compteRenduId: cr.id,
      reinitialiser: true,
    });
  }
}

export interface RetraitAccordResultat {
  readonly segments: number;
  readonly comptesRendus: number;
  readonly faits: number;
  readonly comptesRendusARegenerer: number;
  readonly etapesAnnulees: number;
}

/**
 * RETRAIT DE L'ACCORD APRÈS L'APPEL (décision B2 ; plan §3.15) — « Le client
 * retire son accord pour ce rendez-vous ».
 *
 * En UNE transaction, sous le drapeau d'effacement :
 *   · les segments de transcription sont supprimés (les transcriptions
 *     restent, écartées, sans parole) ;
 *   · TOUTES les versions du compte rendu sont supprimées ;
 *   · les faits de la rencontre sont vidés et passent `efface` (le journal
 *     reste) ; les cases pré-remplies depuis eux sont vidées ; les liens des
 *     autres faits vers eux sont retirés ;
 *   · les comptes rendus SUIVANTS du même client passent `a_regenerer` (ils
 *     ont pu reprendre ces faits) et une réécriture est programmée ;
 *   · les étapes en cours ou à venir de la rencontre sont ANNULÉES (une étape
 *     déjà en vol n'écrira rien : son écriture finale vérifie le retrait) ;
 *   · un `EnregistrementConsentement(retrait)` et les `EffacementJournal`
 *     (motif `retrait`) sont écrits.
 *
 * Ce qui RESTE : la PREUVE INITIALE de l'accord (art. 17(3)(e) : elle établit
 * que l'enregistrement était licite), les devis et e-mails déjà émis.
 *
 * Le son est supprimé de R2 par l'étape `purger_audio`, programmée dans la
 * même transaction (le worker la prend dans les minutes qui suivent).
 */
export async function retirerAccordRencontre(
  rencontreId: string,
  parAdminId: string,
  options: { readonly db?: OuvreurDeTransaction; readonly maintenant?: Date } = {},
): Promise<RetraitAccordResultat> {
  const maintenant = options.maintenant ?? new Date();
  return executerSousDrapeauEffacement(options.db ?? prisma, async (tx) => {
    const rencontre = await tx.rencontre.findUnique({
      where: { id: rencontreId },
      select: { id: true, clientId: true, debutPrevu: true, debutReel: true, createdAt: true },
    });
    if (!rencontre) throw new Error("Rendez-vous introuvable.");

    // 1. La parole transcrite.
    const enregistrements = await tx.enregistrement.findMany({
      where: { rencontreId },
      select: { id: true },
    });
    const transcriptions = await tx.transcription.findMany({
      where: { enregistrementId: { in: enregistrements.map((e) => e.id) } },
      select: { id: true },
    });
    const transcriptionIds = transcriptions.map((t) => t.id);
    const segments = await tx.transcriptionSegment.findMany({
      where: { transcriptionId: { in: transcriptionIds } },
      select: { transcriptionId: true, ordre: true },
    });
    await tx.transcriptionSegment.deleteMany({
      where: { transcriptionId: { in: transcriptionIds } },
    });
    await tx.transcription.updateMany({
      where: { id: { in: transcriptionIds } },
      data: { statut: "ecartee", segmentsSupprimesLe: maintenant },
    });
    await journaliserEffacements(
      tx,
      "transcription_segments",
      segments.map((s) => `${s.transcriptionId}:${s.ordre}`),
      "retrait",
    );

    // 2. Les faits de la rencontre (contenu vidé, journal gardé).
    const faits = await tx.fait.findMany({
      where: { rencontreId, statut: { not: "efface" } },
      select: { id: true },
    });
    const faitIds = faits.map((f) => f.id);
    await viderFaits(tx, faitIds, parAdminId, "retrait");

    // 3. Toutes les versions du compte rendu.
    const crs = await tx.compteRendu.findMany({ where: { rencontreId }, select: { id: true } });
    await tx.compteRendu.deleteMany({ where: { rencontreId } });
    await journaliserEffacements(
      tx,
      "comptes_rendus",
      crs.map((c) => c.id),
      "retrait",
    );

    // 4. Les comptes rendus SUIVANTS du client : vidés, réécriture programmée.
    const debut = rencontre.debutReel ?? rencontre.debutPrevu ?? rencontre.createdAt;
    const suivants =
      rencontre.clientId === null
        ? []
        : await tx.compteRendu.findMany({
            where: {
              statut: { in: ["brouillon", "a_valider", "valide"] },
              rencontre: {
                clientId: rencontre.clientId,
                id: { not: rencontreId },
                OR: [{ debutReel: { gt: debut } }, { debutReel: null, debutPrevu: { gt: debut } }],
              },
            },
            select: { id: true, rencontreId: true },
          });
    await mettreARegenerer(tx, suivants, "retrait");

    // 5. Les étapes de la rencontre : annulées ; le son part par `purger_audio`.
    const annulees = await tx.traitementVisio.updateMany({
      where: { rencontreId, statut: { in: ["a_faire", "en_cours", "suspendu"] } },
      data: { statut: "annule", verrouJusqua: null },
    });
    await planifierDans(tx, rencontreId, {
      etape: "purger_audio",
      compteRenduId: null,
      reinitialiser: true,
    });
    await tx.enregistrement.updateMany({
      where: {
        rencontreId,
        statut: { notIn: [...ETATS_ENREGISTREMENT_ACTIFS] },
      },
      data: { statut: "abandonne" },
    });

    // 6. La trace du retrait. La PREUVE INITIALE n'est pas touchée.
    await tx.enregistrementConsentement.create({
      data: {
        rencontreId,
        enregistrementId: null,
        type: "retrait",
        versionTexte: "retrait-apres-appel-v1",
        declareParId: parAdminId,
        survenuLe: maintenant,
      },
    });

    return {
      segments: segments.length,
      comptesRendus: crs.length,
      faits: faitIds.length,
      comptesRendusARegenerer: suivants.length,
      etapesAnnulees: annulees.count,
    };
  });
}

/**
 * Vide les CITATIONS des faits constatés avant `avant` (conservation des
 * citations, ADR 0056). L'énoncé reste : c'est la phrase mot pour mot qui part.
 */
export async function purgerCitations(avant: Date): Promise<{ readonly faits: number }> {
  return executerSousDrapeauEffacement(prisma, async (tx) => {
    const cibles = await tx.fait.findMany({
      where: {
        constateLe: { lt: avant },
        OR: [{ citation: { not: null } }, { confirmationCitation: { not: null } }],
      },
      select: { id: true },
    });
    const ids = cibles.map((c) => c.id);
    await tx.fait.updateMany({
      where: { id: { in: ids } },
      data: { citation: null, confirmationCitation: null },
    });
    await journaliserEffacements(tx, "faits_citation", ids, "conservation");
    return { faits: ids.length };
  });
}

/**
 * Vide le contenu des faits REJETÉS avant `avant` (plan §3.15 : « contenu des
 * faits `rejete` vidé à la validation ou à 30 jours »).
 */
export async function viderFaitsRejetes(avant: Date): Promise<{ readonly faits: number }> {
  return executerSousDrapeauEffacement(prisma, async (tx) => {
    const cibles = await tx.fait.findMany({
      where: { statut: "rejete", createdAt: { lt: avant }, NOT: { enonce: "" } },
      select: { id: true },
    });
    const ids = cibles.map((c) => c.id);
    await tx.fait.updateMany({ where: { id: { in: ids } }, data: FAIT_CONTENU_VIDE });
    await journaliserEffacements(tx, "faits", ids, "conservation");
    return { faits: ids.length };
  });
}

export interface PurgePiloteResultat {
  readonly rencontres: number;
  readonly faits: number;
  readonly projets: number;
  readonly personnes: number;
  readonly preuvesAccord: number;
  /** Personnes d'essai gardées (visées par un e-mail écrit à la main) : à traiter par le fondateur. */
  readonly personnesGardees: number;
  /** Projets d'essai gardés pour la même raison (`projets` compte ceux réellement supprimés). */
  readonly projetsGardes: number;
}

/**
 * Supprime les données du PILOTE : tout ce qui est rattaché à une fiche
 * inscrite dans `clients_test_interne`, et toute rencontre marquée
 * `estTestInterne`. La fiche fictive elle-même reste (Will l'a créée ; elle
 * resservira).
 *
 * L'ordre imposé par les clés vit dans `supprimerDonneesPilote`, que le rejeu
 * après restauration reprend telle quelle.
 */
export async function purgerPilote(): Promise<PurgePiloteResultat> {
  const fiches = await prisma.clientTestInterne.findMany({ select: { clientId: true } });
  const clientIds = fiches.map((f) => f.clientId);

  return executerSousDrapeauEffacement(prisma, async (tx) => {
    const rencontres = await tx.rencontre.findMany({
      where: { OR: [{ estTestInterne: true }, { clientId: { in: clientIds } }] },
      select: { id: true },
    });
    const rencontreIds = rencontres.map((r) => r.id);

    const projets = await tx.projet.findMany({
      where: { clientId: { in: clientIds } },
      select: { id: true },
    });
    const personnes = await tx.clientContact.findMany({
      where: { clientId: { in: clientIds } },
      select: { id: true },
    });
    const perimetre: PerimetrePilote = {
      clientIds,
      rencontreIds,
      projetIds: projets.map((p) => p.id),
      contactIds: personnes.map((p) => p.id),
      documentIds: [],
    };
    const supprime = await supprimerDonneesPilote(tx, perimetre);
    const { faits, preuvesAccord, documentIds, personnesGardees, projetsGardes } = supprime;

    await journaliserEffacements(tx, "rencontres", rencontreIds, "pilote");
    // ADR 0063 — journalisés pour que le rejeu après restauration les resupprime.
    await journaliserEffacements(tx, "documents_projet", documentIds, "pilote");
    // Seuls les projets réellement supprimés sont journalisés.
    const gardes = new Set(projetsGardes);
    const projetsSupprimes = projets.filter((p) => !gardes.has(p.id));
    await journaliserEffacements(
      tx,
      "projets",
      projetsSupprimes.map((p) => p.id),
      "pilote",
    );
    // Seules les personnes réellement supprimées sont journalisées (le rejeu ne doit pas viser les gardées).
    const gardees = new Set(personnesGardees);
    const supprimees = personnes.filter((p) => !gardees.has(p.id));
    await journaliserEffacements(
      tx,
      "client_contacts",
      supprimees.map((p) => p.id),
      "pilote",
    );

    return {
      rencontres: rencontreIds.length,
      faits,
      projets: projetsSupprimes.length,
      personnes: supprimees.length,
      preuvesAccord,
      personnesGardees: gardees.size,
      projetsGardes: gardes.size,
    };
  });
}

/**
 * Ce que l'effacement art. 17 laisse, dans le dossier client, et pourquoi.
 * Déclaré plutôt que tu : la garde
 * `tests/unit/ci/les-tables-du-dossier-client-suivent-la-personne.spec.ts`
 * accepte un modèle `rgpd: dossier-client` soit parce que ce module le mute,
 * soit parce qu'il figure ici avec son motif.
 */
export const EXCEPTIONS_EFFACEMENT_DOSSIER: ReadonlyArray<{
  readonly modele: string;
  readonly motif: string;
}> = [
  {
    modele: "EmpreinteInterdite",
    motif:
      "empreintes seules (jamais d'adresse) qui empêchent d'écrire à nouveau à une personne effacée : les effacer rouvrirait l'envoi. Durée et base légale à confirmer avant la mise en service.",
  },
  // Espace client (ADR 0086) : fermé par `retirerPersonnesEspaceClient` (`couper-acces-espace-client.ts`),
  // jamais supprimé. Les lignes sont la preuve de qui avait accès ; purge à 12 mois au lot L11a.
  {
    modele: "EspaceClientMembre",
    motif:
      "l'accès est retiré et daté (`effacement`) ; la ligne ne porte ni nom ni adresse, seulement l'empreinte à clé de l'adresse invitée",
  },
  {
    modele: "EspaceClientLien",
    motif: "les liens sont révoqués ; la ligne ne porte que l'empreinte d'un jeton et des dates",
  },
  {
    modele: "EspaceClientSession",
    motif:
      "les sessions sont révoquées ; la ligne ne porte que l'empreinte d'un jeton et des dates",
  },
  {
    modele: "EspaceClientJournal",
    motif:
      "journal en ajout seul, preuve de qui a eu accès : le retrait y ajoute une ligne `effacement`. Il ne " +
      "porte que des identifiants, jamais de nom, d'adresse ni d'IP ; la personne visée est pseudonymisée. " +
      "Rien ne le purge : la durée de garde reste à décider (lot L11a).",
  },
  {
    // Photos d'équipe (A0-01) : une photo est une donnée sur une personne ; décision de Will : aucune purge.
    modele: "TeamMemberPhoto",
    motif:
      "photo mise à l'écart, jamais effacée (décision du 03/12/2026, aucune purge) ; la photo publique est retirée de la page Équipe par le circuit A0-01 ; une demande d'effacement alerte Will, qui décide ; l'export art. 15 la restitue (`photos`, métadonnées seulement).",
  },
  {
    // Annonces de challenge (fiche A1) : une ligne = « cet apporteur est traité pour ce challenge ». Aucune donnée
    // personnelle (un identifiant et l'issue d'un envoi), gardée comme les primes : c'est aussi la barrière « une seule
    // fois » — la supprimer ne retirerait rien à la personne et rouvrirait un envoi. Lue par l'export art. 15.
    modele: "ChallengeAnnonce",
    motif:
      "aucune donnée personnelle (identifiants et issue d'envoi) ; conservée : elle est la barrière « une seule fois » de l'annonce, la supprimer ferait renvoyer l'e-mail ; l'export art. 15 la restitue (`annoncesChallenge`).",
  },
  {
    // Chantier « Avis » (L12) : `neutraliserAvisDe` (`rgpd-avis.ts`) existe mais AUCUN parcours ne
    // l'appelle encore (ni console, ni cet effacement, ni M12 apporteur/formateur) : rattachement prévu
    // au lot L14. Jusque-là l'effacement ne touche pas ces tables ; Will traite à la main sur demande.
    modele: "CustomerReview",
    motif:
      "effacement des avis non atteignable avant le lot L14 : la neutralisation par adresse " +
      "(`neutraliserAvisDe`) n'est branchée à aucun geste ni à aucun effacement ; l'export art. 15 " +
      "est réel (`rgpd-avis.ts`) ; jamais supprimés (ordre permanent), mise à l'écart manuelle.",
  },
  {
    // Chantier « Avis » (L12) : `neutraliserAvisDe` (`rgpd-avis.ts`) existe mais AUCUN parcours ne
    // l'appelle encore (ni console, ni cet effacement, ni M12 apporteur/formateur) : rattachement prévu
    // au lot L14. Jusque-là l'effacement ne touche pas ces tables ; Will traite à la main sur demande.
    modele: "CollaboratorReview",
    motif:
      "effacement des avis non atteignable avant le lot L14 : la neutralisation par adresse " +
      "(`neutraliserAvisDe`) n'est branchée à aucun geste ni à aucun effacement ; l'export art. 15 " +
      "est réel (`rgpd-avis.ts`) ; jamais supprimés (ordre permanent), mise à l'écart manuelle.",
  },
  {
    // Chantier « Avis » (L12) : `neutraliserAvisDe` (`rgpd-avis.ts`) existe mais AUCUN parcours ne
    // l'appelle encore (ni console, ni cet effacement, ni M12 apporteur/formateur) : rattachement prévu
    // au lot L14. Jusque-là l'effacement ne touche pas ces tables ; Will traite à la main sur demande.
    modele: "ReviewInvitation",
    motif:
      "effacement des avis non atteignable avant le lot L14 : la neutralisation par adresse " +
      "(`neutraliserAvisDe`) n'est branchée à aucun geste ni à aucun effacement ; l'export art. 15 " +
      "est réel (`rgpd-avis.ts`) ; jamais supprimés (ordre permanent), mise à l'écart manuelle.",
  },
  {
    modele: "TeamMember",
    motif:
      "fiche collaborateur publiée sur le site (y compris, pour un apporteur, les colonnes de la page demandée depuis l'espace : accord de clause, état et motif de refus de la photo, choix d'afficher la ville, dates d'effacement). Effacement RÉEL sur demande, à la console (src/server/equipe/retrait/retrait.ts, effacerDefinitivement) : suppression de la fiche, de ses réponses, de ses invitations (y compris celles sans fiche, retrouvées par l'empreinte d'e-mail), de son journal et des preuves ConsentEvent « team-profile-* » liées, en une transaction ; les fichiers photo (original privé et variantes publiques) sont supprimés AVANT la transaction, et un fichier qui résiste ne bloque pas l'effacement : il est journalisé et consigné dans la trace (chemins aléatoires, sans donnée personnelle), à supprimer à la main. Seule reste une ligne d'effacement sans donnée personnelle (dates de demande et de traitement, et chemins des fichiers photo non supprimés s'il y en a). Exception décidée par le propriétaire à la règle de non-suppression ; aucun effacement automatique. Ses textes, ses améliorations de page, ses examens et leurs avis partent en cascade avec la fiche ; une empreinte à clé de son adresse reste dans `team_member_redirections` (aucune donnée en clair).",
  },
  {
    modele: "TeamPagePost",
    motif:
      "état des posts d'une page collaborateur ; supprimé avec la fiche par la cascade de la clé étrangère quand `effacerDefinitivement` supprime la fiche.",
  },
  {
    modele: "TeamPageBrouillon",
    motif:
      "réponses en cours de la page d'un apporteur, jamais publiées ; vidées quand la page est préparée ; à l'effacement, mises à l'écart avec le dossier (aucune purge, W4) ; une demande qui les vise est traitée à la main, photo de brouillon comprise (fichier privé).",
  },
  {
    modele: "TeamPageRefus",
    motif:
      "preuve qu'une page a été refusée, gardée pour prouver le caractère facultatif (ADR A11).",
  },
  {
    modele: "TeamMemberTexte",
    motif:
      "textes de la page, supprimés EN CASCADE avec la fiche lors de l'effacement réel (`effacerDefinitivement`) ; l'original n'est jamais modifié.",
  },
  {
    modele: "TeamPageExamen",
    motif:
      "examens de la page, supprimés en cascade avec la fiche lors de l'effacement réel (`effacerDefinitivement`) ; leurs avis partent en cascade avec l'examen.",
  },
  {
    modele: "TeamQuestionnaireInvite",
    motif:
      "fiche collaborateur publiée sur le site. Effacement RÉEL sur demande, à la console (src/server/equipe/retrait/retrait.ts, effacerDefinitivement) : suppression de la fiche, de ses réponses, de ses invitations (y compris celles sans fiche, retrouvées par l'empreinte d'e-mail), de son journal et des preuves ConsentEvent « team-profile-* » liées, en une transaction ; les fichiers photo (original privé et variantes publiques) sont supprimés AVANT la transaction, et un fichier qui résiste ne bloque pas l'effacement : il est journalisé et consigné dans la trace (chemins aléatoires, sans donnée personnelle), à supprimer à la main. Seule reste une ligne d'effacement sans donnée personnelle (dates de demande et de traitement, et chemins des fichiers photo non supprimés s'il y en a). Exception décidée par le propriétaire à la règle de non-suppression ; aucun effacement automatique.",
  },
  {
    modele: "TeamQuestionnaireSubmission",
    motif:
      "fiche collaborateur publiée sur le site. Effacement RÉEL sur demande, à la console (src/server/equipe/retrait/retrait.ts, effacerDefinitivement) : suppression de la fiche, de ses réponses, de ses invitations (y compris celles sans fiche, retrouvées par l'empreinte d'e-mail), de son journal et des preuves ConsentEvent « team-profile-* » liées, en une transaction ; les fichiers photo (original privé et variantes publiques) sont supprimés AVANT la transaction, et un fichier qui résiste ne bloque pas l'effacement : il est journalisé et consigné dans la trace (chemins aléatoires, sans donnée personnelle), à supprimer à la main. Seule reste une ligne d'effacement sans donnée personnelle (dates de demande et de traitement, et chemins des fichiers photo non supprimés s'il y en a). Exception décidée par le propriétaire à la règle de non-suppression ; aucun effacement automatique.",
  },
  {
    // Assistant de devis, fiche S17 — requalifié `dossier-client` AVANT l'allumage de S06.
    modele: "DevisAssistantBrouillon",
    motif:
      "brouillon de travail d'un devis, rattaché à une fiche par un simple lien `client_id` " +
      "(aucune coordonnée dans son contenu) ; jamais supprimé ni purgé (décision de Williams) : " +
      "un brouillon abandonné est mis à l'écart, pas effacé. Une demande qui vise un brouillon " +
      "précis est traitée à la main.",
  },
  {
    modele: "EnregistrementConsentement",
    motif:
      "preuve que l'enregistrement était licite (art. 17(3)(e)) ; conservée jusqu'à la fin " +
      "du dossier + 5 ans, puis purgée (ADR 0056). Supprimée avec les données du pilote.",
  },
  {
    // ADR 0063 — aucune colonne ne rattache un document à une personne :
    // l'effacement ciblé par adresse ne peut pas savoir quelle pièce la cite.
    modele: "DocumentProjet",
    motif:
      "pièce d'un projet d'entreprise, sans lien à une personne par une colonne ; jamais " +
      "supprimée automatiquement (ordre permanent), SAUF avec son projet par la purge des " +
      "données du pilote (fiches de test) et son rejeu, sous le drapeau d'effacement, " +
      "journalisée (`documents_projet`). Une demande qui vise une pièce précise est traitée " +
      "à la main, sous le même drapeau — seule voie que la base admet.",
  },
  {
    // 2026-10-27 — les ouvertures du lien : dates, nombre, étape. Ni adresse, ni IP, ni contenu ;
    // aucune colonne ne désigne la personne (le dirigeant n'y a pas même son code). Elles partent
    // avec leur questionnaire (cascade) ; jamais supprimées à part (aucune suppression ajoutée).
    modele: "QuestionnaireAvantAuditOuverture",
    motif:
      "les ouvertures du lien du questionnaire avant audit (dates, nombre, étape atteinte) : " +
      "aucune adresse, aucune IP, aucun contenu ; elles restent attachées au questionnaire.",
  },
  {
    // 2026-10-26 — le suivi du questionnaire avant audit : AUCUNE donnée personnelle (relances
    // demandées, date et lieu de l'audit écrits par Will, dates d'envoi). Ses courriers, eux,
    // portent l'empreinte du destinataire : anonymisés ci-dessus, jamais supprimés.
    modele: "QuestionnaireAvantAuditSuivi",
    motif:
      "le suivi des e-mails du questionnaire avant audit (relances demandées, date de l'audit) : " +
      "aucune donnée vous concernant, il reste attaché au questionnaire.",
  },
  {
    modele: "DocumentProjetContenu",
    motif:
      "les octets d'une pièce de `DocumentProjet` : même règle que la pièce (supprimés avant " +
      "elle par la purge du pilote).",
  },
  {
    // 2026-11-26 — changement d'IBAN après signature (plan apporteurs-changement-iban, lot 1).
    modele: "ApporteurChangementIban",
    motif:
      "preuve de la décision sur un changement de compte bancaire (qui a demandé, confirmé, validé ou refusé, et quand) : conservée comme les autofactures et les virements qu'elle justifie (art. 17(3)(b) et (e) RGPD, art. L.123-22 du code de commerce). Annuler la demande ouverte à l'effacement sera livré avec le lot « RGPD » du chantier, avant l'allumage ; la ligne n'est jamais supprimée.",
  },
  {
    // 2026-11-26 — changement d'IBAN après signature (plan apporteurs-changement-iban, lot 1).
    modele: "ApporteurChangementIbanRib",
    motif:
      "RIB joint à une demande de changement de compte : devenu la pièce RIB du dossier si la demande est validée ; si elle est refusée, expirée, annulée ou contestée, la durée de conservation n'est pas encore arrêtée (décision D-7, avis du délégué à la protection des données attendu ; fixée avec le lot « RGPD » du chantier, avant l'allumage), et le RIB peut être gardé comme preuve d'une tentative de fraude (art. 17(3)(e) RGPD).",
  },
  {
    // 2026-11-26 — changement d'IBAN après signature (plan apporteurs-changement-iban, lot 1).
    modele: "ApporteurIbanHistorique",
    motif:
      "comptes bancaires successifs de l'apporteur, conservés comme preuve du compte payé (art. 17(3)(b) RGPD, art. L.123-22 du code de commerce), en ajout seul.",
  },
  {
    // 2026-11-26 — changement d'IBAN après signature (plan apporteurs-changement-iban, lot 1).
    modele: "ApporteurVirementCompte",
    motif:
      "compte (empreinte et quatre derniers caractères, jamais l'IBAN) sur lequel chaque virement a été déclaré : preuve du paiement, conservée comme les autofactures (art. L.123-22 du code de commerce), en ajout seul.",
  },
  {
    // 2026-12-12 — changement d'adresse e-mail d'un apporteur (plan 2026-12-12, lots 1 et 2) : neutralisation par `neutraliserChangementsEmail` (retrait.ts, effacement RGPD).
    modele: "ApporteurChangementEmail",
    motif:
      "preuve de sécurité d'un changement d'adresse e-mail (qui l'a demandé, confirmé ou contesté, depuis quel appareil, et quand) : conservée parce qu'elle protège l'apporteur contre une prise de contrôle de son compte et la société contre une fraude sur les virements (art. 17(3)(e) RGPD). À l'effacement, les adresses chiffrées, leurs empreintes et les masques sont vidées (`efface_at` posé) ; la ligne n'est jamais supprimée.",
  },
  {
    // 2026-11-28 — avenant 2.8 (#2512, lot S1) : table créée vide, aucun écrivain encore.
    modele: "ApporteurAvenant",
    motif:
      "avenant au contrat et preuve de son acceptation (date, case cochée, empreinte du texte) : pièce contractuelle conservée comme le contrat signé " +
      "(art. 17(3)(b) et (e) RGPD, art. L.123-22 du code de commerce), en ajout et changement de statut seulement.",
  },
  {
    modele: "TeamPageAvenant",
    motif:
      "avenant au contrat et preuve de son acceptation (date, case cochée, empreinte du texte) : pièce contractuelle conservée comme le contrat signé " +
      "(art. 17(3)(b) et (e) RGPD, art. L.123-22 du code de commerce), en ajout et changement de statut seulement.",
  },
  {
    // 2026-12-16 — socle page provisoire : table créée vide, aucun écrivain encore.
    modele: "ApporteurPageProvisoireAccord",
    motif:
      "preuve du consentement à la page provisoire (date, case cochée, empreinte du texte, lieu choisi) : conservée pour démontrer le consentement " +
      "(art. 7.1 et 17(3)(e) RGPD) ; en ajout et changement de statut seulement, l'accord est retiré par `retire_at`, jamais supprimé.",
  },
  {
    // 2026-12-16 — socle suivi des demandes de page : table créée vide, aucun écrivain encore.
    modele: "TeamMemberSuivi",
    motif:
      "suivi commercial d'une demande d'entreprise (geste, choix, note, SIRET) : sert à établir la réservation et la commission d'un apport " +
      "(art. 17(3)(b) et (e) RGPD) ; la neutralisation de la note libre est livrée avec l'écran de suivi, avant le premier écrivain.",
  },
  {
    // 2026-12-16 — régime garde des demandes : table créée vide, aucun écrivain encore.
    modele: "ApporteurIndisponibilite",
    motif:
      "jours d'absence d'un apporteur (dates seulement, aucun texte libre) : ils servent à établir qu'une demande reçue pendant l'absence n'ouvre aucune commission " +
      "(art. 17(3)(b) et (e) RGPD) ; en ajout et annulation (`annulee_at`) seulement, jamais supprimés avant la fin du contrat.",
  },
  {
    // 2026-10-08 — SIRET de l'établissement d'un apporteur : comme son SIREN (gardé avec un contrat, retiré sinon).
    modele: "ApporteurReseauSiret",
    motif:
      "identifiant professionnel de l'établissement sous lequel vous avez apporté des affaires, gardé seulement s'il y a eu un contrat ou une commission : " +
      "il figure sur les autofactures émises en votre nom, que la loi impose de conserver " +
      "(art. L.123-22 du code de commerce, art. 17(3)(b) RGPD). Il est rendu par l'export.",
  },
  {
    // Candidatures, lot L3 (2026-10-08).
    modele: "JobApplicationInboundReply",
    motif:
      "réponse par e-mail d'un candidat : effacée avec sa candidature par " +
      "`effacerCandidaturesPour` (`candidature-rgpd.ts`, appelé par la même route), " +
      "par la cascade du dossier ET par l'empreinte de l'adresse.",
  },
  {
    // 2026-10-29 (lot A1) — `ClientTache` est NEUTRALISÉE (pas exception) : voir
    // `effacerCeQuiSuitLesPersonnes`. Les trois autres tables sont des données de la FICHE
    // d'entreprise, sans colonne qui les rattache à une personne.
    modele: "ClientNote",
    motif:
      "notes internes de la fiche d'entreprise (contenu chiffré) : aucune colonne ne les rattache " +
      "à une personne, donc l'effacement ciblé par adresse ne peut pas savoir lesquelles la " +
      "citent ; jamais supprimées automatiquement (ordre permanent), Will les corrige à la main " +
      "sur demande, comme un titre de projet (angle mort déclaré ci-dessus).",
  },
  {
    modele: "ClientProfil",
    motif:
      "responsable interne et archivage de la fiche d'entreprise : donnée de la fiche, aucune " +
      "donnée de la personne.",
  },
  {
    modele: "ClientEtiquette",
    motif:
      "étiquettes de classement de la fiche d'entreprise : donnée de la fiche, aucune donnée de " +
      "la personne.",
  },
  {
    // Tour France IA (2026-10-27) : VIDÉE (jamais supprimée) par `anonymiserDemandesTour`.
    modele: "TourDemande",
    motif:
      "vidée, non supprimée, par `anonymiserDemandesTour` (`features/tour-de-france/rgpd.ts`, " +
      "appelé par la route d'effacement) : nom, e-mail, téléphone, ville tapée, provenance et " +
      "repères de campagne remplacés ou retirés, empreintes retirées, clés de comptage remplacées " +
      "par une valeur opaque propre à la ligne ; la ligne et son drapeau « compte » restent pour " +
      "que le compteur d'une ville ne recule pas.",
  },
  {
    // Audit présentiel (2026-11-02, PR1) : journal en ajout seul, jamais supprimé (ordre permanent).
    modele: "AuditTerrainSession",
    motif:
      "relevé de l'audit sur place, chiffré, sans prénom (pseudonymes et postes), sans colonne " +
      "qui le rattache à une personne : l'effacement automatique ne les touche pas et ne les " +
      "supprime jamais (journal en ajout seul, triggers en base) ; l'alerte à l'opérateur sur " +
      "demande d'effacement N'EXISTE PAS ENCORE (à coder en PR2/PR3) ; d'ici là Will traite " +
      "à la main, sous le drapeau d'effacement.",
  },
  {
    // Audit présentiel (2026-11-02, PR1) : journal en ajout seul, jamais supprimé (ordre permanent).
    modele: "AuditTerrainEvenement",
    motif:
      "relevé de l'audit sur place, chiffré, sans prénom (pseudonymes et postes), sans colonne " +
      "qui le rattache à une personne : l'effacement automatique ne les touche pas et ne les " +
      "supprime jamais (journal en ajout seul, triggers en base) ; l'alerte à l'opérateur sur " +
      "demande d'effacement N'EXISTE PAS ENCORE (à coder en PR2/PR3) ; d'ici là Will traite " +
      "à la main, sous le drapeau d'effacement.",
  },
  {
    // Devis à formules, lot 4 (2026-11-06) : le fait `commande.signee`, rangé avec l'acceptation.
    modele: "ConsoleCommande",
    motif:
      "copie du choix signé (société, nom et fonction du signataire, formule, montants), rangée " +
      "dans la même transaction que l'acceptation du devis : preuve contractuelle, conservée " +
      "comme la signature qu'elle copie (art. 17(3)(e)) ; jamais supprimée automatiquement " +
      "(ordre permanent) et protégée par un déclencheur qui refuse modification du contenu et " +
      "suppression. Aucune adresse IP, aucun lien de signature. Toute demande d'effacement est " +
      "traitée à la main par Will.",
  },
  {
    // Audit présentiel (2026-11-02, PR1) : journal en ajout seul, jamais supprimé (ordre permanent).
    modele: "AuditTerrainRapport",
    motif:
      "relevé de l'audit sur place, chiffré, sans prénom (pseudonymes et postes), sans colonne " +
      "qui le rattache à une personne : l'effacement automatique ne les touche pas et ne les " +
      "supprime jamais (journal en ajout seul, triggers en base) ; l'alerte à l'opérateur sur " +
      "demande d'effacement N'EXISTE PAS ENCORE (à coder en PR2/PR3) ; d'ici là Will traite " +
      "à la main, sous le drapeau d'effacement.",
  },
  {
    modele: "CollaboratorReview",
    motif:
      "table créée par le socle des avis (lot L0), vide : aucun écran ni aucun worker ne l'alimente encore ; son effacement (art. 17) est livré avec le lot RGPD du chantier avis (L12), avant l'ouverture du moindre formulaire d'avis par invitation.",
  },
  {
    modele: "ReviewInvitation",
    motif:
      "table créée par le socle des avis (lot L0), vide : aucun écran ni aucun worker ne l'alimente encore ; son effacement (art. 17) est livré avec le lot RGPD du chantier avis (L12), avant l'ouverture du moindre formulaire d'avis par invitation.",
  },
  {
    modele: "ApporteurReseauOpposition",
    motif:
      "opposition conservée à l'effacement : elle est la preuve que la personne a refusé l'animation du réseau, et la ligne ne porte ni nom ni adresse (identifiant, date, source).",
  },
  {
    modele: "CrmReseauDementi",
    motif:
      "démenti d'une présentation, conservé à l'effacement : la ligne ne contient aucune coordonnée, seulement la référence de la présentation, dont l'effacement remplace le nom et l'e-mail par un marqueur et vide les autres coordonnées.",
  },
  {
    // M-CH1 (2026-12-26) : table créée par migration seule ; le traitement réel vient avec son écrivain.
    modele: "ChallengePrimeVersement",
    motif:
      "versement d'une prime de challenge : pièce d'argent à conserver (art. L.123-22 du code de commerce) ; la ligne ne porte ni nom ni coordonnée.",
  },
  {
    modele: "VenteOrigine",
    motif:
      "origine d'une vente, rattachée à une facture et conservée avec elle (art. L.123-22 du code de commerce) ; à l'effacement de l'apporteur, la preuve et le motif (texte libre) sont vidés.",
  },
  {
    modele: "ChallengeHistorique",
    motif:
      "journal en ajout seul des écritures sur une prime, une vente, un réglage ou une enveloppe (identifiants, champs changés, motif pris dans une liste fermée : aucun nom ni texte libre), preuve d'une pièce d'argent (art. L.123-22 du code de commerce).",
  },
  {
    modele: "ChallengeEnveloppe",
    motif:
      "budget annuel d'un bloc de primes : un montant global, aucune donnée d'apporteur (identifiant interne de l'auteur et motif sans nom).",
  },
  // M-CH2 (2026-12-26) : quatre tables créées par migration seule ; le traitement réel vient avec leur écrivain.
  {
    modele: "ChallengeAcceptation",
    motif:
      "acceptation d'un règlement : preuve gardée avec la prime (art. L.123-22 du code de commerce), sans nom ni adresse ; l'empreinte d'adresse IP est vidée et datée.",
  },
  {
    modele: "ChallengeMandatFacture",
    motif:
      "accord pour faire la facture d'une prime : preuve gardée avec la pièce comptable (art. L.123-22 du code de commerce), sans nom ni adresse ; l'empreinte d'adresse IP est vidée et datée.",
  },
  {
    modele: "PresentationContact",
    motif:
      "lien « présenté par » : la ligne est gardée, sans coordonnée ; à l'effacement d'une des deux personnes son identifiant est vidé et le lien est coupé (couperPresentations).",
  },
  {
    modele: "ChallengeRemiseLot",
    motif:
      "lot remis à la place d'une prime : pièce comptable à conserver (art. L.123-22 du code de commerce) ; l'adresse de livraison est vidée et datée, un lot pas encore commandé est refusé ; la preuve de remise, chiffrée, est gardée avec la pièce.",
  },
  {
    modele: "ChallengeDecisionJournee",
    motif:
      "décision motivée sur le calcul d'une prime, conservée avec elle (art. L.123-22 du code de commerce) ; exportée avec le dossier du réseau ; à l'effacement, la ligne reste et son motif (texte libre) est remplacé.",
  },
  {
    // Espace client entreprise (ADR 0086, lot L2) : aucun code ne crée d'accès. Le lot qui invite (L4)
    // doit brancher ici le retrait (`retireMotif: "effacement"`) et la révocation, puis retirer ces trois
    // exceptions ; `la-fusion-coupe-les-acces-de-l-espace-client.spec.ts` l'y oblige.
    modele: "EspaceClientMembre",
    motif:
      "aucun nom ni adresse en clair dans la ligne (le nom est dans `client_contacts`, pseudonymisé ici) ; " +
      "l'empreinte à clé de l'adresse invitée y est, comme dans `client_contact_adresses` qui la garde " +
      "aussi ; aucun accès ne peut encore être créé ; le retrait à l'effacement est livré avec " +
      "l'invitation (lot L4).",
  },
  {
    modele: "EspaceClientLien",
    motif:
      "dates et empreinte d'un jeton, aucune donnée nominative ; aucun lien ne peut encore être créé ; " +
      "la révocation à l'effacement est livrée avec l'invitation (lot L4).",
  },
  {
    modele: "EspaceClientSession",
    motif:
      "dates et empreinte d'un jeton, aucune donnée nominative ; aucune session ne peut encore être " +
      "ouverte ; la révocation à l'effacement est livrée avec l'invitation (lot L4).",
  },
];

// ═════════════════════════════════════════════════════════════════════════════
// CONSERVATION CODÉE DU DOSSIER CLIENT (chantier visio, PR 8 ; B1, ADR 0056)
//
// 🛑 Depuis le 2026-10-07 (Will : « coupe tous les effacements »), ces
// fonctions ne sont PLUS planifiées : `retention-purge-worker.ts` ne les
// appelle plus (garde `aucun-effacement-automatique-de-personnes.spec.ts`).
// Elles restent ici, inchangées, sans appelant automatique (seul module qui
// pose le drapeau d'effacement). Les échéances sont calculées par
// `src/server/visio/conservation.ts` à partir de `CONSERVATION_VISIO`, les
// durées que la notice publique écrit en toutes lettres.
//
// 🔑 AUCUNE PIÈCE LÉGALE N'EST TOUCHÉE : devis, factures, conventions et
// e-mails émis ne sont LUS que comme ancres de date (garde
// `src/content/__tests__/une-piece-qualiopi-n-est-jamais-purgee.spec.ts`).
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Supprime les SEGMENTS de transcription des enregistrements commencés avant
 * `avant` (12 mois). Le compte rendu validé et les faits restent : c'est la
 * transcription intégrale, qui porte le plus de paroles, qui part la première.
 */
export async function purgerSegmentsAnciens(
  avant: Date,
): Promise<{ readonly segments: number; readonly transcriptions: number }> {
  return executerSousDrapeauEffacement(prisma, async (tx) => {
    const transcriptions = await tx.transcription.findMany({
      where: { segmentsSupprimesLe: null, enregistrement: { debut: { lt: avant } } },
      select: { id: true },
    });
    const ids = transcriptions.map((t) => t.id);
    if (ids.length === 0) return { segments: 0, transcriptions: 0 };
    const segments = await tx.transcriptionSegment.findMany({
      where: { transcriptionId: { in: ids } },
      select: { transcriptionId: true, ordre: true },
    });
    await tx.transcriptionSegment.deleteMany({ where: { transcriptionId: { in: ids } } });
    await tx.transcription.updateMany({
      where: { id: { in: ids } },
      data: { segmentsSupprimesLe: new Date() },
    });
    await journaliserEffacements(
      tx,
      "transcription_segments",
      segments.map((s) => `${s.transcriptionId}:${s.ordre}`),
      "conservation",
    );
    return { segments: segments.length, transcriptions: ids.length };
  });
}

/**
 * Supprime les versions REMPLACÉES ou REJETÉES d'un compte rendu créées avant
 * `avant` (90 jours). La version validée n'est jamais visée. Les faits qui la
 * citaient perdent le lien (clé `SetNull`), pas leur contenu.
 */
export async function purgerVersionsComptesRendus(
  avant: Date,
): Promise<{ readonly comptesRendus: number }> {
  return executerSousDrapeauEffacement(prisma, async (tx) => {
    const cibles = await tx.compteRendu.findMany({
      where: { statut: { in: ["remplace", "rejete"] }, createdAt: { lt: avant } },
      select: { id: true },
    });
    const ids = cibles.map((c) => c.id);
    await tx.compteRendu.deleteMany({ where: { id: { in: ids } } });
    await journaliserEffacements(tx, "comptes_rendus", ids, "conservation");
    return { comptesRendus: ids.length };
  });
}

export interface PurgeDossiersResultat {
  /** Fiches dont la conservation est échue. */
  readonly fiches: number;
  /** Rencontres jamais rattachées, échues. */
  readonly rencontresOrphelines: number;
  readonly faits: number;
  readonly comptesRendus: number;
  readonly questions: number;
  readonly emailsSuivi: number;
}

const PURGE_DOSSIERS_VIDE: PurgeDossiersResultat = {
  fiches: 0,
  rencontresOrphelines: 0,
  faits: 0,
  comptesRendus: 0,
  questions: 0,
  emailsSuivi: 0,
};

/** Échéance de conservation de chaque fiche qui a un dossier (lecture seule). */
export async function lireEcheancesDesFiches(): Promise<Map<string, Date | null>> {
  const [rencontres, tenues, faits, factures, devis, fusions] = await Promise.all([
    prisma.rencontre.groupBy({
      by: ["clientId"],
      where: { clientId: { not: null } },
      _max: { debutPrevu: true, debutReel: true, createdAt: true },
    }),
    prisma.rencontre.groupBy({
      by: ["clientId"],
      where: { clientId: { not: null }, statut: "tenu" },
      _max: { debutPrevu: true, debutReel: true },
    }),
    prisma.fait.groupBy({
      by: ["clientId"],
      where: { clientId: { not: null } },
      _max: { constateLe: true },
    }),
    prisma.factureFormation.groupBy({
      by: ["clientId"],
      where: { clientId: { not: null }, emiseAt: { not: null } },
      _max: { emiseAt: true },
    }),
    prisma.devis.groupBy({
      by: ["clientId"],
      where: { acceptedAt: { not: null } },
      _max: { acceptedAt: true },
    }),
    prisma.clientFusion.findMany({
      where: { defaiteLe: null },
      select: { absorbeId: true, absorbantId: true },
    }),
  ]);
  const max = (...d: ReadonlyArray<Date | null | undefined>): Date | null =>
    d.reduce<Date | null>((m, x) => (x && (!m || x > m) ? x : m), null);

  const vide: AncresDossier = {
    derniereRencontre: null,
    derniereRencontreTenue: null,
    dernierFait: null,
    derniereFacture: null,
    dernierDevisAccepte: null,
  };
  const ancres = new Map<string, AncresDossier>();
  const maj = (id: string | null, patch: Partial<AncresDossier>): void => {
    if (!id) return;
    ancres.set(id, { ...(ancres.get(id) ?? vide), ...patch });
  };
  for (const r of rencontres)
    maj(r.clientId, {
      derniereRencontre: max(r._max.debutReel, r._max.debutPrevu, r._max.createdAt),
    });
  for (const r of tenues)
    maj(r.clientId, { derniereRencontreTenue: max(r._max.debutReel, r._max.debutPrevu) });
  for (const f of faits) maj(f.clientId, { dernierFait: f._max.constateLe });
  // Facture et devis ne comptent que pour une fiche qui A un dossier (rencontre
  // ou fait) : une fiche de facturation sans dossier n'a rien à purger ici.
  for (const f of factures)
    if (f.clientId && ancres.has(f.clientId)) maj(f.clientId, { derniereFacture: f._max.emiseAt });
  for (const d of devis)
    if (ancres.has(d.clientId)) maj(d.clientId, { dernierDevisAccepte: d._max.acceptedAt });

  const propres = new Map<string, Date | null>();
  for (const [id, a] of ancres) propres.set(id, finConservationDossier(a));
  const absorbeePar = new Map(fusions.map((f) => [f.absorbeId, f.absorbantId]));
  return echeancesAvecFusions(propres, absorbeePar);
}

/** Vide le dossier de fiches et de rencontres données, sous le drapeau. */
async function viderDossier(
  tx: Prisma.TransactionClient,
  clientIds: readonly string[],
  rencontreIds: readonly string[],
): Promise<Omit<PurgeDossiersResultat, "fiches" | "rencontresOrphelines">> {
  // 1. Les faits d'abord (ils retiennent les questions par une clé RESTRICT) :
  //    contenu vidé, statut `efface` — le journal de chaque fait reste.
  const faits = await tx.fait.findMany({
    where: {
      statut: { not: "efface" },
      OR: [{ clientId: { in: [...clientIds] } }, { rencontreId: { in: [...rencontreIds] } }],
    },
    select: { id: true },
  });
  const faitIds = faits.map((f) => f.id);
  await tx.fait.updateMany({
    where: { id: { in: faitIds } },
    data: { ...FAIT_CONTENU_VIDE, statut: "efface" },
  });
  await journaliserFaitsEffaces(tx, faitIds, null);
  await journaliserEffacements(tx, "faits", faitIds, "conservation");
  await tx.preRemplissage.updateMany({
    where: { faitId: { in: faitIds } },
    data: PRE_REMPLISSAGE_VIDE,
  });

  // 2. Les questionnaires : texte et réponse vidés (une question peut rester
  //    citée comme source d'un fait vidé — la ligne demeure).
  const questionnaires = await tx.questionnaireCadrage.findMany({
    where: { clientId: { in: [...clientIds] } },
    select: { id: true },
  });
  const questions = await tx.questionnaireQuestion.updateMany({
    where: { questionnaireId: { in: questionnaires.map((q) => q.id) }, NOT: { texte: "" } },
    data: QUESTION_VIDEE,
  });

  // 3. Les e-mails de suivi : corps pré-rempli vidé, lien supprimé (le
  //    message envoyé vit dans `email_outbox`, sous sa propre conservation).
  const emails = await tx.emailSuivi.findMany({
    where: { rencontreId: { in: [...rencontreIds] } },
    select: { id: true },
  });
  const emailIds = emails.map((e) => e.id);
  await tx.preRemplissage.updateMany({
    where: { cible: "email_suivi", cibleId: { in: emailIds } },
    data: PRE_REMPLISSAGE_VIDE,
  });
  await tx.emailSuivi.deleteMany({ where: { id: { in: emailIds } } });

  // 4. Les comptes rendus, toutes versions. Les citations sont dans les faits,
  //    vidés au 1 : elles partent avec le compte rendu.
  const comptesRendus = await tx.compteRendu.findMany({
    where: { rencontreId: { in: [...rencontreIds] } },
    select: { id: true },
  });
  const crIds = comptesRendus.map((c) => c.id);
  await tx.compteRendu.deleteMany({ where: { id: { in: crIds } } });
  await journaliserEffacements(tx, "comptes_rendus", crIds, "conservation");

  return {
    faits: faitIds.length,
    comptesRendus: crIds.length,
    questions: questions.count,
    emailsSuivi: emailIds.length,
  };
}

/**
 * Efface le contenu des dossiers dont la conservation est ÉCHUE à
 * `maintenant` : prospect 3 ans, client 5 ans, fiche absorbée ancrée sur
 * l'absorbante, rencontre jamais rattachée à sa date + 3 ans.
 *
 * Ce qui reste : la fiche entreprise et les personnes (régies par
 * l'effacement art. 17 et la relation commerciale), les journaux, les
 * rencontres elles-mêmes (dates, participants) et les preuves d'accord —
 * supprimées ensemble 5 ans plus tard par `purgerPreuvesAccordEchues`.
 */
export async function purgerDossiersVisioEchus(maintenant: Date): Promise<PurgeDossiersResultat> {
  const echeances = await lireEcheancesDesFiches();
  const echus = [...echeances]
    .filter(([, fin]) => fin !== null && fin.getTime() <= maintenant.getTime())
    .map(([id]) => id);

  const orphelines = await prisma.rencontre.findMany({
    where: { clientId: null },
    select: { id: true, debutPrevu: true, debutReel: true, createdAt: true },
  });
  const orphelinesEchues = orphelines
    .filter(
      (r) =>
        finConservationRencontreOrpheline(r.debutReel ?? r.debutPrevu ?? r.createdAt).getTime() <=
        maintenant.getTime(),
    )
    .map((r) => r.id);

  if (echus.length === 0 && orphelinesEchues.length === 0) return PURGE_DOSSIERS_VIDE;

  return executerSousDrapeauEffacement(prisma, async (tx) => {
    const rencontresDesFiches = await tx.rencontre.findMany({
      where: { clientId: { in: echus } },
      select: { id: true },
    });
    const r = await viderDossier(tx, echus, [
      ...rencontresDesFiches.map((x) => x.id),
      ...orphelinesEchues,
    ]);
    return { fiches: echus.length, rencontresOrphelines: orphelinesEchues.length, ...r };
  });
}

/**
 * Supprime les PREUVES D'ACCORD dont la conservation est échue : fin du
 * dossier + 5 ans (art. 17(3)(e) : elles établissent que l'enregistrement
 * était licite, et se gardent tant qu'une réclamation peut naître).
 *
 * - `enregistrement_consentements` : ancrées sur la fiche de leur rencontre,
 *   ou sur la rencontre elle-même si elle n'a jamais été rattachée ;
 * - `consent_events` « enregistrement-visio-annonce » : ces lignes ne portent
 *   qu'une empreinte d'adresse, sans lien vers une rencontre. On retient la
 *   durée la PLUS LONGUE possible (client : 5 ans + 5 ans après l'annonce),
 *   jamais la plus courte : purger trop tôt détruirait une preuve dont on
 *   peut avoir besoin (angle mort déclaré : un prospect voit sa preuve gardée
 *   jusqu'à 2 ans de plus que sa durée) ;
 * - RGPD-02 (vérification finale du 30/09) : la RENCONTRE elle-même, à la même
 *   échéance, avec ou sans preuve. Son titre et ses participants (nom affiché,
 *   empreinte d'adresse) restaient sans limite ; ses participants, son suivi
 *   et ses enregistrements partent en cascade (clés `ON DELETE CASCADE`), ses
 *   faits déjà vidés perdent le lien (`SET NULL`). Journalisée (`rencontres`,
 *   `conservation`) pour le rejeu après restauration. Test
 *   `la-fin-de-conservation-efface-la-rencontre-et-ses-participants`.
 */
export async function purgerPreuvesAccordEchues(maintenant: Date): Promise<{
  readonly preuves: number;
  readonly annonces: number;
  readonly rencontres: number;
}> {
  const echeances = await lireEcheancesDesFiches();
  const preuves = await prisma.enregistrementConsentement.findMany({
    select: { id: true, rencontreId: true, survenuLe: true },
  });
  const rencontres = await prisma.rencontre.findMany({
    select: { id: true, clientId: true, debutPrevu: true, debutReel: true, createdAt: true },
  });
  const parRencontre = new Map(rencontres.map((r) => [r.id, r]));

  /** Échéance des preuves d'une rencontre : fin de son dossier + 5 ans (`null` : aucune). */
  const finDesPreuves = (r: (typeof rencontres)[number] | undefined, repli: Date): Date | null => {
    const finDossier = r?.clientId
      ? (echeances.get(r.clientId) ?? null)
      : finConservationRencontreOrpheline(r ? (r.debutReel ?? r.debutPrevu ?? r.createdAt) : repli);
    return finDossier === null ? null : finConservationPreuve(finDossier);
  };
  const echue = (fin: Date | null): boolean =>
    fin !== null && fin.getTime() <= maintenant.getTime();

  const aSupprimer = preuves
    .filter((p) => echue(finDesPreuves(parRencontre.get(p.rencontreId), p.survenuLe)))
    .map((p) => p.id);
  const rencontresEchues = rencontres
    .filter((r) => echue(finDesPreuves(r, r.createdAt)))
    .map((r) => r.id);

  const limiteAnnonces = plusAns(
    maintenant,
    -(CONSERVATION_VISIO.clientAns + CONSERVATION_VISIO.preuvesApresDossierAns),
  );

  // Ménage : la participation peut être le seul lien vers une ancienne adresse d'un contact opposé
  // ou effacé. Lue avant la transaction, écrite dedans.
  const participants =
    rencontresEchues.length === 0
      ? []
      : await prisma.rencontreParticipant.findMany({
          where: { rencontreId: { in: rencontresEchues }, contactId: { not: null } },
          distinct: ["contactId"],
          select: { contactId: true },
        });
  let traces: LigneTrace[][] = [];
  if (participants.length > 0) {
    try {
      traces = await preparerTraces(
        participants
          .flatMap((x) => x.contactId ?? [])
          .map((contactId) => ({
            depart: { contactId },
            regle: "si_interdite" as const,
            origine: "fin_conservation",
            cibleId: contactId,
            sansSuivi: "refuser" as const,
          })),
      );
    } catch (err) {
      journaliserTraceImpossible("fin de conservation", err);
      throw new ErreurTraceNonPreparee(MESSAGE_MENAGE_REFUSE);
    }
  }

  return executerSousDrapeauEffacement(prisma, async (tx) => {
    await ecrireTrace(tx, traces.flat());
    const p = await tx.enregistrementConsentement.deleteMany({ where: { id: { in: aSupprimer } } });
    const a = await tx.consentEvent.deleteMany({
      where: {
        formRef: CONSENT_FORM_REFS.enregistrementVisioAnnonce,
        occurredAt: { lt: limiteAnnonces },
      },
    });
    const r = await tx.rencontre.deleteMany({ where: { id: { in: rencontresEchues } } });
    await journaliserEffacements(tx, "rencontres", rencontresEchues, "conservation");
    return { preuves: p.count, annonces: a.count, rencontres: r.count };
  });
}

export interface RejeuResultat {
  /** Lignes du journal lues. */
  readonly lues: number;
  /** Cibles encore présentes (restaurées) : ré-effacées, ou à ré-effacer à blanc. */
  readonly reappliquees: number;
  /** E-mails reçus « non rangés » à remettre à l'écart (compris dans `reappliquees`). */
  readonly emailsNonRangesAEcarter: number;
  /**
   * E-mails « non rangés » de ces mêmes empreintes, laissés VISIBLES : reçus après la demande, ou trace dont
   * l'origine ne prouve pas qu'ils avaient été écartés. À regarder à la main ; hors `reappliquees`.
   */
  readonly emailsNonRangesAVerifier: number;
  /** Empreintes d'effacement lues (journal, marques, traces) : à 0, un « 0 cible revenue » ne prouve rien. */
  readonly empreintesEffacementLues: number;
  /** E-mails écrits à la main dont l'adresse est indéchiffrable : non touchés, à traiter à la main. */
  readonly emailsManuelsIllisibles: number;
  /** Personnes d'essai gardées par le rejeu (visées par un e-mail écrit à la main). */
  readonly personnesPiloteGardees: number;
  /** Projets du pilote gardés : visés par un e-mail écrit à la main. */
  readonly projetsPiloteGardes: number;
}

/** Motifs pour lesquels l'effacement d'un compte rendu a TOUJOURS été une suppression. */
const MOTIFS_SUPPRESSION_COMPTE_RENDU: ReadonlySet<MotifEffacement> = new Set<MotifEffacement>([
  "conservation",
  "pilote",
]);

/**
 * REJOUE le journal des effacements après une restauration de la base.
 *
 * Une sauvegarde prise avant un effacement ramène la personne ; sans ce rejeu,
 * elle réapparaîtrait en silence. Chaque ligne est réappliquée comme
 * l'effacement d'origine l'a faite (vider, pseudonymiser ou supprimer), de
 * façon IDEMPOTENTE : une cible déjà effacée ne compte pas.
 *
 * Comptes rendus : l'opération d'origine se lit dans le motif.
 *   · `conservation` (versions à 90 jours, dossier échu) et `pilote` : ils
 *     avaient été SUPPRIMÉS, ils le sont de nouveau ;
 *   · `art17`, `art17_cible`, `retrait` : supprimés si la personne effacée
 *     était la SEULE interlocutrice côté client, sinon vidés et passés
 *     `a_regenerer` — même règle (`rencontresOuSeuleVoixClient`) et mêmes
 *     données (`COMPTE_RENDU_A_REGENERER`) que `effacerCibleParAdresses`.
 *
 * Personnes effacées (art. 17) : on refait aussi ce qui ne se journalise pas
 * ligne à ligne mais se retrouve à partir d'elles, par les MÊMES fonctions que
 * l'effacement : `effacerCeQuiSuitLesPersonnes` (questions, e-mails de suivi,
 * rôles dans les projets) et `pseudonymiserPersonnes` (participations, fiche),
 * puis leurs adresses.
 *
 * Rencontres journalisées `conservation` (fin des preuves, RGPD-02) :
 * supprimées de nouveau, leurs participants et enregistrements en cascade.
 *
 * Pilote : `supprimerDonneesPilote`, la fonction de `purgerPilote`, sur les
 * rencontres, projets et personnes journalisés `pilote` et sur les fiches
 * inscrites dans `clients_test_interne` (faits par fiche ET par rencontre,
 * questionnaires par fiche, preuves d'accord par rencontre).
 *
 * E-mails reçus « non rangés » (`emails_non_ranges`) : remis à l'écart aussi pour une personne SANS fiche,
 * d'après `email_oppositions` et `empreintes_interdites` (`empreintesDEffacement`). Ces deux tables vivent
 * dans la base restaurée : R33 les fait réinjecter AVANT le rejeu, et `empreintesEffacementLues` dit
 * combien d'empreintes ont été lues. Seuls les messages reçus AVANT la demande sont écartés, et seulement pour
 * une demande prouvée (`ORIGINES_QUI_ECARTENT`) ; les autres restent visibles, comptés à part.
 *
 * ANGLES MORTS DÉCLARÉS (repris dans R33) :
 *   · `eraseEmailTracesForEmail` (sans appelant dans le site) écarte les e-mails « non rangés » sans poser de
 *     trace à elle : lancée seule, son écart n'est pas rejoué ;
 *   · une adresse effacée une SECONDE fois par `effacerCibleParAdresses` garde la date de sa première trace :
 *     les messages reçus entre les deux restent visibles et sont comptés « à vérifier » ;
 *   · les AUTRES mises à l'écart d'une demande (`ecarter-au-lieu-d-effacer.ts` : lettre, contacts de la page
 *     guide, rapports avant audit, espace client, « présenté par ») ne passent pas par ce journal et ne sont
 *     pas rejouées : refaire le geste « Mettre une adresse à l'écart » de la console ;
 *   · un texte libre qui nommerait la personne (titre de projet, note de
 *     fiche `client_notes`, intitulé d'une tâche qui n'est pas rattachée à
 *     elle) n'est pas réécrit : une note ou un intitulé de tâche, Will le
 *     corrige à la main ;
 *   · une participation SANS fiche personne (rendez-vous « à classer »,
 *     retrouvée à l'origine par sa seule empreinte d'adresse) n'est pas
 *     journalisée : son nom affiché revient. Ses segments et ses faits, eux,
 *     sont journalisés et repartent ; un compte rendu dont elle était la seule
 *     voix est alors VIDÉ au lieu d'être supprimé (aucun contenu ne revient) ;
 *   · les questions et e-mails de suivi vidés par la fin de conservation d'un
 *     dossier ne sont pas journalisés : c'est la purge de nuit
 *     (`purgerDossiersVisioEchus`), qui recalcule les mêmes échéances sur les
 *     dates restaurées, qui les ré-efface ;
 *   · une purge du pilote qui n'a trouvé ni rencontre, ni projet, ni personne
 *     n'a laissé aucune ligne au journal : ses faits et questionnaires ne sont
 *     pas rejoués (données de test : relancer `purgerPilote` suffit).
 *
 * `appliquer = false` (défaut du script) : compte seulement, n'écrit rien.
 * Procédure : `docs/runbooks/R33-disaster-recovery-cold-start.md`, étape
 * « Rejouer les effacements » ; script `scripts/rgpd-rejouer-effacements.ts`.
 */
export async function rejouerEffacements(
  options: { readonly appliquer?: boolean } = {},
): Promise<RejeuResultat> {
  const lignes = await prisma.effacementJournal.findMany({
    orderBy: { le: "asc" },
    select: { tableCible: true, ligneId: true, motif: true, le: true },
  });
  const ids = (cible: CibleEffacement): string[] => [
    ...new Set(lignes.filter((l) => l.tableCible === cible).map((l) => l.ligneId)),
  ];
  const pilote = new Set(lignes.filter((l) => l.motif === "pilote").map((l) => l.ligneId));
  const faits = ids("faits");
  const citations = ids("faits_citation");
  const segments = ids("transcription_segments").map((l) => {
    const [transcriptionId = "", ordre = ""] = l.split(":");
    return { transcriptionId, ordre: Number(ordre) };
  });
  const comptesRendus = ids("comptes_rendus");
  const crSupprimesALOrigine = new Set(
    lignes
      .filter(
        (l) => l.tableCible === "comptes_rendus" && MOTIFS_SUPPRESSION_COMPTE_RENDU.has(l.motif),
      )
      .map((l) => l.ligneId),
  );
  const crToujoursSupprimes = comptesRendus.filter((id) => crSupprimesALOrigine.has(id));
  const crDesPersonnes = comptesRendus.filter((id) => !crSupprimesALOrigine.has(id));
  const contacts = ids("client_contacts");
  const rencontresPilote = ids("rencontres").filter((id) => pilote.has(id));
  // RGPD-02 : rencontres supprimées à la fin de conservation de leurs preuves.
  // Filtrées sur LEUR motif, pas sur « pas pilote » : un motif ajouté demain
  // pour la table `rencontres` ne serait pas rejoué comme une échéance.
  const conservation = new Set(
    lignes
      .filter((l) => l.tableCible === "rencontres" && l.motif === "conservation")
      .map((l) => l.ligneId),
  );
  const rencontresEchues = ids("rencontres").filter((id) => conservation.has(id));
  const projetsPilote = ids("projets").filter((id) => pilote.has(id));
  const documentsPilote = ids("documents_projet").filter((id) => pilote.has(id));
  const contactsPilote = contacts.filter((id) => pilote.has(id));
  const contactsEffaces = contacts.filter((id) => !pilote.has(id));
  // Date du dernier effacement de chaque personne (les lignes sont lues de la plus ancienne à la plus récente).
  const contactsEffacesLe = new Map(
    lignes
      .filter((l) => l.tableCible === "client_contacts" && !pilote.has(l.ligneId))
      .map((l) => [l.ligneId, l.le] as const),
  );
  // Fiche F1b : e-mails écrits à la main neutralisés (`<id>` = adresse, `<id>:contenu` = contenu seul).
  const emailsManuelsJournalises = ids("emails_manuels");
  const emailsManuelsDestinataire = emailsManuelsJournalises.filter((i) => !i.endsWith(":contenu"));
  const emailsManuelsContenu = emailsManuelsJournalises
    .filter((i) => i.endsWith(":contenu"))
    .map((i) => i.slice(0, -":contenu".length));
  // Envois Zoho écrits à la main : lignes neutralisées, retrouvées par leur identifiant au journal.
  const envoisZohoJournalises = ids("emails_zoho_envoyes");
  // Corbeille d'envoi (plan 39-3) : lignes neutralisées, retrouvées par leur identifiant au journal.
  const outboxJournalises = ids("email_outbox");
  const unePurgePiloteAEuLieu =
    rencontresPilote.length + projetsPilote.length + contactsPilote.length > 0;

  type Lecteur = Pick<
    Prisma.TransactionClient,
    | "fait"
    | "transcriptionSegment"
    | "compteRendu"
    | "clientContact"
    | "clientTestInterne"
    | "rencontre"
    | "projet"
    | "documentProjet"
    | "rencontreParticipant"
    | "questionnaireCadrage"
    | "questionnaireQuestion"
    | "emailSuivi"
    | "projetContact"
    | "clientTache"
    | "enregistrementConsentement"
    | "emailManuel"
    | "emailManuelPieceJointe"
    | "espaceClientMembre"
    | "clientContactAdresse"
    | "emailZohoEnvoye"
    | "emailNonRange"
    | "emailOpposition"
    | "empreinteInterdite"
    | "emailOutbox"
    | "effacementJournal"
    | "$queryRaw"
  >;

  /** Lignes d'e-mails écrits à la main du journal, encore à neutraliser (même prédicat que l'écriture). */
  const emailsManuelsANeutraliser = async (
    db: Lecteur,
  ): Promise<{
    readonly destinataire: LigneEmailManuelANeutraliser[];
    readonly contenu: LigneEmailManuelANeutraliser[];
    /** Adresse indéchiffrable : ligne intacte, comptée à part (jamais « à réappliquer »). */
    readonly illisibles: number;
  }> => {
    const lire = async (idsLus: string[]): Promise<LigneEmailManuelANeutraliser[]> =>
      idsLus.length === 0
        ? []
        : db.emailManuel.findMany({
            where: { id: { in: idsLus } },
            select: SELECTION_EMAIL_MANUEL,
          });
    const aTraiter = (await lire(emailsManuelsDestinataire)).filter(
      (l) => !emailManuelDejaNeutralise(l, "destinataire"),
    );
    const destinataire = aTraiter.filter((l) => adresseDeLaLigne(l) !== null);
    const illisibles = aTraiter.length - destinataire.length;
    const contenu = (await lire(emailsManuelsContenu)).filter(
      (l) => !emailManuelDejaNeutralise(l, "contenu"),
    );
    return { destinataire, contenu, illisibles };
  };

  /** Personnes d'essai gardées : e-mail écrit à la main ou accès à l'espace client (jamais une levée). */
  const personnesGardees = async (db: Lecteur): Promise<Set<string>> =>
    personnesPiloteAGarder(db, contactsPilote);
  const projetsGardes = async (db: Lecteur): Promise<Set<string>> =>
    projetsPiloteAvecEmailManuel(db, projetsPilote);

  /** Périmètre du pilote : celui de `purgerPilote`, rencontres/projets/personnes lus au journal. */
  const perimetrePilote = async (db: Lecteur): Promise<PerimetrePilote> => ({
    clientIds: unePurgePiloteAEuLieu
      ? (await db.clientTestInterne.findMany({ select: { clientId: true } })).map((f) => f.clientId)
      : [],
    rencontreIds: rencontresPilote,
    projetIds: projetsPilote,
    contactIds: contactsPilote,
    documentIds: documentsPilote,
  });

  /** Participations des personnes effacées (celles qui portent leur fiche). */
  const participationsEffacees = async (db: Lecteur): Promise<string[]> =>
    (
      await db.rencontreParticipant.findMany({
        where: { contactId: { in: contactsEffaces } },
        select: { id: true },
      })
    ).map((p) => p.id);

  /** Comptes rendus art. 17 / retrait : à supprimer (seule voix client) ou à vider. */
  const trierComptesRendus = async (
    db: Lecteur,
  ): Promise<{ readonly supprimer: string[]; readonly vider: string[] }> => {
    const presents = await db.compteRendu.findMany({
      where: { id: { in: crDesPersonnes } },
      select: { id: true, rencontreId: true },
    });
    const seule = new Set(
      await rencontresOuSeuleVoixClient(
        db,
        [...new Set(presents.map((c) => c.rencontreId))],
        new Set(await participationsEffacees(db)),
      ),
    );
    return {
      supprimer: presents.filter((c) => seule.has(c.rencontreId)).map((c) => c.id),
      vider: presents.filter((c) => !seule.has(c.rencontreId)).map((c) => c.id),
    };
  };

  const compter = async (
    db: Lecteur,
  ): Promise<{
    readonly reappliquees: number;
    readonly emailsNonRanges: { readonly aEcarter: number; readonly aVerifier: number };
    /** Le même ensemble sert au compte et à l'écriture. */
    readonly empreintes: EmpreintesDEffacement;
  }> => {
    const cr = await trierComptesRendus(db);
    const p = await perimetrePilote(db);
    const gardees = await personnesGardees(db);
    const gardes = await projetsGardes(db);
    const emails = await emailsManuelsANeutraliser(db);
    const questionnaires = (
      await db.questionnaireCadrage.findMany({
        where: { contactDestinataireId: { in: contactsEffaces } },
        select: { id: true },
      })
    ).map((q) => q.id);
    const envoisZoho = await compterEnvoisZohoANeutraliser(
      db,
      contactsEffaces,
      envoisZohoJournalises,
    );
    const empreintes = await empreintesDEffacement(db, contactsEffacesLe);
    const emailsNonRanges = await compterEmailsNonRangesDuRejeu(db, empreintes);
    const nombres = await Promise.all([
      db.fait.count({ where: { id: { in: faits }, statut: { not: "efface" } } }),
      db.fait.count({
        where: {
          id: { in: citations },
          OR: [{ citation: { not: null } }, { confirmationCitation: { not: null } }],
        },
      }),
      segments.length === 0 ? 0 : db.transcriptionSegment.count({ where: { OR: segments } }),
      db.compteRendu.count({ where: { id: { in: crToujoursSupprimes } } }),
      cr.supprimer.length,
      db.compteRendu.count({
        where: { id: { in: cr.vider }, NOT: { contenu: COMPTE_RENDU_A_REGENERER.contenu } },
      }),
      db.clientContact.count({
        where: { id: { in: contactsEffaces }, NOT: { nom: CONTACT_PSEUDONYMISE.nom } },
      }),
      db.rencontreParticipant.count({
        where: {
          contactId: { in: contactsEffaces },
          NOT: { nomAffiche: PARTICIPANT_PSEUDONYMISE.nomAffiche },
        },
      }),
      db.questionnaireQuestion.count({
        where: { questionnaireId: { in: questionnaires }, NOT: { texte: QUESTION_VIDEE.texte } },
      }),
      db.emailSuivi.count({ where: { contactId: { in: contactsEffaces } } }),
      db.projetContact.count({ where: { contactId: { in: contactsEffaces } } }),
      db.clientTache.count({ where: { contactId: { in: contactsEffaces } } }),
      // Pilote : exactement ce que `supprimerDonneesPilote` supprime.
      db.fait.count({
        where: {
          OR: [
            { clientId: { in: [...p.clientIds] } },
            { rencontreId: { in: [...p.rencontreIds] } },
          ],
        },
      }),
      db.enregistrementConsentement.count({
        where: { rencontreId: { in: [...p.rencontreIds] } },
      }),
      db.questionnaireCadrage.count({ where: { clientId: { in: [...p.clientIds] } } }),
      db.rencontre.count({ where: { id: { in: [...p.rencontreIds] } } }),
      db.documentProjet.count({
        where: {
          OR: [{ projetId: { in: [...p.projetIds] } }, { id: { in: [...p.documentIds] } }],
        },
      }),
      db.projet.count({ where: { id: { in: p.projetIds.filter((id) => !gardes.has(id)) } } }),
      db.clientContact.count({
        where: { id: { in: p.contactIds.filter((id) => !gardees.has(id)) } },
      }),
      db.rencontre.count({ where: { id: { in: rencontresEchues } } }),
      db.emailOutbox.count({ where: { id: { in: outboxJournalises }, effaceLe: null } }),
      // Adresses des personnes effacées (39-4) : revenues avec la sauvegarde, `effaceLe` nul.
      db.clientContactAdresse.count({
        where: { contactId: { in: contactsEffaces }, effaceLe: null },
      }),
    ]);
    return {
      reappliquees:
        nombres.reduce((a, b) => a + b, 0) +
        emails.destinataire.length +
        emails.contenu.length +
        envoisZoho +
        emailsNonRanges.aEcarter,
      emailsNonRanges,
      empreintes,
    };
  };

  if (!options.appliquer) {
    const emails = await emailsManuelsANeutraliser(prisma);
    const bilan = await compter(prisma);
    return {
      lues: lignes.length,
      reappliquees: bilan.reappliquees,
      emailsNonRangesAEcarter: bilan.emailsNonRanges.aEcarter,
      emailsNonRangesAVerifier: bilan.emailsNonRanges.aVerifier,
      empreintesEffacementLues: bilan.empreintes.toutes.length,
      emailsManuelsIllisibles: emails.illisibles,
      personnesPiloteGardees: (await personnesGardees(prisma)).size,
      projetsPiloteGardes: (await projetsGardes(prisma)).size,
    };
  }

  return executerSousDrapeauEffacement(prisma, async (tx) => {
    // Toutes les fiches, une seule fois, avant le reste (ADR 0086).
    await verrouillerFichesDesPersonnes(tx, contacts);
    const bilan = await compter(tx);
    const cr = await trierComptesRendus(tx);
    const perimetre = await perimetrePilote(tx);
    const participantIds = await participationsEffacees(tx);
    await tx.fait.updateMany({
      where: { id: { in: faits }, statut: { not: "efface" } },
      data: { ...FAIT_CONTENU_VIDE, statut: "efface" },
    });
    await tx.fait.updateMany({
      where: { id: { in: citations } },
      data: { citation: null, confirmationCitation: null },
    });
    if (segments.length > 0) await tx.transcriptionSegment.deleteMany({ where: { OR: segments } });
    // Comptes rendus : l'opération d'origine, lue dans le motif (voir plus haut).
    await tx.compteRendu.deleteMany({
      where: { id: { in: [...crToujoursSupprimes, ...cr.supprimer] } },
    });
    await tx.compteRendu.updateMany({
      where: { id: { in: cr.vider }, NOT: { contenu: COMPTE_RENDU_A_REGENERER.contenu } },
      data: COMPTE_RENDU_A_REGENERER,
    });
    // Données du pilote : la fonction de `purgerPilote`, telle quelle.
    await supprimerDonneesPilote(tx, perimetre);
    // Fin de conservation (RGPD-02) : la rencontre part, le reste en cascade.
    await tx.rencontre.deleteMany({ where: { id: { in: rencontresEchues } } });
    // Personnes effacées (art. 17) : les fonctions de `effacerCibleParAdresses`.
    await effacerCeQuiSuitLesPersonnes(tx, contactsEffaces);
    await pseudonymiserPersonnes(tx, participantIds, contactsEffaces);
    // Envois Zoho écrits à la main : les adresses de la personne, relues AVANT leur retrait (elles
    // reviennent avec la sauvegarde), puis neutralisation par empreintes.
    const adressesEffacees =
      contactsEffaces.length === 0
        ? []
        : await tx.clientContactAdresse.findMany({
            where: { contactId: { in: contactsEffaces } },
            select: { emailHash: true },
          });
    await neutraliserEnvoisZohoParEmpreintes(
      adressesEffacees.map((a) => a.emailHash),
      tx,
      // Rejeu : dans la transaction du rejeu ; les lignes absentes du journal y sont inscrites.
      { journaliser: false, rattraperJournal: true, dansTransaction: true },
    );
    // Lignes journalisées à l'origine (retrouvées par leur identifiant, adresse ou non) : rejouées.
    if (envoisZohoJournalises.length > 0 && (await tableEnvoisZohoPresente(tx))) {
      await tx.emailZohoEnvoye.updateMany({
        where: { id: { in: envoisZohoJournalises }, effaceLe: null },
        data: { ...DONNEES_ZOHO_NEUTRALISEES, effaceLe: new Date() },
      });
    }
    // E-mails reçus « non rangés » : remis à l'écart, avec ou sans fiche (`empreintesDEffacement`).
    await rejouerEcartEmailsNonRanges(tx, bilan.empreintes.demandes);
    // Corbeille d'envoi (39-3) : lignes journalisées rejouées (fonction hors section conservation).
    await rejouerNeutralisationCorbeille(tx, outboxJournalises);
    await neutraliserAdressesDe(tx, contactsEffaces);
    // Relancée après la neutralisation (même raison que dans `effacerCibleParAdresses`) ; idempotente.
    await neutraliserEnvoisZohoParEmpreintes(
      adressesEffacees.map((a) => a.emailHash),
      tx,
      // Rejeu : dans la transaction du rejeu ; les lignes absentes du journal y sont inscrites.
      { journaliser: false, rattraperJournal: true, dansTransaction: true },
    );
    // E-mails écrits à la main (fiche F1b) : adresse reprise par déchiffrement ; illisible = intacte.
    const emails = await emailsManuelsANeutraliser(tx);
    const resultatDestinataire = await neutraliserLignesEmailsManuels(
      tx,
      emails.destinataire,
      "destinataire",
      (l) => {
        const a = adresseDeLaLigne(l);
        return a === null
          ? null
          : [...new Set([a.trim(), normalizeEmail(a)])].filter((x) => x !== "");
      },
    );
    const resultatContenu = await neutraliserLignesEmailsManuels(
      tx,
      emails.contenu,
      "contenu",
      () => [],
    );
    // Pièces jointes : même traitement dans les deux modes (nom neutralisé).
    const piecesIds = [...resultatDestinataire.modifies, ...resultatContenu.modifies];
    if (piecesIds.length > 0) {
      await tx.emailManuelPieceJointe.updateMany({
        where: { emailManuelId: { in: piecesIds } },
        data: { nomFichier: NOM_PIECE_JOINTE_EFFACE },
      });
    }
    return {
      lues: lignes.length,
      reappliquees: bilan.reappliquees,
      emailsNonRangesAEcarter: bilan.emailsNonRanges.aEcarter,
      emailsNonRangesAVerifier: bilan.emailsNonRanges.aVerifier,
      empreintesEffacementLues: bilan.empreintes.toutes.length,
      emailsManuelsIllisibles: emails.illisibles,
      personnesPiloteGardees: (await personnesGardees(tx)).size,
      projetsPiloteGardes: (await projetsGardes(tx)).size,
    };
  });
}

// ═════════════════════════════════════════════════════════════════════════════
// RÉSEAU D'APPORTEURS — démarrage manuel (2026-10-05)
//
// · Personne PRÉSENTÉE : ses coordonnées sont remplacées par le marqueur d'effacement ;
//   la présentation reste (entreprise, SIREN, dates), car elle fonde le droit à
//   commission de l'apporteur.
// · APPORTEUR : les octets de ses pièces sont supprimés. S'il a un contrat contresigné
//   ou des commissions, son identité de facturation est CONSERVÉE (contrat, relevés et
//   autofactures : art. L.123-22 du code de commerce, art. 17(3)(b)) ; sinon, toutes
//   ses données personnelles sont effacées et son dossier est fermé.
// ═════════════════════════════════════════════════════════════════════════════

export interface EraseReseauApporteurResult {
  apporteur: "aucun" | "efface" | "conserve_obligation_legale";
  presentationsAnonymisees: number;
  /**
   * Lignes de l'historique de connexions MISES À L'ÉCART (colonnes descriptives vidées, ligne gardée).
   * ⚠️ Nombre à REMONTER à Will par l'appelant : rien n'est supprimé, il décide de la suite.
   */
  connexionsMisesAEcart?: number;
  /** Présent et vrai : dossier gardé parce que le PDF du contrat manque. ⚠️ À signaler à la direction. */
  contratSansPdf?: true;
}

/** Auteur d'un complément après effacement : aucun apporteur (la colonne n'admet pas le vide). */
const AUTEUR_DETACHE = "00000000-0000-0000-0000-000000000000";

/** Clôt d'abord les propositions en attente, puis applique `donnees`. Aucune ligne n'est supprimée. */
async function mettreALEcartLesComplements(
  where: { apporteurId: string } | { presentationId: { in: string[] } },
  donnees: { apporteurId: string } | { valeur: null },
): Promise<void> {
  try {
    // La valeur part dans la même écriture que la clôture : jamais de ligne en attente et sans valeur.
    await prisma.presentationComplement.updateMany({
      where: { ...where, statut: "propose" },
      data: { ...donnees, statut: "refuse", decideLe: new Date() },
    });
    await prisma.presentationComplement.updateMany({
      where: { ...where, statut: { not: "propose" } },
      data: donnees,
    });
  } catch (err) {
    // Table pas encore migrée (fenêtre app/worker) : rien à mettre à l'écart.
    if ((err as { code?: unknown } | null)?.code !== "P2021") throw err;
  }
}

/** Marqueur d'une copie de contact effacée : la colonne n'admet pas le vide. */
const CHARGE_EFFACEE = "[effacé]";

/** La personne d'une copie, telle que figée à l'envoi. */
type PersonneCopiee = {
  email?: unknown;
  telephone?: unknown;
  nom?: unknown;
  prenom?: unknown;
};

const texteOuNul = (v: unknown): string | null => (typeof v === "string" ? v : null);

/** Les copies transmises que `retient` reconnaît, lues par lots. */
async function copiesPortant(
  retient: (p: PersonneCopiee) => boolean,
): Promise<{ id: string; apporteurId: string; listeId: string; interlocuteurId: string | null }[]> {
  const trouvees: Awaited<ReturnType<typeof copiesPortant>> = [];
  for (let apres: string | undefined; ;) {
    const lot = await prisma.apporteurTransmission.findMany({
      where: { effaceLe: null, NOT: { chargeChiffree: CHARGE_EFFACEE } },
      orderBy: { id: "asc" },
      take: 500,
      ...(apres ? { cursor: { id: apres }, skip: 1 } : {}),
      select: {
        id: true,
        apporteurId: true,
        listeId: true,
        interlocuteurId: true,
        chargeChiffree: true,
      },
    });
    for (const { chargeChiffree, ...t } of lot) {
      try {
        const lu = JSON.parse(decryptPii(chargeChiffree)) as { personne?: PersonneCopiee };
        if (lu.personne && retient(lu.personne)) trouvees.push(t);
      } catch {
        // Copie illisible : rien à y reconnaître.
      }
    }
    if (lot.length < 500) return trouvees;
    apres = lot.at(-1)!.id;
  }
}

const aCetteAdresse = (emailHash: string) => (p: PersonneCopiee) =>
  typeof p.email === "string" && hashEmailForLookup(p.email) === emailHash;

/**
 * Les copies qui portent ce NUMÉRO sous un nom qui répond à celui cherché : la fiche a pu changer de
 * numéro depuis l'envoi. Sans nom, rien : un numéro peut être un standard partagé. Lecture seule.
 */
export async function copiesAuNumero({ phoneHash, nom }: { phoneHash: string; nom: string }) {
  const voulu = { prenom: null, nom: nom.trim() };
  if (!voulu.nom) return [];
  return copiesPortant(
    (p) =>
      typeof p.telephone === "string" &&
      empreinteTelephone(p.telephone) === phoneHash &&
      peutEtreLaMeme(voulu, { prenom: texteOuNul(p.prenom), nom: texteOuNul(p.nom) }),
  );
}

/** Vide les copies désignées, et elles seules : aucune fiche n'est touchée. */
export async function viderCopiesTransmises(
  where: Prisma.ApporteurTransmissionWhereInput,
  effaceLe: Date = new Date(),
): Promise<void> {
  await prisma.apporteurTransmission.updateMany({
    where: { ...where, effaceLe: null },
    data: {
      chargeChiffree: CHARGE_EFFACEE,
      empreinte: "0".repeat(64),
      dernierCode: null,
      etat: "retiree",
      effaceLe,
    },
  });
}

/** Les apporteurs qui gardent une copie transmise portant cette adresse. Lecture seule. */
export async function apporteursAvecCopieDe(emailHash: string): Promise<string[]> {
  const lignes = await copiesPortant(aCetteAdresse(emailHash));
  return [...new Set(lignes.map((l) => l.apporteurId))];
}

/**
 * Effacement par ADRESSE : la même personne peut être notée ailleurs avec son seul numéro. Une fois ses
 * fiches vidées, plus rien ne relierait ce numéro à sa demande, et le contact partirait au CRM. Ces
 * autres fiches sont donc DATÉES « bloquées » avant : rien n'y est effacé, rien n'en partira.
 */
async function bloquerAuMemeNumero(
  fiches: readonly {
    id: string;
    nom: string | null;
    prenom: string | null;
    phoneHash: string | null;
    effaceLe: Date | null;
  }[],
  bloqueLe: Date,
): Promise<void> {
  for (const f of fiches) {
    if (!f.phoneHash || f.effaceLe) continue;
    const autres = await prisma.apporteurListeInterlocuteur.findMany({
      where: { phoneHash: f.phoneHash, id: { not: f.id }, bloqueLe: null, effaceLe: null },
      select: { id: true, nom: true, prenom: true, modifieLe: true },
    });
    for (const a of autres.filter((x) => peutEtreLaMeme(f, x))) {
      // `modifieLe` ne dit que les saisies de l'apporteur : le blocage ne le déplace pas.
      await prisma.apporteurListeInterlocuteur.updateMany({
        where: { id: a.id, bloqueLe: null, effaceLe: null },
        data: { bloqueLe, modifieLe: a.modifieLe },
      });
    }
  }
}

/**
 * « Ma liste » et carnet : CHAQUE colonne saisie est vidée et la ligne datée, aucune ligne ne disparaît.
 * Les empreintes (e-mail, téléphone, copie transmise) sont vidées AUSSI : aucun contrôle d'opposition ne
 * s'appuie dessus, les garder ne servirait qu'à reconnaître la personne. La transmission passe à
 * « retiree » : plus aucun envoi ne la prendra. Table pas encore migrée (fenêtre app/worker) : rien.
 *
 * Trois cibles : la personne notée (`emailHash`), tout le carnet d'un apporteur, ou, à SA demande
 * (`features/apporteurs-reseau/carnet/service`), une fiche (`id`) ou une entreprise (`listeId`).
 * La liste elle-même n'est vidée que pour le carnet entier.
 */
export async function viderListeEtCarnet(
  cible:
    | { apporteurId: string }
    | { apporteurId: string; id: string }
    | { apporteurId: string; listeId: string }
    | { emailHash: string }
    | { phoneHash: string },
): Promise<void> {
  const effaceLe = new Date();
  const tolerer = (err: unknown) => {
    if ((err as { code?: unknown } | null)?.code !== "P2021") throw err;
  };
  try {
    // Les transmissions d'abord : pour une personne, elles se retrouvent par ses fiches de carnet, dont
    // l'empreinte est vidée juste après.
    const fiches =
      "emailHash" in cible || "phoneHash" in cible
        ? await prisma.apporteurListeInterlocuteur.findMany({
            where: cible,
            select: { id: true, nom: true, prenom: true, phoneHash: true, effaceLe: true },
          })
        : null;
    if ("emailHash" in cible) await bloquerAuMemeNumero(fiches ?? [], effaceLe);
    // Une transmission désigne sa fiche par `interlocuteurId`, et son entreprise par `listeId`.
    const transmissions =
      "emailHash" in cible || "phoneHash" in cible
        ? { interlocuteurId: { in: (fiches ?? []).map((f) => f.id) } }
        : "id" in cible
          ? { apporteurId: cible.apporteurId, interlocuteurId: cible.id }
          : cible;
    const viderCopies = (where: Prisma.ApporteurTransmissionWhereInput) =>
      viderCopiesTransmises(where, effaceLe);
    await viderCopies(transmissions);
    if ("emailHash" in cible)
      // L'adresse a pu changer sur la fiche après l'envoi : la copie figée porte encore l'ancienne.
      await viderCopies({
        id: { in: (await copiesPortant(aCetteAdresse(cible.emailHash))).map((c) => c.id) },
      });
    await prisma.apporteurListeInterlocuteur.updateMany({
      where: { ...cible, effaceLe: null },
      data: {
        prenom: null,
        nom: null,
        fonction: null,
        emailChiffre: null,
        telephoneChiffre: null,
        emailHash: null,
        phoneHash: null,
        effaceLe,
      },
    });
    // Une seconde fois, fiches vidées : une copie figée pendant l'effacement est vidée aussi.
    await viderCopies(transmissions);
  } catch (err) {
    tolerer(err);
  }
  if (!("apporteurId" in cible) || "id" in cible || "listeId" in cible) return;
  try {
    // Lignes retirées comprises : elles portent encore le nom et la ville.
    await prisma.apporteurListe.updateMany({
      where: { ...cible, effaceLe: null },
      data: {
        denomination: null,
        siren: null,
        siret: null,
        codePostal: null,
        ville: null,
        siteWeb: null,
        estMedia: false,
        note: null,
        effaceLe,
      },
    });
  } catch (err) {
    tolerer(err);
  }
}

export async function eraseReseauApporteurForEmail(
  email: string,
): Promise<EraseReseauApporteurResult> {
  await tracerAvantEffacement([email], "apporteur_adresse");
  const empreinte = hashEmailForLookup(email);
  if (!empreinte) return { apporteur: "aucun", presentationsAnonymisees: 0 };
  // Coordonnées séparées (prénom, nom de famille, adresse) : la ligne est ANONYMISÉE, jamais supprimée.
  // Les identifiants se lisent AVANT l'effacement de l'empreinte d'e-mail qui les désigne.
  const aAnonymiser = await prisma.presentationEntreprise.findMany({
    where: { personneEmailHash: empreinte },
    select: { id: true },
  });
  if (aAnonymiser.length > 0) {
    try {
      await prisma.presentationCoordonnees.updateMany({
        where: { presentationId: { in: aAnonymiser.map((l) => l.id) } },
        data: { personnePrenom: null, personneNomFamille: null, adresse: null },
      });
    } catch (err) {
      // Table pas encore migrée (fenêtre app/worker) : rien à anonymiser.
      if ((err as { code?: unknown } | null)?.code !== "P2021") throw err;
    }
  }
  // Les demandes liées à ces présentations (atteintes par l'empreinte de la personne) : journal d'appel neutralisé.
  if (aAnonymiser.length > 0) {
    await neutraliserAppelsDesDemandes({ presentationId: { in: aAnonymiser.map((l) => l.id) } });
    // « Compléter » : les valeurs proposées sur ces entreprises sont vidées, les lignes restent.
    const ids = aAnonymiser.map((l) => l.id);
    await mettreALEcartLesComplements({ presentationId: { in: ids } }, { valeur: null });
  }
  const donneesPresentation = {
    personneNom: ERASED_PLACEHOLDER,
    personneEmail: ERASED_PLACEHOLDER,
    personneTelephone: null,
    personneFonction: null,
    personneEmailHash: null,
    besoin: null,
  };
  let presentations: { count: number };
  try {
    // Le code de réservation (lien de rendez-vous) désigne la déclaration : il est effacé avec elle.
    presentations = await prisma.presentationEntreprise.updateMany({
      where: { personneEmailHash: empreinte },
      data: { ...donneesPresentation, codeReservation: null },
    });
  } catch (err) {
    // Colonne pas encore migrée (fenêtre app/worker) : on anonymise sans elle.
    if ((err as { code?: unknown } | null)?.code !== "P2022") throw err;
    presentations = await prisma.presentationEntreprise.updateMany({
      where: { personneEmailHash: empreinte },
      data: donneesPresentation,
    });
  }
  // La personne inscrite dans le carnet d'un apporteur, qu'elle soit apporteur elle-même ou non.
  await viderListeEtCarnet({ emailHash: empreinte });
  // Une seconde fois, présentation désormais marquée : une proposition écrite entre-temps est vidée aussi.
  if (aAnonymiser.length > 0) {
    const ids = aAnonymiser.map((l) => l.id);
    await mettreALEcartLesComplements({ presentationId: { in: ids } }, { valeur: null });
  }
  const a = await prisma.apporteurReseau.findUnique({
    where: { emailHash: empreinte },
    select: {
      id: true,
      submissionId: true,
      signeParSocieteAt: true,
      contratCle: true,
      contratSigneCle: true,
      noteInterne: true,
      _count: { select: { commissions: true } },
    },
  });
  if (!a) return { apporteur: "aucun", presentationsAnonymisees: presentations.count };
  // « Présenté par » : qu'il ait présenté ou été présenté, dossier conservé ou non, le lien est coupé. Le côté
  // « présentateur » passe en second : il a besoin de `presentateur_id` pour retrouver ses lignes.
  // Par la candidature AUSSI : le dossier peut ne pas être rattaché, ou son adresse avoir changé.
  await couperPresentations(
    { OR: [{ presenteId: a.id }, ...(a.submissionId ? [{ submissionId: a.submissionId }] : [])] },
    { presenteId: null, submissionId: null },
  );
  await couperPresentations({ presentateurId: a.id }, { presentateurId: null, codeLien: null });
  // Dossier conservé (contrat) : sans ceci son lien resterait actif et de nouvelles lignes le désigneraient.
  await prisma.apporteurCarteCode.updateMany({
    where: { apporteurId: a.id, desactiveLe: null },
    data: { desactiveLe: new Date() },
  });
  // File d'attente du réseau : une déclaration effacée ne doit ni rester premier rang, ni
  // recevoir d'e-mail (l'adresse est remplacée par le marqueur, en clair), ni bloquer les tiers.
  // On l'éteint, on ne la supprime pas. Table absente (fenêtre app/worker) : rien à éteindre.
  try {
    const file = (
      prisma as unknown as {
        declarationEnAttente?: {
          updateMany: (a: {
            where: { apporteurId: string; statut: { in: string[] } };
            data: { statut: string; clotureeAt: Date };
          }) => Promise<unknown>;
        };
      }
    ).declarationEnAttente;
    await file?.updateMany({
      where: { apporteurId: a.id, statut: { in: ["en_attente", "informee"] } },
      data: { statut: "eteinte", clotureeAt: new Date() },
    });
  } catch (err) {
    if ((err as { code?: unknown } | null)?.code !== "P2021") throw err;
  }
  // Sa liste et son carnet, dossier conservé ou non : aucune obligation légale ne les impose.
  await viderListeEtCarnet({ apporteurId: a.id });
  // « Compléter » : l'auteur est détaché, le contenu (sur l'entreprise, sans personne) reste.
  await mettreALEcartLesComplements({ apporteurId: a.id }, { apporteurId: AUTEUR_DETACHE });
  // Historique de connexions à son espace (lot 7) : « on ne purge pas les personnes ». La demande
  // d'effacement MET À L'ÉCART les lignes (empreinte d'IP, appareil, système, navigateur, pays et
  // ville vidés, `allegee_at` posé), elle ne les SUPPRIME PAS ; l'appelant alerte Will avec le nombre.
  // Table absente (fenêtre app/worker) : rien à mettre à l'écart.
  let connexionsMisesAEcart = 0;
  try {
    const r = await prisma.apporteurConnexion.updateMany({
      where: { apporteurId: a.id, allegeeAt: null },
      data: {
        ipHash: null,
        appareil: null,
        systeme: null,
        navigateur: null,
        pays: null,
        ville: null,
        allegeeAt: new Date(),
      },
    });
    connexionsMisesAEcart = r.count;
  } catch (err) {
    if ((err as { code?: unknown } | null)?.code !== "P2021") throw err;
  }
  // Les messages reçus de l'apporteur (e-mails, demandes d'aide) : supprimés dans tous les cas,
  // aucune obligation légale ne les impose (contrairement aux autofactures).
  await prisma.apporteurMessageRecu.deleteMany({
    where: { OR: [{ apporteurId: a.id }, { fromEmailHash: empreinte }] },
  });
  // Retours (suggestion, difficulté, retour client) : « on ne purge pas les personnes ». Le texte, le sujet et
  // le résumé sont vidés et la ligne datée ; le type, l'état et les dates restent, sans nom.
  // Table pas encore migrée (fenêtre app/worker) : rien à vider.
  try {
    await prisma.apporteurRetour.updateMany({
      where: { apporteurId: a.id },
      data: {
        texteChiffre: "",
        sujet: SUJET_EFFACE,
        resumeApporteur: null,
        visibleApporteur: false,
        messageRecuId: null,
        majAt: new Date(),
      },
    });
  } catch (err) {
    if ((err as { code?: unknown } | null)?.code !== "P2021") throw err;
  }
  // Vérifications d'entreprise (article 3.5) : les numéros sont vidés et la ligne datée ; la réponse et la
  // date restent, sans dire quelle entreprise. Table pas encore migrée (fenêtre app/worker) : rien à vider.
  try {
    await prisma.apporteurVerification.updateMany({
      where: { apporteurId: a.id, effaceeAt: null },
      data: { siren: null, siret: null, effaceeAt: new Date() },
    });
  } catch (err) {
    if ((err as { code?: unknown } | null)?.code !== "P2021") throw err;
  }
  // Appels de relance « À appeler » : « on ne purge pas les personnes ». Les notes (texte libre) et le nom
  // de l'auteur sont neutralisés ; la ligne (date, décision, joint ou non) reste, sans donnée personnelle.
  // Table pas encore migrée (fenêtre app/worker) : rien à neutraliser.
  try {
    await prisma.apporteurAppel.updateMany({
      where: { apporteurId: a.id },
      data: { notes: null, parNom: null },
    });
  } catch (err) {
    if ((err as { code?: unknown } | null)?.code !== "P2021") throw err;
  }
  // Journal des déclarations d'appel : SES lignes seulement (par son identifiant). Personne jointe, note et motif de
  // contrôle (chiffrés) remis à NULL ; la ligne reste. Table ou colonne pas encore migrée : rien à neutraliser.
  try {
    await prisma.teamMemberDemandeAppel.updateMany({
      where: { apporteurId: a.id },
      data: JOURNAL_APPEL_NEUTRALISE,
    });
  } catch (err) {
    if (!CODES_MIGRATION_PAS_JOUEE.has(String((err as { code?: unknown } | null)?.code))) throw err;
  }
  // Primes de challenge (lot I, #2464) : « on ne purge pas les personnes ». Une prime à valider ou refusée
  // sans commission est mise à l'écart (jamais supprimée) ; validée, à reprendre ou reprise : pièce comptable, gardée.
  try {
    await prisma.challengePrime.updateMany({
      where: { apporteurId: a.id, statut: { in: ["a_valider", "refusee"] }, commissionId: null },
      data: { statut: "refusee", motif: "effacement RGPD", decideeAt: new Date() },
    });
  } catch (err) {
    // Table pas encore migrée (fenêtre app/worker) : rien à mettre à l'écart.
    if ((err as { code?: unknown } | null)?.code !== "P2021") throw err;
  }
  // Acceptations de règlement (lot 5-E1) : la preuve est gardée ; seule l'empreinte d'adresse IP est vidée,
  // une fois (`ipVideeLe: null` : la date du premier effacement ne se réécrit jamais).
  try {
    await prisma.challengeAcceptation.updateMany({
      where: { apporteurId: a.id, ipVideeLe: null },
      data: { ipHash: null, ipVideeLe: new Date() },
    });
  } catch (err) {
    if ((err as { code?: unknown } | null)?.code !== "P2021") throw err;
  }
  // Accord pour faire la facture d'une prime : la preuve est gardée, seule l'empreinte d'adresse IP est vidée.
  try {
    await prisma.challengeMandatFacture.updateMany({
      where: { apporteurId: a.id, ipVideeLe: null },
      data: { ipHash: null, ipVideeLe: new Date() },
    });
  } catch (err) {
    if ((err as { code?: unknown } | null)?.code !== "P2021") throw err;
  }
  // Correction d'une prime et décisions sur ses Journées (lot 5-D12) : montants, codes, dates et décision
  // restent ; les deux motifs, texte libre, sont remplacés (la base exige un motif non vide).
  try {
    await prisma.challengePrime.updateMany({
      where: { apporteurId: a.id, correctionMotif: { not: null } },
      data: { correctionMotif: MOTIF_EFFACEMENT_RGPD },
    });
    await prisma.challengeDecisionJournee.updateMany({
      where: { apporteurId: a.id },
      data: { motif: MOTIF_EFFACEMENT_RGPD },
    });
  } catch (err) {
    // Table ou colonne pas encore migrée (fenêtre app/worker) : rien à neutraliser.
    if (!CODES_MIGRATION_PAS_JOUEE.has(String((err as { code?: unknown } | null)?.code))) throw err;
  }
  // Origine de ses ventes (lot 5-C1) : la ligne reste avec la facture ; preuve et motif sont vidés.
  await viderOriginesVentes(a.id);
  // Compléments encore à valider : mis à l'écart de même (versés ou engagés : pièces d'argent, gardés). Une prime
  // déjà validée reste due telle quelle, et porte la marque de l'effacement : le constat ne crée ensuite plus aucun
  // complément de lui-même, il alerte l'équipe une fois et une personne décide.
  try {
    const primes = await prisma.challengePrime.findMany({
      where: { apporteurId: a.id },
      select: { id: true, statut: true, motif: true },
    });
    for (const p of primes) {
      if (p.statut !== "validee" && p.statut !== "a_reprendre") continue;
      if ((p.motif ?? "").includes(MOTIF_EFFACEMENT_RGPD)) continue;
      await prisma.challengePrime.updateMany({
        where: { id: p.id },
        // Ajoutée à la fin : le début du motif dit au constat si la prime a été gardée.
        data: {
          motif: p.motif
            ? `${p.motif.slice(0, 280)} (${MOTIF_EFFACEMENT_RGPD})`
            : MOTIF_EFFACEMENT_RGPD,
        },
      });
    }
    if (primes.length > 0)
      await prisma.challengePrimeVersement.updateMany({
        where: {
          primeId: { in: primes.map((p) => p.id) },
          statut: "a_valider",
          commissionId: null,
        },
        data: { statut: "refusee", motif: MOTIF_EFFACEMENT_RGPD, decideeAt: new Date() },
      });
  } catch (err) {
    const code = (err as { code?: unknown } | null)?.code;
    if (code !== "P2021" && code !== "P2022") throw err;
  }
  // Lots des primes (5-G1) : pièces gardées ; adresse de livraison vidée.
  await neutraliserLotsDe(a.id);
  // Opposition « réseau » (`apporteur_reseau_opposition`) : GARDÉE, dossier conservé ou non. Motif : c'est la
  // preuve que la personne a refusé l'animation du réseau, et la ligne ne porte ni nom ni adresse (identifiant,
  // date, source). La supprimer rouvrirait des envois qu'elle a refusés. Aucune écriture ici.
  // Annonces de challenge (fiche A1) : « on ne purge pas les personnes ». La ligne ne porte ni nom ni adresse (un
  // identifiant et l'issue d'un envoi) : elle est GARDÉE, comme les primes. Elle est aussi la barrière « une seule
  // fois » : la supprimer ne retirerait aucune donnée personnelle et rouvrirait un envoi. Aucune écriture ici.
  // Factures reçues (lot 4-F1) : une facture conforme ou retirée est une pièce comptable, gardée dix ans. Refusée
  // ou pas encore contrôlée : fichier et motif vidés, et les fichiers notés au journal pour suppression à la main.
  // Sans commission, aucune facture ne peut exister : rien n'est lu.
  if (a._count.commissions > 0)
    try {
      const sansValeur = {
        apporteurId: a.id,
        statut: { in: ["a_controler", "refusee"] },
      };
      const lues = await prisma.apporteurFactureRecue.findMany({
        where: { ...sansValeur, cleR2: { not: null } },
        select: { cleR2: true },
      });
      // Les fichiers déposés sans ligne (saisie refusée après le dépôt) sont notés au journal : réunis ici.
      const sansLigne = await prisma.activityLog.findMany({
        where: {
          action: "prime.facture_fichier_sans_ligne",
          targetType: "apporteur",
          targetId: a.id,
        },
        select: { changes: true },
      });
      const fichiers = [
        ...lues.map((f) => f.cleR2),
        ...sansLigne.flatMap((l) => (l.changes as { fichiers?: string[] } | null)?.fichiers ?? []),
      ];
      if (fichiers.length > 0) {
        await prisma.activityLog.create({
          data: {
            action: "prime.facture_fichiers_a_supprimer",
            targetType: "apporteur",
            targetId: a.id,
            changes: { fichiers },
          },
        });
        await prisma.apporteurFactureRecue.updateMany({
          where: sansValeur,
          data: { cleR2: null, motif: null },
        });
      }
    } catch (err) {
      if ((err as { code?: unknown } | null)?.code !== "P2021") throw err;
    }
  await prisma.pieceApporteurContenu.deleteMany({ where: { piece: { apporteurId: a.id } } });
  await prisma.pieceApporteur.updateMany({
    where: { apporteurId: a.id },
    data: { nomFichier: ERASED_PLACEHOLDER, libelle: null, purgeeAt: new Date() },
  });
  const { conserver, sansPdf, essai } = jugerConservation({
    signeParSocieteAt: a.signeParSocieteAt,
    contratSigneCle: a.contratSigneCle,
    noteInterne: a.noteInterne,
    commissions: a._count.commissions,
  });
  if (sansPdf)
    capturerException(new Error("effacement : contrat contresigné sans PDF, dossier gardé"), {
      tags: { action: "rgpd-erase", step: "contrat-sans-pdf" },
    });
  // Changements d'adresse e-mail (plan 2026-12-12) : « on ne purge pas les personnes ». Les adresses (ancienne et
  // nouvelle, chiffrées et masquées) sont vidées, la ligne est GARDÉE comme preuve de sécurité (ni suppression ni
  // retrait de la ligne), que le dossier soit conservé ou non. Table pas encore migrée (fenêtre app/worker) : rien.
  try {
    await neutraliserChangementsEmail(prisma, a.id, new Date());
  } catch (err) {
    if ((err as { code?: unknown } | null)?.code !== "P2021") throw err;
  }
  // Choix « rappel avant la fin d'une offre » : neutralisé (jamais supprimé), dossier conservé ou non.
  await neutraliserRappelGarde(prisma, a.id);
  if (conserver) {
    await prisma.apporteurReseau.update({
      where: { id: a.id },
      data: {
        telephone: null,
        // La marque d'essai (sans le reste de la note) reste : sinon l'essai gardé passerait pour un vrai dossier.
        noteInterne: essai ? `${PREFIXE_NOTE_ESSAI}: note vidée` : null,
        versionLien: { increment: 1 },
      },
    });
    return {
      apporteur: "conserve_obligation_legale",
      presentationsAnonymisees: presentations.count,
      connexionsMisesAEcart,
      ...(sansPdf ? { contratSansPdf: true as const } : {}),
    };
  }
  // Dossier NON conservé par obligation légale : les PDF signés (nom tapé, identité du
  // contrat) quittent aussi R2. Une panne de R2 ne bloque pas l'effacement : elle est
  // signalée (sans donnée personnelle) et les clés sont tout de même retirées de la base.
  for (const cle of [a.contratCle, a.contratSigneCle]) {
    if (!cle) continue;
    try {
      const { deleteFromR2 } = await import("@/lib/r2-storage");
      await deleteFromR2(cle);
    } catch (err) {
      capturerException(err, { tags: { action: "rgpd-erase", step: "pdf-apporteur-r2" } });
    }
  }
  const effaceLe = new Date();
  await viderIdentiteProfessionnelle(a.id, effaceLe);
  // Comme « Effacer le dossier » (`retrait.ts`), sauf le lien vers la candidature : GARDÉ, il porte le refus d'e-mail
  // de la personne sous ses autres adresses (`email-manuel`). La candidature s'efface par sa propre demande.
  await prisma.apporteurReseau.update({
    where: { id: a.id },
    data: {
      siren: null,
      denomination: null,
      numeroTva: null,
      codeNaf: null,
      statutJuridique: null,
      regimeTva: null,
      declarations: PrismaRuntime.DbNull,
      effaceLe,
      contratCle: null,
      contratSha256: null,
      contratSigneCle: null,
      contratSigneSha256: null,
      prenom: ERASED_PLACEHOLDER,
      nom: ERASED_PLACEHOLDER,
      email: ERASED_PLACEHOLDER,
      emailHash: `erased:${a.id}`,
      telephone: null,
      iban: null,
      adresse: null,
      noteInterne: null,
      dernierMessage: null,
      signatureApporteur: PrismaRuntime.DbNull,
      statut: "refuse",
      versionLien: { increment: 1 },
    },
  });
  return {
    apporteur: "efface",
    presentationsAnonymisees: presentations.count,
    connexionsMisesAEcart,
  };
}

/** Motif posé sur un rapport avant audit mis à l'écart par une demande d'effacement. */
export const MOTIF_ECART_RAPPORT_RGPD = "demande d'effacement RGPD (art. 17) du dirigeant";

/**
 * Rapports d'analyse avant audit établis sur les questionnaires du DIRIGEANT qui demande
 * l'effacement (2026-11-02) : MIS À L'ÉCART, JAMAIS SUPPRIMÉS (règle de Will : aucune purge de
 * données clients). La base n'est plus déchiffrée : plus aucun code ne la déchiffre ;
 * un lancement encore en attente ou en cours est ANNULÉ (le worker ne peut plus y
 * écrire). L'appelant ALERTE Will, qui décide de la suite.
 *
 * ⚠️ À appeler AVANT `eraseCalendlyEventsForEmail` : celui-ci retire l'adresse et l'empreinte par
 * lesquelles on retrouve les questionnaires du dirigeant.
 */
export async function ecarterRapportsAvantAuditPourEmail(
  email: string,
  maintenant: Date = new Date(),
): Promise<{ readonly ecartes: number; readonly annules: number }> {
  const qs = await prisma.questionnaireAvantAudit.findMany({
    where: questionnairesDuDirigeant(email, hashEmailForLookup(email)),
    select: { id: true },
  });
  if (qs.length === 0) return { ecartes: 0, annules: 0 };
  const sur = { questionnaireIds: { hasSome: qs.map((q) => q.id) } };
  const [annules, ecartes] = await prisma.$transaction([
    prisma.rapportAvantAudit.updateMany({
      where: { ...sur, statut: { in: ["en_attente", "en_cours"] } },
      data: { statut: "annule", etape: "Annulé : demande d'effacement", finLe: maintenant },
    }),
    prisma.rapportAvantAudit.updateMany({
      where: { ...sur, ecarteLe: null },
      data: { ecarteLe: maintenant, ecarteMotif: MOTIF_ECART_RAPPORT_RGPD },
    }),
  ]);
  return { ecartes: ecartes.count, annules: annules.count };
}

/** Motif posé sur un rapport avant audit mis à l'écart par la demande d'un membre de l'équipe. */
export const MOTIF_ECART_RAPPORT_RGPD_MEMBRE =
  "demande d'effacement RGPD (art. 17) d'un membre de l'équipe";

/** Ce que la mise à l'écart d'un membre a touché : des nombres, pour l'alerte à Will. */
export interface EcartMembre {
  readonly reponses: number;
  readonly rapportsEcartes: number;
  readonly rapportsAnnules: number;
}

/**
 * DEMANDE d'effacement d'un salarié ou du référent informatique au questionnaire de pré-audit
 * (audit des données du 24/10/2026, point 12) : ses réponses sont MISES À L'ÉCART (plus montrées
 * dans la console, `ecarte_le` posé) et la console alerte Will. RIEN n'est supprimé ici : aucune
 * donnée d'un client n'est supprimée sans décision de Will. L'effacement définitif est son clic,
 * `eraseQuestionnairePreauditMembre`, sur des réponses déjà mises à l'écart.
 */
export async function ecarterQuestionnairePreauditMembre(
  ref: string,
  membre: string,
  maintenant: Date = new Date(),
): Promise<EcartMembre> {
  const rien = { reponses: 0, rapportsEcartes: 0, rapportsAnnules: 0 } as const;
  if (ref.trim() === "" || membre.trim() === "") return rien;
  const r = await prisma.questionnaireAvantAuditEnvoi.updateMany({
    where: { mode: { in: ["emp", "it"] }, membre, questionnaire: { ref }, ecarteLe: null },
    data: { ecarteLe: maintenant },
  });
  if (r.count === 0) return rien;

  // Les rapports avant audit établis sur ce questionnaire contiennent ses réponses (déchiffrées
  // dans leur base) : même traitement que pour le dirigeant — MIS À L'ÉCART, lancements en vol
  // ANNULÉS, JAMAIS supprimés. L'appelant remonte les nombres à Will, qui décide.
  const qs = await prisma.questionnaireAvantAudit.findMany({
    where: { ref },
    select: { id: true },
  });
  let rapportsEcartes = 0;
  let rapportsAnnules = 0;
  for (const q of qs) {
    const sur = { questionnaireIds: { has: q.id } };
    const [annules, ecartes] = await prisma.$transaction([
      prisma.rapportAvantAudit.updateMany({
        where: { ...sur, statut: { in: ["en_attente", "en_cours"] } },
        data: { statut: "annule", etape: "Annulé : demande d'effacement", finLe: maintenant },
      }),
      prisma.rapportAvantAudit.updateMany({
        where: { ...sur, ecarteLe: null },
        data: { ecarteLe: maintenant, ecarteMotif: MOTIF_ECART_RAPPORT_RGPD_MEMBRE },
      }),
    ]);
    rapportsAnnules += annules.count;
    rapportsEcartes += ecartes.count;
  }
  return { reponses: r.count, rapportsEcartes, rapportsAnnules };
}

/**
 * Effacement DÉFINITIF des réponses d'UN salarié ou du référent informatique au questionnaire de
 * pré-audit (2026-10-24) : il n'a pas d'adresse dans nos tables, le code `membre` (affiché par la
 * console à côté de sa réponse) et la référence du questionnaire l'identifient. L'adresse qu'il a
 * saisie lui-même est dans sa réponse chiffrée et part avec elle ; celle que le dirigeant a saisie
 * dans la liste de son équipe reste dans la réponse du dirigeant, que cette fonction ne touche pas.
 * ⛔ Clic de Will SEULEMENT (console, super-administrateur), après la mise à l'écart
 * (`ecarterQuestionnairePreauditMembre`) : jamais appelé par une tâche ni automatiquement.
 */
export async function eraseQuestionnairePreauditMembre(
  ref: string,
  membre: string,
): Promise<number> {
  if (ref.trim() === "" || membre.trim() === "") return 0;
  // Son brouillon en cours suit (2026-10-24), dans la MÊME transaction ; le compte rendu reste
  // celui des réponses.
  const ecartees = {
    mode: { in: ["emp", "it"] },
    membre,
    questionnaire: { ref },
    ecarteLe: { not: null },
  };
  const [, , r] = await prisma.$transaction([
    // Le journal des courriers nés de ces réponses (sa confirmation, 2026-10-26) : ANONYMISÉ
    // avant la suppression (qui le détacherait), jamais supprimé.
    prisma.questionnaireAvantAuditCourrier.updateMany({
      where: { envoi: ecartees, statut: "prevu" },
      data: { statut: "annule", motif: "effacement RGPD" },
    }),
    prisma.questionnaireAvantAuditCourrier.updateMany({
      where: { envoi: ecartees },
      data: { destinataireHash: null, motif: "effacement RGPD" },
    }),
    // Seulement ce qui a été MIS À L'ÉCART : une réponse arrivée après l'écart n'est pas touchée.
    prisma.questionnaireAvantAuditEnvoi.deleteMany({
      where: {
        mode: { in: ["emp", "it"] },
        membre,
        questionnaire: { ref },
        ecarteLe: { not: null },
      },
    }),
    prisma.questionnaireAvantAuditBrouillon.deleteMany({
      where: { mode: { in: ["emp", "it"] }, membre, questionnaire: { ref } },
    }),
  ]);
  return r.count;
}
