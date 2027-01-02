/**
 * Challenges d'apporteurs — les messages de retour de la console, par CODE.
 *
 * `?retour=` et `?erreur=` ne portent jamais de texte libre : un lien forgé ne peut pas faire
 * afficher une consigne ou un faux succès à un administrateur. Les pages traduisent le code par
 * cette table fermée ; un code inconnu n'affiche rien.
 */
import {
  MESSAGE_PRIME_COMPRISE_ILLISIBLE,
  MESSAGE_PRIME_COMPRISE_MANQUANTE,
} from "./challenge-avenant";

export const MESSAGES_RETOUR = {
  brouillon: "Brouillon enregistré. Rien n'est visible des apporteurs.",
  publie:
    "Challenge publié. Tant qu'aucun apporteur ne l'a vu, vous pouvez encore le modifier ou le dépublier ; ensuite, son règlement ne change plus.",
  deja_publie: "Ce challenge est publié (par un autre clic ou une autre personne).",
  deja_suspendu: "Ce challenge est suspendu (par un autre clic ou une autre personne).",
  deja_repris: "Ce challenge est repris (par un autre clic ou une autre personne).",
  programmation_a_refaire:
    "Modification enregistrée. La publication programmée n'aura PAS lieu : l'accord portait sur l'ancien texte. Reprogrammez-la depuis le calendrier.",
  archive: "Challenge archivé.",
  annonce_decidee:
    "Annonce décidée : l'e-mail partira au prochain passage du matin, une seule fois par apporteur.",
  modifie: "Challenge modifié.",
  depublie: "Challenge dépublié : il est revenu en brouillon, les apporteurs ne le voient pas.",
  remplace:
    "Ancien challenge revenu en brouillon. Voici le nouveau brouillon : corrigez-le puis publiez-le.",
  suspendu:
    "Challenge suspendu : plus aucune annonce. Seul ce qui a été facturé et payé avant la suspension compte pour les primes.",
  repris: "Challenge repris.",
  cartes_ajoutees: "Cartes ajoutées à l'affiche. Le règlement et son empreinte n'ont pas bougé.",
  ameliore: "Challenge amélioré : nouvelle version du règlement publiée.",
} as const;

