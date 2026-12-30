/**
 * Le catalogue des e-mails — ce que la console affiche à côté de chaque aperçu.
 *
 * ## Pourquoi il existe
 *
 * 44 gabarits vivent dans `src/lib/email/templates/`, et rien ne disait quand
 * chacun partait ni qui le recevait. Pour le savoir il fallait chercher son
 * appelant dans le code — donc personne ne le savait, et cinq gabarits ont pu
 * cesser d'être envoyés sans que ça se voie.
 *
 * ## 🔑 L'EXHAUSTIVITÉ EST GARANTIE PAR LE TYPE, PAS PAR MA VIGILANCE
 *
 * `Record<EmailJobName, FicheEmail>` : ajouter un gabarit à l'union sans
 * l'inscrire ici **ne compile pas**. C'est plus fort qu'un test — l'erreur
 * arrive à l'écriture, pas à l'exécution.
 *
 * ## ⚠️ CE QUI EST DÉCLARÉ ICI PEUT MENTIR — d'où la garde
 *
 * `quand` et `source` sont écrits à la main : ils décrivent le code, mais rien
 * dans le type ne les y attache. `catalogue.spec.ts` confronte donc chaque
 * `source` déclarée aux appelants RÉELS, retrouvés en scannant `src/`. Un
 * appelant qui déménage, un gabarit qu'on cesse d'envoyer : la garde rougit.
 *
 * 🔴 Le scan doit voir les appels **sur plusieurs lignes** :
 *
 * ```ts
 * const envoi = await enqueueEmail(
 *   "qualiopi-convocation",
 * ```
 *
 * Un motif d'une seule ligne en manque 25 sur 44 — et conclut « jamais
 * envoyés » pour des gabarits que le worker envoie sous vos yeux. C'est
 * l'erreur commise le 2026-08-28 avant d'écrire ce fichier.
 */

import type { EmailJobName } from "@/server/queue/types";
import {
  TEXTES_FORMATEUR,
  type GabaritFormateurIndependant,
} from "@/lib/email/templates/formateur-independant-textes";
import { gabaritEnSommeil } from "@/server/qualiopi/financements/sommeil";
import { NOMS_GABARITS_DORMANTS } from "@/lib/email/gabarits-dormants";

export type CategorieEmail =
  "rendez-vous" | "formation" | "commerce" | "recrutement" | "rgpd" | "divers";

export const LIBELLE_CATEGORIE: Readonly<Record<CategorieEmail, string>> = {
  "rendez-vous": "Rendez-vous & Calendly",
  formation: "Formation",
  commerce: "Commerce & facturation",
  recrutement: "Recrutement",
  rgpd: "RGPD",
  divers: "Divers",
};

export interface FicheEmail {
  readonly categorie: CategorieEmail;
  /** Ce qui déclenche l'envoi, en français, du point de vue métier. */
  readonly quand: string;
  /** À qui il arrive. « interne » = à nous, pas au client. */
  readonly destinataire: string;
  /**
   * Le fichier qui l'envoie, sans le préfixe `src/`.
   *
   * `null` = **dormant** : aucun appelant. Ce n'est pas une omission, c'est un
   * constat mesuré, et la garde le vérifie dans les DEUX sens — un dormant qui
   * se met à être envoyé rougit aussi.
   *
   * ── MESURE EN PRODUCTION, 2026-09-21 (lecture seule) ────────────────────
   * Les cinq dormants vérifiés un par un sur la vraie base :
   *
   *   gabarit                          | envois 90 j | en file | règles auto
   *   cancellation-confirmed-by-user   |      0      |    0    |      0
   *   payment-link                     |      0      |    0    |      0
   *   payment-receipt                  |      0      |    0    |      0
   *   payment-failed                   |      0      |    0    |      0
   *   force-majeure-notice             |      0      |    0    |      0
   *
   * Un sixième depuis le lot L2 : `newsletter-confirm-optin` (amendement de
   * Will du 24/09 — plus aucun double opt-in pour une inscription neuve).
   *
   * 🔑 TÉMOIN POSITIF : **293** lignes dans `email_logs` sur les mêmes 90 jours.
   * Sans lui, ces cinq zéros ne prouveraient rien — une requête qui ne regarde
   * pas la bonne table rend zéro partout, et se lit comme un résultat.
   *
   * ── POURQUOI ON NE LES SUPPRIME PAS ─────────────────────────────────────
   * ⚠️ Le plan du tunnel apporteurs annonçait « retrait sûr » après cette
   * mesure. Elle est faite, et elle ne conclut PAS au retrait :
   *
   *   · les trois `payment-*` dorment parce que **Stripe est gelé**, pas
   *     abandonné — les ADR 0013 et 0019 décrivent toujours ce flux, y compris
   *     son mode dégradé. Les supprimer parie que Stripe ne revient jamais ;
   *   · `force-majeure-notice` est écrit et jamais branché : c'est du travail
   *     fait d'avance, pas du code mort ;
   *   · `cancellation-confirmed-by-user` est le seul vraiment remplacé (Calendly
   *     porte l'annulation), et il ne coûte rien à garder.
   *
   * Un gabarit dormant DOCUMENTÉ et SOUS GARDE ne coûte ni octet au visiteur ni
   * risque d'envoi : il ne fait partie d'aucun bundle, et la garde ci-contre
   * rougit s'il se met à partir. **La supprimer est une décision produit**
   * (Stripe revient-il ?), pas un rangement — elle revient à Will.
   */
  readonly source: string | null;
}

/**
 * Formateurs indépendants (lot L-ENV) : une fiche par gabarit, DÉRIVÉE du texte (le
 * « quand » est celui soumis à Will). Tous partent du même adaptateur.
 */
const FICHES_FORMATEUR_INDEPENDANT = Object.fromEntries(
  (Object.keys(TEXTES_FORMATEUR) as GabaritFormateurIndependant[]).map((g) => {
    const t = TEXTES_FORMATEUR[g];
    const fiche: FicheEmail = {
      categorie: "formation",
      quand: `${t.code} — ${t.quand} (texte à valider : rien ne part avant)`,
      destinataire: t.interne ? "interne" : "le formateur indépendant",
      source: "server/qualiopi/formateurs-independants/envois.ts",
    };
    return [g, fiche];
  }),
) as Record<GabaritFormateurIndependant, FicheEmail>;

