import { type ReseauKit } from "./kit-reseaux-types";

/**
 * Les cinq réseaux du parcours, SANS étapes : le nom seulement. Les étapes sont livrées par une autre
 * session (données typées `ReseauKit`) ; quand elles arriveront, elles remplaceront `etapes: []` ici,
 * sans toucher à la page. Pas de cliquable vers un réseau tant que rien n'est validé.
 */
export const RESEAUX_KIT: readonly ReseauKit[] = [
  { cle: "facebook", nom: "Facebook", etapes: [] },
  { cle: "instagram", nom: "Instagram", etapes: [] },
  { cle: "linkedin", nom: "LinkedIn", etapes: [] },
  { cle: "tiktok", nom: "TikTok", etapes: [] },
  { cle: "google-business", nom: "Google Business", etapes: [] },
];
