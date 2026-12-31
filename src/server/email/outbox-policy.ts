/**
 * Politique de validation des emails avant envoi (audit certification 2026-07-26).
 *
 * ## Pourquoi cette couche existe
 *
 * Will veut relire les emails commerciaux avant qu'ils ne partent — une relance
 * d'impayé mal calibrée coûte un client. Mais retenir TOUS les emails aurait un
 * effet de bord grave : la chaîne Qualiopi est automatique par conception
 * (convocation, rappel J-7, satisfaction J+1, suivi J+30, attestation). La
 * suspendre à une validation humaine expose un stagiaire à ne jamais recevoir sa
 * convocation — et les indicateurs 4, 9, 11, 30 et 32 reposent dessus.
 *
 * D'où la règle par défaut : **commercial → validation, Qualiopi → automatique**,
 * modifiable dans les deux sens, globalement ou par client.
 *
 * Logique PURE — aucun accès Prisma ici. La résolution en base vit dans
 * `outbox-service.ts`, ce qui rend cette politique testable sans infrastructure.
 */

import {
  TEXTES_FORMATEUR,
  estGabaritFormateurIndependant,
  type GabaritFormateurIndependant,
} from "@/lib/email/templates/formateur-independant-textes";
import {
  NOM_ESPACE_CLIENT_INVITATION,
  NOM_ESPACE_CLIENT_LIEN,
  NOMS_ESPACE_CLIENT,
} from "@/lib/email/templates/espace-client-noms";

/**
 * Emails soumis à validation par défaut : ceux qui engagent la relation
 * commerciale ou l'argent.
 *
 * 🔴 Audit certification 2026-07-26 (contre-vérification). Cette liste portait
 * « devis-envoye » et « facture-envoyee » ; les vrais noms de jobs sont
 * « devis-envoi » et « facture-envoi ». Deux caractères — et la corbeille ne
 * pouvait littéralement JAMAIS se remplir pour les deux envois qu'elle existe
 * pour faire relire. Une liste explicite protège d'un motif trop large ; elle
 * ne protège pas d'une faute de frappe. D'où le test qui suit, qui confronte
 * désormais chaque entrée à l'union `EmailJobName`.
 *
 * ⚠️ Liste volontairement EXPLICITE plutôt qu'un motif sur le nom. Un template
 * ajouté demain doit être classé sciemment : le défaut silencieux serait soit de
 * bloquer une convocation, soit de laisser partir une relance non relue.
 */
export const EMAILS_A_VALIDER_PAR_DEFAUT: readonly string[] = [
  // 🔴 2026-08-02 — `qualiopi-relance-impayee` a été RETIRÉ de cette liste, et
  // ce n'est pas un relâchement du contrôle : c'est un DÉPLACEMENT du contrôle.
  //
  // La validation d'une relance a désormais lieu EN AMONT, dans la boîte de
  // dialogue du hub facturation : l'admin y voit le reste dû net, l'échéance, le
  // palier, la fraîcheur de son pointage bancaire, et doit cocher « j'ai vérifié
  // mon relevé : ce règlement n'a pas été reçu » avant que le bouton d'envoi ne
  // s'active. C'est une double validation, plus stricte que la relecture en
  // corbeille — laquelle ne montrait ni le solde réel ni l'état du pointage.
  //
  // Le garer une seconde fois après cette confirmation avait un effet pervers
  // mesuré : l'e-mail ne partait jamais, la relance était pourtant marquée
  // `envoyee`, et l'impayé vieillissait derrière un statut rassurant.
  //
  // ⚠️ NE PAS remettre ce template ici sans supprimer la confirmation en amont :
  // deux garages successifs sur un même envoi, c'est un envoi qui n'a pas lieu.
  "devis-envoi",
  "relance-devis-client",
  "convention-envoi",
  "facture-envoi",
  // Lot A8c — préparé seul à l'encaissement : il part au client, donc relu.
  "facture-pieces-remboursement-opco",
  // Lot B10 — brouillon au dirigeant, toujours relu par Will. L'approbation passe par
  // `bypassValidation` (email-outbox.ts) : elle ne re-gare pas.
  "questionnaire-relance-equipe",
  // L5d — « la session a changé » : préparé par un clic, et toujours relu avant de partir.
  "session-changement-stagiaire",
  "session-changement-entreprise",
] as const;

