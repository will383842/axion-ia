// L'adresse d'une rubrique de l'espace formateur, pour le bouton d'un e-mail. Sans adresse
// du site, aucun bouton : l'e-mail part quand même. Le texte validé n'en dépend pas
// (l'empreinte couvre le libellé du bouton, pas son adresse).

import { FORMATEUR_BASE_PATH } from "@/server/formateur/routes";

export function avecLien(suite: string): { lien?: string } {
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "";
  return site ? { lien: `${site}${FORMATEUR_BASE_PATH}${suite}` } : {};
}
