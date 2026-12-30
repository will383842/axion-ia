// « Ma page » · demandes de contact : textes de l'écran du droit d'accès. Aucune formule de contrôle de
// l'apporteur n'apparaît ici ; « Axion-IA.com » toujours en entier.
import { dateHeureParis } from "@/lib/email/etat-livraison";

export const TEXTES_ACCES_DEMANDES = {
  titre: "Mes demandes de contact",
  intro:
    "Voici les demandes écrites depuis votre page sur le site d'Axion-IA.com, et les données qui vous concernent dans ce suivi.",
  vide: "Aucune demande reçue par votre page pour le moment.",
  sansCoordonnees:
    "Demande reçue ; les coordonnées de l'entreprise n'ont pas été transmises par e-mail.",
  recueLe: "Reçue le",
  exportTitre: "Télécharger mes données",
  exportTexte:
    "Un fichier lisible (JSON) avec ces demandes et vos gestes de suivi. Les notes internes d'Axion-IA.com et les données d'autres personnes n'y figurent pas.",
  exportBouton: "Télécharger le fichier",
  effacementTitre: "Demander l'effacement de mes données",
  effacementTexte:
    "Si vous le demandez, Axion-IA.com ne vous enverra plus aucun e-mail, y compris sur vos demandes et vos relevés, sauf le lien vers vos données si vous le demandez. Le lien d'accès à votre espace est coupé aussi : après déconnexion ou perte du lien, aucun nouveau ne partira. Écrivez-nous alors à contact@axion-ia.com. Rien n'est supprimé tout de suite : Axion-IA.com examine votre demande et vous répond dans un délai d'un mois. Les obligations légales de conservation (contrat, commissions) s'appliquent.",
  effacementBouton: "Oui, je demande l'effacement",
  effacementOk: "Votre demande est enregistrée. Axion-IA.com vous répond dans un délai d'un mois.",
  effacementConfirmation:
    "Je comprends que je ne recevrai plus aucun e-mail d'Axion-IA.com (demandes, relevés, messages de service, lien d'accès à mon espace), sauf le lien vers mes données si je le demande. Pour écrire : contact@axion-ia.com.",
  effacementPartiel:
    "Votre demande est enregistrée, mais une étape de mise à l'écart doit être reprise à la main : Axion-IA.com en est prévenu et vous répond dans un délai d'un mois.",
  confirmerManque: "Cochez la case de confirmation pour envoyer votre demande.",
  erreur:
    "Un problème est survenu. Rien n'a été modifié ; réessayez ou écrivez à contact@axion-ia.com.",
  emprunt: "Cette demande ne peut être faite que par la personne elle-même.",
  retour: "Retour à Ma page",
} as const;

/**
 * Demande dont l'offre n'est pas prise : « Demande reçue le 01/12 à 11 h 00 » (heure de Paris).
 * Aucun numéro d'ordre (il glisse à chaque nouvelle demande), aucune ville (texte libre du client).
 */
export function libelleDemandeMasquee(recueLe: Date): string {
  return `Demande reçue ${dateHeureParis(recueLe)}`;
}
