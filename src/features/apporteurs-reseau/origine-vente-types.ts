/**
 * Challenges d'apporteurs — le langage de l'ORIGINE d'une vente (lot 5-C3), commun au serveur, à la
 * console et à l'espace.
 *
 * Module SANS dépendance : un écran peut l'importer. Toute autre valeur que les deux connues est
 * refusée à l'écriture par le serveur, et affichée « à vérifier » quand elle est lue.
 */
export const ORIGINES_VENTE = ["trouvee_par_apporteur", "trouvee_par_axion"] as const;
export type OrigineVente = (typeof ORIGINES_VENTE)[number];

export const estOrigine = (v: unknown): v is OrigineVente =>
  (ORIGINES_VENTE as readonly unknown[]).includes(v);

/** Ce qu'un écran affiche : les deux valeurs, ou « à vérifier ». Jamais écrit en base. */
export type OrigineAffichee = OrigineVente | "a_verifier";

export const LIBELLES_ORIGINE: Readonly<Record<OrigineAffichee, string>> = {
  trouvee_par_apporteur: "Trouvée par l'apporteur",
  trouvee_par_axion: "Trouvée par Axion-IA.com",
  a_verifier: "À vérifier",
};

/** Lecture d'une origine venue de la base. Sans ligne : « trouvée par l'apporteur ». */
export function lireOrigine(v: unknown): OrigineAffichee {
  if (v === null || v === undefined) return "trouvee_par_apporteur";
  return estOrigine(v) ? v : "a_verifier";
}

/** Identifiant d'un produit lu en base : la liste n'est jamais écrite en dur dans un écran. */
export type ProduitEligible = string;

/** Une vente, telle que l'espace de l'apporteur la lit. */
export interface VenteApporteur {
  reference: string;
  produit_libelle: string;
  date_facture: string;
  origine: OrigineAffichee;
  /** Vrai si le produit est éligible, la vente payée et son origine retenue par le règlement du challenge. */
  compte_pour_challenges: boolean;
  /** Texte simple, sans pourcentage. */
  etiquette: string;
}

/** Saisies de la console (super administrateur). La vente est désignée par sa facture. */
export interface PoserOrigine {
  factureId: string;
  origine: OrigineVente;
  /** Obligatoire pour un autre produit que la Journée, trouvé par l'apporteur. */
  preuve?: string;
}

export interface CorrigerOrigine {
  factureId: string;
  origine: OrigineVente;
  motif: string;
  preuve?: string;
}
