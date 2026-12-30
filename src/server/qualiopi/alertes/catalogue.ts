/**
 * Qualiopi — Catalogue des alertes système (module PUR).
 *
 * Source de vérité : SPEC_PART2 §6.5. Aucun import Prisma ni Next.js —
 * importable par seeds, tests et workers sans effet de bord.
 *
 * `resolutionAuto: true` → synchroniserAlertes() résoudra automatiquement
 * l'alerte si la condition disparaît.
 */

import type { AlerteNiveau } from "../../../../prisma/generated/client";
import type { GuichetAlerte } from "./routage";

/**
 * Lot 14 §14.3 — la désescalade, et son motif quand elle n'a pas lieu.
 *
 * 🔴 Une alerte qui ne se referme pas quand sa cause disparaît transforme la
 * liste en HISTORIQUE : elle cesse de décrire l'état. C'est un choix parfois
 * légitime (un fait accompli s'acquitte, il ne s'efface pas) et parfois un
 * simple oubli — et au 16/08/2026, **rien ne permettait de distinguer les
 * deux** : six codes portaient `resolutionAuto: false` sans une ligne
 * d'explication, exactement comme les trois codes dont l'oubli avait laissé
 * des alertes ouvertes pour toujours (corrigé le 2026-08-05).
 *
 * D'où l'union : `false` EXIGE un motif, à la compilation. On ne peut plus
 * oublier en silence — on peut seulement décider, et l'écrire.
 */
type ResolutionAuto =
  | { readonly resolutionAuto: true }
  | {
      readonly resolutionAuto: false;
      /** Pourquoi cette alerte ne doit PAS se refermer toute seule. */
      readonly motifSansResolutionAuto: string;
    };

export type AlerteCatalogueEntry = {
  readonly niveau: AlerteNiveau;
  readonly titre: string;
  /**
   * Lot 14 — à QUI cette alerte s'adresse, par la nature de l'acte qu'elle
   * réclame. Voir `routage.ts` pour la définition des guichets.
   *
   * 🔴 Champ OBLIGATOIRE, et c'est tout l'intérêt : ajouter un code d'alerte
   * sans dire qui doit agir ne compile pas. Une table de routage séparée aurait
   * laissé le code oublié partir « au canal par défaut » — c'est-à-dire au
   * canal global unique qu'on vient précisément de supprimer.
   *
   * ⚠️ Le guichet est ORTHOGONAL au niveau. `niveau` dit s'il faut sursauter,
   * `guichet` dit qui a la main. Une alerte critique peut relever du
   * secrétariat, une alerte `info` de la direction.
   */
  readonly guichet: GuichetAlerte;
} & ResolutionAuto;

/**
 * Catalogue complet des ~28 codes d'alertes (SPEC_PART2 §6.5).
 *
 * Règle de nommage : snake_case, cohérent avec le schéma DB (code VarChar(80)).
 */
