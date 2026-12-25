import type { PageRefonte } from "@/lib/refonte/pages";
import type { TexteAccent } from "@/components/pages-2027/socle/texte";

export interface BlocChoix {
  icone: string;
  titre: string;
  texte: string;
  lien?: { href: string; libelle: string; suite: string };
}

/** Tout ce qui distingue la liste « par métier » de la liste « par secteur » (le gabarit est commun). */
export interface ConfigListe {
  cle: Extract<PageRefonte, "formations-metiers" | "formations-secteurs">;
  chemin: "/formations/metiers" | "/formations/secteurs";
  categorie: "metier" | "secteur";
  depuis: string;
  nomFil: string;
  nomJsonLd: string;
  h1: TexteAccent;
  h1Texte: string;
  chip: (n: number) => string;
  appui: string;
  enBref: (n: number) => string;
  puces: ReadonlyArray<{ icone: string; libelle: string }>;
  titreListe: TexteAccent;
  /** Nom court, phrase d'appui et pictogramme de chaque carte (clé = slug du catalogue). */
  cartes: Readonly<Record<string, { nom: string; appui: string; icone: string }>>;
  croise: { href: string; libelle: string };
  titreBlocs: TexteAccent;
  blocs: ReadonlyArray<BlocChoix>;
  titreFaq: TexteAccent;
  faq: ReadonlyArray<{ q: string; r: string }>;
  fin: { titre: TexteAccent; appui: string };
  titreMeta: string;
  description: (n: number) => string;
  dateIso: string;
  dateLisible: string;
}
