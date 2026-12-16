import { SECTEURS_CHOIX_V2, secteursCoches } from "@/lib/equipe/donnees/questionnaires";

/**
 * Pour un secteur du catalogue de la fiche, le secteur client de `/secteurs/<slug>` qui le couvre
 * (la page existe) ; sans entrée, le secteur reste du texte.
 */
const PAGE_SECTEUR: Readonly<Record<string, string>> = {
  "Bâtiment et travaux publics": "btp_immobilier",
  "Immobilier et agences": "btp_immobilier",
  Hôtellerie: "restauration_hotellerie",
  "Restauration et métiers de bouche": "restauration_hotellerie",
  "Santé : cabinets médicaux et paramédicaux": "sante_medecine",
  "Droit : avocats, notaires, huissiers": "juridique",
  "Comptabilité, expertise comptable et finance": "comptabilite_finance",
  "Commerce de détail": "commerce_retail",
  "Industrie et fabrication": "industrie_logistique",
  "Transport et logistique": "industrie_logistique",
  "Ressources humaines et recrutement": "rh_recrutement",
  "Collectivités locales et administrations": "collectivites_public",
};

/** Chemin interne de la page secteur qui couvre ce secteur, sinon `undefined`. */
export function lienDuSecteur(nom: string): string | undefined {
  const slug = PAGE_SECTEUR[nom];
  return slug ? `/secteurs/${slug}` : undefined;
}

/**
 * Secteurs de `secteurs_choix` qui n'ont pas leur propre ligne détaillée (`secteur_N_nom`), dans l'ordre
 * du catalogue. « Autre » prend la précision libre. Vide pour toute fiche dont tous les secteurs sont détaillés.
 */
export function secteursSupplementaires(
  secteursChoix: string | undefined,
  autre: string | undefined,
  detailles: readonly string[] = [],
): string[] {
  const deja = new Set(detailles.map((d) => d.trim()));
  return secteursCoches(secteursChoix)
    .map((s) => (s === "Autre" ? (autre ?? "").trim() : s))
    .filter((s) => s !== "" && !deja.has(s));
}

/** Les libellés du catalogue absents d'une liste cochée (hors « Autre »). */
export function secteursManquants(secteursChoix: string | undefined): string[] {
  const deja = new Set(secteursCoches(secteursChoix));
  return SECTEURS_CHOIX_V2.filter((s) => s !== "Autre" && !deja.has(s));
}
