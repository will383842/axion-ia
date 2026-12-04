// Réseau d'apporteurs — CORRIGER L'E-MAIL, LE TÉLÉPHONE ET L'ADRESSE d'un apporteur depuis la
// console (lot L8, décision du propriétaire du 2026-12-04).
//
// Garde-fous (tous verrouillés par `__tests__/corriger-les-coordonnees.spec.ts`) :
//   (a) droit « contresigner » : contrôlé par l'action serveur (`actions-identite.ts`) ;
//   (b) changement d'e-mail : toute demande de changement d'IBAN OUVERTE (`a_confirmer`,
//       `confirmee`) passe à `annulee` DANS LA MÊME TRANSACTION (son lien signé ne vaut plus) ;
//   (c) l'apporteur est prévenu sur l'ANCIENNE et sur la NOUVELLE adresse (file d'e-mails
//       existante, gabarit `apporteur-coordonnees-corrigees`) — jamais par Gmail ;
//   (d) trace au journal d'activité, DANS la transaction : qui, quand (`adminUserId`, `createdAt`),
//       ancienne → nouvelle valeur. L'e-mail et le téléphone y sont CHIFFRÉS (jamais en clair) ;
//   (e) validation serveur ; une adresse déjà prise par un autre apporteur est refusée.
//
// Sans migration : `adresse` est une colonne texte en clair (comme à la saisie du dossier),
// `email` et `telephone` sont chiffrés, `emailHash` est l'empreinte de recherche (unique).

import { randomUUID } from "node:crypto";

import { decryptPii, encryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { hashEmailForLookup, normalizeEmail } from "@/lib/security/email-hash";
import { masquerAdresse } from "@/lib/email/templates/apporteur-coordonnees";

import { envoyer, type ResultatEnvoi } from "./envois";
import { retraitDe } from "./retrait";
import { signalerErreurReseau } from "./signaler";

const EMAIL_VALIDE = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[A-Za-z]{2,}$/;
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
} as const;

export interface CorrectionCoordonnees {
  readonly apporteurId: string;
  /** Les trois champs sont facultatifs : seul ce qui DIFFÈRE de la fiche est écrit. */
  readonly email?: string | null;
  readonly telephone?: string | null;
  readonly adresse?: string | null;
  readonly acteurId: string | null;
}

export type ResultatCorrection =
  | { ok: true; message: string; champs: readonly ("email" | "telephone" | "adresse")[] }
  | { ok: false; message: string };

function nettoyer(v: string): string {
  return v.replace(/\s+/g, " ").trim();
}

function estUniciteViolee(err: unknown): boolean {
  return typeof err === "object" && err !== null && (err as { code?: string }).code === "P2002";
}

export async function corrigerCoordonnees(e: CorrectionCoordonnees): Promise<ResultatCorrection> {
  const emailSaisi = typeof e.email === "string" ? normalizeEmail(e.email) : null;
  const telSaisi = typeof e.telephone === "string" ? nettoyer(e.telephone) : null;
  const adrSaisie = typeof e.adresse === "string" ? nettoyer(e.adresse) : null;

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
    select: { prenom: true, email: true, telephone: true, adresse: true, refuseAt: true },
  });
  if (!fiche) return { ok: false, message: REFUS.introuvable };
  if (fiche.refuseAt || (await retraitDe(e.apporteurId)))
    return { ok: false, message: REFUS.retiree };

  const ancienEmail = decryptPii(fiche.email) ?? "";
  const ancienTel = fiche.telephone ? (decryptPii(fiche.telephone) ?? "") : "";
  const ancienneAdr = fiche.adresse ?? "";

  const emailChange = emailSaisi !== null && emailSaisi !== normalizeEmail(ancienEmail);
  const telChange = telSaisi !== null && telSaisi !== ancienTel;
  const adrChange = adrSaisie !== null && adrSaisie !== ancienneAdr;
  if (!emailChange && !telChange && !adrChange) return { ok: false, message: REFUS.rien };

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

  // (b) + (d) : écriture, fermeture des demandes d'IBAN et trace dans UNE transaction.
  let demandesFermees = 0;
  try {
    await prisma.$transaction(async (tx) => {
      await tx.apporteurReseau.update({
        where: { id: e.apporteurId },
        data: {
          ...(emailChiffre !== null && emailHash !== null
            ? { email: emailChiffre, emailHash }
            : {}),
          ...(telChiffre !== null ? { telephone: telChiffre } : {}),
          ...(adrChange ? { adresse: adrSaisie } : {}),
        },
      });
      if (emailChange) {
        const r = await tx.apporteurChangementIban.updateMany({
          where: { apporteurId: e.apporteurId, statut: { in: ["a_confirmer", "confirmee"] } },
          data: { statut: "annulee", annuleeAt: new Date() },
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
            ...(emailChange ? { demandesIbanFermees: demandesFermees } : {}),
          },
        },
      });
    });
  } catch (err) {
    if (estUniciteViolee(err)) return { ok: false, message: REFUS.emailPrise };
    throw err;
  }

  const champs = (["email", "telephone", "adresse"] as const).filter((c) => c in apres);

  // (c) prévenir l'ancienne ET la nouvelle adresse : APRÈS la validation de la transaction.
  let envois: ResultatEnvoi[] = [];
  if (emailChange && emailSaisi !== null) {
    const correctionId = randomUUID();
    const prenom = decryptPii(fiche.prenom) ?? "";
    const envoyerA = async (
      destinataire: string,
      pourAdresse: "ancienne" | "nouvelle",
      autre: string,
    ): Promise<ResultatEnvoi> => {
      try {
        return await envoyer({
          gabarit: "apporteur-coordonnees-corrigees",
          destinataire,
          payload: {
            prenom,
            pourAdresse,
            autreAdresse: masquerAdresse(autre),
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
    envois = await Promise.all([
      ancienEmail
        ? envoyerA(ancienEmail, "ancienne", emailSaisi)
        : Promise.resolve("indisponible" as const),
      envoyerA(emailSaisi, "nouvelle", ancienEmail),
    ]);
  }

  const partis = (r: ResultatEnvoi) => r === "envoye" || r === "en-validation" || r === "retenu";
  const libelle: Record<string, string> = {
    email: "e-mail",
    telephone: "téléphone",
    adresse: "adresse",
  };
  let message = `Coordonnées corrigées (${champs.map((c) => libelle[c]).join(", ")}).`;
  if (emailChange) {
    if (demandesFermees > 0)
      message += ` ${demandesFermees === 1 ? "La demande" : "Les demandes"} de changement de compte bancaire en cours ${demandesFermees === 1 ? "a été fermée" : "ont été fermées"}.`;
    message += envois.every(partis)
      ? " L'apporteur a été prévenu sur son ancienne et sur sa nouvelle adresse."
      : " ⚠️ Un des deux e-mails de prévenance n'a pas pu être mis en file : prévenez l'apporteur à la main.";
  }
  return { ok: true, message, champs };
}