export const MESSAGES_ERREUR = {
  eteint: "Les challenges sont éteints.",
  amelioration_refusee:
    "Amélioration refusée, rien n'a changé. Les niveaux doivent monter, aucun ne baisse ni ne disparaît, un niveau déjà versé ne change pas, le paragraphe ajouté est obligatoire et ne pose aucune nouvelle condition, et la case doit être cochée.",
  amelioration_prime_comprise: MESSAGE_PRIME_COMPRISE_MANQUANTE,
  amelioration_prime_comprise_illisible: MESSAGE_PRIME_COMPRISE_ILLISIBLE,
  amelioration_impossible:
    "Amélioration impossible, rien n'a changé : rôle, réglage des primes ou des niveaux, motif trop court, ou niveaux modifiés depuis la publication.",
  session: "Session expirée : reconnectez-vous.",
  role: "Gérer les brouillons est réservé aux administrateurs ; publier ou archiver un challenge, au rôle le plus élevé (super administrateur).",
  inconnu: "Challenge inconnu.",
  role_annonce: "Annoncer un challenge est réservé au rôle le plus élevé (super administrateur).",
  annonce_deja_decidee: "La décision d'annoncer ce challenge est déjà prise : rien n'est modifié.",
  annonce_impossible:
    "Ce challenge ne peut plus être annoncé : il n'est pas publié, ou sa période est terminée.",
  annonce_eteinte: "L'annonce par e-mail est éteinte : rien ne peut être décidé.",
  cases: "Cochez toutes les cases pour publier.",
  affiche:
    "Une carte de l'affiche ne retrouve plus son article dans le règlement : corrigez le règlement ou décochez la carte, puis enregistrez.",
  role_cartes:
    "Ajouter des cartes à l'affiche est réservé au rôle le plus élevé (super administrateur).",
  cartes_confirmer: "Cochez la case pour ajouter les cartes à l'affiche.",
  cartes_pas_publie: "Seul un challenge publié peut recevoir ces cartes après coup.",
  cartes_deja: "L'affiche de ce challenge porte déjà des cartes : rien n'est modifié.",
  cartes_trop_recent:
    "Ce challenge a été publié avec la fonction « cartes de l'affiche » : ses cartes se posent à la publication.",
  cartes_reglement: "Le règlement publié ne contient pas ce que dit la carte : rien n'est ajouté.",
  montant_prime:
    "Le montant de la prime n'est pas celui du règlement : corrigez l'un ou l'autre, puis enregistrez.",
  prix_non_lu:
    "Le règlement parle d'un prix que le calcul ne sait pas lire. Écrivez : « son prix net facturé est d'au moins … € HT », ou retirez la phrase.",
  prix_minimum_non_regle:
    "Le prix minimum réglé sur le serveur n'est pas celui du règlement. Faites-le régler avant de publier.",
  formation:
    "Une formation ne peut pas encore être comptée : aucun règlement n'écrit son délai d'attente, son prix minimum et son poids. Ne laissez que la Journée IA.",
  paliers_eteints:
    "Ce challenge a plusieurs niveaux, mais les niveaux sont éteints sur le serveur : il ne paierait que le premier. Faites-les allumer avant de publier.",
  paliers_non_lus:
    "Les niveaux de ce challenge ne se lisent pas (absents, en double, non croissants, ou premier niveau différent du seuil et de la prime). Corrigez-les avant de publier.",
  niveau_pas_pret:
    "Ce type de challenge ne peut pas encore être publié : l'outil ne sait pas encore le compter comme son règlement le promet.",
  regle_propre_differente:
    "Le règlement ne dit pas la même chose que les réglages de ce challenge (durée, dates, nombre de mois ou de personnes). Générez-le de nouveau, relisez-le, puis enregistrez.",
  presentation_trop_tot:
    "Ce règlement compte les contrats signés à partir du jour de la publication : publiez-le le premier jour du challenge, ou après.",
  annonce_regle_propre:
    "Ce type de challenge ne s'annonce pas par e-mail : sa règle est propre à chacun.",
  accord_non_lu:
    "Le règlement parle de son acceptation d'une façon que l'outil ne sait pas lire. Écrivez : « Vous acceptez ce règlement dans votre espace avant le versement d'une prime », sans « sans inscription », ou retirez la phrase.",
  accord_eteint:
    "Le règlement demande un accord, mais l'espace ne permet pas encore de le donner. Faites allumer les réglages avant de publier.",
  rapport_non_lu:
    "Le règlement parle du rapport d'une façon que le contrôle ne sait pas lire. Écrivez : « attend 30 jours après la remise du rapport », ou retirez la phrase.",
  auto_achat_non_lu:
    "Le règlement parle d'un achat par l'apporteur d'une façon que le contrôle ne sait pas lire. Écrivez : « Une Journée commandée par vous ou par votre propre entreprise ne compte pas », ou retirez la phrase.",
  origine_non_lue:
    "Le règlement parle des Journées trouvées par Axion-IA.com d'une façon que le contrôle ne sait pas lire. Écrivez : « Une Journée trouvée par Axion-IA.com ne compte pas », ou retirez la phrase.",
  confirmer_archivage: "Confirmez d'abord l'archivage.",
  pas_brouillon: "Ce challenge n'est plus un brouillon : sa règle ne peut plus être modifiée.",
  sans_date_limite: "Indiquez la date limite de paiement du client avant de publier.",
  pas_publiable: "Seul un brouillon peut être publié.",
  modifie: "Ce challenge vient d'être modifié : rechargez la page et relisez-le.",
  termine: "La période de ce challenge est déjà terminée : on ne publie pas une prime rétroactive.",
  deja_commence:
    "La période a déjà commencé : cochez « Je publie un challenge déjà commencé » pour confirmer.",
  chevauche:
    "Un challenge du même type, déjà publié ou archivé après son début, couvre une partie de cette période : deux primes d'un même type ne se cumulent pas. La période entière d'un challenge arrêté reste bloquée jusqu'à sa date de fin.",
  pas_archivable: "Seul un challenge publié peut être archivé.",
  deja_vu: "Ce challenge a déjà pu être vu : il ne se retire qu'après sa fin.",
  plusieurs_niveaux: "Ce challenge a des niveaux : reprenez-le avec ses niveaux.",
  reserve_phrase_manquante:
    "Ce challenge est réservé à ceux qui ont fini « Premiers pas », mais le règlement ne le dit pas (« dont les … jours de Premiers pas sont terminés »). Générez-le de nouveau, relisez-le, puis enregistrez.",
  reserve_phrase_sans_case:
    "Le règlement réserve ce challenge à ceux qui ont fini « Premiers pas », mais la case n'est pas cochée. Cochez-la ou retirez la phrase.",
  reserve_reference_differente:
    "La durée ou la date de départ écrites au règlement ne sont pas celles du challenge « Premiers pas ». Générez le règlement de nouveau.",
  reserve_reference_absente:
    "Le challenge « Premiers pas » auquel ce challenge est réservé n'est pas publié ou est incomplet. Publiez-le d'abord.",
  reserve_cumul:
    "Le règlement d'un challenge réservé ne peut pas annoncer de cumul avec d'autres challenges. Retirez la phrase.",
  reserve_type: "Seul un challenge mensuel ou un temps fort peut être réservé.",
  publication: "Publication impossible. Réessayez.",
  archivage: "Archivage impossible. Réessayez.",
} as const;

export type CodeRetour = keyof typeof MESSAGES_RETOUR;
export type CodeErreur = keyof typeof MESSAGES_ERREUR;

/** Le texte d'un code de retour, ou null (code absent, inconnu ou hérité d'Object.prototype). */
export function messageRetour(code: string | undefined): string | null {
  return code !== undefined && Object.hasOwn(MESSAGES_RETOUR, code)
    ? MESSAGES_RETOUR[code as CodeRetour]
    : null;
}

export function messageErreur(code: string | undefined): string | null {
  return code !== undefined && Object.hasOwn(MESSAGES_ERREUR, code)
    ? MESSAGES_ERREUR[code as CodeErreur]
    : null;
}