export const CATALOGUE: Readonly<Record<EmailJobName, FicheEmail>> = {
  ...FICHES_FORMATEUR_INDEPENDANT,
  // ── Rendez-vous & Calendly ────────────────────────────────────────────────
  "appel-confirme": {
    categorie: "rendez-vous",
    quand: "Dès que la réservation est vue par le worker (≤ 5 min après)",
    destinataire: "la personne qui a réservé",
    source: "server/calendly/rappels-appel.ts",
  },
  "appel-rappel-j1": {
    categorie: "rendez-vous",
    quand: "La veille de l'appel — fenêtre 24 h → 24 h 15 avant",
    destinataire: "la personne qui a réservé",
    source: "server/calendly/rappels-appel.ts",
  },
  // ── L'échange de 15 minutes du candidat apporteur (2026-09-21) ───────────
  // Mêmes trois moments que le client, même canal, même fichier — mais un
  // gabarit à part : les e-mails clients disent « votre appel de découverte »
  // et vouvoient. Les réutiliser ferait dire au candidat qu'il est un prospect.
  //
  // 🔑 Avant cette date, le candidat ne recevait RIEN. Le code justifiait le
  // silence par « Calendly envoie sa propre confirmation » : c'était FAUX —
  // rappels et suivis par e-mail sont à Off sur les deux event-types, relevé
  // dans le compte le 2026-09-21. Il n'y a donc aucun doublon à craindre.
  "apporteur-echange-confirme": {
    categorie: "rendez-vous",
    quand: "Dès que la réservation est vue par le worker (≤ 5 min après)",
    destinataire: "le candidat apporteur qui a réservé",
    source: "server/calendly/rappels-appel.ts",
  },
  "apporteur-echange-rappel-j1": {
    categorie: "rendez-vous",
    quand: "La veille de l'échange — fenêtre 24 h → 24 h 15 avant",
    destinataire: "le candidat apporteur qui a réservé",
    source: "server/calendly/rappels-appel.ts",
  },
  "apporteur-echange-rappel": {
    categorie: "rendez-vous",
    quand: "Une heure avant l'échange",
    destinataire: "le candidat apporteur qui a réservé",
    source: "server/calendly/rappels-appel.ts",
  },
  // ── La rencontre réservée sur un SALON (GOFAB, 2026-09-29) ───────────────
  // Rencontre EN PERSONNE : les messages disent où venir (espace affaires),
  // proposent de déplacer, d'annuler, ou de basculer en visio.
  "rdv-salon-confirme": {
    categorie: "rendez-vous",
    quand: "Dès que la réservation est vue par le worker (≤ 5 min après)",
    destinataire: "la personne qui a réservé un rendez-vous salon",
    source: "server/calendly/rappels-appel.ts",
  },
  "rdv-salon-rappel-j2": {
    categorie: "rendez-vous",
    quand: "Deux jours avant — fenêtre 48 h → 48 h 15 avant",
    destinataire: "la personne qui a réservé un rendez-vous salon",
    source: "server/calendly/rappels-appel.ts",
  },
  "rdv-salon-rappel-j1": {
    categorie: "rendez-vous",
    quand: "La veille — fenêtre 24 h → 24 h 15 avant",
    destinataire: "la personne qui a réservé un rendez-vous salon",
    source: "server/calendly/rappels-appel.ts",
  },
  "rencontre-invitation": {
    categorie: "rendez-vous",
    quand:
      "Rendez-vous de visio créé dans la console sur une fiche client (hors Calendly) — toujours garé dans « E-mails à valider »",
    destinataire: "la première personne invitée de la fiche client",
    source: "features/dossier-client/actions-rencontres.ts",
  },
  "appel-rappel": {
    categorie: "rendez-vous",
    quand: "Une heure avant l'appel — fenêtre H-75 → H-60",
    destinataire: "la personne qui a réservé",
    source: "server/calendly/rappels-appel.ts",
  },
  "audit-confirmed": {
    categorie: "rendez-vous",
    quand: "Formulaire /contact envoyé, demande de type « audit »",
    destinataire: "le demandeur",
    source: "features/unified-contact/traiter.ts",
  },
  "implementation-confirmed": {
    categorie: "rendez-vous",
    quand: "Formulaire /contact envoyé, demande de type « implémentation »",
    destinataire: "le demandeur",
    source: "features/unified-contact/traiter.ts",
  },
  "contact-confirmed": {
    categorie: "rendez-vous",
    quand:
      "Formulaire /contact envoyé, toute demande sauf audit, mise en place et devis (Journée IA, formation, presse, candidature…), et toute demande adressée à un membre de l'équipe",
    destinataire: "le demandeur",
    source: "features/unified-contact/traiter.ts",
  },
  "cancellation-confirmed-by-user": {
    categorie: "rendez-vous",
    quand: "Rien ne l'envoie — l'annulation est gérée par Calendly",
    destinataire: "—",
    source: null,
  },

  // ── Formation ──────────────────────────────────────────────────
  "qualiopi-convocation": {
    categorie: "formation",
    quand: "Convocation à une session, cron quotidien (J-5)",
    destinataire: "le stagiaire",
    source: "server/qualiopi/notifications/notifications-service.ts",
  },
  "qualiopi-rappel-j7": {
    categorie: "formation",
    quand: "7 jours avant le début de la session",
    destinataire: "le stagiaire",
    source: "server/qualiopi/notifications/notifications-service.ts",
  },
  "qualiopi-rappel-j1": {
    categorie: "formation",
    quand: "La veille de la session — porte le lien de connexion en entier",
    destinataire: "le stagiaire",
    source: "server/qualiopi/notifications/notifications-service.ts",
  },
  "session-changement-stagiaire": {
    categorie: "formation",
    quand: "Session annulée, reportée ou modifiée : information du stagiaire, sur clic",
    destinataire: "le stagiaire",
    source: "server/actions/qualiopi/session-prevenir-inscrits.ts",
  },
  "session-changement-entreprise": {
    categorie: "formation",
    quand: "Session annulée, reportée ou modifiée : information de l'entreprise, sur clic",
    destinataire: "l'entreprise",
    source: "server/actions/qualiopi/session-prevenir-inscrits.ts",
  },
  "formateur-mission-proposee": {
    categorie: "formation",
    quand:
      "À l'affectation d'un formateur sur une session à venir (et en relance 3 jours plus tard sans réponse)",
    destinataire: "le formateur",
    source: "server/qualiopi/trainers/mission-formateur.ts",
  },
  "formateur-contrat-travail": {
    categorie: "formation",
    quand:
      "À la demande, depuis la fiche du formateur salarié — une fois son contrat établi et RELU. Jamais automatique : c'est la relecture qui décide de l'envoi.",
    destinataire: "le formateur salarié",
    source: "server/actions/qualiopi/trainer-contrat.ts",
  },
  "formateur-convocation-j7": {
    categorie: "formation",
    quand:
      "7 jours avant le début de la session — adresse, salle, contact sur place, consignes, horaires, effectif",
    destinataire: "le formateur",
    source: "server/qualiopi/trainers/convocation-formateur.ts",
  },
  "formateur-rappel-j1": {
    categorie: "formation",
    quand: "La veille du début de la session",
    destinataire: "le formateur",
    source: "server/qualiopi/trainers/convocation-formateur.ts",
  },
  "formateur-contresignature": {
    categorie: "formation",
    quand:
      "À la fin d'une journée que des stagiaires ont signée et qu'aucun formateur n'a contresignée — une demande par journée signée, deux rappels au plus à un jour d'écart, jamais entre 21 h et 8 h (heure de Paris)",
    destinataire: "le formateur désigné de la journée",
    source: "server/qualiopi/emargement/demande-contresignature.ts",
  },
  "qualiopi-positionnement": {
    categorie: "formation",
    quand: "Questionnaire de positionnement, avant l'entrée en formation",
    destinataire: "le stagiaire",
    source: "server/qualiopi/notifications/notifications-service.ts",
  },
  "qualiopi-emargement-lien": {
    categorie: "formation",
    quand:
      "Le jour de la séance (premier passage de la nuit, ou dans l'heure pour une session créée le jour même), à chaque stagiaire qui n'a pas déjà reçu son lien avec un rappel — un seul lien, valable pour toutes les journées ; ou à la demande depuis la console",
    destinataire: "le stagiaire",
    source: "server/qualiopi/emargement/envoi-liens.ts",
  },
  "qualiopi-presence-confirmation": {
    categorie: "formation",
    quand:
      "De J-3 à J-1 (9 h – 19 h, Paris), une demande de confirmation de présence, puis une seule relance si le stagiaire n'a pas répondu — seulement quand l'interrupteur « présence » agit sur la session (éteint par défaut)",
    destinataire: "le stagiaire",
    source: "server/qualiopi/confirmation-presence/envois.ts",
  },
  "qualiopi-presence-entreprise": {
    categorie: "formation",
    quand:
      "À J-1 (12 h – 19 h, Paris), seul et automatique, si le stagiaire n'a pas confirmé sa présence — une seule fois, sans motif ni donnée de santé ; seulement quand l'interrupteur « présence » agit sur la session",
    destinataire: "l'entreprise cliente",
    source: "server/qualiopi/confirmation-presence/envois.ts",
  },
  "qualiopi-satisfaction-j1": {
    categorie: "formation",
    quand: "Le lendemain de la fin de session",
    destinataire: "le stagiaire",
    source: "server/qualiopi/notifications/notifications-service.ts",
  },
  "qualiopi-suivi-j30": {
    categorie: "formation",
    quand: "30 jours après la fin de session",
    destinataire: "le stagiaire",
    source: "server/qualiopi/notifications/notifications-service.ts",
  },
  "qualiopi-attestation-disponible": {
    categorie: "formation",
    quand: "Quand l'attestation de fin de formation est émise",
    destinataire: "le stagiaire",
    source: "server/qualiopi/notifications/notifications-service.ts",
  },
  "qualiopi-enquete-entreprise": {
    categorie: "formation",
    quand: "Enquête de satisfaction, versant entreprise",
    destinataire: "l'entreprise cliente — jamais un stagiaire particulier",
    source: "server/qualiopi/notifications/notifications-service.ts",
  },
  "qualiopi-liste-stagiaires": {
    categorie: "formation",
    quand: "Convention signée, liste des participants incomplète (puis deux relances)",
    destinataire: "l'entreprise cliente",
    source: "server/qualiopi/positionnement/temps2.ts",
  },
  "qualiopi-adaptation-stagiaire": {
    categorie: "formation",
    quand: "Avant la formation, une fois les aménagements consignés",
    destinataire: "le stagiaire",
    source: "server/qualiopi/adaptation/automatique/remises.ts",
  },
  "qualiopi-adaptation-formateur": {
    categorie: "formation",
    quand: "Avant la formation, une fois les aménagements consignés (mesures seules)",
    destinataire: "le formateur de la session",
    source: "server/qualiopi/adaptation/automatique/remises.ts",
  },
  "qualiopi-questionnaire-relance": {
    categorie: "formation",
    quand: "Relance d'un questionnaire resté sans réponse",
    destinataire: "le stagiaire",
    source: "server/qualiopi/notifications/notifications-service.ts",
  },
  "qualiopi-portail-acces": {
    categorie: "formation",
    quand: "Ouverture d'un accès au portail stagiaire",
    destinataire: "le stagiaire",
    source: "server/qualiopi/portail/portail-service.ts",
  },
  // Espace client entreprise (ADR 0086). L'espace s'ouvre par un bouton de la console, sans nouvelle PR :
  // l'émetteur est donc déclaré d'avance. Éteint, rien ne part (`quand` le dit) : `liens.ts` relit l'état.
  "espace-client-invitation": {
    categorie: "commerce",
    quand:
      "Quand un accès à l'espace client est ouvert (lien valable 7 jours, à usage unique). Aucun envoi tant que l'espace est éteint",
    destinataire: "la personne invitée dans l'espace de son entreprise",
    source: "server/espace-client/acces/liens.ts",
  },
  "espace-client-lien": {
    categorie: "commerce",
    quand:
      "Quand une personne qui a déjà un accès demande un nouveau lien (valable 24 heures, à usage unique). Aucun envoi tant que l'espace est éteint",
    destinataire: "la personne qui a demandé le lien",
    source: "server/espace-client/acces/liens.ts",
  },
  "qualiopi-relance-impayee": {
    categorie: "formation",
    quand: "Relance d'impayé, déclenchée à la main depuis le hub facturation",
    destinataire: "le débiteur — client OU OPCO selon la subrogation",
    source: "server/actions/qualiopi/facturation-hub.ts",
  },
  "qualiopi-alerte-interne": {
    categorie: "formation",
    quand: "Anomalie détectée sur la chaîne de formation",
    destinataire: "interne",
    source: "server/qualiopi/alertes/envoi-groupe.ts",
  },

  // ── Commerce & facturation ────────────────────────────────────────────────
  "devis-envoi": {
    categorie: "commerce",
    quand: "Envoi d'un devis — passe par la corbeille de validation",
    destinataire: "le client",
    source: "server/actions/qualiopi/facturation-emails.ts",
  },
  "relance-devis-client": {
    categorie: "commerce",
    quand:
      "Relance d'un devis envoyé, préparée à la main depuis la fiche client — toujours relue avant envoi",
    destinataire: "le contact de facturation du client",
    source: "features/dossier-client/fiche/relance-devis.ts",
  },
  "convention-envoi": {
    categorie: "commerce",
    quand: "Envoi de la convention à signer — passe par la corbeille",
    destinataire: "le client",
    source: "server/actions/qualiopi/piece-lien-signature.ts",
  },
  "piece-exemplaire-signe": {
    categorie: "commerce",
    quand: "Toutes les parties ont signé — remise automatique de l'exemplaire signé",
    destinataire: "chaque signataire, sauf l'organisme",
    source: "server/qualiopi/documents/signature/transmission-exemplaire.ts",
  },
  "devis-commande-confirmation": {
    categorie: "commerce",
    quand:
      "Axion-IA contresigne un devis (action explicite uniquement) — confirmation de commande (formule, automatisations et lignes récurrentes retenues) avec devis signé et CGV en pièces jointes ; TOUJOURS garée dans la corbeille « à valider », jamais envoyée seule",
    destinataire: "le client",
    source: "server/qualiopi/devis/confirmation-commande.ts",
  },
  "devis-code-signature": {
    categorie: "commerce",
    quand:
      "Le signataire clique « Recevoir mon code » sur la page de signature de son devis — code à usage unique (10 minutes), jamais automatique",
    destinataire: "le signataire du devis (adresse figée sur le lien de signature)",
    source: "server/qualiopi/devis/code-signature-devis.ts",
  },
  "autofacture-transmission": {
    categorie: "commerce",
    quand:
      "Émission d'une autofacture d'honoraires — envoi DIRECT, jamais garé : il ouvre le délai de contestation de 8 jours",
    destinataire: "le formateur sous-traitant",
    // 2026-09-15 — le corps de « Émettre » et « Transmettre » a été extrait dans un
    // service pur, partagé avec le rattrapage horaire des autofactures (worker).
    source: "server/qualiopi/remuneration/autofacture-emission.ts",
  },
  "facture-envoi": {
    categorie: "commerce",
    quand:
      "Émission d'une facture : clic « Envoyer par email », ou préparé seul le lendemain d'une session réalisée — passe TOUJOURS par la corbeille de validation",
    destinataire: "le client",
    // 2026-09-15 — le corps de « Envoyer par email » a été extrait dans un service
    // pur, partagé avec la facture générée le lendemain de la session.
    source: "server/qualiopi/financements/facture-envoi-email.ts",
  },
  "facture-pieces-remboursement-opco": {
    categorie: "commerce",
    quand:
      "Encaissement qui solde la facture d'une session en remboursement OPCO (sans subrogation) — passe TOUJOURS par la corbeille de validation",
    destinataire: "l'entreprise cliente",
    source: "server/qualiopi/financements/transmission-remboursement-opco.ts",
  },
  "quote-request-received": {
    categorie: "commerce",
    quand: "Formulaire /contact envoyé, demande de devis",
    destinataire: "le demandeur",
    source: "features/unified-contact/traiter.ts",
  },
  "payment-link": {
    categorie: "commerce",
    quand: "Rien ne l'envoie — Stripe est gelé",
    destinataire: "—",
    source: null,
  },
  "payment-receipt": {
    categorie: "commerce",
    quand: "Rien ne l'envoie — Stripe est gelé",
    destinataire: "—",
    source: null,
  },
  "payment-failed": {
    categorie: "commerce",
    quand: "Rien ne l'envoie — Stripe est gelé",
    destinataire: "—",
    source: null,
  },

  // ── Recrutement ───────────────────────────────────────────────────────────
  "candidature-recue": {
    categorie: "recrutement",
    quand: "Candidature déposée sur une offre d'emploi",
    destinataire: "le candidat",
    source: "features/job-application/actions.ts",
  },
  "candidature-commercial-confirmee": {
    categorie: "recrutement",
    quand: "Candidature commerciale déposée",
    destinataire: "le candidat",
    source: "features/commercial-application/actions.ts",
  },
  "candidature-commercial-recap": {
    categorie: "recrutement",
    quand: "Même dépôt que ci-dessus — la copie qui nous revient",
    destinataire: "interne",
    source: "features/commercial-application/actions.ts",
  },
  "lead-apporteur-recu": {
    categorie: "recrutement",
    quand:
      "Premier contact déposé sur la landing Facebook (formulaire court) — ou 30 min après un dossier commencé et non fini — ou, sur la page vidéo : 30 min après l'étape 1 sans la suite (variante « abandon »), et tout de suite après l'étape 2 avec le bouton de réservation (variante « c'est noté »)",
    destinataire: "le candidat apporteur",
    source: "features/commercial-application/lead-actions.ts",
  },
  "lead-apporteur-relance": {
    categorie: "recrutement",
    quand:
      "J+2 puis J+7 après le premier contact, le début du dossier ou l'étape 1 de la page vidéo, si le dossier complet n'est pas arrivé, que l'étape 2 n'est pas validée et qu'aucun échange n'est réservé",
    destinataire: "le candidat apporteur",
    source: "features/commercial-application/relances-lead-apporteur.ts",
  },
  "apporteur-invitation-appel": {
    categorie: "recrutement",
    quand:
      "Envoyé par un administrateur depuis la fiche du contact (Contacts › Commercial), lors d'une saisie manuelle ou depuis la fiche d'une candidature à une offre d'emploi (« Proposer le réseau d'apporteurs », variante « une autre proposition ») — jamais automatiquement",
    destinataire: "la personne intéressée par le réseau d'apporteurs",
    source: "features/commercial-application/invitation-apporteur.ts",
  },
  "apporteur-invitation-relance": {
    categorie: "recrutement",
    quand:
      "DORMANT depuis l'arrêt des rappels d'invitation du 26/10/2026 : plus aucun passage ne le programme (l'entrée répétable est retirée au démarrage du worker), donc rien ne part. Le code des rappels (J+3 puis J+7) est gardé tel quel ; le rallumer demande de reprogrammer le passage.",
    destinataire: "la personne invitée à l'échange apporteur",
    source: null,
  },
  "apporteur-issue-absent": {
    categorie: "recrutement",
    quand:
      "Après un échange apporteur manqué : bouton « Absent » de la fiche ou de la carte du rendez-vous, aperçu puis confirmation — une fois par personne, jamais à la deuxième absence",
    destinataire: "le candidat apporteur absent à son échange",
    source: "features/admin-rendezvous/issue-apporteur-envoi.ts",
  },
  "apporteur-issue-retenu": {
    categorie: "recrutement",
    quand:
      "Après l'échange apporteur : bouton « Retenu », aperçu puis confirmation — une fois par personne",
    destinataire: "le candidat apporteur retenu",
    source: "features/admin-rendezvous/issue-apporteur-envoi.ts",
  },
  "apporteur-dossier-lien": {
    categorie: "recrutement",
    quand:
      "Bouton « Envoyer le contrat et les documents » de la fiche apporteur, après aperçu (le lien part aussi dans l'e-mail « Retenu »)",
    destinataire: "l'apporteur retenu qui doit compléter son dossier",
    source: "features/apporteurs-reseau/envois.ts",
  },
  "apporteur-dossier-a-completer": {
    categorie: "recrutement",
    quand:
      "Bouton « À compléter » de la vérification d'un dossier signé : pièces à retransmettre et note de Williams",
    destinataire: "l'apporteur dont le dossier est incomplet",
    source: "features/apporteurs-reseau/envois.ts",
  },
  "apporteur-pieces-a-renvoyer": {
    categorie: "recrutement",
    quand:
      "Bouton « Envoyer » du bloc « Demander les pièces à l'apporteur » de la fiche, après aperçu : pièces à retransmettre et, si le registre est indisponible, justificatif d'immatriculation",
    destinataire: "l'apporteur dont le dossier signé attend des pièces",
    source: "features/apporteurs-reseau/envois.ts",
  },
  "apporteur-dossier-refuse": {
    categorie: "recrutement",
    quand: "Bouton « Non, définitif » de la vérification d'un dossier signé",
    destinataire: "l'apporteur dont le dossier n'est pas retenu",
    source: "features/apporteurs-reseau/envois.ts",
  },
  "apporteur-dossier-a-verifier": {
    categorie: "recrutement",
    quand: "Dès qu'un apporteur signe son contrat en ligne",
    destinataire: "Williams (alerte interne)",
    source: "features/apporteurs-reseau/envois.ts",
  },
  "apporteur-commission-avoir-client": {
    categorie: "recrutement",
    quand:
      "Passage horaire : un avoir du client réduit ou annule la commission (pas encore facturée), la retient (facturée, pas versée) ou en reprend une part (déjà versée) (art. 4.5)",
    destinataire: "l'apporteur (et le parrain dont la part est annulée)",
    source: "features/apporteurs-reseau/envois.ts",
  },
  "apporteur-manquement": {
    categorie: "recrutement",
    quand:
      "Fiche de l'entreprise présentée : « Manquement ou fraude » avec les faits (contrat, art. 4.5 bis)",
    destinataire: "l'apporteur qui a déclaré l'entreprise",
    source: "features/apporteurs-reseau/envois.ts",
  },
  "apporteur-resiliation-notifiee": {
    categorie: "recrutement",
    quand:
      "Fiche de l'apporteur : « Notifier la résiliation » (article 11.1 avec préavis de 30 jours, 11.2 ou 12.5)",
    destinataire: "l'apporteur dont le contrat est résilié",
    source: "features/apporteurs-reseau/envois.ts",
  },
  "apporteur-resiliation-effective": {
    categorie: "recrutement",
    quand:
      "Le jour de la prise d'effet de la résiliation (passage quotidien, ou aussitôt en 11.2 et 12.5)",
    destinataire: "l'apporteur dont le contrat prend fin",
    source: "features/apporteurs-reseau/envois.ts",
  },
  "apporteur-compte-a-confirmer": {
    categorie: "recrutement",
    quand:
      "À la demande de changement de compte bancaire (lien « Je confirme », valable 24 heures)",
    destinataire: "l'apporteur qui a demandé le changement",
    source: "features/apporteurs-reseau/changement-iban.ts",
  },
  "apporteur-compte-demande-bloquee": {
    categorie: "recrutement",
    quand: "Après une opposition (« Bloquer cette demande »)",
    destinataire: "l'apporteur qui a demandé le changement",
    source: "features/apporteurs-reseau/changement-iban.ts",
  },
  "apporteur-compte-change": {
    categorie: "recrutement",
    quand: "Après la validation du nouveau compte par le super administrateur",
    destinataire: "l'apporteur qui a demandé le changement",
    source: "features/apporteurs-reseau/changement-iban.ts",
  },
  "apporteur-compte-refuse": {
    categorie: "recrutement",
    quand: "Après le refus de la demande, avec le motif de l'administrateur",
    destinataire: "l'apporteur qui a demandé le changement",
    source: "features/apporteurs-reseau/changement-iban.ts",
  },
  "apporteur-compte-expire": {
    categorie: "recrutement",
    quand: "Demande non confirmée dans les 24 heures, au retour sur l'espace",
    destinataire: "l'apporteur qui a demandé le changement",
    source: "features/apporteurs-reseau/changement-iban.ts",
  },
  "apporteur-coordonnees-corrigees": {
    categorie: "recrutement",
    quand:
      "Console, fiche apporteur : « Corriger les coordonnées » avec une nouvelle adresse e-mail (deux envois : l'ancienne et la nouvelle adresse)",
    destinataire: "l'apporteur, sur son ancienne ET sur sa nouvelle adresse",
    source: "features/apporteurs-reseau/envois.ts",
  },
  // Changement d'adresse e-mail d'un apporteur (plan 2026-12-12, lot 2) : émis par `changement-email.ts`, interrupteur
  // `APPORTEUR_CHANGEMENT_EMAIL_ENABLED` éteint tant que Will n'a pas allumé.
  "apporteur-email-a-confirmer": {
    categorie: "recrutement",
    quand:
      "À la demande de changement d'adresse faite depuis l'espace de l'apporteur (service allumé seulement), sur la NOUVELLE adresse, avec le lien « Je confirme cette adresse » (valable 24 heures)",
    destinataire: "l'apporteur, sur la nouvelle adresse demandée",
    source: "features/apporteurs-reseau/changement-email.ts",
  },
  "apporteur-email-alerte-ancienne": {
    categorie: "recrutement",
    quand:
      "À la demande de changement d'adresse (service allumé seulement), sur l'ANCIENNE adresse, avec le lien « Ce n'est pas moi : annuler »",
    destinataire: "l'apporteur, sur son adresse actuelle",
    source: "features/apporteurs-reseau/changement-email.ts",
  },
  "apporteur-email-deja-utilisee": {
    categorie: "recrutement",
    quand:
      "Quand l'adresse demandée est déjà reliée à un autre espace (service allumé seulement) : envoyé à cette boîte, sans prénom ni lien",
    destinataire: "le titulaire de l'adresse demandée",
    source: "features/apporteurs-reseau/changement-email.ts",
  },
  "apporteur-email-change": {
    categorie: "recrutement",
    quand:
      "À la confirmation du changement d'adresse (service allumé seulement) : deux envois, l'ancienne adresse avec « Ce n'est pas moi » pendant 7 jours, et la nouvelle",
    destinataire: "l'apporteur, sur son ancienne ET sur sa nouvelle adresse",
    source: "features/apporteurs-reseau/changement-email.ts",
  },
  "apporteur-email-demande-bloquee": {
    categorie: "recrutement",
    quand:
      "Après « Ce n'est pas moi » (service allumé seulement) : le lien d'accès est coupé, un nouveau part dans un message séparé",
    destinataire: "l'apporteur, sur l'adresse alors enregistrée",
    source: "features/apporteurs-reseau/changement-email.ts",
  },
  "apporteur-page-invitation": {
    categorie: "recrutement",
    quand:
      "Console, fiche apporteur : « Inviter à créer sa page » (puis, en V1b, deux jours après la contresignature ; rappels à 5 et 12 jours)",
    destinataire: "l'apporteur signé",
    source: "features/apporteurs-reseau/envois.ts",
  },
  "apporteur-photo-a-refaire": {
    categorie: "recrutement",
    quand:
      "Console, écran « À valider » : « Photo à refaire » sur la photo d'une page Équipe d'apporteur",
    destinataire: "l'apporteur dont la photo est refusée",
    source: "features/apporteurs-reseau/envois.ts",
  },
  "apporteur-page-precisions": {
    categorie: "recrutement",
    quand: "Console, « À valider » : « Demander des précisions » sur une page d'apporteur",
    destinataire: "l'apporteur dont la page est relue",
    source: "features/apporteurs-reseau/envois.ts",
  },
  "apporteur-page-refusee": {
    categorie: "recrutement",
    quand: "Console, « À valider » : « Refuser cette fiche » sur une page d'apporteur",
    destinataire: "l'apporteur dont la page n'est pas retenue",
    source: "features/apporteurs-reseau/envois.ts",
  },
  "apporteur-page-en-ligne": {
    categorie: "recrutement",
    quand: "Mise en ligne d'une page d'apporteur par la console",
    destinataire: "le collaborateur dont la page est mise en ligne",
    source: "features/apporteurs-reseau/envois.ts",
  },
  "apporteur-demande-via-page": {
    categorie: "recrutement",
    quand:
      "Une entreprise écrit depuis la page d'un collaborateur (avec ou sans coordonnées) — gabarit livré (E4a), émetteur non encore branché (E4b) : rien ne part",
    destinataire: "le collaborateur dont la page a été utilisée",
    // Pas `null` : le scan de `catalogue.spec.ts` voit le nom dans `envois.ts` (type et liste exigés par
    // la fiche E4a), donc un gabarit déclaré dormant y serait pris pour un envoi caché. À remplacer par
    // le fichier de l'émetteur par E4b.
    source: "features/apporteurs-reseau/envois.ts",
  },
  "garde-collaborateur-arrivee": {
    categorie: "recrutement",
    quand:
      "Une entreprise écrit depuis la page d'un collaborateur : offre de priorité jusqu'à l'heure limite — interrupteur equipe.garde_demandes éteint, rien ne part",
    destinataire: "le collaborateur concerné",
    // Le scan de `catalogue.spec.ts` voit le nom dans `envois.ts` (liste des gabarits) : même convention que ci-dessus.
    source: "features/apporteurs-reseau/envois.ts",
  },
  "garde-collaborateur-rappel": {
    categorie: "recrutement",
    quand:
      "Une heure avant l'heure limite, seulement si le collaborateur a coché le rappel — interrupteur equipe.garde_demandes éteint, rien ne part",
    destinataire: "le collaborateur concerné",
    // Le scan de `catalogue.spec.ts` voit le nom dans `envois.ts` (liste des gabarits) : même convention que ci-dessus.
    source: "features/apporteurs-reseau/envois.ts",
  },
  "garde-collaborateur-reprise": {
    categorie: "recrutement",
    quand:
      "Heure limite passée sans clic : Axion-IA.com s'en occupe, pas une pénalité — non émis par le passage actuel, rien ne part",
    destinataire: "le collaborateur concerné",
    // Le scan de `catalogue.spec.ts` voit le nom dans `envois.ts` (liste des gabarits) : même convention que ci-dessus.
    source: "features/apporteurs-reseau/envois.ts",
  },
  "garde-collaborateur-creneau": {
    categorie: "recrutement",
    quand:
      "Plus émis depuis le 17/12/2026 (décision : offre de priorité, aucun contrôle envers le client, aucune sanction) — gabarit conservé, rien ne part",
    destinataire: "le collaborateur concerné",
    // Le scan de `catalogue.spec.ts` voit le nom dans `envois.ts` (liste des gabarits) : même convention que ci-dessus.
    source: "features/apporteurs-reseau/envois.ts",
  },
  "garde-collaborateur-derogation": {
    categorie: "recrutement",
    quand:
      "Plus émis depuis le 17/12/2026 (décision : offre de priorité, aucun contrôle envers le client, aucune sanction) — gabarit conservé, rien ne part",
    destinataire: "le collaborateur concerné",
    // Le scan de `catalogue.spec.ts` voit le nom dans `envois.ts` (liste des gabarits) : même convention que ci-dessus.
    source: "features/apporteurs-reseau/envois.ts",
  },
  "garde-collaborateur-annulee": {
    categorie: "recrutement",
    quand:
      "Plus émis depuis le 17/12/2026 (décision : offre de priorité, aucun contrôle envers le client, aucune sanction) — gabarit conservé, rien ne part",
    destinataire: "le collaborateur concerné",
    // Le scan de `catalogue.spec.ts` voit le nom dans `envois.ts` (liste des gabarits) : même convention que ci-dessus.
    source: "features/apporteurs-reseau/envois.ts",
  },
  "garde-client-temoin": {
    categorie: "recrutement",
    quand:
      "Plus émis depuis le 17/12/2026 (décision : offre de priorité, aucun contrôle envers le client, aucune sanction) — gabarit conservé, rien ne part",
    destinataire: "le client",
    // Plus émis : dormant (seul son libellé de console reste, exempté dans `aucun-gabarit-orphelin.spec.ts`).
    source: null,
  },
  "garde-client-message": {
    categorie: "recrutement",
    quand:
      "Plus émis depuis le 17/12/2026 (décision : offre de priorité, aucun contrôle envers le client, aucune sanction) — gabarit conservé, rien ne part",
    destinataire: "le client",
    // Plus émis : dormant (seul son libellé de console reste, exempté dans `aucun-gabarit-orphelin.spec.ts`).
    source: null,
  },
  "demande-appel-offre": {
    categorie: "recrutement",
    quand:
      "Une entreprise écrit et accepte d'être rappelée : offre jusqu'à l'heure limite (A1) — émis seulement sous la règle « appel réel » : interrupteur éteint, rien ne part",
    destinataire: "le collaborateur concerné",
    source: "server/equipe/demandes/emetteurs-appel.ts",
  },
  "demande-appel-rappel-offre": {
    categorie: "recrutement",
    quand:
      "Rappel avant la fin de l'offre, si le collaborateur l'a demandé (A2) — émis seulement si l'interrupteur « E-mails de suivi des demandes d'appel » est allumé : éteint, rien ne part",
    destinataire: "le collaborateur concerné",
    source: "server/equipe/demandes/emetteurs-appel.ts",
  },
  "demande-appel-coordonnees": {
    categorie: "recrutement",
    quand:
      "Le collaborateur a pris la demande : ses coordonnées sont dans son espace (A3) — émis seulement sous la règle « appel réel » : interrupteur éteint, rien ne part",
    destinataire: "le collaborateur concerné",
    source: "server/equipe/demandes/emetteurs-appel.ts",
  },
  "demande-appel-rappeler": {
    categorie: "recrutement",
    quand:
      "Un essai sans réponse est noté : il peut rappeler jusqu'à l'heure limite (A5) — émis seulement sous la règle « appel réel » : interrupteur éteint, rien ne part",
    destinataire: "le collaborateur concerné",
    source: "server/equipe/demandes/emetteurs-appel.ts",
  },
  "demande-appel-delai-fini": {
    categorie: "recrutement",
    quand:
      "Le délai est terminé : Axion-IA.com s'occupe de la demande (A6) — émis seulement sous la règle « appel réel » : interrupteur éteint, rien ne part",
    destinataire: "le collaborateur concerné",
    source: "server/equipe/demandes/emetteurs-appel.ts",
  },
  "demande-appel-reservee": {
    categorie: "recrutement",
    quand:
      "L'appel est noté : l'entreprise est réservée (A7) — émis seulement sous la règle « appel réel » : interrupteur éteint, rien ne part",
    destinataire: "le collaborateur concerné",
    source: "server/equipe/demandes/emetteurs-appel.ts",
  },
  "demande-appel-reponse": {
    categorie: "recrutement",
    quand:
      "L'entreprise a répondu au message (A8) — émis seulement sous la règle « appel réel » : interrupteur éteint, rien ne part",
    destinataire: "le collaborateur concerné",
    source: "server/equipe/demandes/emetteurs-appel.ts",
  },
  "demande-appel-attribuee": {
    categorie: "recrutement",
    quand:
      "Axion-IA.com attribue l'entreprise au collaborateur (A9) — émis seulement sous la règle « appel réel » : interrupteur éteint, rien ne part",
    destinataire: "le collaborateur concerné",
    source: "server/equipe/demandes/emetteurs-appel.ts",
  },
  "demande-appel-question-declaration": {
    categorie: "recrutement",
    quand:
      "Une question de l'équipe sur une déclaration d'appel (A10a), posée depuis la fiche de la demande — émis seulement si l'interrupteur « E-mails de suivi des demandes d'appel » est allumé : éteint, rien ne part",
    destinataire: "le collaborateur concerné",
    source: "server/equipe/demandes/emetteurs-appel.ts",
  },
  "demande-appel-decision-declaration": {
    categorie: "recrutement",
    quand:
      "La décision de l'équipe sur une déclaration d'appel (A10b) — émis seulement si l'interrupteur « E-mails de suivi des demandes d'appel » est allumé : éteint, rien ne part",
    destinataire: "le collaborateur concerné",
    source: "server/equipe/demandes/emetteurs-appel.ts",
  },
  "demande-appel-client-essai": {
    categorie: "recrutement",
    quand:
      "Le collaborateur a essayé de joindre le client (C2) — émis seulement sous la règle « appel réel » : interrupteur éteint, rien ne part",
    destinataire: "le client",
    source: "server/equipe/demandes/emetteurs-appel.ts",
  },
  "entreprise-demande-page-relance": {
    categorie: "commerce",
    quand:
      "Relance à J+2 puis J+7 ouvrés d'une entreprise qui a écrit depuis la page d'un collaborateur (passage planifié ; interrupteur éteint : rien ne part)",
    destinataire: "l'entreprise qui a écrit",
    source: "server/equipe/demandes/relances.ts",
  },
  "equipe-questionnaire-invitation": {
    categorie: "recrutement",
    quand:
      "Console, Collaborateurs : « Envoyer le questionnaire » (catégories autres qu'apporteur)",
    destinataire: "la personne invitée",
    source: "server/equipe/questionnaire/inviter.ts",
  },
  "equipe-page-en-ligne": {
    categorie: "recrutement",
    quand:
      "Publication d'une fiche collaborateur qui a une adresse e-mail (lien personnel de retrait)",
    destinataire: "la personne dont la fiche est publiée",
    source: "server/equipe/retrait/retrait.ts",
  },
  "apporteur-non-commissionne": {
    categorie: "recrutement",
    quand:
      "Console Commissions : « Produit non commissionné » sur une prestation hors grille (annexe 1, A1.7)",
    destinataire: "l'apporteur de la commande",
    source: "features/apporteurs-reseau/envois.ts",
  },
  "apporteur-commission-suspension": {
    categorie: "recrutement",
    quand:
      "Console Commissions : « suspendre » (contestation écrite du client) puis « Lever la suspension »",
    destinataire: "l'apporteur dont la commission est suspendue, puis libérée",
    source: "features/apporteurs-reseau/envois.ts",
  },
  "apporteur-regime-tva": {
    categorie: "recrutement",
    quand:
      "Console, fiche apporteur : « Changer le régime de TVA » enregistré (ou annulé avant sa date d'effet)",
    destinataire: "l'apporteur dont le régime de TVA change",
    source: "features/apporteurs-reseau/envois.ts",
  },
  "apporteur-kbis-a-deposer": {
    categorie: "recrutement",
    quand:
      "Registre public muet sur le SIREN d'un dossier signé : demande d'un justificatif d'immatriculation (envoi automatique, une fois, relance à 7 jours — pas encore branché)",
    destinataire: "l'apporteur dont le registre ne confirme pas l'entreprise",
    source: "features/apporteurs-reseau/envois.ts",
  },
  "apporteur-dossier-recu": {
    categorie: "recrutement",
    quand: "Dès qu'un apporteur signe son contrat en ligne (une fois par signature)",
    destinataire: "l'apporteur qui vient de signer",
    source: "features/apporteurs-reseau/envois.ts",
  },
  "apporteur-contrat-signe": {
    categorie: "recrutement",
    quand: "Bouton « Oui, contresigner » : le contrat signé des deux parties en pièce jointe",
    destinataire: "l'apporteur dont le contrat vient d'être contresigné",
    source: "features/apporteurs-reseau/envois.ts",
  },
  "apporteur-presentation-recue": {
    categorie: "recrutement",
    quand: "Bouton « Bien reçu » d'une entreprise présentée, après aperçu",
    destinataire: "l'apporteur qui a présenté l'entreprise",
    source: "features/apporteurs-reseau/envois.ts",
  },
  "apporteur-presentation-recue-rendez-vous": {
    categorie: "recrutement",
    quand:
      "Bouton « Bien reçu » d'une entreprise présentée par un apporteur sous la validation par rendez-vous (interrupteur allumé ET contrat signé ≥ 2.8), après aperçu",
    destinataire: "l'apporteur qui a présenté l'entreprise",
    source: "features/apporteurs-reseau/envois.ts",
  },
  "apporteur-declaration-accuse": {
    categorie: "recrutement",
    quand:
      "À la déclaration d'une entreprise, avec la date de fin LUE en base (éteint par défaut : APPORTEURS_DECLARATION_EMAILS_ENABLED)",
    destinataire: "l'apporteur qui déclare l'entreprise",
    source: "features/apporteurs-reseau/envois.ts",
  },
  "apporteur-reservation-j10": {
    categorie: "recrutement",
    quand:
      "Une fois, 10 jours avant le terme d'une réservation sans rendez-vous (passage quotidien ; éteint par défaut : APPORTEURS_DECLARATION_EMAILS_ENABLED)",
    destinataire: "l'apporteur dont la réservation approche de son terme",
    source: "features/apporteurs-reseau/envois.ts",
  },
  "apporteur-reservation-terminee": {
    categorie: "recrutement",
    quand:
      "Une fois, quand une réservation prend fin sans validation (passage quotidien ; éteint par défaut : APPORTEURS_DECLARATION_EMAILS_ENABLED)",
    destinataire: "l'apporteur dont la réservation est terminée",
    source: "features/apporteurs-reseau/envois.ts",
  },
  "apporteur-presentation-refusee": {
    categorie: "recrutement",
    quand: "Bouton « Déjà connue » ou « Hors champ » d'une entreprise présentée, après aperçu",
    destinataire: "l'apporteur qui a présenté l'entreprise",
    source: "features/apporteurs-reseau/envois.ts",
  },
  "apporteur-presentation-non-retenue": {
    categorie: "recrutement",
    quand:
      "Le dirigeant écarte une entreprise présentée (démentie, déjà connue, hors champ) ; envoi éteint tant que APPORTEURS_EMAIL_REFUS n'est pas « true »",
    destinataire: "l'apporteur qui a présenté l'entreprise",
    source: "features/apporteurs-reseau/envois.ts",
  },
  "apporteur-examen-appel-non-retenu": {
    categorie: "recrutement",
    quand:
      "Un examen d'appel est clos « non retenu » dans la console (faits relus avant l'envoi, droit de contester par écrit) ; envoi éteint tant que equipe.console_appels n'est pas allumé",
    destinataire: "l'apporteur dont la demande a fait l'objet de l'examen",
    source: "features/apporteurs-reseau/envois.ts",
  },
  "apporteur-proposition-ecartee": {
    categorie: "recrutement",
    quand:
      "Le dirigeant écarte une proposition de rendez-vous (« Ce n'est pas lui ») ; le motif saisi est transmis à l'apporteur",
    destinataire: "l'apporteur qui a présenté l'entreprise",
    source: "features/apporteurs-reseau/envois.ts",
  },
  "entreprise-prise-de-contact-apporteur": {
    categorie: "recrutement",
    quand: "Avec « Bien reçu » : la prise de contact de Williams, de la part de l'apporteur",
    destinataire: "la personne présentée par un apporteur",
    source: "features/apporteurs-reseau/envois.ts",
  },
  "apporteur-vigilance": {
    categorie: "recrutement",
    quand:
      "Tâche quotidienne : à l'approche de 5 000 € de commissions, puis avant chaque échéance de six mois de l'attestation",
    destinataire: "l'apporteur qui doit transmettre son attestation URSSAF",
    source: "features/apporteurs-reseau/envois.ts",
  },
  "apporteur-commande-non-attribuee": {
    categorie: "recrutement",
    quand:
      "Console › Commissions › Commandes à attribuer : la commande va à un autre établissement, ou à aucun apporteur (art. 3.1)",
    destinataire: "l'apporteur candidat écarté",
    source: "features/apporteurs-reseau/notification-attribution.ts",
  },
  "apporteur-commande-signee": {
    categorie: "recrutement",
    quand: "Tâche quotidienne : quand une entreprise protégée signe un devis",
    destinataire: "l'apporteur qui a présenté l'entreprise",
    source: "features/apporteurs-reseau/envois.ts",
  },
  "apporteur-attribution-confirmee": {
    categorie: "recrutement",
    quand:
      "Quand une attribution devient définitive (rendez-vous tenu ou commande signée validé en console, ou confirmation réputée acquise au passage quotidien), avec la date de la validation et la fin de la protection ; et quand la protection est prolongée de trois mois",
    destinataire: "l'apporteur qui a présenté l'entreprise",
    source: "features/apporteurs-reseau/attribution-annonce.ts",
  },
  "apporteur-releve": {
    categorie: "recrutement",
    quand:
      "Tâche horaire : dès qu'une commission devient due (client payé à 100 %), avec l'autofacture en pièce jointe",
    destinataire: "l'apporteur dont la commission vient d'être facturée",
    source: "features/apporteurs-reseau/envois.ts",
  },
  "apporteur-releve-mensuel": {
    categorie: "recrutement",
    quand:
      "Pas encore émis (gabarit en attente) : à terme, bouton console « Envoyer les relevés à tout le monde », une fois par mois, pour le mois précédent",
    destinataire: "l'apporteur dont le relevé du mois a été préparé et vérifié",
    source: "features/apporteurs-reseau/envois.ts",
  },
  "apporteur-file-attente-premier-rang": {
    categorie: "recrutement",
    quand:
      "Pas encore émis (gabarit livré au worker avant son émetteur) : à terme, quand une entreprise déclarée par l'apporteur redevient disponible et qu'il est au premier rang de la file d'attente",
    destinataire: "l'apporteur au premier rang de la file d'attente de l'article 3.5",
    source: "features/apporteurs-reseau/envois.ts",
  },
  "apporteur-avenant-propose": {
    categorie: "recrutement",
    quand:
      "Pas encore émis (gabarit livré au worker avant son émetteur) : à terme, console « Proposer l'avenant » (avenant 2.8)",
    destinataire: "l'apporteur dont le contrat signé peut recevoir l'avenant",
    source: "features/apporteurs-reseau/envois.ts",
  },
  "apporteur-avenant-relance": {
    categorie: "recrutement",
    quand:
      "Pas encore émis (gabarit livré au worker avant son émetteur) : à terme, console « Relancer », une seule fois, 14 jours après la proposition",
    destinataire: "l'apporteur qui n'a pas encore répondu à l'avenant",
    source: "features/apporteurs-reseau/envois.ts",
  },
  "apporteur-avenant-enregistre": {
    categorie: "recrutement",
    quand:
      "À l'enregistrement de l'acceptation de l'avenant par la console (date d'effet), avec l'avenant, le contrat 2.8 et la preuve d'acceptation en pièces jointes",
    destinataire: "l'apporteur qui a accepté l'avenant",
    source: "features/apporteurs-reseau/envois.ts",
  },
  "apporteur-avenant-appel-enregistre": {
    categorie: "recrutement",
    quand:
      "Après l'acceptation de l'avenant « option d'appel » depuis l'espace de l'apporteur, avec la copie de l'avenant dans le message",
    destinataire: "l'apporteur qui a accepté l'avenant « option d'appel »",
    source: "features/apporteurs-reseau/envois.ts",
  },
  "apporteur-virement-fait": {
    categorie: "recrutement",
    quand: "Console : bouton « Virement fait » sur une autofacture",
    destinataire: "l'apporteur dont la commission vient d'être virée",
    source: "features/apporteurs-reseau/envois.ts",
  },
  "apporteur-prime-validee": {
    categorie: "recrutement",
    quand:
      "Console : validation d'une prime de challenge (envoi éteint tant que APPORTEURS_EMAIL_PRIME_VALIDEE_ENABLED n'est pas « true »)",
    destinataire: "l'apporteur dont la prime vient d'être validée",
    source: "features/apporteurs-reseau/envois.ts",
  },
  // Annonce d'un challenge (fiches A2 et A3) : envoyée par l'étape du worker, éteinte par défaut
  // (`APPORTEUR_CHALLENGES_ANNONCE_ENABLED`).
  // Accueil (lots 11-C1 et 11-C2) : étape `etapes-accueil/accueil.ts` du passage quotidien, éteinte.
  "apporteur-accueil": {
    categorie: "recrutement",
    quand:
      "Une fois, au passage du matin, une semaine après la contresignature (interrupteur éteint par défaut)",
    destinataire: "l'apporteur dont le contrat vient d'être contresigné",
    source: "features/apporteurs-reseau/envois.ts",
  },
  "apporteur-challenge-annonce": {
    categorie: "recrutement",
    quand:
      "Une fois, au passage du matin, le jour d'annonce d'un challenge publié (interrupteur éteint par défaut)",
    destinataire: "l'apporteur sous contrat avant le jour d'annonce",
    // Le fichier qui met en file est `envois.ts` (comme les autres gabarits du réseau) ; l'étape qui le déclenche est
    // `etape-annonce-challenge.ts`.
    source: "features/apporteurs-reseau/envois.ts",
  },
  "apporteur-lien-espace": {
    categorie: "recrutement",
    quand:
      "Page « Retrouver mon espace » : l'apporteur tape son adresse e-mail ; ou bouton « Envoyer le lien de son espace » de la fiche d'un apporteur au dossier signé",
    destinataire:
      "l'apporteur du réseau qui a demandé son lien, ou à qui un administrateur l'envoie depuis la console (le texte ne dit alors pas « comme vous l'avez demandé »)",
    // L'action de la page appelle `envoyer()`, qui pose le job : comme les autres gabarits
    // apporteur, l'appelant réel de `enqueueEmail` est `envois.ts`.
    source: "features/apporteurs-reseau/envois.ts",
  },
  "apporteur-apres-echange": {
    categorie: "recrutement",
    quand:
      "Après la visio, à la main : bouton « Envoyer l'e-mail après l'échange » de la fiche du candidat apporteur (quel que soit son statut), aperçu puis confirmation, avec les fiches en pièces jointes. Ensuite deux rappels sans pièce jointe, à J+3 et J+5, par le passage quotidien, tant que le contrat n'est ni demandé ni envoyé",
    destinataire: "le candidat apporteur, après l'échange en visio",
    source: "features/commercial-application/apres-echange.ts",
  },
  "apporteur-issue-non-retenu": {
    categorie: "recrutement",
    quand:
      "Après l'échange apporteur : bouton « Non retenu », aperçu puis confirmation — une fois par personne ; la fiche est classée sans suite",
    destinataire: "le candidat apporteur non retenu",
    source: "features/admin-rendezvous/issue-apporteur-envoi.ts",
  },
  "vivier-information": {
    categorie: "recrutement",
    quand: "Information envoyée à une personne du vivier",
    destinataire: "le candidat en vivier",
    source: "server/vivier/stock.ts",
  },
  "formateur-magic-link": {
    categorie: "recrutement",
    quand: "Connexion sans mot de passe d'un formateur à son espace",
    destinataire: "le formateur",
    source: "server/actions/formateur/auth.actions.ts",
  },

  "visio-email-suivi": {
    categorie: "rendez-vous",
    quand:
      "Suivi d'un rendez-vous client, préparé depuis la page du compte rendu (rédigé depuis les faits validés, ou gabarit fixe) — toujours garé dans « E-mails à valider »",
    destinataire:
      "un participant client validé du rendez-vous (adresse professionnelle de préférence)",
    source: "server/visio/passes/etapes-a-la-demande.ts",
  },
  "opco-suivi-entreprise": {
    categorie: "formation",
    quand:
      "Dossier OPCO prêt (convention signée, contact avec e-mail) : envoi du dossier à déposer, puis relances « dépôt fait ? » (J+3, J+7, J+12, J-5 de la date limite) et « réponse de l'OPCO ? » (J+10, J+20, J+30 du dépôt)",
    destinataire: "contact de l'entreprise cliente",
    source: "server/qualiopi/financements/suivi-entreprise/envoi.ts",
  },
  "apporteur-declaration-recue": {
    categorie: "recrutement",
    quand:
      "Un apporteur au contrat signé déclare une entreprise par le formulaire de son lien personnel — aucune donnée sur la personne rencontrée",
    destinataire: "Williams (alerte interne)",
    source: "features/apporteurs-reseau/declaration-entreprise.ts",
  },
  "recueil-besoin": {
    categorie: "commerce",
    quand:
      "Dès la demande de formation : le questionnaire de recueil du besoin part seul à l'entreprise, puis deux relances au plus (J+3, J+6)",
    destinataire: "le client",
    source: "server/qualiopi/recueil/envoi-email.ts",
  },
  "questionnaire-avant-audit": {
    categorie: "rendez-vous",
    quand:
      "Quand Will clique « Envoyer » sur le questionnaire de pré-audit d'une rencontre (aperçu exact avant) — jamais automatique. Joint, au choix de Will (cases à cocher), les fiches client du catalogue en PDF, sans apporteur, et l'affiche Journée IA",
    destinataire: "la personne à qui Will envoie le questionnaire",
    source: "features/questionnaire-preaudit/envoyer.ts",
  },
  "questionnaire-avant-audit-relance": {
    categorie: "rendez-vous",
    quand:
      "Relances J+2, J+5 et J+10 du questionnaire de pré-audit, seulement si Will les a cochées en cliquant « Envoyer » ; arrêtées dès la réponse du dirigeant, par le lien « Ne plus recevoir de rappel » ou par Will",
    destinataire: "la personne à qui Will a envoyé le questionnaire",
    source: "features/questionnaire-preaudit/suivi.ts",
  },
  "questionnaire-relance-equipe": {
    categorie: "rendez-vous",
    quand:
      "Quand Will clique « Demander au dirigeant de relancer son équipe » sur la fiche client : un brouillon garé « à valider », relu par Will avant tout envoi — jamais automatique",
    destinataire: "le dirigeant seul (jamais un collaborateur)",
    source: "features/dossier-client/fiche/actions-relance-equipe.ts",
  },
  "questionnaire-avant-audit-confirmation": {
    categorie: "rendez-vous",
    quand:
      "Une personne vient d'envoyer ses réponses au questionnaire de pré-audit (dirigeant, collaborateur ou référent informatique) — texte neutre, sans bouton",
    destinataire: "la personne qui a répondu",
    source: "features/questionnaire-preaudit/suivi.ts",
  },
  "alerte-demande-client": {
    categorie: "rendez-vous",
    quand:
      "Une demande de client arrive (message, rendez-vous Calendly, annulation, report) — doublon instantané du salon Telegram « Clients », avec toutes les informations",
    destinataire: "interne",
    source: "server/notifications/doublon-client.ts",
  },
  "recap-demandes-clients": {
    categorie: "rendez-vous",
    quand:
      "Chaque jour à 7 h 30 (heure de Paris), même sans demande : tout ce que les clients ont envoyé la veille (messages, rendez-vous, annulations), avec toutes les informations",
    destinataire: "interne",
    source: "server/alertes-clients/recap.ts",
  },
  "devis-signe-a-contresigner": {
    categorie: "commerce",
    quand:
      "Le client signe son devis par lien (puis, si c'est la dernière signature, « signé des deux parties ») — numéro et lien console, aucune donnée personnelle",
    destinataire: "interne",
    source: "server/qualiopi/documents/signature/notification-interne-devis.ts",
  },
  "questionnaire-reponses-recues": {
    categorie: "rendez-vous",
    quand:
      "Un client envoie ses réponses au questionnaire de cadrage en ligne (lien secret du projet) — aucune réponse dans le message",
    destinataire: "interne",
    source: "app/questionnaire/[id]/[jeton]/actions.ts",
  },

  "questionnaire-cadrage-recu": {
    categorie: "rendez-vous",
    quand:
      "Un client envoie ses réponses au questionnaire de cadrage en ligne — accusé au seul contact désigné du questionnaire, une fois, sans aucune réponse recopiée",
    destinataire: "le contact désigné du questionnaire",
    source: "app/questionnaire/[id]/[jeton]/actions.ts",
  },

  // ── RGPD ──────────────────────────────────────────────────────────────────
  "preavis-sous-traitants": {
    categorie: "rgpd",
    quand:
      "Préavis de 30 jours aux clients actifs avant l'enregistrement des visioconférences — mis en file UNE fois par le script du chantier visio, toujours garé dans « E-mails à valider »",
    destinataire:
      "le contact d'un client actif (au moins un devis, une facture, une session, un contrat ou un dossier)",
    source: "server/visio/preavis-envoi.ts",
  },
  "rgpd-demande-recue": {
    categorie: "rgpd",
    quand: "Accusé de réception d'une demande RGPD",
    destinataire: "la personne concernée",
    source: "server/qualiopi/portail/rgpd-service.ts",
  },
  "reclamation-accuse": {
    categorie: "formation",
    quand: "Une réclamation vient d'être enregistrée (accusé automatique, immédiat)",
    destinataire: "la personne réclamante",
    source: "server/qualiopi/reclamations/cycle-service.ts",
  },
  "reclamation-reponse": {
    categorie: "formation",
    quand: "Réponse écrite et signée à une réclamation, après validation",
    destinataire: "la personne réclamante",
    source: "server/qualiopi/reclamations/cycle-service.ts",
  },
  "rgpd-effacement-confirme": {
    categorie: "rgpd",
    quand:
      "DORMANT depuis le 11/11/2026 (décision de Williams) : une demande d'effacement met la personne à l'écart, rien n'est supprimé, et ce courriel affirmerait un effacement qui n'a pas eu lieu. Il ne peut de toute façon plus partir après une mise à l'écart : l'adresse est bloquée pour tout envoi, tous modèles confondus. Gardé pour un effacement fait à la main ; l'accusé de réception de la demande est à trancher par Williams.",
    destinataire: "la personne concernée",
    source: null,
  },
  "gdpr-export-link": {
    categorie: "rgpd",
    quand:
      "Lien d'export des données personnelles, en réponse à la demande d'accès de la personne elle-même. Seul modèle qui part encore vers une adresse mise à l'écart après une demande d'effacement (réponse à un droit, aucun contenu commercial) ; tous les autres restent bloqués.",
    destinataire: "la personne concernée",
    source: "app/api/gdpr-export/request/route.ts",
  },

  // ── Divers ────────────────────────────────────────────────────────────────
  "submission-reply": {
    categorie: "divers",
    quand: "Réponse écrite À LA MAIN par Will depuis la console — aucun LLM",
    destinataire: "l'auteur du message",
    source: "features/admin-submissions/reply-actions.ts",
  },
  "candidature-reponse": {
    categorie: "divers",
    quand: "Réponse écrite À LA MAIN depuis la console à un candidat — aucun LLM",
    destinataire: "le candidat",
    source: "features/admin-job-applications/reply-actions.ts",
  },
  "email-manuel": {
    categorie: "divers",
    quand:
      "Message écrit à la main depuis la console, après validation de l'aperçu (éteint), aucun LLM",
    destinataire: "la personne choisie dans la console",
    source: "server/email-manuel/envoyer.ts",
  },
  "candidature-entretien-rappel": {
    categorie: "divers",
    quand: "Rappel d'entretien — la veille, puis une heure avant",
    destinataire: "le candidat",
    source: "server/careers/rappels-entretien.ts",
  },
  "avis-recu": {
    categorie: "divers",
    quand: "Un avis client vient d'être soumis",
    destinataire: "l'auteur de l'avis",
    source: "features/review-submission/creer-avis.ts",
  },
  "apporteur-demande-avis": {
    categorie: "divers",
    quand:
      "Demande d'avis après la contresignature du contrat d'apporteur — balayage de 9 h, jamais avant l'interrupteur « collaborateurs »",
    destinataire: "l'apporteur",
    source: "server/reviews/envoi-avis.ts",
  },
  "avis-demande-client": {
    categorie: "divers",
    quand:
      "3 jours après la fin de la prestation, puis une seule relance 10 jours plus tard — balayage de 9 h, interrupteur « clients »",
    destinataire: "le client",
    source: "server/reviews/envoi-avis.ts",
  },
  "avis-refuse": {
    categorie: "divers",
    quand:
      "Avis refusé à la modération — automatique, avec le motif en clair et la possibilité de redéposer",
    destinataire: "l'auteur de l'avis",
    source: "server/reviews/envoi-avis.ts",
  },
  "avis-publie": {
    categorie: "divers",
    quand:
      "Avis publié après modération (déclenché par server/reviews/publication.ts) — première publication seulement, derrière l'interrupteur « avis.publication.notifier » (éteint par défaut)",
    destinataire: "l'auteur de l'avis",
    source: "server/reviews/envoi-avis.ts",
  },
  "roi-report": {
    categorie: "divers",
    quand: "Rapport du simulateur de gains, à la demande",
    destinataire: "le demandeur",
    source: "features/roi-report/actions.ts",
  },
  "rappel-confirme": {
    categorie: "divers",
    quand: "Rappel confirmé depuis le parcours du simulateur de gains",
    destinataire: "le demandeur",
    source: "features/roi-report/actions.ts",
  },
  "chatbot-demande-transmise": {
    categorie: "divers",
    quand: "Le chatbot escalade une question ou capture un contact",
    destinataire: "le visiteur",
    source: "server/chatbot/tools/escalader-question.ts",
  },
  "podcast-demande-recue": {
    categorie: "divers",
    quand: "Demande de participation au podcast",
    destinataire: "le demandeur",
    source: "features/podcast-request/actions.ts",
  },
  "newsletter-confirm-optin": {
    categorie: "divers",
    quand:
      "DORMANT depuis le lot L2 (amendement de Will du 24/09) : plus aucune inscription n'attend de double opt-in, et le rattrapage des confirmations, qui échappait à la limite par destinataire, a été retiré. Gardé pour les liens déjà envoyés, qui mènent à la même page de confirmation.",
    destinataire: "l'inscrit",
    source: null,
  },
  "guide-ia-envoi": {
    categorie: "divers",
    quand:
      "Demande du guide IA (page du guide ou encart d'article) — envoyé tout de suite ; porte le lien « Se désabonner de la lettre » si la personne y est inscrite, ou le bouton de réinscription si elle s'était désabonnée",
    destinataire: "le demandeur",
    source: "server/guide-ia/envoi.ts",
  },
  "ressources-magic-link": {
    categorie: "divers",
    quand: "Accès sans mot de passe à l'espace ressources",
    destinataire: "le visiteur inscrit",
    source: "server/actions/ressources/auth.actions.ts",
  },
  "documents-nouvelle-version": {
    categorie: "divers",
    quand: "Nouvelle version d'un document d'intervention",
    destinataire: "le client",
    source: "server/intervention-documents/notifications.ts",
  },
  "force-majeure-notice": {
    categorie: "divers",
    quand: "Rien ne l'envoie — gabarit écrit, jamais branché",
    destinataire: "—",
    source: null,
  },
};

