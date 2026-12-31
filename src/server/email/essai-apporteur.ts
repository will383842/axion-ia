/**
 * Essais des e-mails apporteurs : la console envoie cinq e-mails, données INVENTÉES, à UNE seule
 * adresse réglée sur le serveur, jamais à une personne de la base.
 *
 * Module pur (ni base, ni `server-only`) : le worker l'importe pour neutraliser le rendu.
 */

import { euros } from "@/features/apporteurs-reseau/regles";
import { EMAIL_SIGNATURE } from "@/lib/email/legal-footer";
import { COORDONNEES_PUBLIQUES } from "@/lib/identite-legale-ssot";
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

/** Marque portée par la charge : le worker neutralise alors les liens et préfixe l'objet. */
export const MARQUE_ESSAI = "essaiApporteur";

export const PREFIXE_OBJET_ESSAI = "[ESSAI] ";

export const ENTITE_ESSAI = "EssaiEmailsApporteur";

/** La page d'accueil : où mène tout lien qui n'est pas une page publique de la liste fermée. */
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

/** La phrase en tête d'un essai : sans elle, « tout mène à l'accueil » passe pour une panne. */
export const AVIS_ESSAI =
  "Essai : les boutons qui ouvrent un espace personnel mènent ici à la page d'accueil.";

/**
 * Liste FERMÉE des pages publiques du site qu'un essai laisse ouvrir : chemin EXACT, sans paramètre ni
 * ancre. Aucune ne porte de donnée personnelle. Tout ce qui n'y est pas (espace personnel, opposition
 * signée, jeton, console) va à l'accueil.
 */
export const CHEMINS_PUBLICS_ESSAI: readonly string[] = [
  "/fr/appel",
  "/fr/appel/apporteur",
  "/fr/mentions-legales",
  "/fr/politique-confidentialite",
  "/fr/avis",
  "/fr/avis/deposer",
];

/** Les réseaux sociaux de la maison, les mêmes que la signature et le pied de page. */
function reseauxPublics(): string[] {
  return [
    process.env["COMPANY_LINKEDIN"] || COORDONNEES_PUBLIQUES.linkedinEntreprise,
    EMAIL_SIGNATURE.linkedin,
    "https://www.facebook.com/axioniacom",
    "https://x.com/AxionIAFrance",
  ];
}

const sansBarreFinale = (chemin: string): string => chemin.replace(/(.)\/+$/, "$1");

/** L'adresse qu'un essai peut garder pour `url` : la page publique NUE, sinon l'accueil. */
export function lienEssai(url: string): string {
  let u: URL;
  try {
    u = new URL(url.replace(/&amp;/g, "&"));
  } catch {
    return ACCUEIL_ESSAI;
  }
  if (u.username !== "" || u.password !== "") return ACCUEIL_ESSAI;
  const chemin = sansBarreFinale(u.pathname);
  const reseau = reseauxPublics().find((r) => {
    const a = new URL(r);
    return u.origin === a.origin && chemin === sansBarreFinale(a.pathname);
  });
  if (reseau) return reseau;
  const site = new URL(SITE_URL).origin;
  return u.origin === site && CHEMINS_PUBLICS_ESSAI.includes(chemin)
    ? `${site}${chemin}`
    : ACCUEIL_ESSAI;
}

/** Une adresse dans du texte : la ponctuation de fin de phrase n'en fait pas partie. */
function remplacerAdresse(brute: string): string {
  const fin = /[.,;:!?]+$/.exec(brute)?.[0] ?? "";
  return `${lienEssai(brute.slice(0, brute.length - fin.length))}${fin}`;
}

/**
 * Rendu d'un essai : chaque lien web (bouton, pied de page, lien d'opposition signé, version texte)
 * devient la page d'accueil, sauf les pages publiques de la liste fermée, sans leurs paramètres.
 * L'objet porte « [ESSAI] » et le corps commence par `AVIS_ESSAI`. Les images (`src`) et les
 * `mailto:` ne bougent pas.
 */
export function neutraliserEssai(rendu: { subject: string; html: string; text: string }): {
  subject: string;
  html: string;
  text: string;
} {
  const html = rendu.html
    .replace(/href=(["'])(https?:\/\/.*?)\1/gi, (_t, _g, url: string) => `href="${lienEssai(url)}"`)
    // Adresse recopiée en clair dans le corps (entre deux balises).
    .replace(
      /(>[^<]*?)(https?:\/\/[^\s<"']+)/gi,
      (_t, avant: string, url: string) => `${avant}${remplacerAdresse(url)}`,
    );
  const avis = `<p style="margin:0;padding:12px 16px;text-align:center;font-family:Arial,sans-serif;font-size:14px;color:#2a2520;background:#faf8f3">${AVIS_ESSAI.replace(/'/g, "&#x27;")}</p>`;
  return {
    subject: rendu.subject.startsWith(PREFIXE_OBJET_ESSAI)
      ? rendu.subject
      : `${PREFIXE_OBJET_ESSAI}${rendu.subject}`,
    html: /<body[^>]*>/i.test(html)
      ? html.replace(/<body[^>]*>/i, (balise) => `${balise}${avis}`)
      : `${avis}${html}`,
    text: `${AVIS_ESSAI}\n\n${rendu.text.replace(/https?:\/\/[^\s<>"'\])]+/gi, remplacerAdresse)}`,
  };
}