/**
 * Emails qui partent TOUJOURS seuls par défaut, parce qu'un retard leur retire
 * leur raison d'être ou casse une obligation Qualiopi.
 */
export const EMAILS_AUTOMATIQUES_PAR_DEFAUT: readonly string[] = [
  "qualiopi-convocation",
  "qualiopi-rappel-j7",
  "qualiopi-satisfaction-j1",
  "qualiopi-suivi-j30",
  // Un positionnement retenu en validation manque la formation qu'il devait
  // préparer : il n'a de valeur qu'AVANT, donc il part seul.
  "qualiopi-positionnement",
  "qualiopi-questionnaire-relance",
  "qualiopi-enquete-entreprise",
  // Chantier QNC, L04 — la liste des participants n'a de valeur qu'AVANT la
  // formation, et les aménagements doivent être en place le premier jour.
  "qualiopi-liste-stagiaires",
  "qualiopi-adaptation-stagiaire",
  "qualiopi-adaptation-formateur",
  "qualiopi-attestation-disponible",
  "qualiopi-portail-acces",
  // Retenir un lien d'émargement en validation lui retire sa raison d'être :
  // il n'a de valeur que PENDANT la session, et le jeton expire 48 h après sa
  // fin. Même raisonnement que la convocation.
  "qualiopi-emargement-lien",
  // QNC NC6 (2026-10-19, décision de Will) — la confirmation de présence et
  // l'information de l'entreprise partent SEULES (P-12 étape 4). Retenues en
  // corbeille, elles arriveraient après la formation qu'elles préparent : une
  // information « à J-1 » relue le lendemain n'informe plus personne.
  "qualiopi-presence-confirmation",
  "qualiopi-presence-entreprise",
  "qualiopi-alerte-interne",
  // Un rappel retenu en validation manque le rendez-vous qu il devait preparer :
  // il part seul, exactement comme la convocation et le rappel J-7.
  "appel-rappel",
  // Suivi du questionnaire avant audit (2026-10-26, décision 4) : le clic d'envoi de Will
  // vaut validation (il couvre l'invitation ET ses relances, dates affichées avant le clic).
  // Une relance relue en retard n'a plus de sens ; la confirmation suit la réponse.
  "questionnaire-avant-audit-relance",
  "questionnaire-avant-audit-confirmation",
  // 🔴 L'exemplaire signé part SEUL, et c'est un choix, pas un oubli.
  //
  // Le garer en corbeille recréerait exactement le défaut qu'il répare : la
  // convention AXI-DOC-2026-039 a été contresignée le 2026-09-04 à 21:33 et
  // la cliente n'a jamais rien reçu. Un envoi qui attend une relecture est un
  // envoi qui n'a pas lieu — c'est le raisonnement déjà tenu pour la relance
  // d'impayé, dont le double garage laissait l'impayé vieillir derrière un
  // statut rassurant.
  //
  // Et il n'y a rien à relire : le contenu est la pièce que l'organisme vient
  // lui-même de signer. La décision humaine a DÉJÀ eu lieu — c'est la
  // contresignature.
  "piece-exemplaire-signe",
  // 🔴 Le code de signature d'un devis part SEUL (lot 4 bis) : valable 10 minutes, il expirerait dans
  // la corbeille avant d'être relu. Il est déclenché par le clic « Recevoir mon code » du signataire,
  // jamais par un automate ; il n'y a rien à relire (un code et un numéro de devis).
  "devis-code-signature",
  // ⛔ « devis-commande-confirmation » n'est volontairement PAS ici : ce gabarit ne part
  // jamais seul. Il passe par la file à valider ; il est déclenché par le clic de
  // contresignature d'Axion-IA (CGV 6.2), jamais par un envoi automatique.
  // 🔴 Le rappel de la VEILLE part SEUL, et c'est le cas le plus net de toute
  // cette liste (2026-09-05, ADR 0048 §4.3).
  //
  // Un message dont l'objet est « c'est demain » et qui attend une relecture
  // humaine n'est pas un message retardé : c'est un message annulé. Et il porte
  // le lien de connexion — retenir la seule chose qui dise à un participant à
  // distance COMMENT entrer, c'est fabriquer l'absence qu'il existe pour
  // éviter. Même raisonnement que la convocation et le rappel J-7, en plus
  // court : ici la fenêtre utile fait vingt-quatre heures.
  "qualiopi-rappel-j1",
  // 🔴 La demande de contresignature part SEULE (2026-09-15). Retenue en
  // corbeille, elle n'atteindrait le formateur qu'après une relecture qui n'a
  // rien à relire — le contenu est la liste des demi-journées signées — et la
  // feuille resterait sans la signature que les OPCO demandent.
  "formateur-contresignature",
  // Questionnaire en ligne (2026-10-01) : une notification INTERNE (« un client
  // a répondu »), sans contenu de réponse. Garée, elle serait une alerte perdue
  // — même raisonnement que `qualiopi-alerte-interne`.
  "questionnaire-reponses-recues",
  // Accusé au client de ses réponses de cadrage (L5c) : il suit son propre envoi, rien à relire.
  "questionnaire-cadrage-recu",
  // Devis signé par le client (2026-11-04) : notification INTERNE à l'organisme (numéro du devis
  // et lien console, aucune donnée personnelle), jamais au client. Garée, ce serait une alerte
  // perdue : le devis resterait à contresigner sans que personne le sache.
  "devis-signe-a-contresigner",
  // Doublon e-mail d'une demande de client (14/11/2026) : notification INTERNE au fondateur. Garée,
  // ce serait une alerte perdue — c'est tout son objet d'arriver tout de suite.
  "alerte-demande-client",
  // Récap quotidien des demandes de clients (7 h 30) : notification INTERNE au fondateur, même
  // raisonnement. Garé « à valider », il n'arriverait jamais à l'heure et le signal de vie serait mort.
  "recap-demandes-clients",
  // QNC L03 (2026-10-16) : le recueil du besoin part SEUL, sur décision du
  // brief du lot (« envoi AUTOMATIQUE à l'entreprise dès la demande, avec
  // relance »). Il ne contient ni prix, ni engagement : un questionnaire. Retenu
  // en corbeille, il ne serait jamais relu à temps pour précéder le devis.
  // ⚠️ DÉROGE à l'ordre « rien ne part à un client sans validation » : à confirmer
  // par Will avant d'allumer `qualiopi.recueil.actif` (cf. PR).
  "recueil-besoin",
  // Apporteurs (2026-10-05) : alerte INTERNE « une entreprise est déclarée ».
  "apporteur-declaration-recue",
  // Réseau d'apporteurs (2026-10-05) : l'alerte INTERNE « un dossier est signé » et
  // la demande de l'attestation de vigilance, exigée par la loi au seuil de 5 000 €.
  "apporteur-dossier-a-verifier",
  "apporteur-vigilance",
  // Changement d'adresse e-mail d'un apporteur (2026-12-12) : e-mails de SÉCURITÉ (lien valable 24 h, alerte
  // « ce n'est pas moi »). Retenus en corbeille, ils arriveraient trop tard pour servir : ils partent seuls.
  "apporteur-email-a-confirmer",
  "apporteur-email-alerte-ancienne",
  "apporteur-email-deja-utilisee",
  "apporteur-email-change",
  "apporteur-email-demande-bloquee",
  // E-mail écrit à la main depuis la console : sa validation est l'aperçu relu par son auteur, le
  // garer une seconde fois en corbeille serait un double contrôle. Gabarit prêt, aucun émetteur.
  "email-manuel",
  // Espace client entreprise (ADR 0086, Q15) : exception ÉCRITE à « rien ne part à un client sans
  // validation ». Aucun texte libre, rien à relire ; retenus, le lien expirerait (24 h ou 7 jours) et
  // resterait en clair dans la corbeille. Aucun émetteur avant le lot L4.
  ...NOMS_ESPACE_CLIENT,
] as const;

