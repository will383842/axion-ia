/** Textes de « Ma page web » dans le nouveau design (V10) : un libellé par état. Aucune validation demandée à l'apporteur. */
import type { EtatPageWeb } from "@/server/equipe/chef/etat-page-web";

export const LIBELLES_ETAT_PAGE_WEB: Readonly<Record<EtatPageWeb, string>> = {
  a_remplir: "À remplir",
  agents_preparent: "Notre équipe prépare votre page",
  validation_axion: "En cours de validation par Axion-IA.com",
  en_ligne: "En ligne",
  retiree: "Retirée",
};

export const TEXTES_PAGE_WEB = {
  titre: "Ma page web",
  sousTitre: "pour booster votre visibilité",
} as const;
