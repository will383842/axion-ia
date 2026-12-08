// FICHE CANDIDAT NÉE D'UNE RÉSERVATION D'ÉCHANGE APPORTEUR (2026-10-07, refondu 2026-12-07).
//
// La DÉCISION de créer ou de rattacher vit désormais dans `assurer-fiche-apporteur.ts`
// (`assurerFicheApporteur`) : une seule règle pour l'enrichissement, le rattrapage et la console.
// Ce module ne garde que ce qui n'est pas une décision :
//   · l'écriture de la fiche, dans la transaction que l'appelant tient (`creerFicheApporteurDansTx`) ;
//   · la lecture de ce que l'API Calendly a CONFIRMÉ dans la charge brute.
//
// 🔴 AUCUN E-MAIL. La fiche n'a ni `source` « dossier complet », ni `creationAutomatique`, ni bloc
// `vsl` : aucun balayage d'invitation ni de rappel ne la reprend. Rien n'est effacé ni fusionné.
// 🔴 SEULE L'ADRESSE CONFIRMÉE PAR L'API CALENDLY crée une fiche : la route publique de capture
// écrit une adresse que n'importe qui peut forger.
//
// Aucune dépendance Next : atteint par le worker (sondage `refresh.ts`).

import type { Prisma } from "../../../prisma/generated/client";
import { encryptPii } from "@/lib/pii-crypto";
import { CANDIDATURE_COMMERCIALE_SUBTYPE } from "@/lib/commercial-application/model";
import { LEAD_APPORTEUR_ETAPE } from "@/lib/commercial-application/lead-apporteur";
import { nomDeLInvite } from "@/lib/calendly/nom-invite";

/** Valeur de `details.origine` des fiches nées d'une réservation. */
export const ORIGINE_RENDEZ_VOUS_APPORTEUR = "rendez-vous-apporteur";

/**
 * Écrit la fiche candidat d'un échange apporteur réservé sans formulaire. À appeler DANS la
 * transaction de `assurerFicheApporteur` (verrou par empreinte déjà pris). PII chiffrées.
 */
export async function creerFicheApporteurDansTx(
  tx: Prisma.TransactionClient,
  e: {
    eventId: string;
    /** Adresse CONFIRMÉE (déjà normalisée). */
    email: string;
    empreinte: string;
    nom: string | null;
    telephone: string | null;
    reponses: string | null;
    /** `true` quand le nom est trop court pour être comparé : la console pourra l'afficher. */
    nomAVerifier: boolean;
    saisiPar: "console" | "automatique";
  },
): Promise<{ id: string }> {
  const nom = e.nom?.trim() ?? "";
  const telephone = e.telephone?.trim() ?? "";
  const reponses = e.reponses?.trim() ?? "";
  return tx.submission.create({
    data: {
      type: "contact",
      locale: "fr",
      companyName: "—",
      contactName: encryptPii(nom),
      contactEmail: encryptPii(e.email),
      contactEmailHash: e.empreinte,
      contactPhone: telephone ? encryptPii(telephone) : null,
      source: "import",
      details: {
        unifiedType: "recrutement",
        subType: CANDIDATURE_COMMERCIALE_SUBTYPE,
        // Comme la saisie manuelle et la fiche née d'une offre d'emploi : sans
        // étape, la console la prendrait pour un dossier complet arrivé.
        etape: LEAD_APPORTEUR_ETAPE,
        origine: ORIGINE_RENDEZ_VOUS_APPORTEUR,
        calendlyEventId: e.eventId,
        ...(reponses ? { reponsesCalendly: reponses.slice(0, 4000) } : {}),
        ...(e.nomAVerifier ? { nomAVerifier: true } : {}),
        // 🔴 Le FAIT : la personne a réservé l'échange apporteur, sans formulaire.
        consentement:
          "réservation de l'échange apporteur (aucun formulaire rempli) — fiche créée automatiquement",
        saisiPar: e.saisiPar,
        message: "Fiche créée à la réservation de l'échange",
      } as object,
    },
    select: { id: true },
  });
}

/** Un champ de l'invité que l'API Calendly a CONFIRMÉ (charge brute rafraîchie), ou `null`. */
export function champConfirme(rawPayload: unknown, champ: string): string | null {
  if (!rawPayload || typeof rawPayload !== "object" || Array.isArray(rawPayload)) return null;
  const invitee = (rawPayload as Record<string, unknown>)["invitee"];
  if (!invitee || typeof invitee !== "object" || Array.isArray(invitee)) return null;
  const v = (invitee as Record<string, unknown>)[champ];
  return typeof v === "string" && v.trim() ? v.trim() : null;
}

/**
 * Le NOM que l'API Calendly a confirmé : `first_name` + `last_name` (types à deux champs), sinon
 * `name` (`nomDeLInvite`, audit PR 3285). `null` sinon.
 */
export function nomConfirme(rawPayload: unknown): string | null {
  if (!rawPayload || typeof rawPayload !== "object" || Array.isArray(rawPayload)) return null;
  return nomDeLInvite((rawPayload as Record<string, unknown>)["invitee"]);
}

/** L'adresse que l'API Calendly a confirmée, ou `null`. */
export function adresseConfirmee(rawPayload: unknown): string | null {
  return champConfirme(rawPayload, "email");
}