/** Tous les gabarits déclarés, triés. La seule source des décomptes de la console. */
export const NOMS_GABARITS: readonly EmailJobName[] = (
  Object.keys(CATALOGUE) as EmailJobName[]
).sort();

export type EtatGabarit = "actif" | "en-sommeil" | "en-attente-de-validation";

/**
 * E-mails écrits à la main : rien ne part tant que `EMAIL_MANUEL_ACTIF` est éteint. Le gabarit a
 * bien un appelant ; seul l'affichage le dit en sommeil (le worker ne lit pas cet état).
 */
export function gabaritEteintParInterrupteur(nom: string): boolean {
  return nom === "email-manuel" && process.env["EMAIL_MANUEL_ACTIF"] !== "true";
}

/**
 * Ce gabarit part-il ? `texteValide` vaut `null` quand le gabarit n'a pas de texte à valider.
 * « En sommeil » l'emporte : un gabarit que rien n'émet ne part pas, validé ou non.
 */
export function etatGabarit(nom: EmailJobName, texteValide: boolean | null): EtatGabarit {
  const dormant =
    CATALOGUE[nom].source === null ||
    NOMS_GABARITS_DORMANTS.includes(nom) ||
    gabaritEteintParInterrupteur(nom);
  if (dormant || gabaritEnSommeil(nom)) return "en-sommeil";
  return texteValide === false ? "en-attente-de-validation" : "actif";
}

/** Les gabarits que rien n'envoie. Dérivé, jamais recopié. */
export const DORMANTS: ReadonlyArray<EmailJobName> = NOMS_GABARITS.filter(
  (n) => etatGabarit(n, null) === "en-sommeil",
);