/**
 * Gabarits dont le corps LIT le « message personnalisé » saisi en file « E-mails
 * à valider » (`payload.messagePersonnalise`).
 *
 * Pour tout autre gabarit, le champ était affiché mais le texte saisi était
 * perdu en silence : l'e-mail partait sans lui. La console n'affiche donc le
 * champ que pour ces gabarits.
 *
 * ⚠️ Source UNIQUE, et gardée : `outbox-policy.messages.spec.ts` lit la source de
 * chaque gabarit et refuse toute différence avec cette liste, dans les deux sens.
 */
export const GABARITS_QUI_LISENT_LE_MESSAGE: readonly string[] = [
  "devis-envoi",
  "relance-devis-client",
  "convention-envoi",
  "facture-envoi",
  "qualiopi-relance-impayee",
] as const;

/** Vrai si le gabarit insère le message personnalisé dans le corps de l'e-mail. */
export function gabaritLitLeMessage(template: string): boolean {
  return GABARITS_QUI_LISENT_LE_MESSAGE.includes(template);
}

/**
 * 🔴 CES IDENTIFIANTS S'AFFICHAIENT TELS QUELS, à trois endroits : le menu
 * « Nature d'email » des réglages, la liste des règles enregistrées, et la
 * phrase d'explication de la page — en monospace, comme pour assumer.
 *
 * Les libellés vivent ici, avec les listes qu'ils décrivent : un template
 * ajouté plus haut sans libellé se verra à l'écran entre guillemets plutôt
 * que de passer pour un nom de code assumé.
 */
