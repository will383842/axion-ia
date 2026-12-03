/**
 * Fiches locales rédigées et sourcées, MAIS non enregistrées dans `FICHES_LOCALES` (donc pages ville en
 * `noindex`). Vide depuis le 2026-12-03 : Rueil-Malmaison (institutions remplacées par des pages
 * officielles : Ville, RATP, CCI) et Saint-Marcellin (gare TER, intercommunalité, Territoire d'industrie)
 * ont été enregistrées avec leurs repères d'identité.
 * Pour mettre une fiche en attente : l'ajouter ici, la retirer de `index.ts` et de `villes-indexees.ts`.
 */
import type { FicheLocale } from "./types";

export const FICHES_EN_ATTENTE: Readonly<Record<string, FicheLocale>> = {};
