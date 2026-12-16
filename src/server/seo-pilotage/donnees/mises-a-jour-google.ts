/**
 * Calendrier des mises à jour de l'algorithme de Google (lot G12, plan G).
 *
 * DONNÉES VERSIONNÉES DANS LE DÉPÔT : aucun appel externe, aucune lecture en base. Chaque entrée
 * reprend les dates publiées par Google (tableau de bord de l'état de la Recherche). La liste se
 * tient À LA MAIN : une mise à jour annoncée après `DERNIERE_VERIFICATION` n'y figure pas encore,
 * et l'écran le dit (« liste vérifiée le … ») plutôt que de laisser croire qu'elle est exhaustive.
 *
 * Les dates sont des jours calendaires UTC (AAAA-MM-JJ), bornes incluses ; `fin` = dernier jour de
 * déploiement annoncé par Google.
 */

export type NatureMiseAJourGoogle = "fond" | "spam";

export interface MiseAJourGoogle {
  readonly id: string;
  readonly nature: NatureMiseAJourGoogle;
  readonly libelle: string;
  readonly debut: string;
  readonly fin: string;
}

/** Jour où la liste a été relue pour la dernière fois (à mettre à jour avec chaque ajout). */
export const DERNIERE_VERIFICATION = "2026-12-08";

export const MISES_A_JOUR_GOOGLE: ReadonlyArray<MiseAJourGoogle> = [
  {
    id: "2024-03-fond",
    nature: "fond",
    libelle: "Mise à jour de fond de mars 2024",
    debut: "2024-03-05",
    fin: "2024-04-19",
  },
  {
    id: "2024-08-fond",
    nature: "fond",
    libelle: "Mise à jour de fond d'août 2024",
    debut: "2024-08-15",
    fin: "2024-09-03",
  },
  {
    id: "2024-11-fond",
    nature: "fond",
    libelle: "Mise à jour de fond de novembre 2024",
    debut: "2024-11-11",
    fin: "2024-12-05",
  },
  {
    id: "2024-12-fond",
    nature: "fond",
    libelle: "Mise à jour de fond de décembre 2024",
    debut: "2024-12-12",
    fin: "2024-12-18",
  },
  {
    id: "2024-12-spam",
    nature: "spam",
    libelle: "Mise à jour contre le spam de décembre 2024",
    debut: "2024-12-19",
    fin: "2024-12-26",
  },
  {
    id: "2025-03-fond",
    nature: "fond",
    libelle: "Mise à jour de fond de mars 2025",
    debut: "2025-03-13",
    fin: "2025-03-27",
  },
  {
    id: "2025-06-fond",
    nature: "fond",
    libelle: "Mise à jour de fond de juin 2025",
    debut: "2025-06-30",
    fin: "2025-07-17",
  },
  {
    id: "2025-08-spam",
    nature: "spam",
    libelle: "Mise à jour contre le spam d'août 2025",
    debut: "2025-08-26",
    fin: "2025-09-22",
  },
  // Relevé du 2026-12-08 : dates du tableau d'état de la Recherche Google, recoupées avec la presse
  // spécialisée (Search Engine Land / Search Engine Journal / Search Engine Roundtable). Les mises à
  // jour « Discover » (février 2026) et toute entrée sans date confirmée sont VOLONTAIREMENT absentes.
  {
    id: "2025-12-fond",
    nature: "fond",
    libelle: "Mise à jour de fond de décembre 2025",
    debut: "2025-12-11",
    fin: "2025-12-29",
  },
  {
    id: "2026-03-spam",
    nature: "spam",
    libelle: "Mise à jour contre le spam de mars 2026",
    debut: "2026-03-24",
    fin: "2026-03-25",
  },
  {
    id: "2026-03-fond",
    nature: "fond",
    libelle: "Mise à jour de fond de mars 2026",
    debut: "2026-03-27",
    fin: "2026-04-08",
  },
  {
    id: "2026-05-fond",
    nature: "fond",
    libelle: "Mise à jour de fond de mai 2026",
    debut: "2026-05-21",
    fin: "2026-06-02",
  },
  {
    id: "2026-06-spam",
    nature: "spam",
    libelle: "Mise à jour contre le spam de juin 2026",
    debut: "2026-06-24",
    fin: "2026-06-26",
  },
  {
    id: "2026-08-spam",
    nature: "spam",
    libelle: "Mise à jour contre le spam d'août 2026",
    debut: "2026-08-18",
    fin: "2026-08-21",
  },
  {
    id: "2026-11-fond",
    nature: "fond",
    libelle: "Mise à jour de fond de novembre 2026",
    debut: "2026-11-10",
    fin: "2026-11-24",
  },
];

/** Écart toléré entre la fin de la dernière entrée et la dernière vérification (Google en publie plusieurs par an). */
export const ECART_MAX_VERIFICATION_JOURS = 183;