export const LIBELLE_TEMPLATE_EMAIL: Record<string, string> = {
  "email-manuel": "E-mail écrit à la main depuis la console",
  // Formateurs indépendants (lot L-ENV) : dérivés du texte, jamais recopiés.
  ...Object.fromEntries(
    (Object.keys(TEXTES_FORMATEUR) as GabaritFormateurIndependant[]).map((g) => [
      g,
      `Formateur indépendant : ${TEXTES_FORMATEUR[g].titre} (${TEXTES_FORMATEUR[g].code})`,
    ]),
  ),
  "apporteur-dossier-lien": "Apporteur : lien de son dossier en ligne",
  "apporteur-dossier-a-completer": "Apporteur : dossier à compléter",
  "apporteur-pieces-a-renvoyer": "Apporteur : pièces à renvoyer",
  "apporteur-dossier-refuse": "Apporteur : dossier non retenu",
  "apporteur-dossier-a-verifier": "Alerte interne : dossier apporteur à vérifier",
  "apporteur-dossier-recu": "Apporteur : dossier bien reçu (à sa signature)",
  "apporteur-kbis-a-deposer": "Apporteur : Kbis à déposer",
  "apporteur-non-commissionne":
    "Apporteur : produit hors grille constaté non commissionné (annexe 1)",
  "apporteur-commission-suspension":
    "Apporteur : commission suspendue, puis libérée (contestation du client)",
  "apporteur-regime-tva": "Apporteur : changement de régime de TVA (art. 4.7 et 6.3)",
  "apporteur-resiliation-notifiee": "Apporteur : résiliation du contrat notifiée (art. 11 et 12.5)",
  "apporteur-resiliation-effective": "Apporteur : résiliation du contrat prise d'effet",
  "apporteur-compte-a-confirmer": "Apporteur : confirmer le changement de compte bancaire",
  "apporteur-compte-demande-bloquee": "Apporteur : demande de changement de compte bloquée",
  "apporteur-compte-change": "Apporteur : compte bancaire changé",
  "apporteur-compte-refuse": "Apporteur : changement de compte refusé",
  "apporteur-compte-expire": "Apporteur : demande de changement de compte non confirmée",
  "apporteur-coordonnees-corrigees": "Apporteur : adresse e-mail corrigée par la console",
  "apporteur-email-a-confirmer": "Apporteur : confirmer sa nouvelle adresse e-mail",
  "apporteur-email-alerte-ancienne":
    "Apporteur : alerte sur l'ancienne adresse (changement demandé)",
  "apporteur-email-deja-utilisee": "Apporteur : adresse e-mail déjà reliée à un autre espace",
  "apporteur-email-change": "Apporteur : adresse e-mail changée",
  "apporteur-email-demande-bloquee": "Apporteur : changement d'adresse e-mail annulé",
  "apporteur-page-invitation": "Apporteur : invitation à créer sa page sur le site (et rappels)",
  "apporteur-photo-a-refaire": "Apporteur : photo de la page Équipe à refaire",
  "apporteur-page-precisions": "Apporteur : précisions possibles sur sa page",
  "apporteur-page-refusee": "Apporteur : sa page n'a pas été retenue en l'état",
  "apporteur-page-en-ligne": "Apporteur : sa page est en ligne",
  "apporteur-demande-via-page": "Apporteur : une entreprise a écrit depuis sa page",
  "garde-collaborateur-arrivee": "Apporteur : offre de priorité ouverte jusqu'à l'heure limite",
  "garde-collaborateur-rappel": "Apporteur : rappel une heure avant l'heure limite",
  "garde-collaborateur-reprise": "Apporteur : heure limite passée, Axion-IA.com prend le relais",
  "garde-collaborateur-creneau": "Apporteur : le client a choisi un moment de rappel",
  "garde-collaborateur-derogation": "Apporteur : entreprise de nouveau réservée (dérogation)",
  "garde-collaborateur-annulee": "Apporteur : réservation annulée (déclaration inexacte)",
  "garde-client-temoin": "Client : témoin après l'appel noté par le collaborateur",
  "garde-client-message": "Client : message laissé, choix d'un moment de rappel",
  "demande-appel-offre": "Apporteur : une entreprise a écrit, offre jusqu'à l'heure limite",
  "demande-appel-rappel-offre": "Apporteur : l'offre pour une entreprise se termine",
  "demande-appel-coordonnees": "Apporteur : demande prise, coordonnées dans son espace",
  "demande-appel-rappeler":
    "Apporteur : essai sans réponse, il peut rappeler jusqu'à l'heure limite",
  "demande-appel-delai-fini": "Apporteur : délai terminé, Axion-IA.com s'occupe de la demande",
  "demande-appel-reservee": "Apporteur : appel noté, entreprise réservée",
  "demande-appel-reponse": "Apporteur : l'entreprise a répondu",
  "demande-appel-attribuee": "Apporteur : entreprise attribuée par Axion-IA.com",
  "demande-appel-question-declaration": "Apporteur : une question sur sa déclaration d'appel",
  "demande-appel-decision-declaration": "Apporteur : décision sur sa déclaration d'appel",
  "demande-appel-client-essai": "Client : nous avons essayé de vous joindre",
  "entreprise-demande-page-relance": "Entreprise : relance après une demande faite depuis une page",
  "equipe-questionnaire-invitation": "Équipe : invitation au questionnaire de la page",
  "equipe-page-en-ligne": "Équipe : page en ligne (lien de retrait)",
  "apporteur-manquement": "Apporteur : manquement ou fraude notifié avec les faits (art. 4.5 bis)",
  "apporteur-commission-avoir-client":
    "Apporteur : commission réduite, annulée, retenue ou reprise après l'avoir du client (art. 4.5)",
  "apporteur-contrat-signe": "Apporteur : contrat contresigné",
  "apporteur-presentation-recue": "Apporteur : entreprise bien reçue",
  "apporteur-presentation-refusee": "Apporteur : entreprise non réservée",
  "apporteur-presentation-non-retenue": "Apporteur : entreprise non retenue",
  "apporteur-examen-appel-non-retenu":
    "Apporteur : examen d'appel clos « non retenu » (faits et droit de contester)",
  "entreprise-prise-de-contact-apporteur": "Prise de contact avec une entreprise présentée",
  "apporteur-presentation-recue-rendez-vous": "Apporteur : entreprise bien reçue (rendez-vous)",
  "apporteur-vigilance": "Apporteur : attestation URSSAF demandée",
  "apporteur-commande-signee": "Apporteur : une commande signée",
  "apporteur-commande-non-attribuee":
    "Apporteur : une commande ne lui est pas attribuée (motif, contestation ; art. 3.1)",
  "apporteur-attribution-confirmee": "Apporteur : attribution confirmée ou protection prolongée",
  "apporteur-releve": "Apporteur : commission facturée et autofacture",
  "apporteur-releve-mensuel": "Apporteur : relevé mensuel de ses commissions (récapitulatif)",
  "apporteur-file-attente-premier-rang":
    "Apporteur : une entreprise qu'il avait déclarée est de nouveau disponible (file d'attente, art. 3.5)",
  "apporteur-virement-fait": "Apporteur : virement de commission confirmé",
  "apporteur-prime-validee": "Apporteur : prime de challenge validée",
  "apporteur-avenant-propose":
    "Apporteur : une mise à jour de son contrat lui est proposée (avenant au contrat)",
  "apporteur-avenant-relance":
    "Apporteur : rappel unique de la mise à jour de son contrat (avenant au contrat)",
  "apporteur-avenant-enregistre":
    "Apporteur : son acceptation d'un avenant au contrat est enregistrée",
  "apporteur-avenant-appel-enregistre":
    "Apporteur : son acceptation de l'avenant « option d'appel » est enregistrée, avec la copie de l'avenant",
  "apporteur-challenge-annonce": "Annonce d'une prime exceptionnelle",
  "apporteur-declaration-accuse":
    "Apporteur : accusé de déclaration (entreprise réservée jusqu'au…)",
  "apporteur-reservation-j10": "Apporteur : point sur la réservation, 10 jours avant le terme",
  "apporteur-reservation-terminee": "Apporteur : la réservation d'une entreprise est terminée",
  "apporteur-lien-espace":
    "Apporteur : lien de son espace, à sa demande ou envoyé depuis la console",
  "devis-envoi": "Envoi d'un devis",
  "relance-devis-client": "Relance d'un devis sans réponse",
  "convention-envoi": "Envoi d'une convention",
  "recueil-besoin": "Recueil du besoin : questionnaire envoyé à l'entreprise (et relances)",
  "facture-envoi": "Envoi d'une facture",
  "facture-pieces-remboursement-opco":
    "Pièces de remboursement (facture acquittée, certificat de réalisation)",
  "autofacture-transmission": "Transmission d'une facture d'honoraires (autofacturation)",
  "qualiopi-convocation": "Convocation à une session",
  "qualiopi-rappel-j7": "Rappel à J-7",
  "qualiopi-rappel-j1": "Rappel de la veille (avec le lien de connexion)",
  "qualiopi-satisfaction-j1": "Questionnaire de satisfaction (J+1)",
  "qualiopi-suivi-j30": "Suivi à J+30",
  "qualiopi-positionnement": "Questionnaire de positionnement (avant la formation)",
  "qualiopi-questionnaire-relance": "Relance de questionnaire sans réponse",
  "qualiopi-enquete-entreprise": "Enquête de satisfaction entreprise",
  "qualiopi-liste-stagiaires": "Demande de la liste des participants à l'entreprise",
  "qualiopi-adaptation-stagiaire": "Aménagements retenus (récapitulatif au stagiaire)",
  "qualiopi-adaptation-formateur": "Fiche d'adaptation transmise au formateur",
  "qualiopi-attestation-disponible": "Attestation disponible",
  "qualiopi-portail-acces": "Accès au portail",
  [NOM_ESPACE_CLIENT_INVITATION]: "Espace client : invitation",
  [NOM_ESPACE_CLIENT_LIEN]: "Espace client : lien d'accès redemandé",
  "qualiopi-emargement-lien": "Lien de signature de présence",
  "qualiopi-presence-confirmation": "Demande de confirmation de présence (stagiaire)",
  "qualiopi-presence-entreprise": "Information de l'entreprise : présence non confirmée",
  "session-changement-stagiaire": "Changement de session : information du stagiaire",
  "session-changement-entreprise": "Changement de session : information de l'entreprise",
  "formateur-contresignature": "Demande de contresignature de l'émargement au formateur",
  "qualiopi-alerte-interne": "Alerte interne",
  "qualiopi-relance-impayee": "Relance d'impayé",
  "appel-rappel": "Rappel avant un appel de découverte",
  "piece-exemplaire-signe": "Remise de l'exemplaire signé",
  "devis-commande-confirmation": "Confirmation de commande (contresignature d'Axion-IA.com)",
  "devis-code-signature": "Code à usage unique pour signer un devis",
  "devis-signe-a-contresigner": "Devis signé par le client, à contresigner (interne)",
  "alerte-demande-client": "Alerte : demande d'un client (interne)",
  "recap-demandes-clients": "Récap quotidien des demandes de clients (interne)",
  "questionnaire-reponses-recues": "Questionnaire en ligne : réponses reçues (interne)",
  "questionnaire-cadrage-recu": "Questionnaire en ligne : accusé au client",
  "questionnaire-avant-audit": "Questionnaire de pré-audit envoyé par Will",
  "questionnaire-avant-audit-relance": "Relance du questionnaire de pré-audit (J+2, J+5, J+10)",
  "questionnaire-avant-audit-confirmation": "Questionnaire de pré-audit : réponses bien arrivées",
  "questionnaire-relance-equipe":
    "Questionnaire de pré-audit : demande au dirigeant de relancer son équipe",
  "apporteur-declaration-recue": "Alerte interne : entreprise déclarée par un apporteur",
  // Lot OPCO A8 — volontairement HORS des deux listes : défaut « auto » (envoi
  // automatique demandé par Will le 04/10), mais une règle « validation »,
  // globale ou par client, le retient en corbeille comme tout envoi non
  // réglementaire. Le suivi compte alors l'e-mail comme parti (il attend la relecture).
  "opco-suivi-entreprise": "Dossier OPCO à déposer et relances de l'entreprise",
};

