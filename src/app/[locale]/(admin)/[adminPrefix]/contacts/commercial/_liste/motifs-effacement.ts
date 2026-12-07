// Les motifs d'effacement et le mot de confirmation, COPIÉS pour le navigateur.
//
// La source est `features/admin-submissions/garde-suppression-candidat.ts`, qui
// importe Prisma : un composant client ne doit jamais l'importer (le client
// embarquerait la base — mesuré le 2026-12-07 : +65 kB sur le cliquet « console
// admin »). L'égalité avec la source est verrouillée par
// `les-motifs-d-effacement-suivent-le-serveur.spec.ts` ; le serveur revérifie
// de toute façon motif et mot.

export const MOT_CONFIRMATION = "EFFACER";

export const MOTIFS_EFFACEMENT = ["test", "doublon", "demande_personne", "autre"] as const;
export type MotifEffacement = (typeof MOTIFS_EFFACEMENT)[number];

export const LIBELLE_MOTIF: Readonly<Record<MotifEffacement, string>> = {
  test: "Test",
  doublon: "Doublon",
  demande_personne: "Demande de la personne",
  autre: "Autre",
};
