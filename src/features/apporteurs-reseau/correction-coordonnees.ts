// Réseau d'apporteurs — CORRIGER L'E-MAIL, LE TÉLÉPHONE ET L'ADRESSE d'un apporteur depuis la
// console (lot L8, décision du propriétaire du 2026-12-04).
//
// Garde-fous (tous verrouillés par `__tests__/corriger-les-coordonnees.spec.ts`) :
//   (a) droit « valider_changement_iban » (super_admin seul) : contrôlé par l'action serveur
//       (`actions-identite.ts`) et par l'écran. La validation d'un IBAN s'appuie sur ces coordonnées
//       (e-mail de confirmation, rappel au téléphone) : qui les change ne peut pas être moins habilité ;
//   (b) changement d'e-mail OU de téléphone : toute demande de changement d'IBAN OUVERTE (`a_confirmer`,
//       `confirmee`) passe à `annulee` DANS LA MÊME TRANSACTION (son lien signé ne vaut plus) ;
//   (b bis) changement d'e-mail : `versionLien` avance dans la même transaction (les anciens liens
//       d'accès à l'espace meurent) ; le lien neuf part à la NOUVELLE adresse seulement ;
//   (b ter) changement d'e-mail (lot 4 du plan 2026-12-12) : l'adresse de la fiche, la copie de la fiche Équipe,
//       les invitations d'avis non utilisées et la fermeture des demandes d'IBAN passent par
//       `appliquerNouvelleAdresse` (`changement-email.ts`, le SEUL écrivain de l'adresse) ; une ligne de trace
//       `apporteur_changements_email` (origine « console », état « confirmee ») est créée dans la MÊME
//       transaction : l'historique de la fiche et le blocage de l'IBAN pendant 7 jours la lisent ;
//   (c) l'apporteur est prévenu sur l'ANCIENNE et sur la NOUVELLE adresse (téléphone seul : sur
//       l'adresse de la fiche) (file d'e-mails
//       existante, gabarit `apporteur-coordonnees-corrigees`) — jamais par Gmail ;
//   (d) trace au journal d'activité, DANS la transaction : qui, quand (`adminUserId`, `createdAt`),
//       ancienne → nouvelle valeur. L'e-mail et le téléphone y sont CHIFFRÉS (jamais en clair) ;
//   (e) validation serveur ; une adresse déjà prise par un autre apporteur est refusée.
//
// Sans migration : `adresse` est une colonne texte en clair (comme à la saisie du dossier),
// `email` et `telephone` sont chiffrés, `emailHash` est l'empreinte de recherche (unique).

import { randomUUID } from "node:crypto";