export function libelleTemplateEmail(template: string | null): string {
  if (template === null || template === "") return "Sans nature";
  return LIBELLE_TEMPLATE_EMAIL[template] ?? `« ${template} »`;
}

export type ModeEnvoi = "auto" | "validation";

/** Règle telle que lue en base, réduite à ce qui sert à la résolution. */
export interface RegleAutomatisation {
  scope: "global" | "client";
  /** `null` = la règle vaut pour toutes les natures d'email de cette portée. */
  template: string | null;
  mode: ModeEnvoi;
}

/**
 * Mode d'envoi retenu pour un email donné.
 *
 * Résolution du PLUS SPÉCIFIQUE au plus général :
 *   1. client + template exact
 *   2. client + tous templates
 *   3. global + template exact
 *   4. global + tous templates
 *   5. défaut par nature d'email
 *
 * `regles` ne doit contenir que des règles applicables au destinataire : c'est
 * à l'appelant de filtrer sur le bon `clientId`. Mélanger les clients ici
 * produirait une résolution silencieusement fausse.
 *
 * 🔴 Audit du 2026-08-16 — LA GARDE QUALIOPI N'EXISTAIT PAS.
 *
 * L'en-tête de ce fichier pose depuis le premier jour la règle fondatrice :
 * « commercial → validation, Qualiopi → automatique », au motif que retenir une
 * convocation exposerait un stagiaire à ne jamais la recevoir. Seule la
 * première moitié était appliquée. `EMAILS_AUTOMATIQUES_PAR_DEFAUT` et
 * `estEmailQualiopiAutomatique()` étaient exportés et testés, mais n'avaient
 * AUCUN appelant en production : la liste ne servait qu'à peupler le menu
 * déroulant de la page de réglages.
 *
 * Conséquence mesurée à la lecture : une seule règle enregistrée depuis la
 * console — portée `global`, nature « toutes », mode `validation` — garait
 * l'intégralité de la chaîne réglementaire. Convocations, rappels J-7,
 * satisfaction J+1, suivi J+30, attestations, alertes internes.
 *
 * La garde ci-dessous ne supprime pas la liberté de réglage, elle en retire
 * l'angle mort : une règle qui NOMME `qualiopi-convocation` reste souveraine
 * (on peut vouloir relire une convocation précise, c'est un choix conscient) ;
 * une règle attrape-tout ne peut plus emporter la chaîne réglementaire au
 * passage, parce que personne ne l'a jamais voulu explicitement.
 */
