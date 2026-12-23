import { Arche, Etiquette, FondHeros, Logo, Prenom, Racine, familleDe } from "../rendu/briques";
import type { ContexteGabarit, RegistreGabarits } from "../rendu/contexte";
import { ZONE_FACEBOOK_PHOTO as P, ZONE_FACEBOOK_TEXTE as T } from "../zones";

/**
 * Couverture Facebook 1640 × 924 : UN fichier pour les deux appareils, ÉPURÉ (une idée : « Prénom, collaboratrice
 * Axion-IA.com à Ville »). Sur ordinateur Facebook recadre au centre (820 × 312, ≈ 2,63:1 : 16 % perdus en haut et en
 * bas) et la photo de profil recouvre le bas gauche (téléphone compris) : photo du visuel en haut à gauche, texte à
 * droite, le tout dans la bande y 16–84 % et les 70 % centraux. Ni bandeau, ni carte, ni cachet.
 */
async function couverture(ctx: ContexteGabarit) {
  return Racine(ctx, [
    FondHeros(1640, 924, familleDe(ctx)),
    Arche(ctx, P.x, P.y, P.l, P.h, 1),
    Logo(ctx, T.x, T.y + 20, 220),
    Prenom(ctx, T.x, T.y + 140, 150, T.l),
    Etiquette(ctx, T.x, T.y + 350, 56, T.l, { deuxLignes: true, lignesMax: 3 }),
  ]);
}

export const GABARITS_FACEBOOK: RegistreGabarits = { "facebook-couverture": couverture };
