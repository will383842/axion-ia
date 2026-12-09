/** Une fiche de support client : les TEXTES seulement (aucune donnée de personne, aucun montant en dur). */
export interface CarteFiche {
  numero: string;
  titre: string;
  texte: string;
  /** Pastille « Sur devis » des tuiles de services. */
  pastille?: string;
}

export type BlocFiche =
  | {
      type: "vedette";
      titre: string;
      accent: string;
      texte: string;
      prix: string;
      prixSous: string;
    }
  | { type: "garantie"; etiquette: string; phrase: string; condition: string }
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
  titreDocument: string;
  hero: {
    avant: string;
    accent: string;
    apres: string;
    chapo: string;
    pastilles: string[];
    arche: string;
  };
  /** `etapes` : trois cartes dans la bande safran en biais ; `tuiles` : grille 2 × 2 sous la vedette. */
  carteStyle: "etapes" | "tuiles";
  cartes: CarteFiche[];
  avant: BlocFiche[];
  apres: BlocFiche[];
  /** Ligne sous les blocs : à gauche, à droite (date, tarif à jour). */
  mise?: { gauche: string; droite: string };
}