export function resoudreModeEnvoi(
  template: string,
  regles: readonly RegleAutomatisation[],
): ModeEnvoi {
  const trouve = (scope: "global" | "client", exact: boolean): ModeEnvoi | null => {
    const r = regles.find(
      (x) => x.scope === scope && (exact ? x.template === template : x.template === null),
    );
    return r ? r.mode : null;
  };

  // ⚠️ L'ORDRE des quatre niveaux est celui documenté ci-dessus et ne change
  // pas : le passage en boucle sert uniquement à distinguer, à chaque niveau,
  // une règle qui NOMME le template d'une règle attrape-tout. Résoudre par une
  // cascade de `??` obligerait à réordonner, et une règle client générale
  // cesserait de primer sur une règle globale nominative.
  const niveaux = [
    { mode: trouve("client", true), attrapeTout: false },
    { mode: trouve("client", false), attrapeTout: true },
    { mode: trouve("global", true), attrapeTout: false },
    { mode: trouve("global", false), attrapeTout: true },
  ];

  for (const niveau of niveaux) {
    if (niveau.mode === null) continue;
    // Formateurs indépendants (lot L-ENV, P6) : une règle attrape-tout ne les
    // fait jamais partir sans relecture (`auto`) ; elle peut toujours les
    // RETENIR (`validation`). Seule une règle qui NOMME le gabarit — posée par
    // un super-admin (`refusGabaritFormateur`) — peut les rendre automatiques.
    if (niveau.attrapeTout && niveau.mode === "auto" && estGabaritFormateurIndependant(template)) {
      continue;
    }
    // La garde : une règle qui ne nomme pas le template ne peut pas retenir un
    // envoi dont le retard casse une obligation réglementaire.
    if (
      niveau.attrapeTout &&
      niveau.mode === "validation" &&
      estEmailQualiopiAutomatique(template)
    ) {
      return "auto";
    }
    return niveau.mode;
  }

  return modeParDefaut(template);
}

