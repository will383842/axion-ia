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
  try {
    const a = await prisma.apporteurReseau.findUnique({
      where: { id: apporteurId },
      select: { submissionId: true },
    });
    const submissionId = a?.submissionId ?? null;
    if (!submissionId) return normaliserAdresses([emailActuel]);
    const candidature = await prisma.submission.findUnique({
      where: { id: submissionId },
      select: { contactEmail: true },
    });
    return normaliserAdresses([emailActuel, dechiffrer(candidature?.contactEmail)]);
  } catch {
    return normaliserAdresses([emailActuel]);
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
