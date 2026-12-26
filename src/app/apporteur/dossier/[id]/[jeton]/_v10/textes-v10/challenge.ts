/** Textes de « Vos challenges » sur l'Accueil V10 (lots 5-E5 et 5-E6). Aucun montant ni date écrits ici. */
/** L'espace apporteur écrit « 1ᵉʳ », jamais « 1er » (garde des mots de comparaison). */
export const premierDuMois = (t: string) => t.replace(/\b1er\b/g, "1ᵉʳ");

export const TEXTES_CHALLENGE_V10 = {
  titre: "Vos challenges",
  libre: "La participation reste libre.",
  aucun: "Aucun challenge n'est publié en ce moment.",
  enCours: "En cours",
  aVenir: "À venir",
  fini: (le: string) => premierDuMois(`Période terminée le ${le}`),
  arrete: (le: string) => premierDuMois(`Challenge arrêté le ${le}`),
  periode: (periode: string) => premierDuMois(`Journées IA facturées ${periode}`),
  palier: (n: number, montant: string) =>
    `${n} ${n > 1 ? "Journées IA comptées" : "Journée IA comptée"} : ${montant} HT en tout`,
  primeEnregistree: "Prime enregistrée",
  aVerser: (le: string) => premierDuMois(`À verser au plus tard le ${le}`),
  versee: (le: string) => premierDuMois(`Versée le ${le}`),
  total: (montant: string) => `Primes en tout : ${montant} HT`,
  refusee: "Prime non retenue",
  journeesTitre: (periode: string, n: number) =>
    premierDuMois(`Vos Journées IA comptées ${periode} : ${n}`),
  journeesAucune: "Aucune Journée IA comptée sur cette période pour le moment.",
  toutesLesJournees: "Afficher toutes les Journées",
  maj: (le: string) => premierDuMois(`Mis à jour le ${le}`),
  lireReglement: "Lire le règlement",
  accepter: "Accepter le règlement",
  accordDemande: "Votre accord est demandé avant tout versement.",
  accepte: (le: string) => `Vous avez accepté ce règlement le ${le}.`,
} as const;
