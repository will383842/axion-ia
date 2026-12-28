/**
 * Le premier contact, dit au public : « un échange, en visio ou par téléphone, gratuit, sans engagement ».
 * Décision de la direction (10/12/2026, mémo Journée IA n° 7) : JAMAIS de durée dans un texte public.
 *
 * Module sans aucun import, à part de `offre.ts` (qui le ré-exporte) : un composant client qui n'a
 * besoin que de cette phrase n'embarque pas les textes de la Journée IA ni la grille tarifaire.
 */
export const PREMIER_CONTACT = "un échange, en visio ou par téléphone, gratuit, sans engagement";
