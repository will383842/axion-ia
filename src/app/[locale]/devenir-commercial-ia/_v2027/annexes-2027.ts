/**
 * Pages ANNEXES de la landing apporteurs v2027 : même maquette (`41-landing-apporteurs`), autre adresse.
 *  - `independant` : `/apporteur-affaires-independant-formation-ia-entreprise` (cible de l'annonce jemepropose.com), `noindex` ;
 *  - `facebook` : `/apporteur-affaires` (réception des campagnes Facebook, témoin du test contre la page vidéo),
 *    visible des moteurs de recherche (décision du dirigeant, 24/12/2026).
 *
 * Interrupteur : `pages.ts` est réservé et ne porte pas de clé propre à ces deux pages. Elles lisent donc la clé
 * EXISTANTE des landings d'annonce (`landing-annonce`, éteinte), et non `landing-apporteurs` (allumée) : rien ne change
 * pour le public tant que cette clé reste à « ancienne ». Clé propre à créer avant l'allumage : voir la PR.
 *
 * Mesure : `landing` et `depuis` gardent les valeurs de l'ancienne page (l'historique de la console n'est pas coupé).
 */
import type { PageRefonte } from "@/lib/refonte/pages";

export const CLE_ANNEXES = "landing-annonce" as const satisfies PageRefonte;

export type Annexe = "independant" | "facebook";

interface ReglagesAnnexe {
  /** Adresse de la page, sans préfixe de locale. */
  chemin: string;
  /** Identifiant de la page dans la mesure du tunnel (« Landing Viewed »). */
  landing: string;
  /** Valeur de `?depuis=` de chaque bouton de réservation. */
  depuis: { haut: string; bas: string; mobile: string };
  /** Coquille du tunnel (pied légal à la place du pied du site, menu du site gardé), comme l'ancienne page. */
  tunnel: boolean;
}

export const ANNEXES: Readonly<Record<Annexe, ReglagesAnnexe>> = {
  independant: {
    chemin: "/apporteur-affaires-independant-formation-ia-entreprise",
    landing: "apporteur-independant",
    depuis: { haut: "haut", bas: "bas", mobile: "mobile" },
    tunnel: false,
  },
  facebook: {
    chemin: "/apporteur-affaires",
    landing: "apporteur-court",
    depuis: { haut: "landing-haut", bas: "landing-bas", mobile: "landing-mobile" },
    tunnel: true,
  },
};
