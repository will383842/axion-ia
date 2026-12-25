// Avenant « option d'appel » : ce que la console dit après un geste (réussi ou refusé). Fichier SANS
// « use server » : un fichier d'actions ne peut exporter que des fonctions asynchrones.

export type EtatGesteAppel =
  { etat: "initial" } | { etat: "ok"; message: string } | { etat: "refus"; message: string };

export const ETAT_GESTE_INITIAL: EtatGesteAppel = { etat: "initial" };

export const TEXTES_GESTE_APPEL = {
  droit: "Vous n'avez pas le droit de faire ce geste.",
  demande: "La demande n'est pas lisible. Rechargez la page, puis réessayez.",
  panne: "Le geste n'a pas pu être fait. Réessayez dans quelques minutes.",
  contratIntrouvable:
    "Le texte de l'avenant n'a pas pu être rempli : le contrat signé n'est pas retrouvé pour cette version. Rien n'a été proposé.",
} as const;

/** Met en phrase d'écran un message du service : aucun terme technique ne passe. */
export function messagePourEcran(message: string): string {
  return /empreinte|sha-?256/i.test(message) ? TEXTES_GESTE_APPEL.contratIntrouvable : message;
}
