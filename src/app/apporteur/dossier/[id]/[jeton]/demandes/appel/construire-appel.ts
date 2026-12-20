// Construit `AppelEspace` (la carte « appel réel ») depuis les colonnes d'une demande lues en base. PUR : aucun accès à la
// base, aucune horloge (`maintenant` est un paramètre), pas de server-only. Le seul régime lu est « appel_v4 » ; ailleurs, `null`.
//
// Règles, dans l'ordre :
//  · coordonnées du client : SEULEMENT à l'état « pris », « essai » ou « contact », et si `coordonneesMasquees` (la règle unique, aussi
//    appelée par l'export) ne les masque pas : appel pris, pas de reprise, et (contact posé OU `maintenant` strictement avant
//    l'heure limite). À l'heure pile : elles disparaissent ;
//  · contact déjà noté : état « contact » si le journal le dit, sinon « inconnu » (texte neutre) ; état hors « option » / « essai », nombre de prolongations hors 1 ou 2 à l'état « essai » : « inconnu » ;
//  · close par la déclaration d'un autre apporteur : « plus_disponible » ;
//  · reprise par l'équipe : « reprise_equipe » ;
//  · faits d'avant la prise : voir `faitsDepuisEntreprise` (registre) et `besoinDepuisDetails` (sujet choisi par le client).
import { ETAT_APPEL_CLOSE_AUTRE } from "@/features/apporteurs-reseau/cloture-autre-declaration";
import { heureLimiteGarde } from "@/lib/equipe/garde-demande";
import { coordonneesMasquees, REGIME_APPEL_LECTURE } from "@/lib/equipe/masque-coordonnees";
import { TYPE_GROUPS, unifiedTypeLabel } from "@/lib/schemas/unified-contact-schema";

import type { AppelEspace, CoordonneesAppel, FaitsAppel } from "./contrat-appel";
import type { JournalDemande } from "./journal-appel";

/** Valeur de `appel_etat` posée par l'attribution depuis la console (copie : ce module reste pur, sans import serveur). */
const ETAT_APPEL_ATTRIBUEE = "attribuee";

export interface EntreeAppel {
  regime: string | null;
  appelEtat: string | null;
  appelPrisAt: Date | null;
  appelJusquAt: Date | null;
  appelProlongations: number | null;
  appelContactId: string | null;
  repriseAt: Date | null;
  /** Demande terminée (calculée par la lecture avec `etatRappel`) : aucune coordonnée n'est rendue. */
  terminee?: boolean;
  /** Demande d'essai : aucun client réel. */
  test: boolean;
  /** Coordonnées déjà lues (le masque est ré-appliqué ici : jamais de confiance à l'appelant). */
  coordonnees: CoordonneesAppel;
  faits: FaitsAppel | null;
  /** Sujet choisi par le client (libellé déjà fermé, `besoinDepuisDetails`) ; il ne dépend pas des faits de l'entreprise. */
  besoin?: string | null;
  /** Heure de réception de la demande (la limite initiale s'en déduit). */
  creeAt?: Date | null;
  /** Limite posée à la réception : sert à vérifier la limite déduite. */
  gardeJusquAt?: Date | null;
  /** Promesse faite au client : sans elle lisible, la demande n'a jamais été offerte (doublon) : texte neutre. */
  promesseClientAt?: Date | null;
  /** Journal lu pour cette demande ; `null` : non lu (erreur de lecture, ou demande absente du journal). */
  journal?: JournalDemande | null;
  /** Fin réelle de la réservation du client (ligne de réservation de la présentation liée) ; `null` : introuvable ou erreur de lecture. */
  reserveeJusqua?: Date | null;
  /** La page du collaborateur est en pause (ou sa lecture a échoué) : une offre pas encore prise ne se prend plus. */
  pause?: boolean;
  /** Accord de l'entreprise pour le téléphone ; inconnu = absent. */
  rappelSouhaite?: boolean;
  /**
   * L'avenant d'appel ou le contrat de cette personne a pris fin (article 15.4 ou 15.5) : une offre NON prise n'est
   * plus prenable (le serveur la refuse). Une option déjà prise se poursuit : elle n'est pas concernée.
   */
  offreEteinte?: boolean;
}

