/**
 * Libellés en français simple des actions du journal d'une fiche collaborateur (`TeamMemberEvent.action`).
 * Une action inconnue s'affiche telle quelle : un code nouveau ne cache jamais une ligne.
 */
export const LIBELLES_JOURNAL_COLLABORATEUR: Readonly<Record<string, string>> = {
  creation: "Fiche créée",
  modification: "Fiche modifiée",
  publication: "Page mise en ligne",
  depublication: "Page retirée du site",
  mise_en_brouillon: "Page remise en brouillon",
  refus: "Page refusée",
  changement_adresse: "Adresse de la page changée",
  accord_choisi: "Présentation sur le site choisie",
  relie_apporteur: "Fiche reliée à un compte apporteur",
  "apporteur_reseau.fiche_equipe_reliee": "Fiche reliée à un compte apporteur",
  "apporteur_reseau.photo_page_equipe_retiree": "Photo de la page retirée",
  "apporteur_reseau.photo_retiree_console": "Photo retirée depuis la console",
  photo_retiree_console: "Photo retirée depuis la console",
  photo_validee: "Photo validée",
  photo_masquee: "Photo masquée",
  precisions_demandees: "Précisions demandées à la personne",
  avertissement_role_apporteur: "Avertissement sur le rôle indiqué",
  texte_modifie_par_axion: "Texte modifié par Axion-IA.com",
  texte_ameliore: "Texte amélioré",
  texte_amelioration_repli: "Amélioration du texte : version de secours gardée",
  texte_version_retenue: "Version du texte retenue",
  alerte_diversite_exemples: "Alerte : textes trop proches des exemples",
  analyse_locale_terminee: "Analyse locale terminée",
  analyse_locale_repli: "Analyse locale : version de secours gardée",
  examen_termine: "Examen de la page terminé",
  examen_reprise_rejetee: "Reprise après examen refusée",
  post_retire_a_la_main: "Publication réseau retirée à la main",
  "demande.rappel": "Demande de rappel traitée",
  "demande.reprise": "Demande reprise en main",
  "equipe.fondateur_contenu": "Contenu du fondateur mis à jour",
  "equipe.pages_exemple": "Pages d'exemple mises à jour",
};

export function libelleJournalCollaborateur(action: string): string {
  return LIBELLES_JOURNAL_COLLABORATEUR[action] ?? action;
}
