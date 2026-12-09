/** Une fiche de support client : les TEXTES seulement (aucune donnée de personne, aucun montant en dur). */
export interface CarteFiche {
  numero: string;
  /** Nom de l'offre, en petit au-dessus du titre (« Audit ») : le titre dit le bénéfice. */
  etiquette?: string;
  titre: string;
  texte: string;
  /** Pastille « Sur devis » des tuiles de services. */
  pastille?: string;
}

/** Un encadré : titre, texte (10,5 pt) et, sur fond CLAIR seulement, un détail en 8 pt. */
export interface EncadreFiche {
  titre: string;
  texte: string;
  detail?: string;
}

export type BlocFiche =
  | {
      type: "vedette";
      titre: string;
      accent: string;
      texte: string;
      prix: string;
      prixSous: string;
      /** La garantie de la Journée IA, mot pour mot, dans la vedette (S02). */
      garantie?: { etiquette: string; phrase: string; condition: string };
    }
  | { type: "garantie"; etiquette: string; phrase: string; condition: string }
  /** S04 : « Êtes-vous concerné ? », une case suffit (trois constats à cocher). */
  | { type: "test"; titre: string; accent: string; sous: string; items: string[] }
  /** S04 : « Ce qu'on entend, et ce qui est vrai » (trois affirmations fausses, avec la réponse). */
  | {
      type: "vrai-faux";
      titre: string;
      accent: string;
      items: { affirmation: string; reponse: string }[];
    }
  /** S17 : une liste d'étapes numérotées, titre en gras puis explication. */
  | { type: "pas"; items: { titre: string; texte: string }[] }
  /** Deux encadrés côte à côte (un clair, un sombre) : sanctions de S04, TVA et suspension de S17. */
  | { type: "duo"; clair: EncadreFiche; sombre: EncadreFiche }
  | {
      type: "mise-en-avant";
      grand: string;
      sous: string;
      titre: string;
      accent: string;
      texte: string;
    };

export interface FicheTextes {
  cle: string;
  /**
   * `client` (défaut) : fiche remise à un client, avec « Votre contact » et le QR. `apporteur` : document
   * pour l'apporteur SEUL (S17), sans contact ni QR, bureau uniquement, jamais remis à un client.
   */
  audience?: "client" | "apporteur";
  /** S17 : bandeau en tête de page (« Pour vous seul… »). */
  bandeau?: string;
  /** Hauteur du hero en mm (défaut : celle du style). */
  hauteurHero?: number;
  /** Tuiles et frise : hauteur d'une carte en mm (défaut : celle du style). */
  hauteurCarte?: number;
  titreDocument: string;
  hero: {
    /** Nom de l'offre, au-dessus du titre (le titre dit le bénéfice d'abord). */
    surtitre?: string;
    avant: string;
    accent: string;
    apres: string;
    chapo: string;
    pastilles: string[];
    arche: string;
  };
  /**
   * `etapes` : trois cartes dans la bande safran en biais ; `tuiles` : grille 2 × 2 sous la vedette ;
   * `frise` : quatre colonnes dans la bande (les dates de S04).
   */
  carteStyle: "etapes" | "tuiles" | "frise";
  cartes: CarteFiche[];
  avant: BlocFiche[];
  apres: BlocFiche[];
  /** L'appel à l'action commun (Diagnostic IA gratuit de 45 minutes) : absent des documents `apporteur`. */
  appel?: Extract<BlocFiche, { type: "mise-en-avant" }>;
  /** Phrase des conditions, en 8 pt sur fond clair (ex. la déduction de la Journée IA). */
  bonus?: string;
  /** Ligne sous les blocs : à gauche, à droite (date, tarif à jour). */
  mise?: { gauche: string; droite: string };
}
