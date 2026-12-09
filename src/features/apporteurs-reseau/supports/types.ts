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
  /** Un paragraphe (S07, S10) : attaque en gras, pastille « Sur devis » et largeur (mm, pour éviter l'arche) facultatives. */
  | { type: "note"; titre?: string; texte: string; pastille?: string; largeur?: number }
  /** Lignes à remplir à la main (S10, A5) : un titre et `nombre` traits. */
  | { type: "lignes"; titre: string; accent: string; nombre: number }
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
  /** Format fini de la fiche : A4 par défaut (S02, S03…), A5 pour S10. Un format = un gabarit. */
  format?: "A4" | "A5";
  /** Phrase du QR quand la page de la personne est en ligne, si la fiche a la sienne (S10). */
  phraseQr?: string;
  titreDocument: string;
  hero: {
    /** Nom de l'offre, au-dessus du titre (le titre dit le bénéfice d'abord). */
    surtitre?: string;
    avant: string;
    accent: string;
    apres: string;
    chapo: string;
    /** Hauteur du bandeau sombre (mm), si la fiche a besoin d'autre chose que la valeur du style (A4). */
    hauteur?: number;
    pastilles: string[];
    arche: string;
  };
  /** `etapes` : trois cartes dans la bande safran en biais ; `tuiles` : grille 2 × 2 sous la vedette. */
  carteStyle: "etapes" | "tuiles";
  cartes: CarteFiche[];
  avant: BlocFiche[];
  apres: BlocFiche[];
  /** L'appel à l'action commun (Diagnostic IA gratuit de 45 minutes) : un bloc de mise en avant. */
  appel: Extract<BlocFiche, { type: "mise-en-avant" }>;
  /** Phrase des conditions, en 8 pt sur fond clair (ex. la déduction de la Journée IA). */
  bonus?: string;
  /** Ligne sous les blocs : à gauche, à droite (date, tarif à jour). */
  mise?: { gauche: string; droite: string };
}