import { resumerNavigateur } from "@/lib/navigateur";
import { decryptPii, encryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { hashEmailForLookup, normalizeEmail } from "@/lib/security/email-hash";
import { hashIp } from "@/lib/security/ip-hash";
import { masquerAdresse } from "@/lib/email/templates/apporteur-coordonnees";

import { FicheChangee, appliquerNouvelleAdresse } from "./changement-email";
import { oppositionSansRetourActive } from "./changement-email-blocages";
import { EMAIL_VALIDE } from "./changement-email-regles";
import { envoyer, type ResultatEnvoi } from "./envois";
import { urlDossier } from "./jeton";
import { retraitDe } from "./retrait";
import { signalerErreurReseau } from "./signaler";

const TELEPHONE_VALIDE = /^[0-9+().\s-]{6,30}$/;
const ADRESSE_INTERDITE = /[<>]/;

export const REFUS = {
  rien: "Aucun changement : les coordonnées saisies sont déjà celles de la fiche.",
  email: "Cette adresse e-mail n'est pas valide : vérifiez-la (exemple : nom@exemple.fr).",
  emailPrise: "Cette adresse e-mail est déjà utilisée par un autre apporteur.",
  telephone:
    "Ce numéro de téléphone n'est pas valide (chiffres, espaces, + ( ) . - ; 6 à 30 signes).",
  adresse: "Cette adresse n'est pas valide (5 à 250 caractères, sans < ni >).",
  introuvable: "Apporteur introuvable.",
  retiree: "Cette fiche est retirée du réseau ou refusée : ses coordonnées ne se corrigent plus.",
  adresseVerifiee:
    "Adresse vérifiée : la marque est levée. Renvoyez-lui un lien d'accès (révocation et renvoi) : son ancien lien reste coupé.",
  aucuneMarque: "Aucune contestation à vérifier pour cette fiche.",
  verifierSansChanger:
    "« Adresse vérifiée par appel » ne change rien : n'utilisez pas ce bouton avec une autre adresse ou d'autres coordonnées.",
  adresseIllisible: "L'adresse actuelle est illisible : passez par l'équipe technique.",
  ficheChangee:
    "La fiche vient d'être modifiée par quelqu'un d'autre : rechargez la page et recommencez.",
} as const;

export interface CorrectionCoordonnees {
  readonly apporteurId: string;
  /** Les trois champs sont facultatifs : seul ce qui DIFFÈRE de la fiche est écrit. */
  readonly email?: string | null;
  readonly telephone?: string | null;
  readonly adresse?: string | null;
  readonly acteurId: string | null;
  /**
   * « Adresse vérifiée par appel » : lève la marque d'une opposition « sans retour » SANS changer l'adresse. Drapeau
   * EXPLICITE (bouton dédié) : un « Enregistrer » ordinaire avec l'adresse actuelle reste refusé, même marque active.
   */
  readonly adresseVerifiee?: boolean;
  /** IP et navigateur de l'administrateur : hachés / résumés avant tout stockage (trace du changement d'adresse). */
  readonly ip?: string | null;
  readonly userAgent?: string | null;
}

export type ResultatCorrection =
  | { ok: true; message: string; champs: readonly ("email" | "telephone" | "adresse")[] }
  | { ok: false; message: string };

/** La marque a été levée entre-temps (autre administrateur) : aucune ligne n'est créée. */
class MarqueDejaLevee extends Error {}

function nettoyer(v: string): string {
  return v.replace(/\s+/g, " ").trim();
}

function estUniciteViolee(err: unknown): boolean {
  return typeof err === "object" && err !== null && (err as { code?: string }).code === "P2002";
}

export async function corrigerCoordonnees(e: CorrectionCoordonnees): Promise<ResultatCorrection> {
  // Un champ vide ("") équivaut à « inchangé » : le formulaire envoie "" pour un champ non rempli.
  const emailSaisi =
    typeof e.email === "string" && e.email.trim() !== "" ? normalizeEmail(e.email) : null;
  const telSaisi =
    typeof e.telephone === "string" && nettoyer(e.telephone) !== "" ? nettoyer(e.telephone) : null;
  const adrSaisie =
    typeof e.adresse === "string" && nettoyer(e.adresse) !== "" ? nettoyer(e.adresse) : null;

  // (e) validation du format, avant toute lecture.
  if (emailSaisi !== null && (emailSaisi.length > 254 || !EMAIL_VALIDE.test(emailSaisi)))
    return { ok: false, message: REFUS.email };
  if (
    telSaisi !== null &&
    (!TELEPHONE_VALIDE.test(telSaisi) || telSaisi.replace(/\D/g, "").length < 6)
  )
    return { ok: false, message: REFUS.telephone };
  if (
    adrSaisie !== null &&
    (adrSaisie.length < 5 || adrSaisie.length > 250 || ADRESSE_INTERDITE.test(adrSaisie))
  )
    return { ok: false, message: REFUS.adresse };

  const fiche = await prisma.apporteurReseau.findUnique({
    where: { id: e.apporteurId },
    select: {
      prenom: true,
      email: true,
      emailHash: true,
      telephone: true,
      adresse: true,
      refuseAt: true,
    },
  });
  if (!fiche) return { ok: false, message: REFUS.introuvable };
  if (fiche.refuseAt || (await retraitDe(e.apporteurId)))
    return { ok: false, message: REFUS.retiree };

  const ancienEmail = decryptPii(fiche.email) ?? "";
  const ancienTel = fiche.telephone ? (decryptPii(fiche.telephone) ?? "") : "";
  const ancienneAdr = fiche.adresse ?? "";

  // L'empreinte que la fiche porte ENCORE : `appliquerNouvelleAdresse` refuse d'écraser une fiche modifiée entre-temps.
  const ancienHash = fiche.emailHash ?? hashEmailForLookup(normalizeEmail(ancienEmail));

  const emailChange = emailSaisi !== null && emailSaisi !== normalizeEmail(ancienEmail);
  const telChange = telSaisi !== null && telSaisi !== ancienTel;
  const adrChange = adrSaisie !== null && adrSaisie !== ancienneAdr;
  // « Adresse vérifiée par appel » : drapeau EXPLICITE (bouton dédié). Il lève la marque d'une opposition « sans
  // retour » en enregistrant une ligne console « confirmée » (ancien = nouveau, chiffrée v2), sans changer
  // l'adresse ni `versionLien`. Sans le drapeau, une adresse identique reste refusée, marque active ou non.
  if (e.adresseVerifiee === true) {
    if (emailSaisi === null || emailChange || telChange || adrChange)
      return { ok: false, message: REFUS.verifierSansChanger };
    if (!ancienEmail || !ancienHash) return { ok: false, message: REFUS.adresseIllisible };
    if (!(await oppositionSansRetourActive(e.apporteurId)))
      return { ok: false, message: REFUS.aucuneMarque };
    const traceId = randomUUID();
    const maintenant = new Date();
    try {
      await prisma.$transaction(async (tx) => {
        // La marque est relue DANS la transaction : deux administrateurs ne créent pas deux lignes.
        if (!(await oppositionSansRetourActive(e.apporteurId, tx))) throw new MarqueDejaLevee();
        await tx.apporteurChangementEmail.create({
          data: {
            id: traceId,
            apporteurId: e.apporteurId,
            statut: "confirmee",
            origine: "console",
            acteurId: e.acteurId,
            ancienEmail: encryptPii(ancienEmail, {
              aad: `changement-email:${traceId}:ancien`,
              cleExigee: true,
            }),
            nouvelEmail: encryptPii(ancienEmail, {
              aad: `changement-email:${traceId}:nouvel`,
              cleExigee: true,
            }),
            ancienEmailHash: ancienHash,
            nouvelEmailHash: ancienHash,
            ancienMasque: masquerAdresse(ancienEmail).slice(0, 120),
            nouveauMasque: masquerAdresse(ancienEmail).slice(0, 120),
            demandeeAt: maintenant,
            demandeIpHash: hashIp(e.ip ?? null),
            demandeNavigateur: resumerNavigateur(e.userAgent ?? null),
            confirmeeAt: maintenant,
            confirmationIpHash: hashIp(e.ip ?? null),
            confirmationNavigateur: resumerNavigateur(e.userAgent ?? null),
          },
        });
        await tx.activityLog.create({
          data: {
            adminUserId: e.acteurId,
            action: "apporteur_reseau.adresse_verifiee",
            targetType: "apporteur_reseau",
            targetId: e.apporteurId,
            changes: { demandeId: traceId },
          },
        });
      });
    } catch (err) {
      if (err instanceof MarqueDejaLevee) return { ok: false, message: REFUS.aucuneMarque };
      throw err;
    }
    return { ok: true, message: REFUS.adresseVerifiee, champs: [] };
  }
  if (!emailChange && !telChange && !adrChange) return { ok: false, message: REFUS.rien };
  // Adresse actuelle illisible (clé de chiffrement absente, valeur vide) : on ne change RIEN, y compris le téléphone
  // et l'adresse postale. Sinon la trace de l'historique et le blocage de l'IBAN seraient sautés sans le dire.
  if (emailChange && (!ancienEmail || !ancienHash)) {
    return { ok: false, message: REFUS.adresseIllisible };
  }
  const ancienHashFiable: string = ancienHash ?? "";

  // (e) adresse déjà prise par UN AUTRE apporteur.
  const emailHash = emailChange ? hashEmailForLookup(emailSaisi) : null;
  if (emailChange) {
    if (!emailHash) return { ok: false, message: REFUS.email };
    const autre = await prisma.apporteurReseau.findUnique({
      where: { emailHash },
      select: { id: true },
    });
    if (autre && autre.id !== e.apporteurId) return { ok: false, message: REFUS.emailPrise };
  }

  const avant: Record<string, string | null> = {};
  const apres: Record<string, string | null> = {};
  const emailChiffre = emailChange && emailSaisi !== null ? encryptPii(emailSaisi) : null;
  const telChiffre = telChange && telSaisi !== null ? encryptPii(telSaisi) : null;
  if (emailChiffre !== null) {
    avant.email = fiche.email;
    apres.email = emailChiffre;
  }
  if (telChiffre !== null) {
    avant.telephone = fiche.telephone;
    apres.telephone = telChiffre;
  }
  if (adrChange && adrSaisie !== null) {
    avant.adresse = fiche.adresse;
    apres.adresse = adrSaisie;
  }

  // (b) + (b ter) + (d) : écriture, fermeture des demandes d'IBAN et trace dans UNE transaction.
  let demandesFermees = 0;
  let versionLien: number | null = null;
  try {
    await prisma.$transaction(async (tx) => {
      const maintenant = new Date();
      if (emailChange && emailSaisi !== null && emailHash !== null) {
        const traceId = randomUUID();
        // L'adresse de la fiche, ses copies et la fermeture des demandes d'IBAN : un seul écrivain.
        demandesFermees = await appliquerNouvelleAdresse(tx, {
          apporteurId: e.apporteurId,
          ancienHash: ancienHashFiable,
          nouvelle: emailSaisi,
          nouvelHash: emailHash,
          demandeId: traceId,
          acteurId: e.acteurId,
          origine: "console",
          contexte: () => ({
            ipAddress: hashIp(e.ip ?? null),
            userAgent: resumerNavigateur(e.userAgent ?? null),
          }),
        });
        // Une demande de l'apporteur encore à confirmer n'a plus d'objet : la fiche a déjà changé.
        await tx.apporteurChangementEmail.updateMany({
          where: { apporteurId: e.apporteurId, statut: "a_confirmer" },
          data: { statut: "remplacee", remplaceeAt: maintenant },
        });
        // I3 (assumé) : la trace console et le blocage d'IBAN qui en découle fonctionnent MÊME interrupteur du
        // changement d'adresse éteint : la correction de la console est antérieure à l'interrupteur, et sa trace
        // protège l'argent (alerte de validation, blocage 7 jours des demandes d'IBAN venues de l'espace).
        // La trace : une ligne « confirmée » d'origine console (adresses chiffrées en v2 avec donnée liée,
        // masques seuls affichables). La demande d'IBAN est bloquée 7 jours à partir de `confirmeeAt`.
        await tx.apporteurChangementEmail.create({
          data: {
            id: traceId,
            apporteurId: e.apporteurId,
            statut: "confirmee",
            origine: "console",
            acteurId: e.acteurId,
            ancienEmail: encryptPii(ancienEmail, {
              aad: `changement-email:${traceId}:ancien`,
              cleExigee: true,
            }),
            nouvelEmail: encryptPii(emailSaisi, {
              aad: `changement-email:${traceId}:nouvel`,
              cleExigee: true,
            }),
            ancienEmailHash: ancienHashFiable,
            nouvelEmailHash: emailHash,
            ancienMasque: masquerAdresse(ancienEmail).slice(0, 120),
            nouveauMasque: masquerAdresse(emailSaisi).slice(0, 120),
            demandeeAt: maintenant,
            demandeIpHash: hashIp(e.ip ?? null),
            demandeNavigateur: resumerNavigateur(e.userAgent ?? null),
            confirmeeAt: maintenant,
            confirmationIpHash: hashIp(e.ip ?? null),
            confirmationNavigateur: resumerNavigateur(e.userAgent ?? null),
          },
        });
      }
      const maj = await tx.apporteurReseau.update({
        where: { id: e.apporteurId },
        select: { versionLien: true },
        data: {
          // (b bis) les anciens liens d'accès à l'espace deviennent invalides.
          ...(emailChange ? { versionLien: { increment: 1 } } : {}),
          ...(telChiffre !== null ? { telephone: telChiffre } : {}),
          ...(adrChange ? { adresse: adrSaisie } : {}),
        },
      });
      versionLien = maj?.versionLien ?? null;
      if (telChange && !emailChange) {
        const r = await tx.apporteurChangementIban.updateMany({
          where: { apporteurId: e.apporteurId, statut: { in: ["a_confirmer", "confirmee"] } },
          data: { statut: "annulee", annuleeAt: maintenant },
        });
        demandesFermees = r.count;
      }
      await tx.activityLog.create({
        data: {
          adminUserId: e.acteurId,
          action: "apporteur_reseau.coordonnees_corrigees",
          targetType: "apporteur_reseau",
          targetId: e.apporteurId,
          changes: {
            champs: Object.keys(apres),
            avant,
            apres,
            ...(emailChange || telChange ? { demandesIbanFermees: demandesFermees } : {}),
          },
        },
      });
    });
  } catch (err) {
    if (err instanceof FicheChangee) return { ok: false, message: REFUS.ficheChangee };
    if (estUniciteViolee(err)) return { ok: false, message: REFUS.emailPrise };
    throw err;
  }

  const champs = (["email", "telephone", "adresse"] as const).filter((c) => c in apres);

  // (c) prévenir : APRÈS la validation de la transaction.
  const correctionId = randomUUID();
  const prenom = decryptPii(fiche.prenom) ?? "";
  const envoyerA = async (
    destinataire: string,
    pourAdresse: "ancienne" | "nouvelle" | "telephone",
    autre: string,
  ): Promise<ResultatEnvoi> => {
    try {
      return await envoyer({
        gabarit: "apporteur-coordonnees-corrigees",
        destinataire,
        payload: {
          prenom,
          pourAdresse,
          autreAdresse: autre ? masquerAdresse(autre) : "",
          demandeCompteAnnulee: demandesFermees > 0,
        },
        entityType: "ApporteurReseau",
        entityId: e.apporteurId,
        jobId: `apporteur-coordonnees-${pourAdresse}-${correctionId}`,
      });
    } catch (err) {
      signalerErreurReseau("envoi apporteur-coordonnees-corrigees", err);
      return "indisponible";
    }
  };
  let envois: ResultatEnvoi[] = [];
  if (emailChange && emailSaisi !== null) {
    // Le lien neuf (versionLien avancée) part à la NOUVELLE adresse seulement.
    const lien = versionLien !== null ? urlDossier(e.apporteurId, versionLien) : null;
    const envoyerLien = async (): Promise<ResultatEnvoi> => {
      if (!lien) return "indisponible";
      try {
        return await envoyer({
          gabarit: "apporteur-lien-espace",
          destinataire: emailSaisi,
          payload: { prenom, lien, origine: "securite" },
          entityType: "ApporteurReseau",
          entityId: e.apporteurId,
          jobId: `apporteur-coordonnees-lien-${correctionId}`,
        });
      } catch (err) {
        signalerErreurReseau("envoi apporteur-lien-espace (correction coordonnées)", err);
        return "indisponible";
      }
    };
    envois = await Promise.all([
      ancienEmail
        ? envoyerA(ancienEmail, "ancienne", emailSaisi)
        : Promise.resolve("indisponible" as const),
      envoyerA(emailSaisi, "nouvelle", ancienEmail),
      envoyerLien(),
    ]);
  } else if (telChange) {
    // Téléphone seul : prévenance à l'adresse de la fiche (la demande d'IBAN en cours est fermée).
    envois = [await envoyerA(ancienEmail, "telephone", "")];
  }

  const partis = (r: ResultatEnvoi) => r === "envoye" || r === "en-validation" || r === "retenu";
  const libelle: Record<string, string> = {
    email: "e-mail",
    telephone: "téléphone",
    adresse: "adresse",
  };
  let message = `Coordonnées corrigées (${champs.map((c) => libelle[c]).join(", ")}).`;
  if (emailChange || telChange) {
    if (demandesFermees > 0)
      message += ` ${demandesFermees === 1 ? "La demande" : "Les demandes"} de changement de compte bancaire en cours ${demandesFermees === 1 ? "a été fermée" : "ont été fermées"}.`;
    if (emailChange) message += " Les anciens liens d'accès à son espace ne fonctionnent plus.";
    message += envois.every(partis)
      ? emailChange
        ? " L'apporteur a été prévenu sur son ancienne et sur sa nouvelle adresse ; le nouveau lien d'accès est parti à la nouvelle."
        : " L'apporteur a été prévenu par e-mail."
      : " ⚠️ Un e-mail de prévenance n'a pas pu être mis en file : prévenez l'apporteur à la main.";
  }
  return { ok: true, message, champs };
}
