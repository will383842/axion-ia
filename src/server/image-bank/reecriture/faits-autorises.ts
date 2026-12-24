// G9-11, plan §2 : la SEULE source de vérité des fiches réécrites de la galerie.
//
// Les faits qui existent déjà ailleurs sont IMPORTÉS, jamais recopiés. Ce que le
// rédacteur ne trouve pas ici n'existe pas : il ne l'écrit pas.
//
// Module pur : aucun accès base, aucun effet au chargement.

import {
  CHEMIN_JOURNEE_IA,
  DEROULE_JOURNEE_IA,
  DESCRIPTION_ENTITE_FR,
} from "@/content/journee-ia-commun";
import { OFFRE_JOURNEE_IA } from "@/content/offre";
import { SERVICE_BY_ID } from "@/content/services";
import { getVilleCore } from "@/content/villes/core";
import { VILLES_INDEXEES } from "@/content/villes/villes-indexees";
import { IDENTITE_LEGALE } from "@/lib/identite-legale-ssot";

import type { Module } from "../taxonomy";

export const MARQUE = "Axion-IA";
export const LICENCE_IMAGES = "CC BY 4.0";
export const CREDIT_IMAGES = IDENTITE_LEGALE.legalName;

/**
 * Les liens qu'une fiche peut porter, lus dans le code du site. Aucun agenda en
 * ligne (D7). `/fr/interventions` n'y est pas : la page redirige vers les formations.
 */
export const LIENS = {
  journeeIa: `/fr${CHEMIN_JOURNEE_IA}`,
  audit: `/fr${SERVICE_BY_ID.audit.href}`,
  formations: `/fr${SERVICE_BY_ID.formations.href}`,
  implementation: `/fr${SERVICE_BY_ID.implementation.href}`,
  coaching: `/fr${SERVICE_BY_ID.unAUn.href}`,
  contact: "/fr/contact",
  implantations: "/fr/implantations",
};

export type OffreId = "journeeIa" | "formations" | "audit" | "implementation" | "coaching";

/** Les offres vendues, sous leur nom officiel, sans aucun montant. */
export const OFFRES: Readonly<Record<OffreId, { nom: string; lien: string }>> = {
  journeeIa: { nom: OFFRE_JOURNEE_IA.nom, lien: LIENS.journeeIa },
  formations: { nom: SERVICE_BY_ID.formations.officialFr, lien: LIENS.formations },
  audit: { nom: SERVICE_BY_ID.audit.officialFr, lien: LIENS.audit },
  implementation: { nom: SERVICE_BY_ID.implementation.officialFr, lien: LIENS.implementation },
  coaching: { nom: SERVICE_BY_ID.unAUn.officialFr, lien: LIENS.coaching },
};

export const LIENS_AUTORISES: ReadonlySet<string> = new Set(Object.values(LIENS));

/** La ou les pages service d'un module ; un module absent n'en impose aucune. */
export const LIENS_SERVICE_PAR_MODULE: Partial<Record<Module, ReadonlyArray<string>>> = {
  audits: [LIENS.audit],
  interventions: [LIENS.formations],
  implementations: [LIENS.implementation],
  "un-a-un": [LIENS.coaching],
};

/** Le lien d'une ville, seulement si sa page est indexée ; `null` sinon. */
export function lienVille(slugVille: string): string | null {
  if (!VILLES_INDEXEES.has(slugVille)) return null;
  const ville = getVilleCore(slugVille);
  return ville ? `${LIENS.implantations}/${ville.region}/${ville.slug}` : null;
}

/** Liste blanche des liens : les offres, plus les seules villes indexées. */
export function estLienAutorise(lien: string): boolean {
  if (LIENS_AUTORISES.has(lien)) return true;
  const slugVille = lien.split("/").pop() ?? "";
  return lienVille(slugVille) === lien;
}

/** Le bloc de faits injecté dans les prompts de la chaîne de réécriture. */
export function construireFaitsAutorises(): string {
  return [
    "FAITS AUTORISÉS (tout ce qui n'est pas ici ou visible dans l'image est interdit).",
    "Ces phrases sont des faits, pas un texte à recopier : reformulez-les sans jargon, sans reprendre leurs durées ni leurs chiffres.",
    `Présentation : ${DESCRIPTION_ENTITE_FR}`,
    `Journée IA (${LIENS.journeeIa}) : ${DEROULE_JOURNEE_IA}`,
    "Journée IA : pour les TPE et PME, dans leurs locaux. Jamais proposée sur une fiche destinée à une ETI.",
    "L'attestation est liée à l'après-midi de la Journée IA (la formation) seulement.",
    "Le rapport estime ce que chaque piste peut faire gagner à l'entreprise. Ne donnez jamais de chiffre.",
    `Entreprise : marque « ${MARQUE} », société ${IDENTITE_LEGALE.legalName}, entreprise française avec des collaborateurs.`,
    `Images : licence ${LICENCE_IMAGES}, crédit « ${CREDIT_IMAGES} ». Les images créées avec une IA n'annoncent aucune licence. Aucune image de la galerie ne montre une personne de l'entreprise.`,
    "Offres, toujours sans prix. La Journée IA est l'offre phare ; les fiches ne parlent pas que de l'audit :",
    ...Object.values(OFFRES).map((o) => `- ${o.nom} (${o.lien})`),
    "Dans vos textes, écrivez « mise en place sur mesure » et « coaching individuel ».",
    `Contact : ${LIENS.contact} (un formulaire, pas un agenda en ligne).`,
    `Villes : lien ${LIENS.implantations}/<région>/<ville> seulement si la page de la ville est indexée ; sinon écrivez « partout en France » avec ${LIENS.implantations}.`,
    "Ni adresse ni lien dans les textes : ils vont dans « liens ».",
  ].join("\n");
}
