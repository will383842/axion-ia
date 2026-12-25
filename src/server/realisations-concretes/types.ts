/** Une situation concrète type (jamais un client réel). Serveur seulement. */
export interface RealisationConcrete {
  readonly id: string;
  readonly titre: string;
  /** « lot-6 », tiré du nom du fichier source. */
  readonly lot: string;
  /** Dernier titre « ## » avant la fiche. */
  readonly section: string;
  readonly vecu: string;
  readonly miseEnPlace: string;
  readonly changement: string;
  /** Sous-ensemble de « Chiffre d'affaires », « Marge », « Charges », « Productivité ». */
  readonly resultats: ReadonlyArray<string>;
  readonly validation: string;
  readonly pourQui: string;
  readonly ligneDevis: string;
}

export interface ErreurRealisation {
  readonly id: string;
  readonly message: string;
}
