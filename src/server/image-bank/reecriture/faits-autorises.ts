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
import { getVilleCore } from "@/content/villes/core";
import { VILLES_INDEXEES } from "@/content/villes/villes-indexees";
import { IDENTITE_LEGALE } from "@/lib/identite-legale-ssot";

import type { Module } from "../taxonomy";

export const MARQUE = "Axion-IA";
export const LICENCE_IMAGES = "CC BY 4.0";
export const CREDIT_IMAGES = IDENTITE_LEGALE.legalName;

/** Les liens d'offre qu'une fiche peut porter. Aucun agenda en ligne (D7). */
export const LIENS = {
  journeeIa: `/fr${CHEMIN_JOURNEE_IA}`,
  audit: "/fr/audit",
  interventions: "/fr/interventions",
  formations: "/fr/formations",
  implementation: "/fr/implementation",
  individuel: "/fr/interventions/individuel",
  contact: "/fr/contact",
  implantations: "/fr/implantations",
} as const;

export const LIENS_AUTORISES: ReadonlySet<string> = new Set(Object.values(LIENS));

/** La ou les pages service d'un module ; un module absent n'en impose aucune. */
export const LIENS_SERVICE_PAR_MODULE: Partial<Record<Module, ReadonlyArray<string>>> = {
  audits: [LIENS.audit],
  interventions: [LIENS.interventions, LIENS.formations],
  implementations: [LIENS.implementation],
  "un-a-un": [LIENS.individuel],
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
    "Journée IA : pour les PME et TPE de 2 à 250 salariés, dans leurs locaux. Jamais proposée sur une fiche destinée à une ETI.",
    "Le rapport estime ce que chaque piste peut faire gagner à l'entreprise. Ne donnez jamais de chiffre.",
    `Entreprise : marque « ${MARQUE} », société ${IDENTITE_LEGALE.legalName}, start-up française avec des collaborateurs.`,
    `Images : licence ${LICENCE_IMAGES}, crédit « ${CREDIT_IMAGES} ». Aucune image de la galerie ne montre une personne de l'entreprise.`,
    `Offres, toujours sans prix : audit (${LIENS.audit}) ; formations (${LIENS.interventions}, ${LIENS.formations}) ; mise en place sur mesure (${LIENS.implementation}) ; accompagnement individuel (${LIENS.individuel}).`,
    `Contact : ${LIENS.contact} (un formulaire, pas un agenda en ligne).`,
    `Villes : lien ${LIENS.implantations}/<région>/<ville> seulement si la page de la ville est indexée ; sinon écrivez « partout en France » avec ${LIENS.implantations}.`,
  ].join("\n");
}