/**
 * Limite de départ (avant tout essai) : celle que `heureLimiteGarde` donne à l'heure de réception, SEULEMENT si c'est bien
 * elle qui a posé `gardeJusquAt` (même instant) et si le reste est cohérent : elle précède la limite en cours, et le premier
 * essai (s'il est lu) tombe avant elle. Au moindre doute : `null` (la carte dit jusqu'à quand, sans ouvrir le second essai).
 */
export function limiteInitiale(
  creeAt: Date | null | undefined,
  gardeJusquAt: Date | null | undefined,
  fin: Date | null,
  premierEssaiAt: Date | null | undefined,
): Date | null {
  const ok = (d: unknown): d is Date => d instanceof Date && !Number.isNaN(d.getTime());
  if (!ok(creeAt) || !ok(gardeJusquAt) || !ok(fin)) return null;
  let calculee: Date;
  try {
    calculee = heureLimiteGarde(creeAt);
  } catch {
    return null;
  }
  if (calculee.getTime() !== gardeJusquAt.getTime()) return null;
  if (calculee.getTime() >= fin.getTime()) return null;
  if (ok(premierEssaiAt) && premierEssaiAt.getTime() > calculee.getTime()) return null;
  return calculee;
}

const AUCUN_FAIT: FaitsAppel = { secteur: null, effectif: null, departement: null, besoin: null };

/**
 * Libellés du sujet choisi par le client : ceux du formulaire (`unifiedTypeLabel`), pour les seuls types « projet IA ».
 * Presse, recrutement, partenariat, investisseur, conférence, support et « autre » n'y sont pas : `null`.
 */
const BESOINS: ReadonlyMap<string, string> = new Map(
  TYPE_GROUPS.projet.map((t) => [t, unifiedTypeLabel(t, "fr")] as const),
);

/**
 * Sujet choisi par le client, lu dans `details.unifiedType` d'une soumission. Seule cette valeur fermée est lue : jamais le
 * message, ni le sous-type libre, ni un autre champ. Absent, inconnu ou mal typé : `null`.
 */
export function besoinDepuisDetails(details: unknown): string | null {
  if (typeof details !== "object" || details === null || Array.isArray(details)) return null;
  if (!Object.hasOwn(details, "unifiedType")) return null;
  const type = (details as Record<string, unknown>).unifiedType;
  return typeof type === "string" ? (BESOINS.get(type) ?? null) : null;
}

/** Faits montrés avant la prise : ceux du registre, plus le sujet du client (qui reste même sans fait d'entreprise). */
function faitsOffre(e: EntreeAppel): FaitsAppel {
  const besoin = typeof e.besoin === "string" && e.besoin.trim() !== "" ? e.besoin : null;
  return { ...(e.faits ?? AUCUN_FAIT), besoin };
}

