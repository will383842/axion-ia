/**
 * Cas concrets (refonte 2027) : types STRICTS du catalogue. Le schéma est la seule définition ; les types en sont
 * déduits. Source des données : `src/content/cas-concrets/` (copie du catalogue final du Guide de conviction v2).
 *
 * Les textes des cas ne sont JAMAIS réécrits ici : on les affiche tels quels.
 */
import { z } from "zod";

export const GAINS = [
  "marges",
  "charges_de_personnel",
  "chiffre_d_affaires",
  "productivite",
  "rentabilite",
] as const;
export type Gain = (typeof GAINS)[number];

export const SITUATIONS_ENTREE = [
  "se_developper",
  "augmenter_ses_marges",
  "tresorerie",
  "perte_de_clients",
  "gagner_des_clients",
  "charges_trop_lourdes",
  "se_faire_payer",
] as const;

export const TAILLES = [
  "personne_seule",
  "couple",
  "2_a_10",
  "11_a_50",
  "51_a_250",
  "toutes",
] as const;
export type Taille = (typeof TAILLES)[number];

export const FORMES_ORGANISATION = [
  "entreprise",
  "association",
  "federation",
  "groupement",
  "cooperative",
  "collectivite",
  "administration",
  "toutes",
] as const;

export const OFFRES_LIEES = ["journee_ia", "formation", "integration", "accompagnement"] as const;
export type OffreLiee = (typeof OFFRES_LIEES)[number];

const texte = z.string().trim().min(1);

/** Identifiant d'origine d'un cas : une à quatre lettres, un tiret, un numéro (ex. « CV-04 », « G-27 »). */
export const MOTIF_ID = /^[A-Z]{1,4}-\d{1,3}$/;
/** Adresse courte : minuscules, chiffres, tirets. */
export const MOTIF_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const schemaQuestion = z.object({ question: texte, reponse: texte }).strict();

export const schemaRevueDroit = z
  .object({
    date: texte,
    modifie: z.boolean(),
    raison: texte,
    publier_en_dernier: z.boolean().optional(),
  })
  .strict();

export const schemaCas = z
  .object({
    id: z.string().regex(MOTIF_ID),
    lot: texte,
    famille: texte,
    /** A, B, C : verdict de la revue ; NOUVEAU : cas écrit après la revue (lot 16). */
    verdict: z.enum(["A", "B", "C", "NOUVEAU"]),
    absorbe: z.array(z.string().regex(MOTIF_ID)),
    titre: texte,
    situation_depart: texte,
    tache: texte,
    moyen: texte,
    ce_que_ca_change: texte,
    resultat: texte,
    ligne_des_comptes: texte.nullable(),
    gain_principal: z.enum(GAINS),
    gains_secondaires: z.array(z.enum(GAINS)),
    situations_entree: z.array(z.enum(SITUATIONS_ENTREE)),
    secteurs: z.array(texte),
    tailles: z.array(z.enum(TAILLES)).min(1),
    formes_organisation: z.array(z.enum(FORMES_ORGANISATION)).min(1),
    fonction: texte,
    offres_liees: z.array(z.enum(OFFRES_LIEES)),
    formation_associee: texte.nullable(),
    validation_humaine: texte,
    cas_voisins: z.array(z.string().regex(MOTIF_ID)),
    a_verifier_droit: z.string().nullable(),
    statut: z.enum(["pret", "attente_verification_droit"]),
    slug: z.string().regex(MOTIF_SLUG),
    resume_court: texte,
    etapes: z.array(texte).min(1),
    questions: z.array(schemaQuestion),
    decor: texte,
    revue_droit: schemaRevueDroit.optional(),
  })
  .strict();

export type CasConcret = z.infer<typeof schemaCas>;

export const schemaRedirection = z
  .object({
    ancien: z.string().regex(MOTIF_ID),
    accueil: z.string().regex(MOTIF_ID).nullable(),
    raison: texte,
    lot: texte,
    /** Cas d'accueil proposé par la revue quand il a lui-même été retiré ou déplacé. */
    accueil_origine: z.string().regex(MOTIF_ID).optional(),
    statut: texte.optional(),
  })
  .strict();

export type RedirectionCas = z.infer<typeof schemaRedirection>;
