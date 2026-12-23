/**
 * H10 — UNE seule adresse pour réserver : `/appel`.
 *
 * Avant, chaque bouton pointait vers `/appel?depuis=<emplacement>` : autant d'adresses
 * que d'emplacements, que Google explorait (et préchargeait en `?_rsc=`) une à une.
 * Désormais le lien est `/appel`, et l'emplacement du bouton voyage dans un événement
 * Plausible « Appel clic » (propriété `depuis`), SANS JavaScript ajouté : l'extension
 * `tagged-events`, déjà chargée par `<Plausible />`, lit les classes `plausible-event-*`
 * du lien cliqué (même mécanisme que « Appel choix » dans `appel/page.tsx`).
 *
 * Les anciennes adresses `/appel?depuis=…` (e-mails, favoris, liens externes) continuent
 * de fonctionner : la page `/appel` lit toujours `?depuis=` (`lireDepuis`).
 */

export const CHEMIN_APPEL = "/appel" as const;

/** Même nettoyage que `lireDepuis` : minuscules, chiffres, tirets (une classe CSS ne porte pas d'espace). */
const REPERE_VALIDE = /^[a-z0-9][a-z0-9-]{0,59}$/;

/**
 * Classes Plausible d'un lien vers `/appel` : événement « Appel clic », propriété `depuis`.
 * Un repère invalide ne produit AUCUNE classe (jamais d'injection dans l'attribut `class`).
 */
export function classeEvenementAppel(depuis: string): string {
  if (!REPERE_VALIDE.test(depuis)) return "";
  return `plausible-event-name=Appel+clic plausible-event-depuis=${depuis}`;
}

/**
 * Met un emplacement au format attendu par `classeEvenementAppel` (minuscules, chiffres, tirets, 60 caractères).
 * Sert aux repères composés à partir d'un slug : `secteur-btp_immobilier` (tiret bas) serait écarté tel quel,
 * et le clic ne serait plus mesuré. Rend une chaîne vide si rien n'est exploitable (aucune classe posée alors).
 */
export function repereAppel(depuis: string): string {
  return depuis
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+/, "")
    .slice(0, 60);
}
