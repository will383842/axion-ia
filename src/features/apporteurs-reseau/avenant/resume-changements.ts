/**
 * « Ce qui change », en 3 lignes, en tête de la page d'avenant de l'espace (IMP-34, P0-9 / E-25).
 *
 * Un résumé PAR VERSION CIBLE de l'avenant : la page montre celui de `ApporteurAvenant.versionCible`, jamais celui
 * d'une autre version. Chaque ligne reprend le résumé de l'article 2 du texte de l'avenant concerné
 * (`texte-avenant-2-8.ts`, `texte-avenant-2-11.ts`, `texte-avenant-2-12.ts`, `texte-avenant-2-13.ts`) ; en cas de différence, le texte complet s'applique, et la
 * page le dit. Une version sans résumé écrit renvoie `null` : la page n'invente rien et montre le texte seul.
 * Aucun avenant n'est activé ni envoyé par ce fichier : il ne fait que décrire un texte déjà proposé.
 */
export const RESUME_CE_QUI_CHANGE: Readonly<Record<string, readonly string[]>> = Object.freeze({
  "2.8": [
    "Une entreprise déclarée vous est réservée 60 jours ; elle devient la vôtre pour 6 mois au premier rendez-vous qui a eu lieu, s'il a été pris pendant ces 60 jours, ou à une commande signée pendant ces 60 jours ; le silence de l'entreprise ne vaut plus confirmation (moins favorable).",
    "Commissions : 500 € pour une Journée IA, 1 000 € au plus pour une formation de 3 jours ou plus (moins favorable), 15 % sur le développement web. Rien sur les sommes mensuelles, le coaching et les conférences (moins favorable).",
    "La commission est due dès que le client a tout payé, calculée une seule fois ; la résiliation se fait par e-mail, avec un préavis de 30 jours.",
  ],
  "2.13": [
    "Votre contrat prévoit maintenant les récompenses des challenges, en plus de vos commissions. Un challenge est toujours facultatif, sans objectif, quota, obligation ni classement. La Société établit l'autofacture de vos récompenses en votre nom.",
    "Une récompense versée vous reste acquise, sauf fraude, et sauf erreur de calcul ou somme versée deux fois ; avant son versement, elle peut être ajustée ou annulée si une commande ne compte plus.",
    "Un seul virement par mois : ce que vos clients ont fini de payer pendant un mois vous est versé au plus tard le 10 du mois suivant, soit jusqu'à 40 jours, au lieu de 30 jours après chaque paiement (moins favorable).",
    "Vous pouvez dire le prix affiché sur le site d'Axion-IA.com et citer la règle de remboursement de la Journée IA, sans rien négocier ni promettre.",
    "Le montant de gains sous lequel un client peut demander le remboursement est aujourd'hui de 10 000 € HT par an. Des remboursements, et donc des reprises de commission, peuvent être plus fréquents (peut être moins favorable).",
    "Si un carnet de contacts est ouvert dans votre espace, son usage est libre ; vous êtes responsable des données que vous y mettez.",
    "Une formation de trois jours ou plus donne 1 000 € HT par session, quel que soit son nombre de journées, réduits au prorata en cas de remise (moins favorable si votre contrat est en version 2.6, article 4 bis). En prospectant, vous ne sollicitez plus une personne qui s'y est opposée.",
    "Si votre contrat est en version 2.8 ou 2.9, d'autres règles changent, dont certaines vous sont moins favorables (article 4).",
    "Si votre contrat est en version 2.6, davantage de règles changent, dont vos commissions ; certaines vous sont moins favorables (article 4 bis).",
  ],
  "2.12": [
    "Le paragraphe “Garantie” de l'annexe 1 renvoie désormais aux conditions générales de vente d'Axion-IA.com, au lieu de recopier une ancienne règle.",
    "Le montant de gains sous lequel un client peut demander le remboursement est aujourd'hui de 10 000 € HT par an, plus élevé que celui cité dans votre contrat. Des remboursements, et donc des reprises de commission, peuvent être plus fréquents (peut être moins favorable).",
    "Le montant des commissions et les règles de reprise ne changent pas.",
  ],
  "2.11": [
    "L'entreprise que vous déclarez vous est réservée 60 jours, comme aujourd'hui.",
    "Elle devient la vôtre pour 6 mois dès la réservation du premier rendez-vous avec Axion-IA.com, si cette réservation est faite pendant les 60 jours ; le rendez-vous peut se tenir plus tard. Les 6 mois partent du jour de la réservation et non plus de celui du rendez-vous tenu : ils peuvent donc finir plus tôt (moins favorable). Ne vaut pas réservation celle que vous faites vous-même, ou qu'une personne agissant pour votre compte fait, même avec l'accord de l'entreprise. Si l'entretien a lieu, il compte comme réservé le jour où il a lieu : il doit alors se tenir pendant les 60 jours (moins favorable). Vous ne déclarez ni votre propre entreprise (même numéro SIREN) ni votre employeur. Aucune commission n'est due sur une commande passée par vous ou par votre propre entreprise (même numéro SIREN), même depuis votre page. Une commission déjà versée à ce titre est reprise, dans les vingt-quatre mois de son versement (moins favorable).",
    "Vous ne faites ni ne provoquez la réservation d'un rendez-vous au nom d'une entreprise sans son accord ; sinon aucune commission n'est due sur l'affaire, et une commission déjà versée est reprise (moins favorable). Une réservation faite ou provoquée sans l'accord de l'entreprise peut aussi entraîner une suspension des nouvelles déclarations, quinze jours au plus, et une résiliation (moins favorable).",
    "Si vous aviez signé la version 2.8 : le contrat prévoit désormais votre page à votre prénom, avec votre photo, dans l'équipe du site, si vous cochez la case prévue ; vous pouvez en demander le retrait à tout moment.",
    "Les données des personnes que vous présentez sont conservées trois ans à compter de leur réception ou du dernier contact venu de la personne, puis mises à l'écart.",
    "Si Axion-IA.com met fin à votre contrat avec préavis, vos réservations et attributions en cours continuent jusqu'à leur terme, que vous acceptiez cet avenant ou non ; cette poursuite ne s'applique pas à une résiliation pour manquement (moins favorable).",
    "Aucune commission déjà acquise n'est réduite, et la grille de commissions ne change pas.",
  ],
});

export function resumeCeQuiChange(versionCible: string): readonly string[] | null {
  return RESUME_CE_QUI_CHANGE[versionCible] ?? null;
}

/** Les versions dont le texte complet du contrat est rendu fidèlement par `texteDuContrat` (gabarit connu). */
export const VERSIONS_TEXTE_COMPLET_AFFICHABLE: readonly string[] = ["2.8"];
