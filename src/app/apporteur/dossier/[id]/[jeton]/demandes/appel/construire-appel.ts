// Construit `AppelEspace` (la carte « appel réel ») depuis les colonnes d'une demande lues en base. PUR : aucun accès à la
// base, aucune horloge (`maintenant` est un paramètre), pas de server-only. Le seul régime lu est « appel_v4 » ; ailleurs, `null`.
//
// Règles, dans l'ordre :
//  · coordonnées du client : SEULEMENT à l'état « pris » ou « essai », et si `coordonneesMasquees` (la règle unique, aussi
//    appelée par l'export) ne les masque pas : appel pris, pas de reprise, et (contact posé OU `maintenant` strictement avant
//    l'heure limite). À l'heure pile : elles disparaissent ;
//  · contact déjà noté, état hors « option » / « essai », nombre de prolongations hors 1 ou 2 à l'état « essai » : « inconnu » ;
//  · reprise par l'équipe : « reprise_equipe » ;
//  · faits d'avant la prise : voir `faitsDepuisEntreprise`.
import { coordonneesMasquees, REGIME_APPEL_LECTURE } from "@/lib/equipe/masque-coordonnees";

import type { AppelEspace, CoordonneesAppel, FaitsAppel } from "./contrat-appel";

export interface EntreeAppel {
  regime: string | null;
  appelEtat: string | null;
  appelPrisAt: Date | null;
  appelJusquAt: Date | null;
  appelProlongations: number | null;
  appelContactId: string | null;
  repriseAt: Date | null;
  /** Demande d'essai : aucun client réel. */
  test: boolean;
  /** Coordonnées déjà lues (le masque est ré-appliqué ici : jamais de confiance à l'appelant). */
  coordonnees: CoordonneesAppel;
  faits: FaitsAppel | null;
}

const AUCUN_FAIT: FaitsAppel = { secteur: null, effectif: null, departement: null, besoin: null };

export function construireAppel(e: EntreeAppel, maintenant: Date): AppelEspace | null {
  if (e.regime !== REGIME_APPEL_LECTURE) return null;
  const fin = e.appelJusquAt;
  const base = {
    test: e.test,
    finInitiale: null,
    fin,
    prolongations: 0 as 0 | 1 | 2,
    faits: AUCUN_FAIT,
    coordonnees: null,
    messageClientAt: null,
    rendezVousAt: null,
    contact: null,
  };
  const inconnu = (): AppelEspace => ({ ...base, etat: "inconnu" });
  if (e.appelContactId) return inconnu(); // contact déjà noté : lu par un autre lot, ici « inconnu »
  if (e.repriseAt) return { ...base, etat: "reprise_equipe" };

  const p = e.appelProlongations ?? 0;
  if (e.appelEtat === "option") {
    if (p !== 0) return inconnu();
    if (!e.appelPrisAt) return { ...base, etat: "offre", faits: e.faits ?? AUCUN_FAIT };
    return { ...base, etat: "pris", coordonnees: visibles(e, maintenant) };
  }
  if (e.appelEtat === "essai") {
    if (!e.appelPrisAt || (p !== 1 && p !== 2)) return inconnu();
    return { ...base, etat: "essai", prolongations: p, coordonnees: visibles(e, maintenant) };
  }
  return inconnu();
}

function visibles(e: EntreeAppel, maintenant: Date): CoordonneesAppel | null {
  const masque = coordonneesMasquees(
    e.regime,
    null,
    {
      appelPrisAt: e.appelPrisAt,
      repriseAt: e.repriseAt,
      appelJusquAt: e.appelJusquAt,
      appelContactId: e.appelContactId,
    },
    maintenant,
  );
  return masque ? null : { ...e.coordonnees };
}

const SECTEURS: Readonly<Record<string, string | null>> = {
  btp: "Bâtiment",
  sante: "Santé",
  action_sociale: "Action sociale",
  droit: "Droit",
  numerique: "Numérique",
  conseil: "Conseil",
  finance_assurance: "Finance et assurance",
  immobilier: "Immobilier",
  commerce: "Commerce",
  industrie: "Industrie",
  agriculture: "Agriculture",
  transport_logistique: "Transport et logistique",
  hotellerie_restauration: "Hôtellerie et restauration",
  enseignement: "Enseignement",
  administration_publique: "Administration publique",
  arts_culture_sport: "Arts, culture et sport",
  services_aux_entreprises: "Services aux entreprises",
  services_aux_particuliers: "Services aux particuliers",
  autre: null,
};
const TAILLES: Readonly<Record<string, string>> = {
  TPE: "Très petite entreprise",
  PME: "Petite ou moyenne entreprise",
  ETI: "Entreprise de taille intermédiaire",
  GE: "Grande entreprise",
};
const DEPARTEMENT = /^(0[1-9]|[1-8]\d|9[0-5]|2[AB]|97[1-6])$/;

export interface EntrepriseFaits {
  secteur: string | null;
  taille: string | null;
  departement: string | null;
  statutDiffusion: string | null;
  oppositionProspectionRNE: boolean;
  optOut: boolean;
}

/**
 * Faits d'avant la prise, lus dans la base d'entreprises par le SIREN. Seulement si l'origine du SIRET est « suggestion » ou
 * « equipe » (jamais une saisie libre), l'entreprise est diffusible, sans opposition ni désinscription. Valeurs fermées
 * seulement : toute autre valeur donne `null`. Le besoin du client n'est jamais montré avant la prise : toujours `null`.
 */
export function faitsDepuisEntreprise(
  siretOrigine: string | null,
  entreprise: EntrepriseFaits | null,
): FaitsAppel | null {
  if (siretOrigine !== "suggestion" && siretOrigine !== "equipe") return null;
  if (!entreprise) return null;
  if (
    entreprise.statutDiffusion !== "diffusible" ||
    entreprise.oppositionProspectionRNE !== false ||
    entreprise.optOut !== false
  ) {
    return null;
  }
  const secteur =
    entreprise.secteur !== null && Object.hasOwn(SECTEURS, entreprise.secteur)
      ? SECTEURS[entreprise.secteur]!
      : null;
  const effectif =
    entreprise.taille !== null && Object.hasOwn(TAILLES, entreprise.taille)
      ? TAILLES[entreprise.taille]!
      : null;
  const departement =
    entreprise.departement !== null && DEPARTEMENT.test(entreprise.departement)
      ? `Département ${entreprise.departement}`
      : null;
  return { secteur, effectif, departement, besoin: null };
}