/**
 * Mode retenu quand aucune règle ne s'applique.
 *
 * Un template inconnu des deux listes part en `auto` : c'est le comportement
 * historique, et le préserver évite qu'un email transactionnel existant se
 * retrouve bloqué sans que personne ne l'ait décidé.
 */
export function modeParDefaut(template: string): ModeEnvoi {
  if (EMAILS_A_VALIDER_PAR_DEFAUT.includes(template)) return "validation";
  return "auto";
}

/** Vrai si ce template relève de la chaîne Qualiopi automatique. */
export function estEmailQualiopiAutomatique(template: string): boolean {
  return EMAILS_AUTOMATIQUES_PAR_DEFAUT.includes(template);
}

/**
 * S5 (2026-08-26) — les natures RÉGLEMENTAIRES que ces règles retiennent.
 *
 * La règle NOMMÉE reste souveraine (cf. `resoudreModeEnvoi` : on peut vouloir
 * relire une convocation précise, c'est un choix conscient) — on n'interdit
 * rien. Mais un gel de la chaîne réglementaire ne doit jamais être SILENCIEUX :
 * la page des règles affiche un bandeau persistant tant qu'une telle règle est
 * active, et le formulaire avertit au moment de l'enregistrement. Ce prédicat
 * est leur source unique.
 *
 * ⚠️ Les règles attrape-tout (`template: null`) ne sont PAS signalées : la
 * garde de résolution les neutralise déjà pour la chaîne Qualiopi — elles ne
 * retiennent donc rien, et un bandeau qui crie à tort cesse d'être lu.
 */