export function construireAppel(e: EntreeAppel, maintenant: Date): AppelEspace | null {
  if (e.regime !== REGIME_APPEL_LECTURE) return null;
  const fin = e.appelJusquAt;
  const base = {
    test: e.test,
    rappelSouhaite: e.rappelSouhaite === true,
    finInitiale: null as Date | null,
    fin,
    prolongations: 0 as 0 | 1 | 2,
    faits: AUCUN_FAIT,
    coordonnees: null,
    messageClientAt: null,
    rendezVousAt: null,
    contact: null,
  };
  const inconnu = (): AppelEspace => ({ ...base, etat: "inconnu" });
  if (e.appelContactId) {
    // Contact déjà noté : lu dans le journal (état « contact » ; coordonnées selon la règle unique : visibles tant que la
    // reprise par l'équipe n'a pas eu lieu). Journal absent ou muet : texte neutre, jamais celui de la reprise par l'équipe.
    const at = e.journal?.contactAt ?? null;
    if (at && !Number.isNaN(at.getTime())) {
      const jusqua = e.reserveeJusqua;
      const reservee = jusqua instanceof Date && !Number.isNaN(jusqua.getTime());
      return {
        ...base,
        etat: "contact",
        coordonnees: visibles(e, maintenant),
        contact: reservee
          ? { faitAt: at, reserveeJusqua: jusqua, suite: "reservee" }
          : { faitAt: at, reserveeJusqua: null, suite: "a_trancher" },
      };
    }
    return { ...inconnu(), contactNote: true };
  }
  // Close par la déclaration d'un autre apporteur : « plus disponible », sans nom ni cause (jamais « Axion-IA.com s'en occupe »).
  if (e.repriseAt && e.appelEtat === ETAT_APPEL_CLOSE_AUTRE)
    return { ...base, etat: "plus_disponible" };
  if (e.repriseAt) return { ...base, etat: "reprise_equipe" };

  // Demande confiée à CETTE personne par Axion-IA.com (état « attribuee », aucune reprise posée) : elle est à elle.
  // Coordonnées : la règle unique ci-dessous, sans exception (le masque est le même pour l'export).
  if (e.appelEtat === ETAT_APPEL_ATTRIBUEE)
    return { ...base, etat: "attribuee", coordonnees: visibles(e, maintenant) };

  // Demande neuve : le moteur ne pose l'état « option » qu'à la prise. Tant que rien n'est écrit (état vide, ni prise ni
  // contact), la demande est à prendre jusqu'à son heure limite de garde ; sans heure limite lisible : texte neutre.
  if (e.appelEtat === null && !e.appelPrisAt && e.appelProlongations === null) {
    const garde = e.gardeJusquAt;
    if (!(garde instanceof Date) || Number.isNaN(garde.getTime())) return inconnu();
    const promesse = e.promesseClientAt;
    if (!(promesse instanceof Date) || Number.isNaN(promesse.getTime())) return inconnu();
    // Pause posée après l'arrivée de l'offre, avant la prise : état « pause », sans bouton ni coordonnées. L'heure limite
    // passée, la carte reprend son chemin habituel (« trop tard »).
    if (e.pause === true && garde.getTime() > maintenant.getTime())
      return { ...base, etat: "pause" };
    // Offre éteinte par la fin de l'avenant ou du contrat : ni « Je prends », ni cause ; la demande n'est plus disponible.
    if (e.offreEteinte === true) return { ...base, etat: "plus_disponible" };
    return { ...base, etat: "offre", fin: garde, finInitiale: garde, faits: faitsOffre(e) };
  }

  const p = e.appelProlongations ?? 0;
  if (e.appelEtat === "option") {
    if (p !== 0) return inconnu();
    if (!e.appelPrisAt) {
      if (e.pause === true && fin instanceof Date && fin.getTime() > maintenant.getTime())
        return { ...base, etat: "pause" };
      if (e.offreEteinte === true) return { ...base, etat: "plus_disponible" };
      return { ...base, etat: "offre", faits: faitsOffre(e) };
    }
    return { ...base, etat: "pris", coordonnees: visibles(e, maintenant) };
  }
  if (e.appelEtat === "essai") {
    if (!e.appelPrisAt || (p !== 1 && p !== 2)) return inconnu();
    return {
      ...base,
      etat: "essai",
      prolongations: p,
      finInitiale:
        p === 1 ? limiteInitiale(e.creeAt, e.gardeJusquAt, fin, e.journal?.premierEssaiAt) : null,
      coordonnees: visibles(e, maintenant),
    };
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
      terminee: e.terminee === true,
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
 * seulement : toute autre valeur donne `null`. Le besoin n'est pas un fait du registre : il vient du client
 * (`besoinDepuisDetails`) et se joint à part, ici toujours `null`.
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
