// JobPosting PRUDENT de la page principale des apporteurs d'affaires, et d'elle seule.
//
// B5 levée pour CETTE SEULE page par décision de Will du 25/11/2026 : les risques juridique
// (salariat déguisé) et Google (règle affiliate) sont assumés. `/memo-isere` reste exclue.
//
// Construit ici, HORS des dossiers apporteurs : la garde `jur-copy-indicative` refuse ce
// balisage dans `src/content/recrutement` et `src/components/recrutement`, et elle ne doit pas
// être affaiblie. Ce que ce balisage porte, depuis le 31/12/2026 (demande du propriétaire) :
//  - `incentiveCompensation` : la commission de la Journée IA, telle que la page l'affiche
//    (« 500 € HT sur chaque Journée IA payée, à titre indicatif »), montant lu à la source unique
//    (`pricing.ts`, comme `chiffresApporteurs` de la page) et seulement tant que l'interrupteur R7 l'autorise ;
//  - `validThrough` : la date AFFICHÉE (31/12 de l'année suivante, heure de Paris), jamais écrite en base.
// Ce qu'il ne porte JAMAIS : `baseSalary` (ce serait annoncer un salaire fixe qui n'existe pas :
// c'est un indépendant payé à la commission), période (jour, mois, an), avantages, horaires.
// Le texte reprend des phrases VISIBLES sur la page ; « aucun revenu n'est promis » y reste.
import { COMMISSIONS_PUBLIQUES_AFFICHEES } from "@/content/recrutement/commission-publique";
import { APPORTEUR_JOB_POSTING_DATE_POSTED } from "@/content/recrutement/dates";
import { COMMISSION_JOURNEE_IA_EUR } from "@/content/pricing";
import { SITE_URL } from "@/lib/seo";
import { dateFinAfficheeIso } from "@/lib/seo/fin-annonce-affichee";
import { HIRING_ORG } from "@/lib/seo/job-posting";

/** « 500 € HT sur chaque Journée IA payée, à titre indicatif » ; `null` si le montant ne doit pas sortir (R7). */
export function commissionIndicative(): string | null {
  if (!COMMISSIONS_PUBLIQUES_AFFICHEES) return null;
  // Même source (`pricing.ts`) et même mise en forme que `chiffresApporteurs().commission` (espaces insécables).
  const montant = `${COMMISSION_JOURNEE_IA_EUR.toLocaleString("fr-FR").replace(/[\u202f\s]/g, "\u00a0")}\u00a0€`;
  return `${montant} HT sur chaque Journée IA payée, à titre indicatif`;
}

function description(commission: string | null): string {
  const paragrapheCommission = commission
    ? `<p>Une commission est due : ${commission}. Elle vous est due quand l’entreprise a réglé sa facture, selon les règles écrites dans votre contrat. Le montant perçu dépend uniquement des Journées IA payées : aucun revenu n’est promis.</p>`
    : "<p>Une commission est due sur chaque Journée IA payée : elle vous est due quand l’entreprise a réglé sa facture, selon les règles écrites dans votre contrat. Le montant perçu dépend uniquement des Journées IA payées : aucun revenu n’est promis.</p>";
  return [
    "<p>Vous connaissez des dirigeants de PME : présentez-leur la Journée IA. Axion-IA.com prend le rendez-vous, fait le devis, anime la journée et facture.</p>",
    "<p>Vous intervenez comme indépendant, avec un SIREN actif, dans le cadre d’un contrat d’apport d’affaires. Ce n’est pas un contrat de travail : pas d’horaires, pas de quota ni d’objectif, pas d’exclusivité, pas de reporting, pas de frais d’entrée.</p>",
    paragrapheCommission,
    "<p>La suite : un échange en visio, puis le contrat à lire avant de signer.</p>",
  ].join("");
}

export function buildApporteurJobPostingJsonLd(
  locale: string,
  maintenant: Date = new Date(),
): Record<string, unknown> | null {
  if (locale !== "fr") return null;
  const commission = commissionIndicative();
  return {
    "@context": "https://schema.org",
    "@type": "JobPosting",
    title: "Apporteur d'affaires indépendant",
    description: description(commission),
    identifier: {
      "@type": "PropertyValue",
      name: "Axion-IA.com",
      value: "apporteur-affaires-independant",
    },
    datePosted: APPORTEUR_JOB_POSTING_DATE_POSTED,
    // Affichage seulement : 31/12 de l'année suivante, heure de Paris (aucune date n'est écrite en base).
    validThrough: dateFinAfficheeIso(null, maintenant),
    employmentType: "CONTRACTOR",
    hiringOrganization: HIRING_ORG,
    jobLocationType: "TELECOMMUTE",
    applicantLocationRequirements: { "@type": "Country", name: "France", identifier: "FR" },
    directApply: true,
    ...(commission ? { incentiveCompensation: commission } : {}),
    url: `${SITE_URL}/fr/devenir-commercial-ia`,
  };
}
