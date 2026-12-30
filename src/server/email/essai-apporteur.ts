/**
 * Essais des e-mails apporteurs : la console envoie cinq e-mails, données INVENTÉES, à UNE seule
 * adresse réglée sur le serveur, jamais à une personne de la base.
 *
 * Module pur (ni base, ni `server-only`) : le worker l'importe pour neutraliser le rendu.
 */

import { euros } from "@/features/apporteurs-reseau/regles";
import { SITE_URL } from "@/lib/site-url";
import { normalizeEmail } from "@/lib/security/email-hash";
import type { EmailJobName } from "@/server/queue/types";

/** Les cinq e-mails d'essai, dans l'ordre du parcours d'un apporteur. */
export const ESSAIS_APPORTEUR = [
  { gabarit: "candidature-commercial-confirmee", libelle: "Candidature reçue" },
  { gabarit: "apporteur-contrat-signe", libelle: "Contrat signé" },
  { gabarit: "apporteur-presentation-recue-rendez-vous", libelle: "Entreprise réservée" },
  { gabarit: "apporteur-releve", libelle: "Commission facturée" },
  { gabarit: "apporteur-virement-fait", libelle: "Virement fait" },
] as const satisfies ReadonlyArray<{ gabarit: EmailJobName; libelle: string }>;

export type GabaritEssaiApporteur = (typeof ESSAIS_APPORTEUR)[number]["gabarit"];

/** Marque portée par la charge : le worker coupe alors tous les liens et préfixe l'objet. */
export const MARQUE_ESSAI = "essaiApporteur";

export const PREFIXE_OBJET_ESSAI = "[ESSAI] ";

export const ENTITE_ESSAI = "EssaiEmailsApporteur";

/** La page d'accueil : la seule adresse web qu'un essai contient. */
export const ACCUEIL_ESSAI = `${SITE_URL}/fr`;

/**
 * L'adresse des essais, lue du réglage serveur `APPORTEUR_EMAILS_ESSAI_ADRESSE`. UNE seule adresse :
 * vide, plusieurs (virgule, point-virgule, espace) ou mal formée = `null`. Jamais écrite dans le code.
 */
export function adresseEssaiApporteur(
  env: Readonly<Record<string, string | undefined>> = process.env,
): string | null {
  const v = (env["APPORTEUR_EMAILS_ESSAI_ADRESSE"] ?? "").trim();
  if (v.length > 254 || !/^[^\s@,;<>"']+@[^\s@,;<>"']+\.[^\s@,;<>"']+$/.test(v)) return null;
  return normalizeEmail(v);
}

/** La charge d'un essai : personnes et sommes inventées, aucun jeton, aucune pièce jointe. */
export function chargeEssai(gabarit: GabaritEssaiApporteur): Record<string, unknown> {
  const commun = {
    [MARQUE_ESSAI]: true,
    contactName: "Camille Exemple",
    lienEspace: ACCUEIL_ESSAI,
  };
  switch (gabarit) {
    case "candidature-commercial-confirmee":
      return { ...commun, submissionId: "essai" };
    case "apporteur-contrat-signe":
      return {
        ...commun,
        dossierUrl: ACCUEIL_ESSAI,
        regleRendezVous: true,
        departSixMois: "reservation",
        auDix: true,
      };
    case "apporteur-presentation-recue-rendez-vous":
      return {
        ...commun,
        entreprise: "Société Exemple",
        dateFinReservation: "4 décembre 2026",
        departSixMois: "reservation",
      };
    // Les dates se suivent : facture en octobre, virement au 10 du mois suivant (`auDix`).
    case "apporteur-releve":
      return {
        ...commun,
        montant: euros(60_000),
        numeroAutofacture: "ESSAI-0001",
        echeance: "10 novembre 2026",
      };
    case "apporteur-virement-fait":
      return {
        ...commun,
        montant: euros(60_000),
        numeros: "n° ESSAI-0001",
        dateVirement: "10 novembre 2026",
      };
  }
}

export function estEssaiApporteur(payload: unknown): boolean {
  return (
    payload !== null &&
    typeof payload === "object" &&
    (payload as Record<string, unknown>)[MARQUE_ESSAI] === true
  );
}

/**
 * Rendu d'un essai : TOUT lien web (bouton, pied de page, lien d'opposition signé, version texte)
 * devient la page d'accueil, et l'objet porte « [ESSAI] ». Les images (`src`) et les `mailto:` ne
 * bougent pas.
 */
export function neutraliserEssai(rendu: { subject: string; html: string; text: string }): {
  subject: string;
  html: string;
  text: string;
} {
  return {
    subject: rendu.subject.startsWith(PREFIXE_OBJET_ESSAI)
      ? rendu.subject
      : `${PREFIXE_OBJET_ESSAI}${rendu.subject}`,
    html: rendu.html
      .replace(/href=(["'])https?:\/\/.*?\1/gi, `href="${ACCUEIL_ESSAI}"`)
      // Adresse recopiée en clair dans le corps (entre deux balises).
      .replace(/(>[^<]*?)https?:\/\/[^\s<"']+/gi, `$1${ACCUEIL_ESSAI}`),
    text: rendu.text.replace(/https?:\/\/[^\s<>"'\])]+/gi, ACCUEIL_ESSAI),
  };
}
