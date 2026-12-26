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

export type CasConcret = z.infer<typeof schemaCas> & {
  /**
   * Secteurs d'origine, posés par `avecTextesReecrits` quand `secteurs` est réécrit. Les facettes (filtres, cas
   * proches) se calculent sur eux ; `secteurs` ne sert alors qu'à l'affichage. Le schéma refuse ce champ au catalogue.
   */
  secteurs_catalogue?: string[] | undefined;
};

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

/* ── Contenu enrichi d'un cas (spécification GEO, `geo/cas-concrets-geo/MODELE-PAGE-GEO.md`) ─────────────────────── */

export const FORMES_DEMONSTRATION = [
  "echange",
  "document",
  "suivi",
  "organisation",
  "controle",
  "chiffres",
] as const;

const dateIso = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
/** Date de parution d'une source : le jour n'est pas toujours connu (« 2026-09 », « 2026 »). Jamais de jour inventé. */
const dateSource = z.string().regex(/^\d{4}(-(0[1-9]|1[0-2])(-\d{2})?)?$/);

/** Chiffre public sourcé. `null` dans le fichier = AUCUN bloc chiffre sur la page (ni vide, ni zéro). */
export const schemaChiffrePublic = z
  .object({
    /** La phrase affichée ; elle nomme sa source. */
    phrase: texte,
    valeur: texte,
    periode: texte,
    source: texte,
    titre: texte,
    url: z.string().url().startsWith("https://"),
    publie_le: dateSource,
    consulte_le: dateIso,
    /** Passage de la source, mot pour mot (preuve ; non affiché). */
    extrait: texte,
  })
  .strict();
export type ChiffrePublic = z.infer<typeof schemaChiffrePublic>;

/** Tableau de la démonstration. `titre` = le `<caption>` : il se comprend seul et dit « exemple fictif ». */
export const schemaSortieDemonstration = z
  .object({
    titre: texte,
    colonnes: z.array(texte).min(2).max(5),
    lignes: z.array(z.array(texte).min(2).max(5)).min(1),
  })
  .strict()
  .refine((s) => s.lignes.every((l) => l.length === s.colonnes.length), {
    message: "chaque ligne du tableau doit avoir autant de cellules que de colonnes",
  });

const TEXTES_REECRITS = {
  titre: texte,
  resume_court: texte,
  ce_que_ca_change: texte,
  situation_depart: texte,
  moyen: texte,
  etapes: z.array(texte).min(1),
  validation_humaine: texte,
  formation_associee: texte,
  ligne_des_comptes: texte,
  secteurs: z.array(texte).min(1),
  tache: texte,
};

export const schemaEnrichi = z
  .object({
    id: z.string().regex(MOTIF_ID),
    requete_principale: texte,
    /** Le H1 et le titre d'onglet : une vraie question, 65 caractères au plus (jamais coupée). */
    titre_question: texte.max(65),
    meta_description: texte,
    reponse_directe: texte,
    /** Une phrase autonome, affichée juste sous la réponse directe. */
    definition: texte,
    intertitres: z
      .object({
        gain: texte,
        demonstration: texte,
        situation: texte,
        moyen: texte,
        conditions: texte,
        validation: texte,
        questions: texte,
      })
      .strict(),
    forme: z.enum(FORMES_DEMONSTRATION),
    role_ia: texte,
    demonstration: z
      .object({
        entree: z.array(texte).min(1),
        traitement: z.array(texte).min(1),
        sortie: schemaSortieDemonstration,
        lecture: texte,
      })
      .strict(),
    prerequis: z.array(texte).min(1),
    limites: z.array(texte).min(1),
    questions_longues: z.array(schemaQuestion).min(1),
    chiffre_public: schemaChiffrePublic.nullable(),
    /** Pourquoi `chiffre_public` est `null` (note de rédaction, jamais affichée). */
    motif: texte.optional(),
    a_verifier_droit: z.string().nullable().optional(),
    liens: z.object({ situation: z.string().nullable(), article: z.string().nullable() }).strict(),
    image: z
      .object({
        alt: texte,
        legende: texte,
        lignes: z
          .array(z.tuple([texte, texte]))
          .min(2)
          .max(4),
        decisive: z.number().int().min(0),
      })
      .strict(),
    /** Lu mais JAMAIS affiché ni balisé : pas de ligne « Relu par » sans relecture réelle (modèle § 6). */
    relecteur: z.object({ nom: texte, role: texte, lu_le: dateIso }).strict().nullable(),
    publie_le: dateIso.nullable(),
    modifie_le: dateIso.nullable(),
    /** Textes du catalogue réécrits : la page affiche le texte réécrit, jamais l'original (modèle § 11.1). */
    textes_reecrits: z.object(TEXTES_REECRITS).partial().strict(),
  })
  .strict();

export type CasEnrichi = z.infer<typeof schemaEnrichi>;
