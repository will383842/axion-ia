import type { TexteAccent } from "@/components/pages-2027/socle/texte";

export interface ElementEmporte {
  icone: string;
  titre: string;
  texte: string;
}

export interface TuileFormat {
  href: string;
  icone: string;
  titre: string;
  texte: string;
}

export interface EtapeDeroule {
  /** Repère à gauche : une heure (« 9 h 00 ») ou un numéro d'étape. */
  repere: string;
  titre: string;
  texte?: string;
  pause?: boolean;
}

/** Tout ce qui distingue une page d'intervention d'une autre (le gabarit est commun). */
export interface ConfigIntervention {
  slug: "coaching-decouverte" | "individuel" | "dirigeants" | "dirigeant-vision-strategique";
  chemin: string;
  /** Doublon : la page déclare `/fr/un-a-un` comme canonique (comme l'ancienne page). */
  doublonDeUnAUn: boolean;
  depuis: string;
  /** Valeur de `?objet=` du bouton « Demander cette journée ». */
  objet: string;
  nomFil: string;
  chip: string;
  h1: TexteAccent;
  h1Texte: string;
  appui: string;
  enBref: string;
  puce: string;
  image: "carte-coaching-ia" | "carte-audit";
  titreEmporte: TexteAccent;
  emporte: ReadonlyArray<ElementEmporte>;
  bloc:
    | { genre: "formats"; id: string; titre: TexteAccent; tuiles: ReadonlyArray<TuileFormat> }
    | {
        genre: "deroule";
        id: string;
        titre: TexteAccent;
        legende: string;
        etapes: ReadonlyArray<EtapeDeroule>;
      }
    | null;
  /** FAQ : `{prix}` est remplacé par le prix public de la Journée IA (pricing.ts), jamais écrit en dur. */
  faq: ReadonlyArray<{ q: string; r: string }>;
  titreMeta: string;
  description: string;
  nomService: string;
}