export const ALERTE_CATALOGUE: Record<string, AlerteCatalogueEntry> = {
  // ── Handicap ──────────────────────────────────────────────────────────────
  referent_handicap_absent: {
    niveau: "critique",
    titre: "Référent handicap absent",
    resolutionAuto: true,
    guichet: "qualite",
  },
  /**
   * La mention légale de la marque Qualiopi est servie par un REPLI.
   *
   * 🔴 2026-08-20. « La certification qualité a été délivrée au titre de la ou
   * des catégories d'actions suivantes : … » est une mention obligatoire. Sa
   * valeur venait d'un défaut codé en dur : le site affirmait une catégorie que
   * personne n'avait lue sur le certificat, et aucun `curl` ne distinguait ce
   * cas d'une valeur réellement configurée.
   *
   * `resolutionAuto` : la règle se relit à chaque passe et disparaît d'elle-même
   * dès que la catégorie est saisie — il n'y a rien à cliquer.
   */
  categories_certifiees_non_renseignees: {
    niveau: "important",
    titre: "Catégorie d'actions certifiées non renseignée",
    resolutionAuto: true,
    guichet: "qualite",
  },
  /**
   * Le catalogue soutient deux thèses opposées sur « sommes-nous certifiants ? ».
   *
   * 🔴 2026-08-23, constaté À L'ÉCRAN sur `/qualiopi/mode-auditeur` : la matrice
   * présentait « 1 formation certifiante avec code RS/RNCP renseigné » comme
   * preuve de l'indicateur 1, tout en déclarant 3, 7 ⭐ et 16 ⭐ « non
   * applicables ». Un auditeur voit cette contradiction sans ouvrir un dossier,
   * et c'est le genre de détail qui déclenche l'approfondissement.
   *
   * La cause est structurelle : l'applicabilité se lit sur
   * `Formation.typesActionQualiopi` — colonne qu'AUCUN écran n'expose — pendant
   * que la preuve se lit sur `certificationType` + `codeRncp`/`codeRs`, qui sont
   * saisissables. Les deux ne peuvent pas se contredire par accident : elles se
   * contredisent parce qu'une seule des deux a une porte d'entrée.
   *
   * `resolutionAuto` : la contradiction disparaît d'elle-même dès que l'une des
   * deux colonnes est alignée sur l'autre — il n'y a rien à cliquer ici.
   */
  catalogue_certifiant_incoherent: {
    niveau: "important",
    titre: "Le catalogue se contredit sur les actions certifiantes",
    resolutionAuto: true,
    guichet: "qualite",
  },
  /**
   * Session clôturée « réalisée » alors que des inscrits n'ont aucune trace.
   *
   * 🔴 `CONF-01` (2026-08-20). La garde de clôture ne refusait que si PAS UNE
   * SEULE inscription ne portait de trace de présence : une sur douze suffisait
   * donc à faire passer la session en « réalisée ». Les onze autres pouvaient
   * se voir délivrer une attestation sans qu'aucune preuve n'existe à leur nom,
   * et rien ne le disait.
   *
   * On n'a PAS durci le refus : le durcissement a déjà été tenté puis retiré
   * dans ce dépôt, il rendait des sessions définitivement non clôturables
   * (cf. `presence/trace-cloture.ts`). Le trou réel n'était pas l'absence de
   * blocage, c'était le SILENCE.
   *
   * ⚠️ `resolutionAuto: false` — l'alerte naît d'un ÉVÉNEMENT (la clôture), pas
   * d'un balayage quotidien. `synchroniserAlertes` ne la verrait jamais parmi
   * les candidates et la résoudrait dès le premier tour, avant que quiconque
   * l'ait lue. Même motif structurel que `besoin_adaptation_declare`.
   */
  /**
   * Le dossier de financement ne suit pas un report — il faut le refaire.
   *
   * 🔴 `D2-5-01` (2026-08-20). `financementType` est recopié sur la session de
   * remplacement, mais l'ACCORD ne l'est pas : il portait sur les dates
   * d'origine, et un financeur n'accorde pas des dates qu'il n'a pas vues.
   *
   * C'est le bon comportement. Ce qui ne l'était pas, c'est son SILENCE :
   * `validateOpcoAccord` classe l'absence d'accord en `critique`, donc la
   * session de remplacement refuse de démarrer — et l'admin le découvrait le
   * jour où il cliquait, sans savoir que le report en était la cause.
   *
   * ⚠️ `resolutionAuto: false` — l'alerte naît de l'ÉVÉNEMENT de report. Le
   * balayage quotidien ne l'émet pas et la résoudrait au premier tour.
   */
  report_accord_financement_a_refaire: {
    niveau: "important",
    titre: "Accord de financement à refaire après report",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "STRUCTUREL — l'alerte naît de l'ÉVÉNEMENT de report, pas du balayage quotidien. `synchroniserAlertes` ne la verrait jamais parmi les candidates et la résoudrait au premier tour, avant lecture. Elle se résout à la main, une fois le nouvel accord enregistré.",
    guichet: "direction",
  },
  /**
   * Un e-mail a DÉFINITIVEMENT rebondi.
   *
   * 🔴 `D5-3-02` (2026-08-20). Un rebond dur était indiscernable d'une remise
   * réussie : le relais acceptait le message (`sent`), le serveur destinataire
   * le refusait ensuite, et rien ne revenait. Une convocation « envoyée »
   * pouvait n'être jamais arrivée.
   *
   * Le guichet est `administratif` : corriger une adresse est un geste
   * d'administration, pas une décision de direction ni un acte pédagogique.
   *
   * ⚠️ `resolutionAuto: false` — l'alerte naît d'un ÉVÉNEMENT reçu du relais,
   * pas d'un balayage. Elle ne serait jamais réémise, donc `synchroniserAlertes`
   * la résoudrait au premier tour, avant que quiconque l'ait lue.
   */
  email_rebond_dur: {
    niveau: "important",
    titre: "Un e-mail a définitivement rebondi",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "STRUCTUREL — l'alerte naît d'un ÉVÉNEMENT reçu du relais (webhook), pas du balayage quotidien. `synchroniserAlertes` ne la verrait jamais parmi les candidates et la résoudrait au premier tour, avant lecture. La sonde e-mail la ferme sur preuve (envoi plus récent non rejeté, adresse corrigée, écartée ou débloquée) ; sinon elle se résout à la main.",
    guichet: "administratif",
  },
  webhook_zeptomail_non_reconnu: {
    niveau: "important",
    titre: "Un message ZeptoMail authentifié n'a pas pu être lu",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "STRUCTUREL — événement ponctuel du webhook, aucun balayage ne le réémet. `synchroniserAlertes` ne la verrait jamais parmi les candidates et la résoudrait au premier tour, avant lecture. Elle se résout à la main, une fois la forme du message vérifiée côté ZeptoMail.",
    guichet: "administratif",
  },
  email_plainte_spam: {
    niveau: "important",
    titre: "Une plainte pour spam a été reçue",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "STRUCTUREL — événement ponctuel du webhook, aucun balayage ne le réémet. `synchroniserAlertes` ne la verrait jamais parmi les candidates et la résoudrait au premier tour, avant lecture. Elle se résout à la main, une fois l'adresse vérifiée dans la console.",
    guichet: "administratif",
  },
  cloture_trace_presence_incomplete: {
    niveau: "important",
    titre: "Session clôturée sans trace de présence pour tous les inscrits",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "STRUCTUREL — l'alerte naît de l'ÉVÉNEMENT de clôture, pas du balayage quotidien. `synchroniserAlertes` ne la verrait jamais parmi les candidates et la résoudrait au premier tour, avant lecture. Elle se résout à la main, une fois la feuille complétée ou les renonçants sortis du dispositif.",
    guichet: "qualite",
  },
  /**
   * Un bénéficiaire a déclaré un besoin d'adaptation depuis son portail.
   *
   * 🔴 Vérification en production du 2026-08-04 : la déclaration n'atteignait
   * la console PAR AUCUN CHEMIN. `declarerHandicapAction` chiffrait le besoin,
   * envoyait un message Telegram, et c'est tout — `alertes_systeme` restait
   * vide, donc RIEN sur /qualiopi/a-traiter, la première page ouverte le matin.
   * Un seul canal, hors de l'outil de travail : un besoin déclaré la veille
   * d'une session pouvait n'être vu par personne. L'écran promet pourtant
   * « nous en tiendrons compte avant la formation », et l'indicateur 26 porte
   * précisément sur l'accueil des publics en situation de handicap.
   *
   * `important` et non `critique` : le dossier n'est pas en faute, il y a un
   * geste à poser avant la session. Réserver `critique` aux manquements rend
   * les alertes critiques crédibles — c'est à celles-là qu'on doit sursauter.
   *
   * ⚠️ `resolutionAuto: false`, et c'est STRUCTUREL : l'évaluateur quotidien
   * n'émet jamais ce code (l'alerte naît du geste du bénéficiaire, pas d'un
   * balayage). Le passer à `true` ferait résoudre l'alerte par le premier
   * `synchroniserAlertes` venu, avant même que quiconque l'ait lue.
   *
   * 🔴 2026-09-15 — elle se fermait « à la main, quand l'adaptation a été prise
   * en compte », et rien ne gardait CE QUI avait été pris en compte. Cas réel :
   * fermée après échange (aucune adaptation nécessaire), inscription vide,
   * indicateur 10 sans trace. Elle se ferme désormais D'ELLE-MÊME quand la
   * réponse de l'organisme est consignée sur l'inscription
   * (`setEnrollmentAdaptationsAction`) ; fermée à la main sans consignation,
   * `adaptation_reponse_non_consignee` prend le relais au balayage suivant.
   */
  besoin_adaptation_declare: {
    niveau: "important",
    titre: "Besoin d'adaptation déclaré par un bénéficiaire",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "STRUCTUREL — l'alerte naît du geste du bénéficiaire, pas du balayage quotidien. `synchroniserAlertes` ne la verrait jamais parmi les candidates et la résoudrait dès le premier tour, avant que quiconque l'ait lue. Elle se ferme quand la réponse de l'organisme est consignée sur l'inscription (action de consignation), ou à la main — auquel cas `adaptation_reponse_non_consignee` reprend le signal tant que rien n'est consigné.",
    guichet: "qualite",
  },
  /**
   * Besoin d'adaptation déclaré, RÉPONSE de l'organisme non consignée (ind. 10).
   *
   * Balayée (`regle-adaptation-reponse.ts`) : elle relit l'état, donc elle se
   * referme d'elle-même dès que `adaptationsRealisees` est renseignée — y compris
   * par « aucune adaptation nécessaire » — et ne peut pas être éteinte par un
   * simple clic tant que rien n'est consigné. Guichet `qualite` : l'accueil du
   * handicap relève du référent.
   */
  adaptation_reponse_non_consignee: {
    niveau: "important",
    titre: "Besoin d'adaptation déclaré : réponse de l'organisme non consignée (ind. 10)",
    resolutionAuto: true,
    guichet: "qualite",
  },
  /**
   * Chantier QNC, L04 — cas d'adaptation COMPLEXE (interprète, matériel,
   * financement, échange demandé…). Née du geste du stagiaire ; se ferme par la
   * réponse écrite du référent, et seulement ainsi (`alertes-adaptation.ts`).
   */
  adaptation_cas_complexe: {
    niveau: "important",
    titre: "Adaptation : cas à traiter par le référent, réponse écrite attendue",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "STRUCTUREL — l'alerte naît de la déclaration du stagiaire au positionnement, pas du balayage quotidien. Elle se ferme par la réponse écrite du référent consignée sur l'inscription (`setEnrollmentAdaptationsAction` → `fermerAlertesAdaptationConsignee`) ; la résolution à la main est refusée.",
    guichet: "qualite",
  },
  /**
   * Chantier QNC, L04 — « les aménagements vous ont-ils été utiles ? » : non.
   * Née de la réponse du stagiaire à chaud ; l'examen se clôt à la main.
   */
  adaptation_utilite_a_examiner: {
    niveau: "important",
    titre: "Aménagements jugés non utiles par un stagiaire : examen à mener",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "STRUCTUREL — l'alerte naît de la réponse du stagiaire au questionnaire à chaud, pas du balayage quotidien : `synchroniserAlertes` la résoudrait au premier tour. Elle se résout à la main, une fois l'examen mené.",
    guichet: "qualite",
  },
  /**
   * Chantier QNC, L04 — positionnement(s) RETENU(S) faute de convention signée
   * (`qualiopi.positionnement.actif`). Sans elle, l'envoi attendait en silence
   * jusqu'au début de la session (convention papier, financement sans contrat
   * généré). Émise et refermée par le cron du positionnement lui-même.
   */
  positionnement_retenu_sans_convention: {
    niveau: "important",
    titre: "Positionnement retenu : convention non signée",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "STRUCTUREL — l'alerte naît du cron du positionnement (`positionnementsRetenusFauteDeConvention`), pas du balayage quotidien : `synchroniserAlertes` la résoudrait au premier tour. Ce cron la met à jour à chaque passage et la referme lui-même quand plus aucun positionnement n'est retenu.",
    guichet: "qualite",
  },

  // ── Vigilance URSSAF des sous-traitants (audit E2E 2026-08-19, `D5-4-01`) ──
  //
  // 🔴 Ces trois codes étaient ÉMIS par le balayage et ABSENTS de ce catalogue.
  // Conséquence en chaîne, mesurée : `guichetPourCode` rendait `undefined`,
  // `regrouperAlertes` les rangeait dans `sansGuichet`, et `envoi-groupe.ts`
  // écrivait un `console.error` sans rien envoyer — elles n'arrivaient donc dans
  // AUCUNE boîte. Et `codesAutoResolution` étant dérivé de ce catalogue, elles ne
  // se refermaient JAMAIS, même après régularisation.
  //
  // Enjeu : art. L.8222-1 du code du travail — l'organisme est solidairement
  // responsable des cotisations de son sous-traitant s'il ne s'est pas assuré de
  // sa vigilance. D'où le guichet `direction` : c'est un risque financier qui
  // engage l'entreprise, pas un sujet de conformité pédagogique.
  //
  // `resolutionAuto: true` pour les trois : le balayage quotidien les réémet tant
  // que la cause dure, donc leur fermeture automatique est exacte — et c'est ce
  // qui manquait le plus, puisqu'une alerte qui ne se referme pas finit acquittée
  // à la main pour faire taire l'écran, y compris le jour où le manquement est réel.
  vigilance_urssaf_absente: {
    niveau: "critique",
    titre: "Attestation de vigilance URSSAF absente (responsabilité solidaire)",
    resolutionAuto: true,
    guichet: "direction",
  },
  vigilance_urssaf_perimee: {
    niveau: "critique",
    titre: "Attestation de vigilance URSSAF périmée (responsabilité solidaire)",
    resolutionAuto: true,
    guichet: "direction",
  },
  vigilance_urssaf_expire_j30: {
    niveau: "important",
    titre: "Attestation de vigilance URSSAF expire dans 30 jours",
    resolutionAuto: true,
    guichet: "direction",
  },
  // Lot G1 (décision du 12/10) — un formateur indépendant APPROCHE le seuil de
  // vigilance (cumul des honoraires HT facturés) sans attestation valable : elle
  // lui est demandée. Émise seulement relances de pièces allumées ; se referme
  // seule quand l'attestation arrive ou que le seuil est atteint (la critique
  // ci-dessus prend le relais) — une fois par épisode.
  vigilance_seuil_approche: {
    niveau: "important",
    titre: "Seuil de vigilance URSSAF bientôt atteint",
    resolutionAuto: true,
    guichet: "direction",
  },
  // Même défaut, même correctif (`D5-4-01`). Guichet `formateur` : ce sont les
  // sorties de démonstration du kit d'animation, préparées par celui qui anime.
  kit_sorties_non_pretes: {
    niveau: "important",
    titre: "Sorties de démonstration non produites",
    resolutionAuto: true,
    guichet: "formateur",
  },

  // ── Pilotage qualité ────────────────────────────────────────────────────────
  /**
   * Mentions obligatoires absentes des factures.
   *
   * 🔴 `D9-3-02` (2026-08-20). `critique` et non `important` : toute facture
   * émise est irrégulière tant que la configuration est incomplète, et
   * l'omission du n° de TVA au-delà de 150 € est **sanctionnée** (art. 1737
   * CGI). C'est un risque fiscal immédiat, pas un écart de présentation.
   *
   * Guichet `direction` : compléter l'identité légale de la société engage
   * l'entreprise, ce n'est ni un acte pédagogique ni de la saisie courante.
   */
  facture_mentions_legales_absentes: {
    niveau: "critique",
    titre: "Mentions obligatoires absentes des factures",
    resolutionAuto: true,
    guichet: "direction",
  },
  responsable_qualite_absent: {
    niveau: "important",
    titre: "Responsable qualité non désigné",
    resolutionAuto: true,
    guichet: "direction",
  },

  // ── Cycle commercial : devis & signatures ─────────────────────────────────
  /**
   * 🔴 Bug latent corrigé le 2026-08-05 : ces trois premiers codes étaient émis
   * par l'évaluateur depuis la refonte du 2026-08-01 mais ABSENTS du catalogue.
   * Or `synchroniserAlertes` ne résout automatiquement QUE les codes du
   * catalogue à `resolutionAuto: true` — un devis accepté ou une pièce signée
   * laissaient donc leur alerte OUVERTE pour toujours (résolution manuelle
   * seulement, sans que rien ne le signale).
   */
  devis_sans_reponse: {
    niveau: "important",
    titre: "Devis envoyé sans réponse depuis +7 jours",
    resolutionAuto: true,
    guichet: "direction",
  },
  signature_en_attente: {
    niveau: "important",
    titre: "Lien de signature sans signature depuis +7 jours",
    resolutionAuto: true,
    guichet: "administratif",
  },
  signature_contreseing_du: {
    niveau: "important",
    titre: "Pièce signée d'un seul côté depuis +7 jours",
    resolutionAuto: true,
    guichet: "direction",
  },
  /**
   * 🔴 LE FILET DU DÉFAUT LE PLUS SILENCIEUX DU DOMAINE (2026-09-05).
   *
   * Vécu en production : la convention `AXI-DOC-2026-039` a été signée par la
   * cliente le 2026-09-04 à 20:47 UTC, contresignée par l'organisme à 21:33, et
   * la cliente n'a **jamais reçu son exemplaire**. Un contrat de formation
   * n'existe qu'une fois remis aux deux parties : l'organisme détenait seul la
   * preuve d'un engagement réciproque.
   *
   * Ce que ce code répare et qu'aucune autre alerte ne pouvait voir : les trois
   * surfaces de rattrapage — `pieces-en-attente`, la pastille de navigation,
   * l'écran « À traiter » — filtrent toutes sur
   * `statutSignature IN (en_attente, partielle)`. Une pièce COMPLÈTE en sort.
   * `partieARelancer()` rend `null` dès qu'elle est `signee` (« signee n'a
   * personne à relancer »). Autrement dit, **le succès de la signature éteignait
   * le seul signal qui aurait pu dire qu'il restait quelque chose à faire.**
   * Le défaut se cachait dans son propre succès.
   *
   * `resolutionAuto: true` : l'envoi pose `exemplaireSigneEnvoyeAt`, la
   * condition tombe d'elle-même au tour suivant. Rien à cliquer.
   *
   * `critique` et non `important` : ce n'est pas un retard de courtoisie. La
   * pièce est due, elle est promise en toutes lettres au signataire par l'écran
   * de retour du portail, et son absence se voit lors d'un contrôle de
   * financeur — du côté du CLIENT, qui ne peut pas la produire.
   */
  exemplaire_signe_non_transmis: {
    niveau: "critique",
    titre: "Pièce intégralement signée jamais remise au signataire",
    resolutionAuto: true,
    guichet: "administratif",
  },
  /**
   * SPEC_PART5 §D.10 — échéance de validité des devis. Le statut `expire` est
   * posé par le cron `formation-crons.devis-expiration` (06:45), les alertes
   * sont levées par l'évaluateur (07:00). `devis_expire_j7` = dernière fenêtre
   * de relance ; `devis_expire` = piste à clôturer ou re-deviser.
   */
  devis_expire_j7: {
    niveau: "important",
    titre: "Devis expire dans moins de 7 jours",
    resolutionAuto: true,
    guichet: "direction",
  },
  devis_expire: {
    niveau: "info",
    titre: "Devis expiré sans suite",
    resolutionAuto: true,
    guichet: "direction",
  },
  /**
   * Déblocages du parcours vente (plan « Nouvelle vente » §1a) — tous deux
   * notifiés par email interne dès leur création (CODES_DEBLOCAGE du
   * crons-worker), pas seulement affichés : l'étape suivante attend l'admin.
   * `resolutionAuto` : la condition disparaît d'elle-même (session/parcours
   * créé, formation publiée ou cycle relancé).
   */
  devis_signe_convention: {
    niveau: "important",
    titre: "Devis signé — session et convention à créer",
    resolutionAuto: true,
    guichet: "administratif",
  },
  moteur_assemble_a_publier: {
    niveau: "important",
    titre: "Génération terminée — formation à relire et publier",
    resolutionAuto: true,
    guichet: "qualite",
  },

  // ── Référentiel des offres ────────────────────────────────────────────────
  /**
   * SPEC_PART5 §A.2 : une offre active dont la cohérence avec la page du site
   * (titre, durée, promesse, tarif) n'a pas été vérifiée depuis plus de
   * 30 jours. C'est le point d'entrée de toute vente — vendre sur un tarif
   * jamais revérifié est l'erreur la plus coûteuse du parcours commercial.
   * `resolutionAuto: true` : cliquer « Vérifier la cohérence » horodate
   * `derniereVerifCoherenceAt` et la condition disparaît.
   */
  offres_site_non_verifiees: {
    niveau: "info",
    titre: "Offre non vérifiée depuis plus de 30 jours",
    resolutionAuto: true,
    guichet: "qualite",
  },

  // ── Réclamations ──────────────────────────────────────────────────────────
  reclamation_sans_reponse_j15: {
    niveau: "critique",
    titre: "Réclamation sans réponse depuis +15 jours",
    resolutionAuto: true,
    guichet: "qualite",
  },
  /**
   * Chantier QNC, L09 — les échéances du cycle daté, en JOURS OUVRÉS
   * (`alertes/regle-echeances-reclamations.ts`). Muettes tant que l'interrupteur
   * `qualiopi.reclamations.actif` est éteint.
   */
  reclamation_accuse_en_retard: {
    niveau: "critique",
    titre: "Réclamation sans accusé de réception après 5 jours ouvrés",
    resolutionAuto: true,
    guichet: "qualite",
  },
  reclamation_reponse_echeance_proche: {
    niveau: "important",
    titre: "Réclamation : réponse écrite due dans 3 jours ouvrés ou moins",
    resolutionAuto: true,
    guichet: "qualite",
  },
  reclamation_reponse_en_retard: {
    niveau: "critique",
    titre: "Réclamation : échéance de réponse (15 jours ouvrés) dépassée",
    resolutionAuto: true,
    guichet: "qualite",
  },

  // ── Émargement / présence ──────────────────────────────────────────────────
  emargement_manquant: {
    niveau: "critique",
    titre: "Émargement manquant (session réalisée)",
    resolutionAuto: true,
    guichet: "administratif",
  },
  /**
   * Angle mort structurel comblé : `emargement_manquant` ne se déclenche que sur
   * une session `realisee`, or la clôture automatique REFUSE justement de passer
   * une session en `realisee` sans trace de présence. Une session totalement non
   * émargée restait donc bloquée en `en_cours` indéfiniment, invisible du BPF,
   * des attestations et des indicateurs — sans qu'aucune alerte ne se lève.
   */
  session_bloquee_en_cours: {
    niveau: "critique",
    titre: "Session non clôturée faute d'émargement",
    resolutionAuto: true,
    guichet: "administratif",
  },
  // 🔴 LE JOUR MÊME, pas trois jours après.
  //
  // Constaté sur AXI-SESS-2026-005 : la stagiaire n'a jamais pu émarger, et
  // aucune alerte ne pouvait le dire TANT QU'IL ÉTAIT ENCORE TEMPS.
  //   · R03 `emargement_manquant` exige `statut = "realisee"` — or la clôture
  //     automatique REFUSE de passer en `realisee` une session dont personne
  //     n'a de trace de présence. La session reste `en_cours`, et R03 ne la
  //     voit jamais.
  //   · R03ter `session_bloquee_en_cours` se déclenche à J+3 — soit un jour
  //     APRÈS l'expiration des jetons (fenêtre de 48 h après la fin).
  // Les deux CONSTATENT ; aucune ne GARDE. Celle-ci se lève pendant que le
  // rattrapage est encore possible.
  session_sans_dispositif_emargement: {
    niveau: "critique",
    titre: "Session en cours sans dispositif de signature",
    resolutionAuto: true,
    guichet: "administratif",
  },

  // 🔴 L'ANGLE MORT QUE LES TROIS AUTRES LAISSAIENT OUVERT (2026-08-17).
  //
  // Les liens SONT partis, et personne n'a signé. Aucune des trois règles
  // existantes ne le voit :
  //   · R03 `emargement_manquant` exige `statut = "realisee"` ;
  //   · R03ter `session_bloquee_en_cours` attend J+3 — un jour APRÈS
  //     l'expiration des jetons ;
  //   · `session_sans_dispositif_emargement` exige qu'AUCUN lien vivant
  //     n'existe. Or le cron de 06:00 vient précisément d'en créer : elle est
  //     donc éteinte PAR CONSTRUCTION sur les sessions qu'il a servies.
  //
  // Résultat : une session servie par le cron mais jamais signée restait
  // muette jusqu'à J+3. Le dispositif était en place, et c'est justement ce
  // qui empêchait de voir que personne ne s'en servait.
  //
  // ⚠️ Celle-ci se lève pendant que le rattrapage est ENCORE POSSIBLE : les
  // jetons vivent jusqu'à 48 h après la fin, une signature reste recevable.
  emargement_aucune_signature: {
    niveau: "critique",
    // 🔴 2026-09-05 — le titre disait « Liens d'émargement PARTIS ». La règle ne
    // sait rien d'un envoi : sa condition est « un jeton vivant existe », c'est-
    // à-dire FABRIQUÉ. Fabriquer un lien et l'envoyer sont deux actes distincts,
    // et `emettreLiensSessionAction` ne contient aucun `enqueueEmail`.
    // Signalé par une session voisine après un cas RÉEL : l'alerte a orienté
    // vers « relancer la stagiaire » alors que l'hypothèse vivante était qu'elle
    // n'avait jamais rien reçu. Une alerte qui nomme une cause fausse est pire
    // qu'une alerte absente — elle déplace l'attention.
    titre: "Lien d'émargement émis, aucune signature",
    resolutionAuto: true,
    guichet: "administratif",
  },
  /**
   * 🔴 LES QUATRE RÈGLES D'ÉMARGEMENT NE SAVENT COMPTER QUE JUSQU'À ZÉRO
   * (audit du 2026-09-04, trou n°9).
   *
   * `emargement_manquant` porte `sansAucuneTraceDePresence()`,
   * `session_bloquee_en_cours` et `emargement_aucune_signature` portent
   * `enrollments: { none: … }`. Toutes trois posent la même question — « pas
   * UNE seule trace ? » — et une session où onze inscrits sur douze ont signé
   * y répond « non ». Le douzième est donc invisible : la session se clôture,
   * `attestations-auto` délivre, et personne n'apprend rien avant l'audit.
   *
   * Le cas partiel n'était pas totalement muet : `cloture_trace_presence_incomplete`
   * le dit — mais À LA CLÔTURE, c'est-à-dire quand la feuille n'est plus
   * signable et que le geste possible se réduit à « sortir du dispositif ceux
   * qui ont renoncé ». Celle-ci se lève PENDANT que la session vit, tant qu'un
   * émargement peut encore être recueilli. Les deux ne disent pas la même
   * chose au même moment, et c'est pour cela qu'elles coexistent.
   *
   * `important` et non `critique` : la session a des preuves, elle n'en a pas
   * assez. Le critique est réservé au dossier entièrement vide — sans quoi
   * l'administrateur apprend à ignorer les critiques d'émargement, et il en
   * reste trois.
   */
  emargement_partiel: {
    niveau: "important",
    titre: "Émargement incomplet : une partie des inscrits n'a aucune trace",
    resolutionAuto: true,
    guichet: "administratif",
  },
  /**
   * 🔴 2026-08-24, cahier D5 — la mesure existait, elle sortait en
   * `console.error`. Un journal de conteneur n'est lu par personne le lendemain.
   *
   * 🔴 2026-09-15 — `resolutionAuto: true`. Le motif « IRRÉVERSIBLE » tenait
   * pour un écart RÉEL, et il a laissé ouverte une alerte FAUSSE : sur la seule
   * session réelle, créée moins de 24 h avant son début, #1066 a corrigé la
   * levée — la règle ne la produit plus —, mais la ligne déjà ouverte ne
   * pouvait se fermer par aucun chemin. Une alerte dont la cause n'existe pas
   * restait affichée comme un manquement.
   *
   * Elle se referme désormais quand la règle cesse de la produire : rappel
   * impossible (aucun passage de 08:00 UTC avec une convocation de 24 h avant le
   * début — `rappel-j7-possible.ts`, le prédicat de l'envoyeur), plus aucun inscrit actif
   * à informer, session annulée — ou 30 jours après le début, la fenêtre de
   * constat de la règle. Ce dernier cas est ANNONCÉ dans le message, sur le
   * patron des alertes d'attestation (#1087) : l'écart se consigne pendant qu'il
   * est affiché.
   *
   * Garde-fous : aucune fermeture sur une règle en échec ni sur un code tronqué
   * (`synchroniserAlertes`), et la lecture de la règle n'est plus plafonnée
   * (`sessionsSansRappelJ7`).
   */
  rappel_j7_non_envoye: {
    niveau: "important",
    titre: "Rappel J-7 jamais envoyé",
    resolutionAuto: true,
    guichet: "administratif",
  },
  /**
   * 🔴 2026-08-25, cahier D3-4 — le taux de présence se calcule sur les créneaux
   * EXISTANTS. Une journée déclarée sans créneaux disparaît du dénominateur, et
   * le taux affiche 100 % sur une session à moitié couverte — chiffre qui part
   * ensuite sur l'attestation et le certificat de réalisation.
   */
  journee_sans_creneaux: {
    niveau: "important",
    titre: "Journée déclarée sans créneau de présence",
    // Le geste existe et il est immédiat : « Générer les créneaux ». Dès qu'il
    // est posé, la règle cesse de produire la candidate et l'alerte se referme
    // d'elle-même — c'est exactement le cas d'une résolution automatique.
    resolutionAuto: true,
    guichet: "administratif",
  },

  /**
   * 🔴 LA CONVOCATION DU STAGIAIRE N'ÉTAIT SURVEILLÉE PAR PERSONNE
   * (audit du 2026-09-04, trou n°5).
   *
   * `Enrollment.convocationEnvoyeeAt` porte au schéma le récit d'un défaut déjà
   * payé : « vérifié en production le 15/08/2026, AUCUNE convocation n'était
   * jamais partie, sur tout l'historique ». La colonne a été créée pour rendre
   * le cron RATTRAPANT — mais elle n'est lue que par le cron lui-même, comme
   * garde de son propre envoi. Personne ne surveille l'état qu'elle décrit.
   *
   * Autrement dit : si le cron ne tourne pas, ou tourne et échoue, la colonne
   * reste nulle et le silence est parfait — exactement la situation d'août,
   * qu'il a fallu aller CHERCHER en production pour la découvrir.
   *
   * `critique` : la convocation est une obligation d'information (indicateur 9)
   * et, plus concrètement, un stagiaire non convoqué ne vient pas. Le geste
   * reste possible à J-2, il ne l'est plus le jour même.
   */
  convocation_stagiaire_manquante: {
    niveau: "critique",
    titre: "Stagiaire non convoqué à moins de 2 jours du début",
    resolutionAuto: true,
    guichet: "administratif",
  },
  /**
   * 🔴 UNE SESSION À DISTANCE SANS LIEN DE CONNEXION (audit du 2026-09-04,
   * trou n°3).
   *
   * `TrainingSession.lieuVisioUrl` n'apparaissait NULLE PART dans l'évaluateur.
   * `session_contact_sur_place_absent` couvre le distanciel, mais ne regarde
   * que le contact à joindre — et sort en `info`, « c'est gênant, pas
   * bloquant ». Sans lien, ce n'est plus gênant : la formation n'a pas lieu.
   *
   * ⚠️ Le lien manquant ne se rattrape pas le matin même : il doit figurer dans
   * la convocation du stagiaire et dans celle du formateur, toutes deux déjà
   * parties à J-2. D'où `critique`, au même niveau que l'absence de convention.
   */
  session_distanciel_sans_lien: {
    niveau: "critique",
    titre: "Session à distance sans lien de connexion",
    resolutionAuto: true,
    guichet: "administratif",
  },
  /**
   * 🔴 UNE SESSION SANS LIEU IMPRIME L'ADRESSE DE L'ORGANISME, EN SILENCE
   * (audit initial Qualiopi du 2026-09-14, constat I17-01).
   *
   * `resolveLieuDocument` retombe sur `adresseExercice`, puis sur le siège
   * (domiciliation), dès qu'aucun champ de lieu n'est saisi. Convention,
   * convocation et feuille d'émargement annoncent alors un lieu faux pour une
   * intra donnée chez le client — et en intra, la convention est LA preuve de
   * l'environnement de formation (indicateur 17, L.6353-1). Rien ne le disait.
   *
   * ⚠️ L'ALERTE ET LE REFUS D'ÉMETTRE, pas l'un sans l'autre (relecture #1086).
   * Depuis le refus (`refusEmissionLieu`), aucune NOUVELLE pièce fausse ne naît.
   * L'alerte dit ce qu'il reste : le lieu à saisir, et les pièces DÉJÀ émises
   * sur l'adresse de l'organisme, encore vivantes au registre.
   *
   * ⛔ Décision de Will (2026-09-14) : refus ET alerte ne visent QUE les
   * sessions en présentiel ou hybrides. Une session 100 % distancielle n'est
   * jamais bloquée ni alertée par cette règle.
   *
   * `important` et non `critique` : la session peut se tenir, c'est la pièce
   * qui ment. Le geste est une saisie sur la fiche de session, puis
   * l'annulation et la réémission des pièces fausses.
   *
   * `resolutionAuto: true` : le balayage la réémet tant que le lieu manque OU
   * qu'une pièce vivante imprime le repli ; elle se referme d'elle-même quand
   * les deux ont disparu — pas à la seule saisie du lieu.
   *
   * Guichet `administratif` : c'est lui qui monte la session et obtient
   * l'adresse du client — même guichet que `session_contact_sur_place_absent`.
   */
  session_sans_lieu: {
    niveau: "important",
    titre: "Session sans lieu de déroulement",
    resolutionAuto: true,
    guichet: "administratif",
  },
  /**
   * 🔴 PLUS D'INSCRITS QUE DE PLACES (audit du 2026-09-04, trou n°12).
   *
   * `nbParticipantsPrevus` n'était lu que par les écrans et les devis : aucune
   * règle ne comparait jamais l'effectif réel à l'effectif vendu. Le
   * dépassement se découvre alors dans la salle, ou sur la facture.
   *
   * Ce n'est pas qu'un problème de chaises : l'effectif conditionne le montant
   * conventionné, la prise en charge OPCO au barème « par stagiaire », et
   * l'engagement pédagogique pris au catalogue (indicateur 17). Un groupe plus
   * nombreux que prévu est une modification de la convention, pas un détail
   * d'intendance.
   */
  effectif_depasse: {
    niveau: "important",
    titre: "Plus d'inscrits que l'effectif prévu",
    resolutionAuto: true,
    guichet: "administratif",
  },

  // ── Formateur ──────────────────────────────────────────────────────────────
  /**
   * ⚠️ Le titre dit « à J-7 » mais la règle escalade : sur une session DÉJÀ
   * DÉMARRÉE sans formateur principal, elle émet en `critique`, avec son propre
   * titre (« Session démarrée sans formateur principal »).
   *
   * 🔴 C'est une divergence catalogue ↔ émission, et elle est DÉCLARÉE ici
   * plutôt que subie : l'audit du 2026-09-04 a relevé que trois codes émettent
   * un niveau différent de celui catalogué sans que rien ne le dise, si bien
   * qu'on ne peut plus distinguer une escalade voulue d'un oubli. Le niveau
   * ci-dessous est celui du cas NOMINAL (l'alerte de garde, à J-7) ; le
   * `critique` est le cas dégradé, où l'obligation n'est plus imminente mais
   * dépassée. Il serait plus grave de cataloguer `critique` : la garde à J-7,
   * qui est le cas fréquent, crierait alors tous les jours.
   */
  session_sans_formateur: {
    niveau: "important",
    titre: "Session à J-7 sans formateur principal",
    resolutionAuto: true,
    guichet: "administratif",
  },

  // ── Animation (kit documentaire) ──────────────────────────────────────────
  /**
   * Le diaporama de salle (slot `diaporama` du kit, le .pptx projeté) n'est pas
   * déposé dans la bibliothèque alors qu'une session démarre sous 7 jours.
   * Jointure PAR CONVENTION `Formation.slug === interventionSlug`, résolue
   * strictement (vente/kit-formation.ts) : une formation sur-mesure ou
   * dupliquée n'a pas de kit → PAS d'alerte (le formateur dépose son support où
   * il veut ; une alerte insoluble apprendrait à ignorer les alertes).
   * `resolutionAuto` : disparaît d'elle-même dès le .pptx déposé.
   */
  diaporama_manquant_session: {
    niveau: "important",
    titre: "Diaporama non déposé pour une session imminente",
    resolutionAuto: true,
    guichet: "formateur",
  },
  // 🔴 Recette du 2026-09-03/04 — la convocation du formateur transporte
  // fidèlement le contact sur place et les consignes d'accès… quand ils sont
  // saisis. Vides, l'e-mail ne les affiche simplement pas : le formateur reçoit
  // une adresse et une salle, personne à demander à l'accueil, et aucune idée
  // de la manière d'entrer. Le message a l'air complet et il est inutilisable
  // à la porte. Rien ne le signalait — la seule façon de s'en apercevoir était
  // que le formateur appelle depuis le trottoir.
  //
  // Guichet ADMINISTRATIF : c'est lui qui vend la session et qui appelle le
  // client pour obtenir le nom de l'hôte, pas le formateur ni la qualité.
  session_contact_sur_place_absent: {
    niveau: "important",
    titre: "Session sans contact sur place ni consignes d'accès",
    resolutionAuto: true,
    guichet: "administratif",
  },

  // ── Satisfaction ──────────────────────────────────────────────────────────
  /**
   * Lot 1 §1.4 — l'un des DEUX seuls codes qui manquaient au parcours.
   *
   * 🔴 Trouvé le 2026-08-17 en construisant la checklist : sur les quatorze
   * étapes d'un dossier de session, douze avaient déjà leur code d'alerte. Le
   * positionnement, non — alors qu'il porte l'indicateur 8 à lui seul, et que
   * c'est l'étape ratée sur le premier dossier réel (répondu APRÈS le début de
   * la formation, où il ne positionne plus rien).
   *
   * `administratif` : envoyer et relancer un questionnaire n'engage pas
   * l'organisme. C'est la colonne déléguable de la matrice du Lot 10.
   *
   * `resolutionAuto: true` : la cause disparaît AVANT la séance et le geste
   * redevient sans objet dès que la session commence. Garder l'alerte ouverte
   * ensuite n'apprendrait rien — l'écart, lui, est porté par la checklist du
   * dossier, qui ne l'efface pas.
   */
  positionnement_sans_reponse: {
    niveau: "important",
    titre: "Questionnaire de positionnement sans réponse",
    resolutionAuto: true,
    guichet: "administratif",
  },
  /**
   * Lot 1 §1.4 — le second code manquant.
   *
   * Le recueil à froid est l'obligation la plus facilement oubliée du
   * parcours : elle tombe un mois après la fin, quand le dossier a quitté tous
   * les écrans. L'indicateur 30 exige pourtant un recueil TRACÉ.
   *
   * 🔴 2026-09-15 — `resolutionAuto: true`, même décision que
   * `satisfaction_manquante` ci-dessous, et pour la même raison. Elle se referme
   * aussi à J+120, fin de la fenêtre de la règle : le message l'annonce.
   */
  suivi_froid_manquant: {
    niveau: "important",
    titre: "Suivi à froid (J+30) sans réponse",
    resolutionAuto: true,
    guichet: "administratif",
  },
  /**
   * 🔴 2026-09-15 — `resolutionAuto: true`, DÉCISION DE WILL, et un écart
   * déclaré à SPEC_PART2 §6.5 (« Non (relance auto) »).
   *
   * Vécu sur la seule session réelle : levée huit jours après la fin, la
   * stagiaire répond le lendemain (5/5), l'alerte est toujours ouverte le jour
   * suivant. « Il ne faut pas que le système d'alerte vérifie et se mette à jour
   * tout seul ? » — si.
   *
   * L'ancien motif disait que l'alerte ouverte était la TRACE qu'il avait fallu
   * relancer. Deux faits le contredisent : la trace des relances vit sur le
   * questionnaire (`relanceCount`, `derniereRelanceAt` — « c'est la PREUVE »,
   * dit le schéma), et une alerte résolue n'est pas effacée — sa ligne garde
   * `createdAt` et `resolueAt`. Garder ouverte une alerte dont la cause a
   * disparu, en revanche, apprend à ignorer la liste.
   *
   * Pas de relève : une réponse enregistrée ne disparaît pas, la règle ne
   * reproduit donc jamais la candidate.
   */
  satisfaction_manquante: {
    niveau: "important",
    titre: "Questionnaire de satisfaction non rempli",
    resolutionAuto: true,
    guichet: "administratif",
  },
  satisfaction_sous_seuil: {
    niveau: "important",
    titre: "Taux de satisfaction sous le seuil",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "SPEC_PART2 §6.5 — « Non (action corrective) ». La moyenne peut remonter d elle-même dès que d autres réponses arrivent ; refermer l alerte à ce moment-là effacerait la tâche AVANT que l analyse et le plan d action (ind. 30 et 32) aient eu lieu.",
    guichet: "qualite",
  },

  // ── Évaluation des acquis ──────────────────────────────────────────────────
  evaluation_acquis_manquante: {
    niveau: "critique",
    titre: "Évaluation finale des acquis manquante",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "SPEC_PART2 §6.5 — « Non ». Une session réalisée sans évaluation finale des acquis est un manquement au sens de l indicateur 11 : il s acquitte quand l évaluation a été VALIDÉE par un habilité, pas quand une ligne apparaît en base.",
    guichet: "formateur",
  },

  // ── Attestations ──────────────────────────────────────────────────────────
  /**
   * 🔴 2026-09-15 — `resolutionAuto: true`. L'ancien motif (« le manquement se
   * solde par un geste tracé, pas par la disparition du signal ») décrivait
   * exactement ce qui fait disparaître le signal : la règle ne la produit plus
   * quand la pièce existe ET que `attestationNotifieeAt` est posée — colonne
   * écrite seulement quand la notification a été acceptée
   * (`attestation-service.ts`). Le geste tracé EST la fermeture.
   *
   * Autre sortie, voulue : un inscrit à 0 h passe à
   * `attestation_non_emise_automatiquement` (pas de double signal, #1087). La
   * règle n'a pas de borne basse, donc aucune fermeture par ancienneté.
   */
  attestation_non_envoyee: {
    niveau: "important",
    titre: "Attestation non parvenue au stagiaire",
    resolutionAuto: true,
    guichet: "administratif",
  },
  /**
   * 🔴 2e relecture A09 (audit initial 2026-09-14) — ce que le cron n'émet PAS.
   * 0 minute suivie (l'émission automatique certifiait un suivi qui n'avait pas
   * eu lieu), ou exclu/abandon sorti avant ses créneaux (aucun taux, rien à
   * mesurer).
   *
   * 🔴 4e relecture A09 — se referme SEULE quand la situation disparaît en base
   * (pièce générée, présence mesurée), et se relève si elle revient. Un cas
   * soldé hors logiciel reste visible jusqu'à 90 jours après la fin de session :
   * l'enregistrer en console exigerait un champ en base (suite de la PR).
   */
  attestation_non_emise_automatiquement: {
    niveau: "important",
    titre: "Attestation non émise automatiquement",
    resolutionAuto: true,
    guichet: "administratif",
  },
  /**
   * 🔴 2e relecture A09 — une attestation émise « Évaluation des acquis non
   * réalisée », puis une évaluation finale saisie : la pièce que détient le
   * stagiaire est contredite par la grille. Aucune réémission automatique.
   *
   * 🔴 4e relecture A09 — se referme SEULE quand la pièce est réémise ou
   * annulée, ou passé 90 jours après la fin de session.
   */
  attestation_sans_evaluation_evaluee_depuis: {
    niveau: "important",
    titre: "Attestation émise sans évaluation, évaluation saisie depuis",
    resolutionAuto: true,
    guichet: "administratif",
  },

  /**
   * Lot 8B (décision du dirigeant, a) — le certificat de réalisation, pièce que le
   * financeur exige pour payer, manque à J+3 alors que l'émission automatique est
   * allumée : la garde l'a refusé (taux non mesuré, aucune trace) ou il a été annulé
   * sans remplacement. Se referme seule dès qu'un certificat vivant existe.
   */
  certificat_realisation_manquant: {
    niveau: "important",
    titre: "Certificat de réalisation manquant",
    resolutionAuto: true,
    guichet: "administratif",
  },
  /**
   * Lot 8B (décision du dirigeant, b) — l'avis du financeur (indicateur 30) reste
   * saisi à la main ; cette alerte dit qu'il manque, à J+30 d'une session financée
   * par un tiers. Se referme seule dès qu'il est saisi.
   */
  avis_financeur_manquant: {
    niveau: "important",
    titre: "Avis de l'organisme tiers non recueilli",
    resolutionAuto: true,
    guichet: "qualite",
  },
  /**
   * L5h — l'e-mail d'envoi de la convention est garé « à valider » alors que la
   * session commence dans 7 jours ou moins. Se referme seule dès qu'il n'est
   * plus en attente.
   */
  convention_non_validee_avant_session: {
    niveau: "important",
    titre: "Convention non validée à l'approche de la session",
    resolutionAuto: true,
    guichet: "administratif",
  },

  // ── Qualiopi expiration ────────────────────────────────────────────────────
  qualiopi_expire_j90: {
    niveau: "important",
    titre: "Certification qualité : expire dans 90 jours",
    resolutionAuto: true,
    guichet: "qualite",
  },
  qualiopi_expire_j30: {
    niveau: "critique",
    titre: "Certification qualité : expire dans 30 jours",
    resolutionAuto: true,
    guichet: "qualite",
  },
  qualiopi_expire: {
    niveau: "critique",
    titre: "Certification qualité expirée",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "SPEC_PART2 §6.5 — « Non », là où _j90 et _j30 portent « Oui si renouvelée ». Les paliers d avertissement se referment seuls ; celui-ci constate que la certification EST expirée, et l acquittement est la trace que la direction l a vu.",
    guichet: "direction",
  },

  // ── BPF ──────────────────────────────────────────────────────────────────
  bpf_a_deposer_j60: {
    niveau: "info",
    titre: "Bilan Pédagogique et Financier à déposer (J-60)",
    resolutionAuto: true,
    guichet: "qualite",
  },
  bpf_a_deposer_j30: {
    niveau: "important",
    titre: "Bilan Pédagogique et Financier à déposer (J-30)",
    resolutionAuto: true,
    guichet: "qualite",
  },
  bpf_a_deposer_j7: {
    niveau: "critique",
    titre: "Bilan Pédagogique et Financier à déposer (J-7)",
    resolutionAuto: true,
    guichet: "direction",
  },
  bpf_en_retard: {
    niveau: "critique",
    titre: "Bilan Pédagogique et Financier en retard",
    resolutionAuto: true,
    guichet: "direction",
  },

  // ── Veille ────────────────────────────────────────────────────────────────
  veille_inactive_j45: {
    niveau: "important",
    titre: "Aucune entrée de veille depuis 45 jours",
    resolutionAuto: true,
    guichet: "qualite",
  },

  // ── Emails en attente de validation ───────────────────────────────────────
  //
  // 🔴 Vérification E2E 2026-07-26. La corbeille de validation retient les
  // emails commerciaux (devis, facture, relance d'impayé) jusqu'à approbation.
  // Rien ne signalait qu'un email y dormait : un devis pouvait être « marqué
  // envoyé » côté admin sans jamais partir. `compterEnAttente()` existait sans
  // aucun appelant — c'est ici qu'il sert.
  emails_en_attente_validation: {
    niveau: "important",
    titre: "Des emails attendent votre validation",
    resolutionAuto: true,
    guichet: "administratif",
  },

  // ── Formateurs ────────────────────────────────────────────────────────────
  cv_formateur_perime: {
    niveau: "important",
    titre: "CV formateur non mis à jour depuis 12 mois",
    resolutionAuto: true,
    guichet: "formateur",
  },

  // ── Cycle de vie du formateur sur une session (2026-09-03) ────────────────
  // Une session vendue pouvait rester sans formateur CONFIRMÉ sans qu'aucune
  // alerte ne le dise. Les quatre codes se résolvent d'eux-mêmes : dès qu'un
  // formateur est (ré)affecté, a répondu, ou que les dates ne se croisent
  // plus, le balayage suivant les ferme. Guichet : le secrétariat, qui affecte
  // et convoque — sauf l'habilitation, qui est une conformité (ind.21/22).
  formateur_mission_refusee: {
    niveau: "critique",
    titre: "Mission refusée — session sans formateur",
    resolutionAuto: true,
    guichet: "administratif",
  },
  formateur_mission_sans_reponse: {
    niveau: "important",
    titre: "Formateur sans réponse à la proposition de mission",
    resolutionAuto: true,
    guichet: "administratif",
  },
  formateur_indisponible_sur_session: {
    niveau: "critique",
    titre: "Formateur indisponible sur les dates de la session",
    resolutionAuto: true,
    guichet: "administratif",
  },
  // 🔴 Recette du 2026-09-03 — le trou que les trois codes ci-dessus laissaient
  // ouvert, et il s'ouvrait au pire moment. `formateur_mission_sans_reponse`
  // exige `en_attente` ET `dateDebut > now` ; le cron `missions-formateur`
  // passe la proposition en `expiree` au moment EXACT où la session démarre.
  // L'alerte qui disait « Camille n'a pas répondu » disparaissait donc quand
  // le risque cessait d'être un risque pour devenir un fait. Et
  // `session_sans_formateur` ne prend pas le relais : elle exige
  // `formateurPrincipalId: null`, or l'expiration ne retire pas l'affectation.
  // Vérifié en base sur AXI-SESS-2026-010 : zéro alerte sur le formateur.
  formateur_mission_expiree: {
    niveau: "critique",
    titre: "Session démarrée sans réponse du formateur",
    resolutionAuto: true,
    guichet: "administratif",
  },
  // Lot C (M11) — désistement alors que la lettre de mission est signée : la décision
  // revient à l'administrateur. Se referme seule (lettre annulée ou incident consigné).
  formateur_desistement_lettre_signee: {
    niveau: "important",
    titre: "Désistement après lettre signée : à vous de décider",
    resolutionAuto: true,
    guichet: "administratif",
  },
  // 🔴 2026-09-04 — le silence tranché AVANT le démarrage.
  //
  // `formateur_mission_sans_reponse` prévient qu'on attend ; celle-ci constate
  // qu'on n'attend plus : l'échéance est passée, l'affectation est retirée, la
  // session n'a PLUS de formateur. C'est une bascule d'état, pas une relance —
  // et le geste attendu n'est pas le même : appeler devient réaffecter.
  formateur_mission_sans_reponse_delai: {
    niveau: "critique",
    titre: "Délai dépassé — session libérée, formateur à réaffecter",
    resolutionAuto: true,
    guichet: "administratif",
  },
  // Le formateur écrit APRÈS l'échéance, depuis son lien devenu inerte. Sans ce
  // code, son message n'aurait nulle part où atterrir : il tomberait dans une
  // boîte que personne ne relie à la session. Ne se résout pas seule — quelqu'un
  // doit l'avoir lue.
  formateur_message_apres_delai: {
    niveau: "important",
    titre: "Message d'un formateur après l'échéance de réponse",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "Un message adressé à l'organisme n'a pas de « cause » qui disparaîtrait : " +
      "il a été écrit, il reste à lire. Une résolution automatique le ferait sortir " +
      "de la liste sans que personne ne l'ait ouvert — c'est-à-dire perdre la seule " +
      "chose que le formateur pouvait encore nous dire une fois son lien inerte.",
    guichet: "administratif",
  },
  formateur_non_habilite_assigne: {
    niveau: "important",
    titre: "Formateur principal non habilité sur cette formation",
    resolutionAuto: true,
    guichet: "qualite",
  },
  /**
   * 🔴 LE SEUL RISQUE DU CYCLE FORMATEUR QUI ÉTAIT 100 % MUET (audit du
   * 2026-09-04, trou n°1).
   *
   * Un formateur se désiste d'une session qu'il devait animer. Le fait est
   * consigné au registre des incidents (`faitIntervenant: desistement`, ou
   * `annulation_tardive`) — et là, plus rien. Le registre n'est lu que par
   * `sous_traitant_incidents_repetes`, qui exige **DEUX faits sur 24 mois** et
   * regarde en arrière, vers la reconduction. La session qui tombe DEMAIN,
   * elle, n'est signalée par aucun des sept codes du cycle formateur : ils
   * partent tous d'une `MissionFormateur` restée sans réponse, or ici la
   * réponse a été donnée, puis reprise.
   *
   * ⚠️ CE CODE NE LIT PAS `MissionFormateurStatut.retiree`, contrairement à ce
   * que l'audit proposait — et c'est une correction de l'audit, vérifiée dans
   * le code. `retiree` n'est jamais posé que sur une mission `en_attente`, par
   * l'ORGANISME (`retirerMissionsEnAttente`, `proposerMission`), quand un autre
   * formateur a accepté ou qu'on change d'avis. C'est la ménagerie normale du
   * dispositif : en faire une alerte critique produirait du bruit à chaque
   * co-animation proposée à deux. Le désistement du formateur, lui, n'a qu'une
   * seule trace : l'incident.
   *
   * `critique` : à la différence de `sous_traitant_incidents_repetes` — qui
   * INFORME pour la reconduction — celle-ci porte sur une session encore à
   * venir ou en cours. Il y a un client à prévenir et un remplaçant à trouver,
   * et le temps disponible est ce qui manque.
   */
  formateur_desiste_session: {
    niveau: "critique",
    titre: "Formateur désisté — session sans intervenant confirmé",
    resolutionAuto: true,
    guichet: "administratif",
  },
  /**
   * D8 — la désactivation d'un formateur ne retire PAS ses affectations.
   *
   * `setTrainerActifAction` écrit un booléen ; la garde `isTrainerHabilite` ne
   * joue qu'AU MOMENT de l'affectation. Elle protège l'entrée, jamais le stock :
   * un formateur désactivé le lendemain reste principal sur toutes ses sessions
   * à venir, et aucune règle ne lisait `actif: false` — `grep` rendait zéro sur
   * l'évaluateur ET sur ce fichier.
   *
   * ⚠️ `important`, PAS `critique`, et c'est un arbitrage. La désactivation est
   * souvent administrative (fin de contrat, pièce expirée) et la session garde
   * un intervenant identifié. Le cas « personne ne tient la place » a déjà ses
   * trois alertes critiques ; crier aussi fort ici les noierait, et le bruit
   * apprend à ignorer les critiques.
   *
   * `resolutionAuto` : la condition disparaît dès qu'on réaffecte OU qu'on
   * réactive. Les deux gestes existent, et ce sont exactement les deux que le
   * message propose.
   */
  formateur_desactive_encore_affecte: {
    niveau: "important",
    titre: "Formateur désactivé, toujours affecté à une session",
    resolutionAuto: true,
    guichet: "administratif",
  },
  /**
   * D10 — personne ne prévient les stagiaires d'un changement de formateur.
   *
   * `notifications-service.ts` ne mentionne « formateur » que dans un
   * commentaire : le code n'a pas tranché, il n'a rien prévu. Un stagiaire
   * convoqué pour rencontrer quelqu'un se présentait devant quelqu'un d'autre.
   *
   * 🔑 UNE ALERTE, PAS UN ENVOI AUTOMATIQUE. Un changement de formateur se
   * raconte : « votre formateur a changé » sans un mot d'explication inquiète
   * plus qu'il n'informe, et la bonne formulation dépend du motif — un
   * remplacement préparé et un désistement de la veille ne s'annoncent pas
   * pareil. L'organisme décide, l'outil rappelle.
   *
   * ⚠️ STRUCTUREL — `resolutionAuto: false`. « J'ai prévenu les stagiaires » est
   * un fait HUMAIN qu'aucune colonne n'observe. Une résolution automatique
   * devrait s'appuyer sur autre chose, et il n'y a rien d'autre : la refermer à
   * la main est la seule fin honnête. C'est l'administrateur qui atteste, pas le
   * balayage qui devine.
   */
  stagiaires_non_prevenus_changement_formateur: {
    niveau: "important",
    titre: "Changement de formateur — les stagiaires n'ont pas été prévenus",
    resolutionAuto: false,
    guichet: "administratif",
    motifSansResolutionAuto:
      "STRUCTUREL — l'alerte constate un changement de formateur, pas une absence d'envoi : aucune colonne n'enregistre « les stagiaires ont été prévenus ». La passer à `true` la ferait résoudre au premier balayage, avant que quiconque ait prévenu qui que ce soit. Elle se résout à la main, une fois les stagiaires informés.",
  },
  /**
   * 🔴 UNE RC PRO QUI TOMBE HORS SOUS-TRAITANCE NE DISAIT RIEN (audit du
   * 2026-09-04, trou n°11 — implémenté PARTIELLEMENT, et le partiel est motivé).
   *
   * `rcProAttestationUrl` / `rcProEcheanceAt` sont des colonnes de `Trainer`,
   * portées par TOUS les formateurs. Mais `regleVigilanceSousTraitance` filtre
   * sur `statut: "sous_traitant"` : une attestation versée à la fiche d'un
   * formateur salarié ou dirigeant expirait sans que rien ne le dise.
   *
   * ⚠️ CE CODE NE COUVRE QUE L'EXPIRATION, jamais l'ABSENCE — et c'est
   * délibéré. `requisPourStatut` (`trainers/conformite.ts`) est la source de
   * vérité des pièces exigées : elle n'exige la RC pro d'aucun statut, et la RC
   * pro de l'organisme couvre déjà ses salariés. Réclamer chaque nuit une pièce
   * que personne ne doit fournir produirait une alerte que NUL GESTE ne ferme —
   * c'est le motif écrit trois fois dans ce fichier pour lequel on n'alerte
   * jamais sur un devoir qui n'existe pas.
   *
   * Le distinguo est celui que la règle sous-traitance pose déjà : « RC pro
   * absente → IMPORTANT, elle n'est pas exigée à l'entrée ; RC pro expirée →
   * CRITIQUE, elle existait, elle est tombée ». Ici seul le second cas a un
   * sens, et il l'a quel que soit le statut : une couverture versée au dossier
   * puis périmée est un fait, pas une exigence.
   *
   * ⛔ La vigilance URSSAF n'est PAS étendue. `vigilanceRequise` la réserve à
   * l'indépendant, et c'est le droit qui le veut (art. L.8222-1 vise le
   * donneur d'ordre d'un PRESTATAIRE). L'exiger d'un salarié serait faux, et
   * l'alerte serait insoluble. Voir le rapport de session.
   */
  formateur_rc_pro_expiree: {
    niveau: "critique",
    titre: "Attestation RC pro d'un formateur expirée",
    resolutionAuto: true,
    guichet: "qualite",
  },
  formateur_rc_pro_expire_j60: {
    niveau: "important",
    titre: "Attestation RC pro d'un formateur expire dans 60 jours",
    resolutionAuto: true,
    guichet: "qualite",
  },

  // ── Sous-traitants ────────────────────────────────────────────────────────
  sous_traitant_qualiopi_expire_j60: {
    niveau: "important",
    titre: "Certification qualité du sous-traitant : expire dans 60 jours",
    resolutionAuto: true,
    guichet: "qualite",
  },
  sous_traitant_qualiopi_expire: {
    niveau: "critique",
    titre: "Certification qualité du sous-traitant expirée (sessions futures en cours)",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "SPEC_PART2 §6.5 — « Non », là où _j60 porte « Oui si renouvelée ». Des sessions futures sont déjà positionnées sur un sous-traitant non certifié : la situation s acquitte, elle ne s efface pas.",
    guichet: "qualite",
  },
  // ── Vigilance sous-traitance (art. 4 et 8 de la procédure) [2026-08-03] ────
  //
  // 🔴 Le contrat-cadre est le SEUL de ces trois manques qui bloque l'indicateur
  // 27 : sans lui, l'intervenant n'est pas compté comme conforme, quelles que
  // soient ses autres pièces. D'où le niveau critique.
  sous_traitant_contrat_cadre_manquant: {
    niveau: "critique",
    titre: "Sous-traitant sans contrat-cadre signé",
    resolutionAuto: true,
    guichet: "direction",
  },
  // ⚠️ ABSENCE de RC pro = « important », pas « critique ». Décision Will du
  // 2026-08-03 : la RC pro n'est PAS exigée à l'entrée, pour ne pas réduire le
  // vivier d'intervenants. Une alerte critique permanente sur un état
  // délibérément accepté apprendrait à ignorer les alertes critiques — et ce
  // sont celles-là qui doivent faire réagir. Cf. PROCEDURE § 4.2.
  sous_traitant_rc_pro_absente: {
    niveau: "important",
    titre: "Sous-traitant sans attestation RC pro",
    resolutionAuto: true,
    guichet: "qualite",
  },
  // 🔴 EXPIRATION, en revanche, est critique : l'attestation existait, elle a
  // été acceptée, et elle est tombée. C'est une régression de vigilance, pas un
  // état accepté.
  sous_traitant_rc_pro_expiree: {
    niveau: "critique",
    titre: "Attestation RC pro sous-traitant expirée",
    resolutionAuto: true,
    guichet: "qualite",
  },
  sous_traitant_rc_pro_expire_j60: {
    niveau: "important",
    titre: "Attestation RC pro sous-traitant expire dans 60 jours",
    resolutionAuto: true,
    guichet: "qualite",
  },
  // Art. 8 : les pièces se revérifient annuellement. Rappel 30 jours avant.
  sous_traitant_verification_annuelle_due: {
    niveau: "important",
    titre: "Vérification annuelle d'un sous-traitant à effectuer",
    resolutionAuto: true,
    guichet: "qualite",
  },
  // Art. 8 : les incidents pèsent à la reconduction. « important » et non
  // « critique » — l'alerte informe, elle n'interdit pas d'affecter.
  sous_traitant_incidents_repetes: {
    niveau: "important",
    titre: "Intervenant externe : incidents répétés",
    resolutionAuto: true,
    guichet: "qualite",
  },
  // ── OPCO / financement ────────────────────────────────────────────────────
  opco_sans_accord: {
    niveau: "important",
    titre: "Session dans 7 jours sans accord de paiement par un tiers",
    resolutionAuto: true,
    guichet: "direction",
  },
  opco_formation_demarree_sans_accord: {
    niveau: "critique",
    titre: "Formation démarrée sans accord de paiement par un tiers",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "SPEC_PART2 §6.5 — « Non ». FAIT ACCOMPLI : la formation a démarré sans accord, le risque financier est déjà pris. Un accord obtenu après coup ferait disparaître l alerte comme si de rien n était, alors que c est précisément l écart qu il faut avoir vu.",
    guichet: "direction",
  },
  convention_tripartite_manquante: {
    niveau: "critique",
    titre: "Convention tripartite manquante (subrogation)",
    resolutionAuto: true,
    guichet: "direction",
  },
  // Référentiel OPCO versionné (Lot 5) : le barème en vigueur d'un OPCO a un
  // relevé portail périmé (> config `bareme_opco_validite_mois`, défaut 12 mois).
  bareme_opco_perime: {
    niveau: "important",
    titre: "Barème de l'organisme tiers à rafraîchir (relevé trop ancien)",
    resolutionAuto: true,
    guichet: "direction",
  },
  // Chantier OPCO A3 : session subrogée terminée, facture à l'OPCO non émise,
  // à J-15 de la date limite de facturation du référentiel OPCO. Se referme
  // dès que la facture est émise.
  delai_facturation_opco: {
    niveau: "important",
    titre: "Facture à l'organisme tiers à émettre avant la date limite",
    resolutionAuto: true,
    guichet: "direction",
  },
  // Chantier OPCO A6 : session planifiée financée OPCO, dépôt de la demande par
  // l'entreprise non saisi, à J-7 de la date limite de dépôt du référentiel.
  // Se referme dès que « Dépôt fait le » est saisi sur le dossier.
  depot_opco_a_faire: {
    niveau: "important",
    titre: "Dépôt de la demande de paiement par un tiers à faire par l'entreprise",
    resolutionAuto: true,
    guichet: "direction",
  },
  // INT-T65-A : convention sous condition suspensive OPCO — rappel à J-7 de la
  // date limite (jour de Paris), état à constater, et garde-fou critique quand
  // la session approche sans accord ni renonciation (point 5 de la clause). Se
  // referme dès que l'état est constaté (`active` ou `caduque`).
  condition_suspensive_opco: {
    niveau: "important",
    titre: "Condition suspensive (accord de l'organisme tiers) à suivre",
    resolutionAuto: true,
    guichet: "direction",
  },
  // Lot OPCO A5 : veille mensuelle de l'état des fonds des OPCO. Levée quand le
  // relevé le plus récent (tous OPCO confondus) a plus de 31 jours — et, depuis
  // le lot A7c, quand un OPCO qui a une session à venir n'a AUCUN relevé.
  etat_fonds_perime: {
    niveau: "important",
    titre: "État des fonds des organismes tiers à relever (veille mensuelle)",
    resolutionAuto: true,
    guichet: "direction",
  },
  // Lot A4 — un devis ouvert ou une session OPCO à venir n'a AUCUN barème
  // applicable (OPCO × branche IDCC × tranche) : l'estimation repose sur les
  // réglages par défaut. Se résout dès qu'un barème est saisi (ou le devis clos).
  aucun_bareme_opco: {
    niveau: "important",
    titre: "Aucun barème d'organisme tiers applicable (estimation indicative)",
    resolutionAuto: true,
    guichet: "direction",
  },
  // Lot A7c (manque n°5) — session subrogée, non facturée, dont le régime de
  // paiement est le remboursement de l'entreprise sans accord écrit confirmant
  // le paiement direct : la facture à l'OPCO serait rejetée. Se referme quand la
  // subrogation est retirée, l'accord coché, la fiche corrigée ou la facture émise.
  subrogation_incompatible_regime: {
    niveau: "critique",
    titre: "Subrogation incompatible avec le régime de paiement",
    resolutionAuto: true,
    guichet: "direction",
  },
  // Lot A7c (manque n°8) — session à venir (J-60) sur des fonds OPCO suspendus
  // pour l'entreprise, ou après la date limite d'engagement de l'année sans dépôt
  // saisi à temps. Se referme quand un relevé rouvre les fonds ou que le dépôt est saisi.
  fonds_opco_suspendus_session: {
    niveau: "critique",
    titre: "Session planifiée sur des fonds suspendus de l'organisme tiers",
    resolutionAuto: true,
    guichet: "direction",
  },
  // Lot A7c (manques n°3 et n°8) — client entreprise avec session OPCO à venir
  // sans OPCO reconnu, IDCC ou effectif. Une alerte par client ; se referme
  // quand la fiche est complète.
  donnees_opco_incompletes: {
    niveau: "important",
    titre: "Fiche client incomplète pour le paiement par un tiers",
    resolutionAuto: true,
    guichet: "direction",
  },
  // Lot OPCO A8 — suivi de l'entreprise qui dépose : relances restées sans
  // réponse (ou échéance proche), et refus déclaré par l'entreprise. Se
  // referment d'elles-mêmes : dépôt saisi, accord enregistré, relances
  // arrêtées en console, dossier clos ou renvoyé.
  entreprise_a_appeler_depot: {
    niveau: "important",
    titre: "Entreprise à appeler : dépôt de la demande de paiement par un tiers",
    resolutionAuto: true,
    guichet: "direction",
  },
  entreprise_a_appeler_reponse_opco: {
    niveau: "important",
    titre: "Entreprise à appeler : réponse de l'organisme tiers",
    resolutionAuto: true,
    guichet: "direction",
  },
  opco_refus_a_traiter: {
    niveau: "critique",
    titre: "Refus de l'organisme tiers à traiter",
    resolutionAuto: true,
    guichet: "direction",
  },
  // [T17.1 — S7] Convention de formation (L.6353-1) non établie avant démarrage (off.9).
  convention_formation_manquante: {
    niveau: "critique",
    titre: "Convention de formation manquante avant démarrage",
    resolutionAuto: true,
    guichet: "direction",
  },

  // ── Facturation ───────────────────────────────────────────────────────────
  /**
   * 🔴 PLUS ÉMIS depuis 2026-08-02 — conservé DÉLIBÉRÉMENT, ne pas supprimer.
   *
   * Le palier J30 est déjà couvert par une `RelanceProposee` actionnable dans le
   * hub facturation. Faire tomber les deux pour le même fait créait deux signaux
   * concurrents, avec deux cycles de vie : l'admin envoyait la relance, la
   * proposition passait `envoyee`, et l'alerte restait ouverte à côté sans plus
   * rien vouloir dire. Division du travail retenue (cf. `evaluateur.ts`) :
   * J1/J15/J30 = relance proposée (action) ; J60 = alerte critique (escalade).
   *
   * Pourquoi garder l'entrée : `synchroniserAlertes` ne résout automatiquement
   * que les codes PRÉSENTS dans ce catalogue avec `resolutionAuto: true`. La
   * retirer figerait à vie les alertes `facture_impayee_j30` déjà en base — y
   * compris sur des factures depuis longtemps réglées.
   */
  facture_impayee_j30: {
    niveau: "important",
    titre: "Facture impayée depuis +30 jours",
    resolutionAuto: true,
    guichet: "direction",
  },
  facture_impayee_j60: {
    niveau: "critique",
    titre: "Facture impayée depuis +60 jours",
    resolutionAuto: true,
    guichet: "direction",
  },
  /**
   * Filet de sécurité du circuit de recouvrement.
   *
   * Une facture émise sans `echeanceAt` n'est relançable par RIEN : le cron de
   * retard compare `echeanceAt < now`, et aucune comparaison SQL n'est vraie
   * pour NULL. La créance vieillit sans jamais apparaître nulle part.
   *
   * Le cron répare désormais ces lignes tout seul (cf. `handleFacturesRetard`),
   * mais cette alerte reste utile : elle couvre la fenêtre entre la création et
   * le passage quotidien, et surtout elle DÉNONCE un chemin de création
   * défaillant — si elle revient, c'est qu'un émetteur a de nouveau oublié la
   * colonne. `resolutionAuto` : elle disparaît d'elle-même dès l'échéance posée.
   */
  facture_sans_echeance: {
    niveau: "important",
    titre: "Facture émise sans date d'échéance",
    resolutionAuto: true,
    guichet: "direction",
  },
  /**
   * Relance envoyée, restée sans effet.
   *
   * Demande explicite du propriétaire : « des alertes pour me dire les relances
   * passées ». Envoyer une relance n'est pas un résultat — c'est le résultat qui
   * compte. Une relance partie il y a plus de quinze jours sans le moindre
   * encaissement depuis signale que le palier suivant est dû, ou qu'une décision
   * l'est (échéancier, mise en demeure, recouvrement).
   *
   * `resolutionAuto` : disparaît d'elle-même dès que la facture est soldée.
   */
  relance_sans_effet: {
    niveau: "important",
    titre: "Relance envoyée sans effet depuis +15 jours",
    resolutionAuto: true,
    guichet: "direction",
  },
  /**
   * 🔴 TOUTE LA CHAÎNE DE RECOUVREMENT COMMENCE APRÈS L'ÉMISSION (audit du
   * 2026-09-04, trou n°10).
   *
   * `facture_impayee_j60`, `facture_sans_echeance`, `relance_sans_effet`,
   * `financeur_paiement_en_retard` : les quatre partent d'une
   * `FactureFormation` qui EXISTE. La prestation livrée et jamais facturée est
   * en dehors de leur champ à toutes — et c'est le seul cas où l'argent ne
   * revient pas sans que personne ne le remarque, puisqu'il n'y a pas de ligne
   * à vieillir dans la balance âgée.
   *
   * ⚠️ J+15 après la fin, et pas le lendemain : la clôture, l'émargement et
   * l'attestation passent d'abord, et facturer avant d'avoir clos revient à
   * facturer un effectif qu'on n'a pas encore arrêté.
   *
   * ⚠️ Une session à 0 € n'est jamais candidate : une action financée
   * intégralement hors facture (interne, offerte) n'a rien à émettre, et
   * l'alerte serait insoluble.
   *
   * `direction` : émettre une facture ENGAGE l'organisme — c'est la frontière
   * que `HABILITATIONS` trace, et les trois codes voisins la respectent déjà.
   */
  session_realisee_non_facturee: {
    niveau: "important",
    titre: "Session réalisée jamais facturée",
    resolutionAuto: true,
    guichet: "direction",
  },
  /**
   * 🔴 LA FACTURE DU LENDEMAIN N'EST PAS PARTIE TOUTE SEULE (2026-09-15).
   *
   * Depuis que la facture d'une session réalisée est générée automatiquement
   * le lendemain de sa fin (`financements/facture-auto-session.ts`), plus
   * personne n'attend de bouton. Tout ce que l'automate refuse — financement
   * à arbitrer, inter-entreprises, fiche client incomplète, facture annulée —
   * ou rate — passage en échec, e-mail non préparé — serait un silence. Cette
   * alerte le dit, avec le MOTIF, dès le lendemain : l'alerte J+15 voisine
   * arriverait deux semaines trop tard pour un circuit qui promet J+1.
   *
   * `resolutionAuto` : chaque cas disparaît quand il est résolu (facture émise,
   * e-mail préparé) ou quand il sort de la fenêtre de 30 jours de l'automate.
   *
   * `direction` : émettre une facture ENGAGE l'organisme, comme pour
   * `session_realisee_non_facturee`.
   */
  facture_auto_non_emise: {
    niveau: "important",
    titre: "Facture du lendemain non générée automatiquement",
    resolutionAuto: true,
    guichet: "direction",
  },
  /**
   * 🔴 TOUTE LA FACTURATION REGARDAIT DANS UN SEUL SENS (2026-09-09).
   *
   * Les six codes ci-dessus surveillent l'argent qu'on nous DOIT. Aucun ne
   * surveillait l'argent qu'on doit : un relevé d'honoraires de formateur
   * pouvait dépasser son échéance sans qu'aucune surface ne le dise — ni alerte,
   * ni colonne, ni compteur. Le seul rappel possible était le formateur lui-même.
   *
   * Ce n'est pas symétrique d'un impayé client, c'est PIRE : un client qui ne
   * paie pas nous coûte de la trésorerie, un sous-traitant qu'on paie en retard
   * nous coûte des pénalités de plein droit (taux BCE + 10 points, art. L.441-10)
   * et une indemnité forfaitaire de 40 € par facture (art. D.441-5), sans mise
   * en demeure. Le contrat de sous-traitance les stipule désormais noir sur blanc
   * (clause 4, PR #1024) — l'organisme s'est lui-même donné une horloge, il lui
   * fallait un cadran.
   *
   * ⚠️ `important` et non `critique`, et ce n'est pas de la prudence : la dette
   * est certaine, son montant est arrêté, le geste est un virement. C'est une
   * file à traiter, pas un sursaut. Un second palier d'escalade — J+15, J+30 —
   * a été délibérément écarté : ce catalogue a déjà payé le prix de deux signaux
   * concurrents pour un même fait (cf. `facture_impayee_j30`, plus émis depuis
   * le 2026-08-02).
   *
   * ⚠️ Ne PAS transposer ce raisonnement à une commission d'apporteur : là, la
   * commission est acquise à l'encaissement, et un « retard » avant encaissement
   * n'existe pas. Il ne s'agit pas d'une dette échue mais d'un droit non encore né.
   *
   * `resolutionAuto` : disparaît d'elle-même dès que le relevé est payé — le
   * balayage quotidien la reverrait sinon comme candidate à chaque passage.
   *
   * `direction` : payer ENGAGE l'organisme, exactement comme émettre une facture.
   * Même frontière que les six codes voisins, et que l'habilitation
   * `remunerer_formateur` qui garde le geste.
   */
  /**
   * 🔴 UNE AUTOFACTURE ÉMISE QUE PERSONNE N'A REÇUE.
   *
   * L'organisme a établi la facture au nom du sous-traitant, et l'envoi n'est
   * pas parti — file indisponible, adresse absente, e-mail garé. La pièce
   * EXISTE, elle porte une échéance, et le relevé affiche « Facture reçue ».
   * Rien ne distingue une facture reçue d'une facture ignorée.
   *
   * Deux conséquences, et la seconde est la grave :
   *   · le formateur ne sait pas qu'on lui doit cette somme sous 30 jours ;
   *   · surtout, AUCUN délai de contestation n'a couru. Le droit de contester
   *     sous huit jours est l'une des QUATRE conditions qui rendent
   *     l'autofacturation régulière. Payer la pièce reviendrait à solder une
   *     facture que son fournisseur n'a jamais pu contester.
   *
   * ⚠️ `critique`, contrairement à `releve_formateur_echu` juste en dessous, et
   * la différence n'est pas d'humeur : un retard de paiement coûte des
   * pénalités chiffrables et se rattrape en payant. Une pièce non transmise met
   * en défaut la RÉGULARITÉ du document — la TVA qu'il porte cesse d'être
   * déductible, et cela ne se rattrape pas après coup.
   *
   * ⚠️ Un écran l'affiche déjà (badge « non transmise » sur « Ce qu'on doit »).
   * Ce n'est PAS un doublon : un badge n'aide que si quelqu'un ouvre l'écran,
   * une alerte va CHERCHER. C'est précisément le cas où l'on ne peut pas
   * compter sur le passage d'un opérateur — un échec d'envoi est silencieux par
   * nature.
   *
   * `resolutionAuto` : disparaît d'elle-même dès que la transmission aboutit.
   *
   * `direction` : la reprise d'envoi engage la pièce vis-à-vis d'un tiers, même
   * frontière que l'émission.
   */
  autofacture_non_transmise: {
    niveau: "critique",
    titre: "Autofacture émise et jamais transmise",
    resolutionAuto: true,
    guichet: "direction",
  },
  releve_formateur_echu: {
    niveau: "important",
    titre: "Honoraires de formateur échus",
    resolutionAuto: true,
    guichet: "direction",
  },
  /**
   * Vérification 2, V2-A-2 — les journées animées par les intervenants d'un organisme
   * sous-traitant : le paiement par mission ne les paie jamais en leur nom, et le
   * circuit des organismes n'est pas livré. À traiter à la main.
   */
  honoraires_organisme_a_traiter: {
    niveau: "important",
    titre: "Journées d'un organisme sous-traitant : paiement à traiter à la main",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "Aucune donnée ne dit que l'organisme a été payé à la main : seule la personne qui l'a payé peut fermer l'alerte. Une demi-journée signée de plus change le message et la rouvre.",
    guichet: "direction",
  },
  /**
   * 🔴 UN RELEVÉ VALIDÉ QUI N'A PAS PU SE FACTURER (2026-09-12).
   *
   * Depuis que l'émission est automatique, un relevé validé produit sa facture
   * sans qu'on clique. Quand elle ne part pas, le silence est TOTAL : plus
   * personne n'attend de bouton, le relevé reste « validé », et le formateur
   * attend un argent que rien ne réclame.
   *
   * 🔑 Cette alerte porte la LISTE COMPLÈTE de ce qui manque, jamais le premier
   * motif. C'est la propriété que `verifierEligibiliteAutofacture` établit et
   * qu'il serait absurde de perdre ici : un opérateur qui corrige le SIRET,
   * attend le balayage du lendemain et découvre alors le numéro de TVA met une
   * semaine à franchir quatre obstacles qu'il aurait pu lever en une fois.
   *
   * ⚠️ NE COUVRE QUE LES MANQUES DE DONNÉES. Les sept motifs de refus se rangent
   * en trois familles, et deux ne doivent RIEN produire ici :
   *   · `releve_non_valide` — ce n'est pas un refus, c'est le déclencheur ;
   *   · `releve_sans_montant` et `facture_deja_presente` — un silence légitime.
   * Alerter dessus apprendrait à ignorer cette alerte, ce qui la tuerait.
   *
   * ⚠️ `important` et non `critique` : l'argent est dû et connu, rien n'est
   * perdu, et le geste est une saisie sur une fiche. La marche au-dessus est
   * réservée à ce qui ne se rattrape pas — `autofacture_non_transmise` met en
   * défaut la régularité d'une pièce déjà émise, pas celle-ci.
   *
   * 🔑 SECONDE CAUSE, DEPUIS LE 2026-09-15 : L'ÉCHEC RÉPÉTÉ DU RATTRAPAGE. Une
   * fiche complète dont la facture ne sort pourtant pas — panne de PDF, de
   * numéro, d'écriture, ou relevé incohérent — n'était vue par rien. Le cron
   * horaire en laisse une trace à chaque passage ; l'alerte se lève à partir de
   * deux échecs en 24 h, jamais sur un seul (un Redis absent une minute n'est
   * pas une panne). Même code, même cible : c'est le même fait vu du formateur
   * — son argent n'est pas réclamé.
   *
   * `resolutionAuto` : disparaît dès que la donnée est saisie et la pièce émise.
   */
  autofacture_a_emettre: {
    niveau: "important",
    titre: "Relevé validé : la facture d'honoraires n'a pas pu être émise",
    resolutionAuto: true,
    guichet: "direction",
  },
  /**
   * 🔴 UN CDD ÉTABLI DONT LA REMISE N'EST PAS CONSIGNÉE (2026-09-13).
   *
   * Le contrat est produit, le salarié est prévenu, la pièce l'attend dans son
   * espace. Reste le fait que le logiciel ne voyait pas : EST-CE QU'IL A SON
   * EXEMPLAIRE ? Le contrat annonce lui-même « deux exemplaires originaux ». Si
   * la remise a lieu, tout va bien ; sinon, rien ne le dit et rien ne compte
   * les jours.
   *
   * ⚠️ `critique`, et c'est la seule alerte de cette famille à l'être. La
   * comparaison avec ses voisines explique pourquoi :
   *   · un honoraire échu coûte des pénalités CHIFFRABLES et se rattrape en
   *     payant — `important` ;
   *   · une autofacture non transmise met en défaut la RÉGULARITÉ d'une pièce,
   *     donc la déductibilité de sa TVA — `critique` ;
   *   · ici, c'est la NATURE DU CONTRAT qui bascule. Passé le délai de l'art.
   *     L.1242-13, le CDD est requalifiable en contrat à durée indéterminée
   *     (art. L.1245-1). Cela ne se répare pas après coup, et la somme en jeu
   *     n'est pas une pénalité de retard : c'est un contrat de travail
   *     permanent qu'on n'a pas voulu.
   *
   * ⚠️ NE VISE QUE LE CDD. Un CDI doit aussi être remis, mais son retard ne
   * requalifie rien — une alerte sans conséquence attachée apprend à ignorer la
   * famille entière, et c'est la vraie qu'on rate ensuite.
   *
   * ⚠️ Elle s'arme DÈS LE JOUR DE L'EMBAUCHE, pas à J+2 ouvrables. Le décompte
   * des jours ouvrables suppose les fériés, dont deux mobiles ; une date fausse
   * sur un délai de requalification ferait croire qu'on a jusque-là. Une alerte
   * n'a pas à prononcer un verdict après coup — elle rappelle pendant qu'il est
   * encore temps.
   *
   * `resolutionAuto` : s'éteint dès que la date de remise est consignée. C'est
   * le geste que le message prescrit, et il existe sur la fiche du formateur.
   *
   * `direction` : la remise d'un contrat de travail engage l'employeur.
   */
  contrat_cdd_non_remis: {
    niveau: "critique",
    titre: "CDD établi : la remise au salarié n'est pas consignée",
    resolutionAuto: true,
    guichet: "direction",
  },

  // ── Dossiers de financement (suivi OPCO / France Travail) ────────────────
  // 🔴 2026-07-31 — `echeanceFinanceurAt` existait au schéma (« les OPCO paient
  // à 30-60 j ») et RIEN ne le lisait : un financeur en retard ne déclenchait
  // rien, un dossier envoyé sans réponse restait invisible. Le suivi reposait
  // sur la mémoire de l'admin — exactement ce que le tableau d'alertes existe
  // pour remplacer.
  dossier_financement_sans_reponse: {
    niveau: "important",
    titre: "Dossier de financement envoyé sans réponse depuis +30 jours",
    resolutionAuto: true,
    guichet: "direction",
  },
  financeur_paiement_en_retard: {
    niveau: "critique",
    titre: "Paiement de l'organisme tiers en retard (échéance dépassée)",
    resolutionAuto: true,
    guichet: "direction",
  },

  // ── IA / système ──────────────────────────────────────────────────────────
  // Émise par le worker engine (qualiopi-formation-engine-worker) sur échec
  // définitif de génération IA (tentatives BullMQ épuisées).
  // 🔴 Audit du 2026-08-01 — titre aligné sur celui réellement écrit par le
  // worker (métier, sans jargon « dead letter queue ») : cette entrée n'est que
  // documentaire (le titre effectif est fixé à la création), mais une
  // divergence induirait en erreur quiconque lit ce catalogue comme référence.
  job_ia_echoue: {
    niveau: "important",
    titre: "Génération IA d'une formation en échec",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "STRUCTUREL — levée par l'échec d'un job, pas par le balayage quotidien : la résolution automatique l'effacerait au tour suivant. Un échec s'acquitte à la main, une fois la cause comprise.",
    guichet: "direction",
  },

  // ── RGPD ──────────────────────────────────────────────────────────────────
  /**
   * 🔴 `info` POUR UN DÉLAI LÉGAL DÉJÀ DÉPASSÉ (audit du 2026-09-04, trou n°10
   * — recalibrage).
   *
   * Le niveau `info` a été relevé comme une erreur de calibrage, et il l'est :
   * l'article 12.3 du RGPD donne UN MOIS pour répondre à une demande
   * d'effacement. Quand cette alerte se lève, le délai n'est pas « bientôt
   * atteint », il est PASSÉ — le manquement est constitué et opposable devant
   * la CNIL. Un niveau `info` range ce fait à côté d'un devis expiré, dans la
   * colonne qu'on parcourt en diagonale.
   *
   * `important` et non `critique` : le critique est réservé, dans ce catalogue,
   * à ce qui empêche une action de se tenir ou fait perdre la certification.
   * Ici l'organisme est en faute et doit répondre sous quelques jours, mais
   * rien ne s'arrête. C'est le même arbitrage que `attestation_non_envoyee`,
   * autre droit du bénéficiaire non honoré.
   */
  suppression_rgpd_j30: {
    niveau: "important",
    titre: "Demande de suppression RGPD non traitée depuis 30 jours",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "SPEC_PART2 §6.5 — « Non ». Une demande d effacement non traitée sous 30 jours est un dépassement de délai RGPD : il reste à documenter même une fois la suppression faite.",
    guichet: "qualite",
  },
  /**
   * 🔴 CINQ CODES ÉMIS SANS ENTRÉE ICI — le défaut du 2026-08-05 était REVENU
   * (audit du 2026-09-04, trou n°5).
   *
   * Le mécanisme est mécanique et il a déjà coûté deux fois : `guichetPourCode`
   * rend `undefined` pour un code inconnu (`routage.ts`), l'alerte est rangée
   * en `sansGuichet` par `envoi-groupe.ts` — elle n'arrive donc dans AUCUNE
   * boîte — et elle est absente de `codesAutoResolution`, donc ouverte pour
   * toujours. Une alerte qui n'atteint personne et ne se ferme jamais est pire
   * qu'une alerte absente : elle occupe la place de celle qui aurait servi.
   *
   * ⚠️ Ces cinq codes naissent d'un GESTE (un envoi retenu, une écriture de
   * corbeille refusée, une réponse hors délai), jamais du balayage quotidien.
   * `resolutionAuto: true` les ferait donc résoudre au premier
   * `synchroniserAlertes`, avant lecture — c'est la garde que
   * `routage.spec.ts` fait respecter pour tous les codes hors balayage.
   */
  /**
   * Un e-mail d'argent (relevé, virement, avoir, manquement…) n'est pas parti vers l'apporteur.
   * Naît d'un GESTE (`envoyerEmailArgent`), jamais du balayage : `resolutionAuto: true` la
   * refermerait au premier tour. Message stable par clé d'envoi (la clé est dans le message et
   * dans `metadata`, jamais dans `cibleId`, qui est un UUID).
   */
  apporteur_email_argent_non_parti: {
    niveau: "important",
    titre: "E-mail à l'apporteur non parti : à prévenir à la main",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "STRUCTUREL — levée par `envoyerEmailArgent` quand l'e-mail n'est pas parti (adresse retenue ou file en panne), jamais par `evaluerAlertes`. L'apporteur doit être prévenu à la main : l'alerte ne doit pas se fermer avant qu'un humain l'ait fait.",
    guichet: "administratif",
  },
  /**
   * Le renvoi quotidien d'un e-mail d'argent est abandonné (hors fenêtre de 30 jours).
   * La garde repasse chaque jour jusqu'à J+90 avec le même message : une alerte résolue à la main
   * n'est pas recréée (`creerOuDedup` compare le message pour les codes `resolutionAuto: false`).
   */
  apporteur_email_argent_renvoi_abandonne: {
    niveau: "important",
    titre: "E-mail à l'apporteur : renvoi abandonné, à faire à la main",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "STRUCTUREL — levée par le renvoi quotidien des e-mails d'argent après 30 jours, jamais par `evaluerAlertes`. Un fait accompli : elle s'acquitte à la main une fois l'apporteur prévenu, et ne revient pas (message stable).",
    guichet: "administratif",
  },
  /**
   * Un apporteur a confirmé un nouveau compte bancaire : ses virements sont gelés jusqu'à la
   * décision d'un super administrateur (délai d'opposition de 72 h). Naît d'un GESTE
   * (`changement-iban.ts`), jamais du balayage.
   */
  apporteur_changement_iban_confirme: {
    niveau: "important",
    titre: "Nouveau compte bancaire confirmé par l'apporteur : à valider",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "STRUCTUREL — levée par la confirmation de l'apporteur (`changement-iban.ts`), jamais par `evaluerAlertes`. Elle ne doit se fermer qu'une fois la demande validée ou refusée par un humain.",
    guichet: "direction",
  },
  /**
   * Un candidat apporteur a cliqué « Je souhaite devenir apporteur d'affaires – recevoir mon
   * contrat » dans l'e-mail « après notre échange » : il attend son contrat. Naît du clic
   * (`commercial-application/demande-contrat.ts`), jamais du balayage ; la cible est la fiche
   * candidat, où se trouve le geste « Envoyer le contrat ».
   */
  apporteur_contrat_demande: {
    niveau: "important",
    titre: "Un candidat demande son contrat",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "STRUCTUREL — levée par le clic du candidat (`demande-contrat.ts`), jamais par `evaluerAlertes`. Elle s'acquitte à la main une fois le contrat envoyé.",
    guichet: "direction",
  },
  /**
   * Un apporteur conteste une demande de changement de compte bancaire (fraude possible). La
   * demande est annulée, son lien d'espace coupé : il faut le rappeler.
   */
  apporteur_changement_iban_oppose: {
    niveau: "critique",
    titre: "Changement de compte bancaire contesté par l'apporteur",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "STRUCTUREL — levée par l'opposition de l'apporteur (`changement-iban.ts`), jamais par `evaluerAlertes`. Un fait accompli : elle s'acquitte à la main une fois l'apporteur rappelé.",
    guichet: "direction",
  },
  /**
   * La limite horaire d'envoi (worker d'e-mails) retient des e-mails en file. Aucun n'est perdu,
   * mais personne ne le savait. Levée par le worker (`email-limite-envoi-alerte.ts`), au plus une
   * fois par heure, jamais par le balayage ; pas d'e-mail (il serait lui-même retenu).
   */
  email_envois_retardes_limite: {
    niveau: "important",
    titre: "Envois d'e-mails retardés par la limite horaire",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "STRUCTUREL — levée par le worker d'e-mails quand la limite d'envoi retient la file, jamais par `evaluerAlertes`. Elle s'acquitte à la main une fois le retard constaté résorbé.",
    guichet: "administratif",
  },
  /** Espace client (ADR 0086) : le plafond horaire de liens redemandés est atteint. */
  espace_client_plafond_liens: {
    niveau: "important",
    titre: "Espace client : trop de liens demandés en une heure",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "STRUCTUREL — levée par une demande de lien (`server/espace-client/acces/alerte-plafond.ts`), jamais par `evaluerAlertes`. Un fait accompli : elle s'acquitte à la main une fois la cause regardée (affluence ou abus).",
    guichet: "administratif",
  },
  /** Espace client (ADR 0086) : le journal contredit la fiche, ou trop de fusions en chaîne. */
  espace_client_perimetre_refuse: {
    niveau: "important",
    titre: "Espace client : une fiche ne peut pas être montrée",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "STRUCTUREL — levée quand un membre ouvre son espace (`server/espace-client/lecture/alerte-perimetre.ts`), jamais par `evaluerAlertes`. Elle s'acquitte à la main une fois l'écart entre la fiche et son journal expliqué.",
    guichet: "administratif",
  },
  email_corbeille_indisponible: {
    niveau: "critique",
    titre: "Un email à relire n'a pas pu être mis en attente — il n'est PAS parti",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "STRUCTUREL — levée par `enqueueEmail` (`server/queue/queues.ts`) quand Postgres refuse l'écriture de la corbeille, jamais par `evaluerAlertes`. Le message N'EST PAS PARTI et ne repartira pas tout seul : l'alerte doit survivre au rétablissement de la base, sinon elle disparaîtrait à l'instant précis où le renvoi devient possible.",
    guichet: "administratif",
  },
  /**
   * Le positionnement d'entrée répondu APRÈS le début de la session.
   *
   * ⚠️ À ne pas confondre avec `positionnement_sans_reponse`, qui garde à J-2
   * pendant qu'il est encore temps. Celui-ci CONSTATE : la réponse est arrivée,
   * mais elle est datée après la formation, et aucune évaluation initiale n'a
   * donc été versée au dossier (indicateur 4). Le geste n'est pas le même —
   * relancer d'un côté, documenter l'impossibilité de l'autre.
   */
  positionnement_hors_delai: {
    niveau: "important",
    titre: "Positionnement d'entrée répondu après le début de la session",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "IRRÉVERSIBLE — la date de réponse ne changera pas, et une évaluation « avant formation » datée après la formation ne redeviendra jamais recevable. La condition ne peut pas disparaître : l'écart s'acquitte à la main, une fois le positionnement recueilli autrement ou son impossibilité notée au dossier.",
    guichet: "qualite",
  },
  /**
   * Trois codes pour trois motifs de retenue, et non un seul — le geste diffère.
   *
   * `rebond_dur` appelle une CORRECTION d'adresse puis un renvoi : tant qu'elle
   * n'est pas faite, la personne ne recevra ni convocation, ni attestation, ni
   * facture. `desabonne` et `oppose` n'appellent RIEN : le retrait est honoré,
   * l'alerte est une trace. Les fondre en un code unique obligerait à lire le
   * message pour savoir s'il y a quelque chose à faire.
   */
  email_retenu_rebond_dur: {
    niveau: "important",
    titre: "Envoi retenu : l'adresse a déjà rebondi définitivement",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "STRUCTUREL — levée par `retenirSiNecessaire` (`server/email/suppression.ts`) à l'instant de l'envoi, jamais par `evaluerAlertes`. Corriger l'adresse ne renvoie pas le message retenu : l'alerte doit rester ouverte jusqu'à ce que quelqu'un ait réémis l'envoi depuis son écran d'origine.",
    guichet: "administratif",
  },
  devis_relance_retenue_lien: {
    niveau: "important",
    titre: "Relance de devis retenue : le nouveau lien de signature n'a pas été remis",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "STRUCTUREL — levée par le worker d'e-mails au départ (`server/qualiopi/devis/alerte-relance-retenue.ts`), jamais par `evaluerAlertes`. Elle reste ouverte jusqu'à ce que quelqu'un ait vérifié le devis et renvoyé un lien si besoin.",
    guichet: "administratif",
  },
  email_retenu_desabonne: {
    niveau: "important",
    titre: "Envoi marketing retenu : la personne s'est désabonnée",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "STRUCTUREL — levée à l'instant de l'envoi, jamais par `evaluerAlertes`. Aucune action n'est attendue (le retrait est honoré) : l'alerte est une TRACE, et une trace que la mécanique effacerait au tour suivant ne prouverait rien.",
    guichet: "administratif",
  },
  email_retenu_oppose: {
    niveau: "important",
    titre: "Envoi marketing retenu : la personne s'est opposée à la prospection",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "STRUCTUREL — levée à l'instant de l'envoi, jamais par `evaluerAlertes`. Comme `email_retenu_desabonne`, c'est une trace d'opposition honorée : elle doit survivre au balayage qui ne la voit pas.",
    guichet: "administratif",
  },

  // Décision de Williams du 11/11/2026 — une demande d'effacement MET À L'ÉCART au lieu de
  // supprimer (`server/rgpd/ecarter-au-lieu-d-effacer.ts`). Deux codes : `email_retenu_ecarte_effacement`
  // reste `info` (cloche seulement) ; `rgpd_effacement_a_traiter` est `critique` (voir plus bas).
  email_retenu_ecarte_effacement: {
    niveau: "info",
    titre: "Envoi retenu : la personne a demandé l'effacement de ses données",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "STRUCTUREL — levée à l'instant de l'envoi, jamais par `evaluerAlertes`. La mise à l'écart pour effacement est définitive : l'alerte est la trace d'un envoi qui n'est pas parti, et doit survivre au balayage qui ne la voit pas.",
    guichet: "direction",
  },
  // 🔴 `critique` (et non plus `info`) : le délai légal de réponse est d'UN MOIS (RGPD art. 12.3).
  // Une alerte « cloche seulement » pouvait être ratée. `critique` part seul et tout de suite par
  // l'e-mail d'alerte existant (`routage.ts` › `estImmediat`), sans nouveau canal.
  rgpd_effacement_a_traiter: {
    niveau: "critique",
    titre: "Demande d'effacement RGPD à traiter à la main",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "STRUCTUREL — levée par la demande d'effacement (`/api/gdpr-erase` ou la console Lettre), jamais par `evaluerAlertes`. Rien n'est supprimé automatiquement : seule la personne qui a traité la demande à la main peut la refermer.",
    guichet: "direction",
  },

  // ── Circuit visio (chantier « enregistrement des visios », PR 4) ──────────
  //
  // Correction anti-doublon A3 : les pannes du circuit s'écrivent ICI, pas dans
  // une table d'alertes parallèle (`AlerteVisio`, posée par la PR 2, reste vide).
  // Code préfixé `visio.` ; producteur unique `src/server/visio/alertes.ts`.
  "visio.balayage_en_panne": {
    niveau: "important",
    titre: "Balayage du dossier client en panne",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "STRUCTUREL — levée par le balayage du dossier client (worker `visio-balayage`, toutes les 5 minutes), jamais par `evaluerAlertes`. Le balayage la résout lui-même quand toutes ses étapes sont revenues au vert ; `synchroniserAlertes` la fermerait au premier tour, pendant la panne.",
    guichet: "direction",
  },

  "visio.doublon_possible": {
    niveau: "important",
    titre: "Fiche prospect créée toute seule : doublon possible à fusionner",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "STRUCTUREL — émise une fois par fiche créée en doute d'identité par le balayage du dossier client ; elle attend la fusion au SIRET (une autre PR), `synchroniserAlertes` la fermerait au premier tour.",
    guichet: "direction",
  },
  "visio.fiche_de_message_efface": {
    niveau: "important",
    titre: "Message effacé (art. 17) : sa fiche prospect est restée, à examiner",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "STRUCTUREL — émise une fois par l'effacement d'un message relié à une fiche ; rien n'est supprimé tout seul, la fiche attend la décision de Will, `synchroniserAlertes` la fermerait au premier tour.",
    guichet: "direction",
  },
  "visio.fiche_demande_refus_porte": {
    niveau: "important",
    titre: "Messages du site sans fiche prospect : la porte a refusé trois fois",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "STRUCTUREL — levée par le balayage (étape « fiches-demande ») quand un message est écarté après trois refus de la porte unique ; le refus est permanent, `synchroniserAlertes` la fermerait au premier tour.",
    guichet: "direction",
  },
  "visio.fiche_demande_bilan_essai": {
    niveau: "info",
    titre: "Essai à blanc des fiches des demandes",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "STRUCTUREL — levée par le balayage (étape « fiches-demande ») en mode essai, une fois par jour (cible = le jour de Paris) ; c'est un bilan chiffré à lire, `synchroniserAlertes` le fermerait au premier tour.",
    guichet: "direction",
  },
  "visio.rendez_vous_a_classer": {
    niveau: "important",
    titre: "Rendez-vous Calendly à classer à la main (fiche automatique en doute)",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "STRUCTUREL — ouverte et résolue par le balayage du dossier client (étape « fiches-auto »), qui sait seul combien de rendez-vous attendent ; `synchroniserAlertes` la fermerait au premier tour.",
    guichet: "direction",
  },

  // ── Pilotage — cadence trimestrielle (LOT 4) ──────────────────────────────
  // Non bloquante (décision B4) : gatée par la clé de config
  // `revue_trimestrielle_activee` (défaut true).
  revue_trimestrielle_a_faire: {
    niveau: "info",
    titre: "Revue trimestrielle à réaliser",
    resolutionAuto: true,
    guichet: "qualite",
  },

  // ── Chaîne d'envoi d'e-mails (audit du 2026-08-16) ────────────────────────
  //
  // Ces deux codes sont émis par `verifierSanteEmails()` (server/email/health.ts),
  // appelé par le cron horaire `formation-crons.email-sante`. Ils comblent le
  // trou le plus coûteux du système : jusqu'ici, RIEN ne lisait `email_logs` à
  // la recherche d'échecs, et Sentry n'a jamais reçu une seule erreur de worker.
  // Un mot de passe SMTP expiré coupait donc tous les envois en silence.
  //
  // ⚠️ `resolutionAuto: false` pour les deux, et c'est STRUCTUREL — même piège
  // que `besoin_adaptation_declare` ci-dessus. Ces alertes ne naissent pas du
  // balayage de `evaluerAlertes()` mais d'un cron distinct ; les passer à `true`
  // les ferait résoudre par le premier `synchroniserAlertes` venu, avant même
  // que quiconque les ait lues. Elles se résolvent à la main, une fois la
  // chaîne réparée et un envoi de contrôle passé.
  //
  // `critique` assumé pour les deux : la chaîne porte convocations, attestations
  // et questionnaires — les indicateurs 4, 9, 11, 30 et 32 en dépendent. Il n'y
  // a pas de version « on verra demain » d'une convocation non partie.
  emails_en_echec: {
    niveau: "critique",
    titre: "Envois d'e-mails en échec",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "STRUCTUREL — levée par la sonde de santé e-mail (`server/email/health.ts`), jamais par `evaluerAlertes`. La passer à `true` la ferait résoudre au premier `synchroniserAlertes`, alors que le relais est peut-être toujours injoignable.",
    guichet: "direction",
  },
  /**
   * Les envois échouent EN SÉRIE — aucun succès depuis N tentatives.
   *
   * 🔴 2026-09-17, après 43 heures de silence (15/09 13 h 17 → 17/09 08 h 40).
   * 19 envois refusés d'affilée sur `535 Authentication Failed` : 18 accusés de
   * réception de candidature vers 18 personnes, une alerte Qualiopi interne, un
   * lien de connexion formateur. Personne n'a été prévenu.
   *
   * Ce code complète `emails_en_echec` au lieu de le remplacer, et les deux
   * critères ne se recouvrent pas :
   *   · `emails_en_echec` compte un TAUX (3 échecs / 6 h). Il attrape les
   *     rafales, et il lui faut du volume : sous 0,5 échec par heure — un
   *     week-end, une file calme — il ne se lève jamais, quelle que soit la
   *     durée de la panne.
   *   · celui-ci compte une SÉRIE : trois échecs consécutifs SANS un seul succès
   *     entre eux. Indépendant du volume et de l'espacement. Un succès remet le
   *     compteur à zéro, donc une adresse morte au milieu d'un trafic normal ne
   *     le déclenche pas.
   *
   * ⚠️ `resolutionAuto: false`, comme tous les codes de la sonde, et pour le
   * même motif structurel. Mais contrairement aux autres, celui-ci SE REFERME
   * quand même : c'est la sonde elle-même qui le résout (`resoudreAlertesParCode`)
   * sur preuve positive — un envoi a réussi depuis. Le balayage quotidien n'y
   * est pour rien, et c'est justement pour ça qu'il ne peut pas la refermer à
   * tort.
   */
  emails_echecs_consecutifs: {
    niveau: "critique",
    titre: "Les envois d'e-mails échouent en série",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "STRUCTUREL — levée par la sonde de santé e-mail, hors du balayage d'`evaluerAlertes` : la passer à `true` la ferait refermer au premier `synchroniserAlertes`, sur une chaîne peut-être toujours morte. Elle se referme néanmoins toute seule, mais par la SONDE et sur preuve positive (un envoi a réussi depuis), pas par le balayage.",
    guichet: "direction",
  },
  reponses_envoi_bloque: {
    niveau: "critique",
    titre: "Réponses écrites à la main bloquées en file",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "STRUCTUREL — levée par la sonde de santé e-mail (`server/email/health.ts`), hors du balayage quotidien : la passer à `true` la ferait refermer au premier `synchroniserAlertes`, alors que la file est peut-être toujours en difficulté. Elle se referme par la SONDE quand plus aucune réponse n'est en retard.",
    guichet: "direction",
  },
  reponses_envoi_interrompu: {
    niveau: "critique",
    titre: "Réponses écrites à la main interrompues",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "STRUCTUREL — levée par la sonde de santé e-mail (`server/email/health.ts`), hors du balayage quotidien : la passer à `true` la ferait refermer sans que personne ait vérifié dans ZeptoMail. Fermeture à la main.",
    guichet: "direction",
  },
  emails_manuels_interrompus: {
    niveau: "critique",
    titre: "E-mails écrits à la main interrompus",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "STRUCTUREL — levée par la sonde de santé e-mail (`server/email/health.ts`), hors du balayage quotidien : la passer à `true` la ferait refermer sans que personne ait renvoyé ou vérifié l'e-mail. Fermeture à la main.",
    guichet: "direction",
  },
  redis_config_risque: {
    niveau: "critique",
    titre: "Configuration Redis à risque pour les réponses",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "STRUCTUREL — levée par la sonde de santé e-mail (`server/email/health.ts`), hors du balayage quotidien : la passer à `true` la ferait refermer sans preuve que Redis est corrigé. La SONDE la referme quand Redis redevient conforme ; sinon, fermeture à la main.",
    guichet: "direction",
  },
  emails_bloques_en_file: {
    niveau: "critique",
    titre: "E-mails enfilés mais jamais envoyés",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "STRUCTUREL — même origine que `emails_en_echec` : la sonde de santé e-mail, hors du balayage quotidien.",
    guichet: "direction",
  },
  // ── Trois codes que la sonde levait SANS être déclarés ici (2026-08-31).
  //
  // La sonde `server/email/health.ts` lève cinq codes ; ce catalogue n'en
  // connaissait que deux. Les trois autres arrivaient donc en console sans
  // niveau, sans guichet et sans titre de référence — c'est-à-dire sans
  // personne à qui les adresser. Le contrôle
  // `la-sonde-et-le-catalogue-ne-divergent-pas.spec.ts` DÉRIVE désormais la
  // liste de la sonde elle-même : un sixième code ne pourra plus arriver muet.
  emails_sante_non_mesurable: {
    // 🔑 `critique`, et ce n'est pas un excès de zèle. Cette alerte ne dit pas
    // qu'un envoi a échoué : elle dit que PLUS RIEN n'est mesurable. Tant
    // qu'elle est ouverte, l'absence des quatre autres alertes ne prouve rien.
    // C'est l'alerte qui invalide les autres — la sous-classer reviendrait à
    // ranger derrière les constats celle qui les rend caducs.
    niveau: "critique",
    titre: "La surveillance des e-mails n'a rien pu mesurer",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "STRUCTUREL — levée par la sonde de santé e-mail, hors du balayage d'`evaluerAlertes`. Et surtout : elle doit être fermée à la main APRÈS un envoi de contrôle, sinon on résoudrait l'aveu d'aveuglement sans avoir rien vérifié.",
    guichet: "direction",
  },
  emails_approuves_abandonnes: {
    // Lot 3 (audit e-mails 2026-09-02). La transition « à valider → approuvé »
    // est commitée AVANT la mise en file : si le conteneur meurt entre les deux
    // (redéploiement), la ligne reste « approuvé », invisible des deux listes de
    // la corbeille, ni ré-approuvable ni refusable. Le contrôle horaire les
    // remet en attente et lève ce code.
    niveau: "critique",
    titre: "Des e-mails approuvés ne sont jamais partis",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "STRUCTUREL — levée par la sonde de santé e-mail, hors du balayage d'`evaluerAlertes`. Le balayage a remis ces e-mails dans la corbeille ; ce qui ferme l'alerte, c'est de les RELIRE et de les approuver de nouveau, pas leur retour en liste.",
    guichet: "direction",
  },
  emails_envoi_incertain: {
    // OUT-1. Un envoi approuvé dont la mise en file n'a pas répondu (Redis coupé) a une issue
    // INCONNUE : l'e-mail est peut-être parti. Le balayage ne le remet pas « à valider » (une
    // 2e approbation enverrait un doublon) et lève ce code.
    niveau: "critique",
    titre: "Des e-mails approuvés ont une issue d'envoi inconnue",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "STRUCTUREL — levée par la sonde de santé e-mail, hors du balayage d'`evaluerAlertes`. Ce qui la ferme, c'est la vérification humaine dans « E-mails envoyés » (parti ou non), pas le temps qui passe.",
    guichet: "direction",
  },
  emails_abandonnes_issue_inconnue: {
    // W1-S6. Envoi abandonné à la durée maximale : la ligne du journal reste « en attente » (la
    // clore en « échec » ferait renvoyer l'e-mail par les tâches planifiées).
    niveau: "critique",
    titre: "Des e-mails ont une issue inconnue, à vérifier",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "STRUCTUREL — levée par la sonde de santé e-mail, hors du balayage d'`evaluerAlertes`. Ce qui la ferme, c'est la vérification humaine chez le relais (parti ou non) ; la sonde cesse de la relancer après 7 jours.",
    guichet: "direction",
  },
  emails_rebonds: {
    niveau: "critique",
    titre: "E-mails rejetés par le destinataire",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "STRUCTUREL — même origine que `emails_en_echec` : la sonde de santé e-mail. Un rebond ne « disparaît » pas de lui-même : il se traite par adresse (`email_rebond_dur`). La sonde ferme ce résumé quand ses 24 h sont vides, après avoir donné son alerte à tout rebond dur qui n'en avait pas.",
    guichet: "direction",
  },
  emails_rebonds_non_detectes: {
    // Même raisonnement que `emails_sante_non_mesurable` : ce code dit que
    // l'INSTRUMENT est débranché, pas qu'un rebond a eu lieu. Tant qu'il est
    // ouvert, un compteur de rebonds à zéro ne veut rien dire.
    niveau: "critique",
    titre: "Aucun rebond d'e-mail ne peut être détecté",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "STRUCTUREL — la sonde la lève tant que `ZEPTOMAIL_WEBHOOK_KEY` est absente. Elle se ferme quand la clé est posée ET qu'un rebond de contrôle a été reçu — pas avant, sous peine de refermer sur un instrument toujours muet.",
    guichet: "direction",
  },
  // ── Enregistreur des visios (chantier visio, PR 5 ; anti-doublon A3) ──────
  // Pannes TECHNIQUES seulement, sans nom ni parole. La table `alertes_visio`
  // est abandonnée au profit de ces codes (ADR 0053, amendement du 29/09).
  "visio.temoin_cle": {
    niveau: "important",
    titre: "Visio : comptes rendus bloqués (clé de sécurité absente) — prévenez Claude",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "STRUCTUREL — levée par le balayage de l'enregistreur des visios (`src/server/visio/balayage-enregistreur.ts`), hors d'`evaluerAlertes`. C'est ce balayage qui la ferme quand la cause disparaît ; `synchroniserAlertes` la résoudrait au premier tour, avant lecture.",
    guichet: "direction",
  },
  "visio.extension_silencieuse": {
    niveau: "important",
    titre: "Visio : l'extension ne donne aucun signe pendant un rendez-vous",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "STRUCTUREL — levée par le balayage de l'enregistreur des visios (`src/server/visio/balayage-enregistreur.ts`), hors d'`evaluerAlertes`. C'est ce balayage qui la ferme quand la cause disparaît ; `synchroniserAlertes` la résoudrait au premier tour, avant lecture.",
    guichet: "direction",
  },
  "visio.fenetre_tardive": {
    niveau: "critique",
    titre: "Visio : une personne était entrée sans accord",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "STRUCTUREL — levée par la route de fin de session de l'enregistreur (`src/server/visio/sessions.ts`), hors d'`evaluerAlertes`. Elle décrit un fait constaté ; Will la ferme à la main après avoir revu le compte rendu.",
    guichet: "direction",
  },
  "visio.extension_trop_ancienne": {
    niveau: "important",
    titre: "Visio : l'extension du poste est trop ancienne pour enregistrer",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "STRUCTUREL — levée par le balayage de l'enregistreur des visios (`src/server/visio/balayage-enregistreur.ts`), hors d'`evaluerAlertes`. C'est ce balayage qui la ferme quand l'appareil bat avec une version à jour.",
    guichet: "direction",
  },
  // ── Circuit du compte rendu (chantier visio, PR 6 ; anti-doublon A3) ────
  // Même plomberie que l'enregistreur : AlerteSysteme + creerOuDedup, sans
  // parole ni nom. Codes posés par `src/server/visio/alertes-circuit.ts`.
  "visio.circuit_suspendu": {
    niveau: "critique",
    titre: "Visio : le circuit du compte rendu est en pause (crédit, plafond ou configuration)",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "STRUCTUREL — levée par le circuit du compte rendu (`src/server/visio/etapes.ts`, `balayage-circuit.ts`), hors d'`evaluerAlertes`. Elle décrit un fait constaté par le worker ; `synchroniserAlertes` la résoudrait au premier tour, avant lecture. Will la ferme à la main.",
    guichet: "direction",
  },
  "visio.etape_sans_gestionnaire": {
    niveau: "critique",
    titre: "Visio : comptes rendus bloqués après une mise à jour — prévenez Claude",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "STRUCTUREL — levée par le circuit du compte rendu (`src/server/visio/etapes.ts`), hors d'`evaluerAlertes`, quand le worker n'a pas de gestionnaire pour une étape programmée. Code distinct de `visio.circuit_suspendu` : l'anti-doublon (code, cible nulle) avalait l'une sous l'autre. Will la ferme à la main, après « Reprendre ».",
    guichet: "direction",
  },
  "visio.etape_en_echec": {
    niveau: "important",
    titre: "Visio : un compte rendu n'a pas pu être produit (note manuelle proposée)",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "STRUCTUREL — levée par le circuit du compte rendu (`src/server/visio/etapes.ts`, `balayage-circuit.ts`), hors d'`evaluerAlertes`. Elle décrit un fait constaté par le worker ; `synchroniserAlertes` la résoudrait au premier tour, avant lecture. Will la ferme à la main.",
    guichet: "direction",
  },
  "visio.schema_en_retard": {
    niveau: "critique",
    titre: "Visio : comptes rendus bloqués depuis plus de 2 heures (base) — prévenez Claude",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "STRUCTUREL — levée par le circuit du compte rendu (`src/server/visio/etapes.ts`, `balayage-circuit.ts`), hors d'`evaluerAlertes`. Elle décrit un fait constaté par le worker ; `synchroniserAlertes` la résoudrait au premier tour, avant lecture. Will la ferme à la main.",
    guichet: "direction",
  },
  "visio.demande_d_arret": {
    niveau: "important",
    titre: "Visio : une demande d'arrêt de l'enregistrement a été entendue",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "STRUCTUREL — levée par le circuit du compte rendu (`src/server/visio/etapes.ts`, `balayage-circuit.ts`), hors d'`evaluerAlertes`. Elle décrit un fait constaté par le worker ; `synchroniserAlertes` la résoudrait au premier tour, avant lecture. Will la ferme à la main.",
    guichet: "direction",
  },
  "visio.compte_rendu_a_valider": {
    niveau: "info",
    titre: "Visio : un compte rendu de rendez-vous attend votre validation",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "STRUCTUREL — levée par le circuit du compte rendu (`src/server/visio/etapes.ts`, `balayage-circuit.ts`), hors d'`evaluerAlertes`. Elle décrit un fait constaté par le worker ; `synchroniserAlertes` la résoudrait au premier tour, avant lecture. Will la ferme à la main.",
    guichet: "direction",
  },
  "visio.audio_non_purge": {
    niveau: "critique",
    titre: "Visio : le son d'un rendez-vous n'a pas été supprimé à son échéance",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "STRUCTUREL — levée par le circuit du compte rendu (`src/server/visio/etapes.ts`, `balayage-circuit.ts`), hors d'`evaluerAlertes`. Elle décrit un fait constaté par le worker ; `synchroniserAlertes` la résoudrait au premier tour, avant lecture. Will la ferme à la main.",
    guichet: "direction",
  },
  "visio.reponse_attendue": {
    niveau: "important",
    titre: "Visio : un compte rendu attend votre réponse pour continuer",
    resolutionAuto: false,
    motifSansResolutionAuto:
      "STRUCTUREL — levée par le circuit du compte rendu (`src/server/visio/etapes.ts`), hors d'`evaluerAlertes`. Elle décrit un fait constaté par le worker ; `synchroniserAlertes` la résoudrait au premier tour, avant lecture. Will la ferme à la main.",
    guichet: "direction",
  },

  // ── Registre des sous-traitants indépendants tenu par l'outil (ind. 27) ──
  //
  // Audit du 16/10 : registre vide, aucune méthode de contrôle. Ces trois codes
  // portent la méthode (`registre-sous-traitants/controles.config.ts`) ; ils sont
  // ÉTEINTS tant que `formateurs.alertes_registre_sous_traitants` est coupé.
  // 🔴 Une pièce EXIGÉE expirée est critique, comme la RC pro expirée d'un
  // organisme : elle existait, elle est tombée. L'URSSAF garde ses propres codes.
  sous_traitant_registre_piece_expiree: {
    niveau: "critique",
    titre: "Registre des sous-traitants : pièce expirée",
    resolutionAuto: true,
    guichet: "qualite",
  },
  sous_traitant_registre_piece_a_echeance: {
    niveau: "important",
    titre: "Registre des sous-traitants : pièce à renouveler sous 30 jours",
    resolutionAuto: true,
    guichet: "qualite",
  },
  sous_traitant_registre_controle_en_retard: {
    niveau: "important",
    titre: "Registre des sous-traitants : contrôle en retard",
    resolutionAuto: true,
    guichet: "qualite",
  },
  // Écart MINEUR d'un contrôle à preuves non corrigé à l'échéance de son plan
  // (J+15 par défaut, réglage `sous_traitance_delai_correction_jours`).
  sous_traitant_registre_correction_echue: {
    niveau: "important",
    titre: "Registre des sous-traitants : plan de correction échu",
    resolutionAuto: true,
    guichet: "qualite",
  },
  // ── Qualiopi ind. 21 (NC majeure) — suivi de la qualité des intervenants externes ──
  // Balayés par `regle-suivi-qualite-formateurs.ts`, derrière `formateurs.suivi_qualite`
  // (éteint). Chacun se referme dès que la grille ou la décision attendue est saisie.
  fi_observation_manquante: {
    niveau: "important",
    titre: "Formateur : observation de la 1re mission non saisie",
    resolutionAuto: true,
    guichet: "qualite",
  },
  fi_observation_insuffisante: {
    niveau: "important",
    titre: "Formateur : observation sous le seuil, habilitation non confirmée",
    resolutionAuto: true,
    guichet: "qualite",
  },
  fi_evaluation_mission_a_saisir: {
    niveau: "info",
    titre: "Grille d'évaluation après mission à saisir",
    resolutionAuto: true,
    guichet: "qualite",
  },
  fi_evaluation_mission_manquante: {
    niveau: "important",
    titre: "Grille d'évaluation après mission manquante",
    resolutionAuto: true,
    guichet: "qualite",
  },
  fi_entretien_a_prevoir: {
    niveau: "important",
    titre: "Formateur : entretien à prévoir (satisfaction des stagiaires)",
    resolutionAuto: true,
    guichet: "qualite",
  },
  fi_missions_suspendues: {
    niveau: "critique",
    titre: "Formateur : nouvelles missions suspendues (satisfaction des stagiaires)",
    resolutionAuto: true,
    guichet: "qualite",
  },
  fi_reevaluation_a_prevoir: {
    niveau: "info",
    titre: "Formateur : réévaluation annuelle à prévoir",
    resolutionAuto: true,
    guichet: "qualite",
  },
  fi_reevaluation_echue: {
    niveau: "important",
    titre: "Formateur : réévaluation annuelle échue",
    resolutionAuto: true,
    guichet: "qualite",
  },
  fi_cv_declare_perime: {
    niveau: "important",
    titre: "Formateur : CV déclaré trop ancien",
    resolutionAuto: true,
    guichet: "qualite",
  },

  // ── QNC L12 (O13) — un voyant ne passe au vert qu'avec une TRACE RÉELLE ────
  //
  // Un code par indicateur, levé par `regle-voyants-sans-trace.ts` quand le voyant
  // est ROUGE (trace absente ou incomplète, échéance passée). Un voyant « non
  // évalué » (lot éteint ou absent) n'alerte jamais. `resolutionAuto` : la règle
  // se relit à chaque passe et se referme dès que la trace existe.
  voyant_ind_04_sans_trace: {
    niveau: "important",
    titre: "Indicateur 4 : aucune trace réelle (Analyse du besoin (recueil temps 1))",
    resolutionAuto: true,
    guichet: "qualite",
  },
  voyant_ind_06_sans_trace: {
    niveau: "important",
    titre: "Indicateur 6 : aucune trace réelle (Recueil temps 2)",
    resolutionAuto: true,
    guichet: "qualite",
  },
  voyant_ind_09_sans_trace: {
    niveau: "important",
    titre: "Indicateur 9 : aucune trace réelle (Convocation et pièces envoyées)",
    resolutionAuto: true,
    guichet: "administratif",
  },
  voyant_ind_10_sans_trace: {
    niveau: "important",
    titre: "Indicateur 10 : aucune trace réelle (Adaptation de la prestation)",
    resolutionAuto: true,
    guichet: "qualite",
  },
  voyant_ind_11_sans_trace: {
    niveau: "important",
    titre: "Indicateur 11 : aucune trace réelle (Évaluation des acquis)",
    resolutionAuto: true,
    guichet: "qualite",
  },
  voyant_ind_12_sans_trace: {
    niveau: "important",
    titre: "Indicateur 12 : aucune trace réelle (Émargement par demi-journée)",
    resolutionAuto: true,
    guichet: "administratif",
  },
  voyant_ind_17_sans_trace: {
    niveau: "important",
    titre: "Indicateur 17 : aucune trace réelle (Moyens vérifiés)",
    resolutionAuto: true,
    guichet: "administratif",
  },
  voyant_ind_19_sans_trace: {
    niveau: "important",
    titre: "Indicateur 19 : aucune trace réelle (Ressources pédagogiques remises)",
    resolutionAuto: true,
    guichet: "qualite",
  },
  voyant_ind_21_sans_trace: {
    niveau: "important",
    titre: "Indicateur 21 : aucune trace réelle (Compétences de l'intervenant)",
    resolutionAuto: true,
    guichet: "qualite",
  },
  voyant_ind_23_sans_trace: {
    niveau: "important",
    titre: "Indicateur 23 : aucune trace réelle (Veille exploitée et revue validée)",
    resolutionAuto: true,
    guichet: "qualite",
  },
  voyant_ind_26_sans_trace: {
    niveau: "important",
    titre: "Indicateur 26 : aucune trace réelle (Handicap : référent joignable et réseau)",
    resolutionAuto: true,
    guichet: "qualite",
  },
  voyant_ind_27_sans_trace: {
    niveau: "important",
    titre: "Indicateur 27 : aucune trace réelle (Sous-traitance : contrôle tracé)",
    resolutionAuto: true,
    guichet: "qualite",
  },
  voyant_ind_30_sans_trace: {
    niveau: "important",
    titre: "Indicateur 30 : aucune trace réelle (Appréciations recueillies)",
    resolutionAuto: true,
    guichet: "qualite",
  },
  voyant_ind_31_sans_trace: {
    niveau: "important",
    titre: "Indicateur 31 : aucune trace réelle (Réclamations traitées par étapes)",
    resolutionAuto: true,
    guichet: "qualite",
  },
} as const;

/**
 * Convertit un niveau de spec (CRITIQUE/IMPORTANT/INFO) vers l'enum Prisma.
 * Insensible à la casse.
 */
export function niveauFromSpec(s: string): AlerteNiveau {
  switch (s.toUpperCase()) {
    case "CRITIQUE":
      return "critique";
    case "IMPORTANT":
      return "important";
    default:
      return "info";
  }
}
