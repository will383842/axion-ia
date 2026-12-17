/**
 * Métadonnées de la 404 v2027. `title` est une CHAÎNE SIMPLE : le gabarit du layout ajoute « · Axion-IA.com » une seule fois
 * (l'ancienne page l'écrivait à la main, d'où le titre double). `noindex, nofollow` et `alternates: {}` comme l'ancienne
 * (pas de canonique de l'accueil sur une 404). Pas de `og:url`.
 */
import type { Metadata } from "next";

import { DESCRIPTION_404, TITRE_404 } from "./contenu-2027";

export function meta404_2027(): Metadata {
  return {
    title: TITRE_404,
    description: DESCRIPTION_404,
    robots: { index: false, follow: false },
    alternates: {},
  };
}