export function reglesRetenantDesEnvoisReglementaires(
  regles: ReadonlyArray<Pick<RegleAutomatisation, "template" | "mode">>,
): string[] {
  const natures = regles
    .filter(
      (r) =>
        r.mode === "validation" && r.template !== null && estEmailQualiopiAutomatique(r.template),
    )
    .map((r) => r.template as string);
  return [...new Set(natures)];
}

export const PHRASE_RETENUE_ESPACE_CLIENT =
  "Les e-mails d'accès à l'espace client ne peuvent pas être mis « à valider » : leur lien expirerait et resterait lisible dans la corbeille.";

/**
 * Espace client entreprise (ADR 0086, Q15) : ces e-mails portent un lien d'accès, jamais garé dans la
 * corbeille. Rend le message de refus si `mode` les y retiendrait, sinon `null`. Lu à l'enregistrement
 * d'une règle et par `garerPourValidation` (option `exigerValidation`, qui ne lit aucune règle). Une
 * règle générale reste permise : `resoudreModeEnvoi` ne la leur applique pas.
 */
export function refusRetenueEspaceClient(template: string | null, mode: ModeEnvoi): string | null {
  if (mode !== "validation" || template === null) return null;
  return NOMS_ESPACE_CLIENT.includes(template) ? PHRASE_RETENUE_ESPACE_CLIENT : null;
}

/**
 * Formateurs indépendants (lot L-ENV, P6) : approuver un de leurs e-mails en corbeille,
 * ou poser une règle qui NOMME un de leurs gabarits, est réservé au super-admin.
 * Rend le message de refus, ou `null` si le geste est permis.
 */
export function refusGabaritFormateur(
  template: string | null | undefined,
  estSuperAdmin: boolean,
): string | null {
  if (!template || !estGabaritFormateurIndependant(template) || estSuperAdmin) return null;
  return "Les e-mails aux formateurs indépendants sont réservés à la direction (super-admin).";
}
