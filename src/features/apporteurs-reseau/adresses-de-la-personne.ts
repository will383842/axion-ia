/**
 * Les adresses d'une personne, vues depuis son dossier apporteur (ou depuis sa
 * candidature) — de quoi retrouver ses e-mails dans le journal.
 *
 * ── Pourquoi deux adresses, et pas une ────────────────────────────────────
 * Une même personne entre par le tunnel (`Submission.contactEmail`) puis
 * devient apporteure (`ApporteurReseau.email`). Les deux champs sont CHIFFRÉS
 * (`encryptPii`, IV aléatoire) : aucune égalité SQL n'y est possible, et rien
 * ne garantit qu'ils portent la même adresse — un changement d'adresse en cours
 * de dossier laisse les deux vivantes. Or `EmailLog.recipient` est en clair :
 * c'est par LUI qu'on retrouve les courriers, à condition de lui donner toutes
 * les adresses connues. N'en donner qu'une, c'est reproduire le défaut d'origine
 * — une fiche qui affiche « 0 » alors que l'e-mail est parti.
 *
 * `ApporteurReseau.submissionId` (unique, nullable) est le seul lien entre les
 * deux : quand il est nul (dossier créé à la main), il n'y a rien de plus à lire.
 *
 * "server-only" : ces lectures manipulent des adresses en clair, jamais côté client.
 */

import "server-only";

import { prisma } from "@/lib/prisma";
import { decryptPii } from "@/lib/pii-crypto";
import { normaliserAdresses } from "@/features/admin-emails/emails-de-la-personne";

/**
 * Déchiffre tolérant : une valeur absente, vide ou illisible rend `null` plutôt
 * que de lever. Même logique que `dechiffrer()` de la fiche d'une personne —
 * une adresse qu'on ne sait pas relire ne doit pas rendre la fiche muette.
 */
function dechiffrer(v: string | null | undefined): string | null {
  if (!v) return null;
  try {
    const clair = decryptPii(v);
    return typeof clair === "string" && clair.length > 0 ? clair : null;
  } catch {
    return null;
  }
}

/**
 * L'adresse du dossier apporteur et celle de sa candidature d'origine, fondues
 * avec `emailActuel` (celle que la fiche affiche déjà). Base muette : on rend au
 * moins ce qu'on tenait en clair — jamais une liste vide par accident.
 */
export async function adressesConnuesDeLApporteur(
  apporteurId: string,
  emailActuel: string | null,
): Promise<string[]> {
  // Les adresses quittées par un changement d'adresse e-mail (plan 2026-12-12) : les e-mails qui leur ont été
  // envoyés restent rattachés à la personne. Lecture à part : une table absente ou illisible ne rend pas la fiche muette.
  const quittees = await adressesQuitteesParChangement(apporteurId);
  try {
    const a = await prisma.apporteurReseau.findUnique({
      where: { id: apporteurId },
      select: { submissionId: true },
    });
    const submissionId = a?.submissionId ?? null;
    if (!submissionId) return normaliserAdresses([emailActuel, ...quittees]);
    const candidature = await prisma.submission.findUnique({
      where: { id: submissionId },
      select: { contactEmail: true },
    });
    return normaliserAdresses([emailActuel, dechiffrer(candidature?.contactEmail), ...quittees]);
  } catch {
    return normaliserAdresses([emailActuel, ...quittees]);
  }
}

/**
 * Les adresses déchiffrées des changements d'adresse e-mail confirmés : l'ancienne adresse de chaque ligne
 * `confirmee`, et les DEUX adresses d'une ligne remise en arrière (`annulee_retour`, la nouvelle a été celle de la
 * fiche pendant un temps). Chiffrées en `enc:v2` avec donnée liée : on déchiffre avec la même. Jamais d'erreur.
 */
async function adressesQuitteesParChangement(apporteurId: string): Promise<string[]> {
  try {
    const lignes = await prisma.apporteurChangementEmail.findMany({
      where: { apporteurId, statut: { in: ["confirmee", "annulee_retour"] } },
      select: { id: true, statut: true, ancienEmail: true, nouvelEmail: true },
    });
    const adresses: Array<string | null> = [];
    for (const l of lignes) {
      adresses.push(dechiffrerAvecDonneeLiee(l.ancienEmail, `changement-email:${l.id}:ancien`));
      if (l.statut === "annulee_retour") {
        adresses.push(dechiffrerAvecDonneeLiee(l.nouvelEmail, `changement-email:${l.id}:nouvel`));
      }
    }
    return adresses.filter((x): x is string => x !== null);
  } catch {
    return [];
  }
}

function dechiffrerAvecDonneeLiee(v: string | null | undefined, aad: string): string | null {
  if (!v) return null;
  try {
    const clair = decryptPii(v, { aad });
    return typeof clair === "string" && clair.length > 0 ? clair : null;
  } catch {
    return null;
  }
}

/**
 * Le chemin inverse : la candidature d'abord, l'adresse du dossier apporteur
 * ensuite (lue par `submissionId`, qui est unique). Sert aux écrans qui partent
 * de la fiche contact — l'e-mail « apporteur-issue-retenu » y est rattaché, et
 * son destinataire peut être l'adresse du dossier, pas celle de la candidature.
 */
export async function adressesConnuesDeLaCandidature(
  submissionId: string,
  contactEmailClair: string | null,
): Promise<string[]> {
  try {
    const a = await prisma.apporteurReseau.findUnique({
      where: { submissionId },
      select: { email: true },
    });
    return normaliserAdresses([contactEmailClair, dechiffrer(a?.email)]);
  } catch {
    return normaliserAdresses([contactEmailClair]);
  }
}
