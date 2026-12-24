// ⚠️ PAS de `import "server-only"` : ce module est atteint par `envoyer-reponse.ts`, donc par
// la réponse automatique « poste pourvu » qui tourne dans le WORKER BullMQ (`tsx`, hors de
// Next). Gardé par `tests/unit/ci/aucun-module-du-worker-nimporte-server-only.spec.ts`.

/**
 * LE RENDU D'UNE RÉPONSE À UN CANDIDAT — une seule fonction pour l'envoi ET l'aperçu (I2-2).
 *
 * `ecrireEtEnfilerReponse` (envoi unitaire, groupé et réponse automatique) et les deux actions
 * d'aperçu appellent `rendreReponseCandidat`. Un aperçu rendu par un autre chemin finirait par
 * montrer autre chose que ce qui part.
 *
 * Seule différence : le lien « Supprimer ma candidature ». L'envoi signe un vrai jeton ;
 * l'aperçu pose un lien fictif, sans jeton signé, puis le masque et le rend inerte.
 *
 * Ce module ne journalise rien et ne met rien en cache.
 */

import { renderEmailTemplate } from "@/lib/email/templates";
import { masquerSecretsEmail } from "@/lib/email/masquer-secrets";
import { rendreLiensOuvrables } from "@/lib/email/apercu-lecteur";
import { CHEMIN_SUPPRESSION_CANDIDATURE } from "@/server/careers/lien-suppression-candidature";
import { SITE_URL } from "@/lib/site-url";
import type { Locale } from "../../../prisma/generated/client";

/** Le dossier, réduit à ce dont le rendu a besoin. */
export interface CandidatureARendre {
  locale: Locale;
  offerTitleSnap: string | null;
}

/** Ce que l'auteur a saisi, variables déjà remplies. */
export interface SaisieARendre {
  subject: string;
  bodyMarkdown: string;
}

export async function rendreReponseCandidat(
  candidature: CandidatureARendre,
  saisie: SaisieARendre,
  lienSuppression: string | null,
): Promise<{ subject: string; html: string; text: string }> {
  return renderEmailTemplate("candidature-reponse", candidature.locale, {
    subject: saisie.subject,
    bodyMarkdown: saisie.bodyMarkdown,
    offerTitle: candidature.offerTitleSnap,
    ...(lienSuppression ? { lienSuppression } : {}),
  });
}

/** Ce que le navigateur de la console reçoit : l'objet et un HTML sans aucun jeton. */
export interface ApercuReponseCandidat {
  objet: string;
  html: string;
}

export async function apercevoirReponseCandidat(
  candidature: CandidatureARendre,
  saisie: SaisieARendre,
): Promise<ApercuReponseCandidat> {
  // Lien FICTIF : l'aperçu ne signe aucun jeton de suppression.
  const prefixe = `${SITE_URL}/fr${CHEMIN_SUPPRESSION_CANDIDATURE}`;
  const rendu = await rendreReponseCandidat(candidature, saisie, `${prefixe}?token=apercu`);
  const masque = masquerSecretsEmail({
    subject: rendu.subject,
    html: rendu.html,
    text: rendu.text,
  });
  // Liens publics ouvrables (modèle de la PR 3580) ; le lien personnel et les liens masqués, inertes.
  return { objet: masque.subject, html: rendreLiensOuvrables(masque.html, { exclure: [prefixe] }) };
}
