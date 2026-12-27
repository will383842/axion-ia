/** Espace client (ADR 0086, lot L5) : les phrases de l'onglet, une par issue. Aucun mot technique. PUR. */
import type { AvertissementAdresse } from "@/server/espace-client/acces/avertissements";
import type { RaisonDeDoute } from "@/server/espace-client/acces/confirmation-adresse";
import type { RefusInvitation } from "@/server/espace-client/acces/inviter";
import type { Remise } from "@/server/espace-client/acces/liens";
import type { RefusModification } from "@/server/espace-client/acces/modifier";

const FERME = "L'espace client est fermé : aucun e-mail ne peut partir pour le moment.";
const BOITE_PARTAGEE =
  "Cette adresse est partagée entre plusieurs personnes : un Responsable doit avoir une adresse à son nom.";

export const PHRASE_DU_REFUS: Readonly<Record<RefusInvitation | RefusModification, string>> = {
  espace_ferme: FERME,
  role_inconnu: "Ce rôle n'existe pas. Choisissez un rôle de la liste.",
  fiche_sans_espace:
    "Cette fiche n'a pas d'espace client : il faut une entreprise, et une fiche ni fusionnée ni archivée.",
  personne_introuvable: "Cette personne n'est pas sur cette fiche, ou elle est partie.",
  personne_partie: "Cette personne a quitté l'entreprise : son accès est fermé.",
  introuvable: "Cette personne n'a pas d'accès sur cette fiche. Rechargez la page.",
  acces_retire:
    "Cette personne n'a plus d'accès : il a été retiré entre-temps. Rien n'est changé. Rechargez la page.",
  non_rouvrable:
    "Cet accès ne se rouvre pas. Rechargez la page, puis invitez de nouveau la personne si besoin.",
  adresse_introuvable:
    "L'adresse de cette personne n'est plus sur la fiche. Indiquez une autre adresse.",
  effacement_demande:
    "Cette personne a demandé l'effacement de ses données : elle ne peut plus être invitée.",
  adresse_illisible: "Indiquez une adresse e-mail valable.",
  adresse_identique: "Cette personne utilise déjà cette adresse.",
  adresse_deja_invitee: "Une personne de cette fiche a déjà un accès avec cette adresse.",
  adresse_d_une_autre_personne: "Cette adresse est celle d'une autre personne de la fiche.",
  adresse_non_repetee: "Les deux saisies de l'adresse sont différentes. Rien n'est changé.",
  boite_generique: BOITE_PARTAGEE,
  deja_membre: "Cette personne a déjà un accès.",
  responsable_d_abord: "Désignez d'abord un Responsable pour cette entreprise.",
  dernier_responsable:
    "C'est le seul Responsable. Désignez-en un autre d'abord, ou coupez tous les accès.",
  lien_recent: "Un lien a été créé il y a moins d'une minute. Attendez un instant.",
  trop_de_liens: "Trois liens ont déjà été créés pour cette personne. Réessayez dans une heure.",
};

const PHRASE_DU_DOUTE: Readonly<Record<RaisonDeDoute, string>> = {
  // La fiche n'est pas nommée : ce texte passe par une adresse de page.
  autre_fiche: "Cette adresse est déjà dans une autre fiche.",
  autre_domaine: "Aucune adresse d'entreprise de cette fiche n'a la même fin.",
};

/** Rien n'est fait : l'administrateur vérifie, saisit de nouveau et coche la case. */
export const phraseDuDoute = (raisons: readonly RaisonDeDoute[]): string =>
  `${raisons.map((r) => PHRASE_DU_DOUTE[r]).join(" ")} Rien n'est changé. Vérifiez-la, saisissez-la de nouveau et cochez la case.`;

export const PHRASE_AVERTISSEMENT: Readonly<Record<AvertissementAdresse, string>> = {
  boite_partagee: "Attention : cette adresse est sans doute lue par plusieurs personnes.",
  messagerie_personnelle: "Attention : c'est une adresse personnelle, pas celle de l'entreprise.",
};

export const EMAIL_NON_PARTI = "L'e-mail n'est pas parti. Utilisez « Renvoyer un lien ».";
export const ADRESSE_RETENUE =
  "Aucun e-mail n'est parti : cette adresse ne reçoit pas nos e-mails. Indiquez une autre adresse.";

/** La personne avait un accès à une autre adresse : la page était périmée, on dit ce qui a changé. */
export const phraseAccesRemplace = (ancien: string, nouveau: string): string =>
  `Cette personne avait déjà un accès (${ancien}) : il est fermé, et remplacé par un accès avec le rôle ${nouveau}.`;

/** Ce qu'il est advenu de l'invitation, en une phrase. */
export function phraseDeRemise(r: Remise): string {
  if (r.emailEnFile) return "Invitation envoyée.";
  return r.adresseRetenue ? ADRESSE_RETENUE : EMAIL_NON_PARTI;
}
