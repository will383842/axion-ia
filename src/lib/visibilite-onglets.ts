// Les 7 onglets de l'écran « Visibilité » et la table de correspondance des anciens `?onglet=`.
// Module sans JSX ni accès serveur : la page, l'écran et les tests le partagent.

export const ONGLETS = [
  { cle: "sante", libelle: "Santé" },
  { cle: "prospects", libelle: "Prospects" },
  { cle: "google", libelle: "Google" },
  { cle: "exploration", libelle: "Exploration" },
  { cle: "ia-bing", libelle: "IA et Bing" },
  { cle: "equipe", libelle: "Équipe" },
  { cle: "depenses", libelle: "Dépenses" },
] as const;
export type CleOnglet = (typeof ONGLETS)[number]["cle"];

/** Onglet ouvert quand l'adresse n'en nomme aucun, ou en nomme un inconnu. */
export const ONGLET_PAR_DEFAUT: CleOnglet = "sante";

/**
 * Les 11 onglets de l'ancien « Pilotage SEO & IA » → l'onglet qui porte désormais leur contenu.
 * Des signets, des messages Telegram et des retours d'actions pointent encore ces adresses :
 * aucune ne doit tomber dans le vide.
 */
export const ANCIENS_ONGLETS: Readonly<Record<string, CleOnglet>> = {
  aujourdhui: "sante",
  sante: "sante", // ancien « Fiabilité des chiffres »
  ensemble: "google",
  pages: "google",
  requetes: "google",
  indexation: "google",
  moteurs_ia: "ia-bing",
  opportunites: "equipe",
  propositions: "equipe",
  en_mesure: "equipe",
  equipe: "equipe", // ancien « Rapports de l'équipe »
};

/** Valeur de `?onglet=` → onglet à ouvrir (nouvelle clé, ancienne clé, ou défaut). */
export function resoudreOnglet(brut: string | undefined): CleOnglet {
  const neuf = ONGLETS.find((o) => o.cle === brut);
  if (neuf) return neuf.cle;
  if (brut !== undefined && Object.prototype.hasOwnProperty.call(ANCIENS_ONGLETS, brut)) {
    return ANCIENS_ONGLETS[brut] as CleOnglet;
  }
  return ONGLET_PAR_DEFAUT;
}
