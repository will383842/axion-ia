// BullMQ job types (Sprint 15 / M8 step 4).
//
// Une seule queue `emails` pour tous les envois transactionnels.

import type { Locale } from "../../../prisma/generated/client";

// ============================================================
// Queue: emails
// ============================================================

import type { GabaritFormateurIndependant } from "@/lib/email/templates/formateur-independant-textes";

export type EmailJobName =
  // Formateurs indépendants (lot L-ENV) : F1 à F60, listés dans
  // `lib/email/templates/formateur-independant-textes.ts`.
  | GabaritFormateurIndependant
  // 🔴 Transmission de la facture d'honoraires établie SOUS MANDAT au nom du
  // sous-traitant. Cet envoi n'est pas une courtoisie : il OUVRE le délai de
  // huit jours pendant lequel le sous-traitant peut contester la pièce
  // (clause 4 bis). Un formateur qui n'a rien reçu ne conteste pas, et une
  // pièce non contestée est réputée acceptée.
  | "autofacture-transmission"
  // A5a : livrés au worker AVANT leurs émetteurs (A5b).
  | "equipe-questionnaire-invitation"
  | "equipe-page-en-ligne"
  | "audit-confirmed"
  | "implementation-confirmed"
  | "newsletter-confirm-optin"
  | "contact-confirmed"
  // Simulateur de gains v2 — envoi du rapport au dirigeant qui le demande.
  | "roi-report"
  | "gdpr-export-link"
  // RGPD (2026-08-13). Deux manques criants comblés : une demande déposée
  // depuis le portail ne déclenchait AUCUN accusé — et l'effacement art. 17
  // n'envoyait aucune preuve d'exécution, alors que l'adresse est anonymisée
  // juste après, ce qui rendait l'omission irrattrapable.
  | "rgpd-demande-recue"
  | "rgpd-effacement-confirme"
  // Chantier QNC, L09 — réclamations (ind. 31) : l'accusé part seul à
  // l'instant du dépôt ; la réponse signée ne part qu'après validation.
  | "reclamation-accuse"
  | "reclamation-reponse"
  // Accusés commerciaux ajoutés le 2026-08-13 : ces trois canaux ne
  // répondaient RIEN à l'expéditeur. Gabarits dédiés et non
  // `contact-confirmed`, qui sert déjà à huit flux différents.
  | "podcast-demande-recue"
  | "rappel-confirme"
  // Les trois messages d un appel de decouverte. Trois noms de job DISTINCTS
  // pour un seul gabarit (`appel-rappel.tsx`, prop `moment`) : le gabarit est
  // partage pour que les liens d annulation ne vivent qu a un endroit, mais le
  // NOM doit distinguer les trois, sinon le journal des envois ne sait plus
  // lequel est parti — et le rattrapage devient impossible.
  | "appel-confirme"
  | "appel-rappel-j1"
  // Rappel H-1 avant l appel de decouverte. Calendly gratuit n en envoie aucun.
  | "appel-rappel"
  // Les trois memes moments, pour un candidat APPORTEUR (2026-09-21).
  // Noms distincts et gabarit distinct : les messages clients disent
  // « votre appel de decouverte » et vouvoient, ce qui est faux pour un
  // apporteur et ramene le vocabulaire que le tunnel vient de retirer.
  // Le CANAL, lui, est mutualise (`rappels-appel.ts`).
  | "apporteur-echange-confirme"
  | "apporteur-echange-rappel-j1"
  | "apporteur-echange-rappel"
  // Rendez-vous pris POUR UN SALON (GOFAB, 13/10/2026) : une rencontre EN
  // PERSONNE. Les messages d'appel parleraient de visio ; ceux-ci disent ou
  // venir. Pas de H-1 (la personne est deja sur le salon), un J-2 a la place.
  | "rdv-salon-confirme"
  | "rdv-salon-rappel-j2"
  | "rdv-salon-rappel-j1"
  | "chatbot-demande-transmise"
  // Remplacent `contact-confirmed` sur deux flux ou il disait FAUX :
  // il promettait une reponse « sous 48 heures ouvrees » a un candidat
  // (un recrutement ne se traite pas en deux jours) et annoncait un
  // rappel a quelqu'un qui venait simplement de laisser un avis.
  | "candidature-recue"
  | "avis-recu"
  // Chantier Avis (L8) : livrés au worker avant leurs émetteurs (L9/L10/L11).
  | "apporteur-demande-avis"
  // Accueil de l'apporteur, une semaine après la contresignature (lot 11-C1).
  | "apporteur-accueil"
  | "apporteur-challenge-annonce"
  // Lot 2 de la déclaration : livrés au worker avant leurs émetteurs (interrupteur éteint).
  | "apporteur-declaration-accuse"
  | "apporteur-reservation-j10"
  | "apporteur-reservation-terminee"
  | "avis-demande-client"
  | "avis-refuse"
  | "avis-publie"
  // Sprint X.5bis — parcours B (formulaire devis qualifié)
  | "quote-request-received"
  // Sprint X.13 (Booking V1) — paiements Stripe Checkout
  | "payment-link"
  | "payment-receipt"
  | "payment-failed"
  // Sprint X.13 — A23 force majeure
  | "force-majeure-notice"
  // Sprint X.15 — self-service client (magic-link)
  | "cancellation-confirmed-by-user"
  // Sprint Notif Infra 2026-05-26 / Chantier 5 — reply admin
  | "submission-reply"
  // Lot 1 du chantier recrutement (2026-09-03) — réponse écrite à la main à un
  // candidat. Jumeau de `submission-reply`, sur `JobApplicationReply`.
  | "candidature-reponse"
  // E-mail écrit à la main depuis la console (chantier e-mails, lot 1 : gabarit seul, aucun émetteur).
  | "email-manuel"
  // Lot 2 — rappel d'entretien au candidat, J-1 puis H-1.
  | "candidature-entretien-rappel"
  // T15 — emails auto Qualiopi lifecycle stagiaires + alertes internes
  | "qualiopi-convocation"
  | "qualiopi-rappel-j7"
  // 🔴 Le rappel de la VEILLE au stagiaire (2026-09-05, ADR 0048 §4.3). Il
  // n'existait pas : `formateur-rappel-j1` et `qualiopi-rappel-j7` oui, celui-ci
  // non. C'est le SEUL envoi qui porte le lien de visioconférence ENTIER — la
  // convocation n'en montre que l'hôte, parce qu'elle est archivée.
  | "qualiopi-rappel-j1"
  | "qualiopi-satisfaction-j1"
  | "qualiopi-suivi-j30"
  // Positionnement (ind. 8) — AVANT la formation. Distinct de l'accès portail :
  // celui-ci demandait qu'on l'ignore, cf. `qualiopi-positionnement.tsx`.
  | "qualiopi-positionnement"
  // Relance de questionnaire sans réponse (J+3 / J+10) + enquête ENTREPRISE.
  | "qualiopi-questionnaire-relance"
  | "qualiopi-enquete-entreprise"
  // Chantier QNC, L04 — liste des stagiaires demandée à l'entreprise, et
  // aménagements (récapitulatif au stagiaire, fiche au formateur).
  | "qualiopi-liste-stagiaires"
  | "qualiopi-adaptation-stagiaire"
  | "qualiopi-adaptation-formateur"
  // Lien PERSONNEL de signature de la feuille de présence. 🔴 Il n'existait
  // pas : `emettreLiensSessionAction` fabriquait les jetons et les affichait à
  // l'écran, sans jamais rien envoyer. La chaîne probante des indicateurs 9 et
  // 11 reposait sur un envoi que personne n'avait écrit.
  | "qualiopi-emargement-lien"
  // QNC NC6 — confirmation de présence (stagiaire, avec relance) et information
  // de l'entreprise (P-12, étapes 3 et 4).
  | "qualiopi-presence-confirmation"
  | "qualiopi-presence-entreprise"
  // L5d — « la session a changé », préparé par le bouton « Prévenir les inscrits ».
  | "session-changement-stagiaire"
  | "session-changement-entreprise"
  | "qualiopi-attestation-disponible"
  | "qualiopi-relance-impayee"
  | "qualiopi-portail-acces"
  // Espace client entreprise (ADR 0086, lot L3) : sans émetteur avant le lot L4, jamais de repli.
  | "espace-client-invitation"
  | "espace-client-lien"
  | "qualiopi-alerte-interne"
  // Documents interventions — notification de nouvelle version publiée
  | "documents-nouvelle-version"
  // Espace formateur — lien de connexion passwordless (magic-link)
  | "formateur-magic-link"
  // Cycle de vie du formateur sur une session (2026-09-03) : proposition de
  // mission à accepter/refuser, convocation pratique J-7, rappel J-1.
  | "formateur-mission-proposee"
  | "formateur-convocation-j7"
  | "formateur-rappel-j1"
  // 🔴 Demande de CONTRESIGNATURE de l'émargement (2026-09-15). Sur la seule
  // session réelle, personne ne l'avait demandée : la stagiaire a signé, le
  // formateur jamais. Enfilé ET consommé par le worker — pas de décalage de
  // version possible avec l'app.
  | "formateur-contresignature"
  // Contrat de travail du formateur SALARIÉ (2026-09-12) : la pièce est
  // produite et signable dans son espace, mais personne ne l'y envoyait.
  // Envoi MANUEL depuis la fiche — Will relit le contrat avant de prévenir.
  | "formateur-contrat-travail"
  // Espace ressources — lien de connexion passwordless (commercial/formateur)
  | "ressources-magic-link"
  // Hub facturation — envois MANUELS (admin) de devis/facture avec PDF joint
  | "devis-envoi"
  | "relance-devis-client"
  | "facture-envoi"
  // Lot A8c — remboursement OPCO : après le règlement complet de sa facture,
  // l'entreprise reçoit la facture acquittée et le certificat de réalisation.
  | "facture-pieces-remboursement-opco"
  // Convention de formation — envoi MANUEL du lien de signature au client.
  // Sans lui, l'admin copiait l'URL brute du lien dans sa messagerie.
  | "convention-envoi"
  // 🔴 L'exemplaire INTÉGRALEMENT SIGNÉ, remis au signataire (2026-09-05).
  // Il n'existait pas : une pièce contresignée ne déclenchait RIEN, et la
  // cliente d'AXI-DOC-2026-039 n'a jamais reçu sa convention signée.
  | "piece-exemplaire-signe"
  // Candidature commerciale (tunnel sans CV, Mémorial de l'Isère 2026-08-12) :
  // accusé chaleureux au candidat + récapitulatif complet à l'équipe interne.
  | "candidature-commercial-confirmee"
  | "candidature-commercial-recap"
  // Tunnel Facebook apporteurs d'affaires (2026-09-03) : accusé du premier
  // contact (formulaire court) + rappels J+2 / J+7 « ton dossier t'attend ».
  | "lead-apporteur-recu"
  | "lead-apporteur-relance"
  // Invitation à l'échange de 15 minutes, envoyée par Will depuis la console
  // aux personnes qu'il choisit (2026-09-19) — jamais automatiquement.
  | "apporteur-invitation-appel"
  // Rappels J+3 / J+7 de cette invitation, posés par un passage quotidien tant
  // que la personne n'a pas réservé (décision Will, 2026-09-27).
  | "apporteur-invitation-relance"
  // « Après notre échange » (2026-12-08) : envoyé à la main depuis la fiche du candidat, puis
  // deux rappels (J+3, J+5) posés par le passage quotidien. Un seul nom, variante `rappel`.
  | "apporteur-apres-echange"
  // L'issue de l'échange de 15 minutes, envoyée par Will depuis la console
  // APRÈS un aperçu confirmé (2026-09-28) — absent, retenu, non retenu.
  | "apporteur-issue-absent"
  | "apporteur-issue-retenu"
  | "apporteur-issue-non-retenu"
  // Réseau d'apporteurs, démarrage manuel (2026-10-05).
  | "apporteur-dossier-lien"
  | "apporteur-dossier-a-completer"
  | "apporteur-pieces-a-renvoyer"
  | "apporteur-dossier-refuse"
  | "apporteur-dossier-a-verifier"
  | "apporteur-dossier-recu"
  // Chantier Kbis (#39, PR 1) : livré au worker AVANT son émetteur (PR 4).
  | "apporteur-kbis-a-deposer"
  | "apporteur-commission-suspension"
  | "apporteur-regime-tva"
  | "apporteur-manquement"
  | "apporteur-resiliation-notifiee"
  | "apporteur-resiliation-effective"
  | "apporteur-compte-a-confirmer"
  | "apporteur-compte-demande-bloquee"
  | "apporteur-compte-change"
  | "apporteur-compte-refuse"
  | "apporteur-compte-expire"
  | "apporteur-coordonnees-corrigees"
  // Changement d'adresse e-mail d'un apporteur (plan 2026-12-12, lot 1) : livrés au worker AVANT leur émetteur (lot 2).
  | "apporteur-email-a-confirmer"
  | "apporteur-email-alerte-ancienne"
  | "apporteur-email-deja-utilisee"
  | "apporteur-email-change"
  | "apporteur-email-demande-bloquee"
  // Lot 39, PR 6 : la photo de la page « Équipe » est à refaire (refus d'un administrateur).
  | "apporteur-photo-a-refaire"
  // Pages collaborateurs, B6a : livré au worker AVANT son émetteur (B6b).
  | "apporteur-page-precisions"
  // Refus d'une page d'apporteur (console, « À valider ») ; repli : apporteur-page-precisions.
  | "apporteur-page-refusee"
  // Pages des collaborateurs, F1a : livré au worker AVANT son émetteur (PUB-1b ; repli : equipe-page-en-ligne).
  | "apporteur-page-en-ligne"
  | "apporteur-demande-via-page"
  // Demandes gardées (lot L5) : livrés au worker AVANT leurs émetteurs (interrupteurs éteints) ; aucun repli sûr.
  | "garde-collaborateur-arrivee"
  | "garde-collaborateur-rappel"
  | "garde-collaborateur-reprise"
  | "garde-collaborateur-creneau"
  | "garde-collaborateur-derogation"
  | "garde-collaborateur-annulee"
  | "garde-client-temoin"
  | "garde-client-message"
  // Règle « appel réel » (lot S3) : émis par `equipe/demandes/emetteurs-appel.ts` ; aucun repli sûr (charge `v: 1` exigée).
  | "demande-appel-offre"
  | "demande-appel-rappel-offre"
  | "demande-appel-coordonnees"
  | "demande-appel-rappeler"
  | "demande-appel-delai-fini"
  | "demande-appel-reservee"
  | "demande-appel-reponse"
  | "demande-appel-attribuee"
  | "demande-appel-question-declaration"
  | "demande-appel-decision-declaration"
  | "demande-appel-client-essai"
  | "entreprise-demande-page-relance"
  // Pages collaborateurs, B3a1 : livré au worker AVANT son émetteur (B3a2).
  | "apporteur-page-invitation"
  | "apporteur-commission-avoir-client"
  | "apporteur-non-commissionne"
  | "apporteur-contrat-signe"
  | "apporteur-presentation-recue"
  | "apporteur-presentation-refusee"
  | "apporteur-presentation-non-retenue"
  | "entreprise-prise-de-contact-apporteur"
  // Lot 7b : accusé « 60 jours, rendez-vous » (branché).
  | "apporteur-presentation-recue-rendez-vous"
  // L4a : un rendez-vous proposé a été écarté ; le motif est transmis à l'apporteur.
  | "apporteur-proposition-ecartee"
  | "apporteur-vigilance"
  | "apporteur-commande-signee"
  | "apporteur-commande-non-attribuee"
  | "apporteur-attribution-confirmee"
  | "apporteur-releve"
  // Relevé mensuel (lot 2, 2026-11-27) : gabarit DORMANT, sans émetteur avant le lot 4a.
  | "apporteur-releve-mensuel"
  // File d'attente de l'article 3.5 (PR E #2464) : gabarit livré AVANT son émetteur (PR F).
  | "apporteur-file-attente-premier-rang"
  | "apporteur-virement-fait"
  | "apporteur-prime-validee"
  | "apporteur-lien-espace"
  // Lot S4 (#2512) : avenant 2.8, sans émetteur avant le lot S3.
  | "apporteur-avenant-propose"
  | "apporteur-avenant-relance"
  | "apporteur-avenant-enregistre"
  | "apporteur-avenant-appel-enregistre"
  // Examen d'appel « non retenu » : nom propre, SANS `gabaritRepli` (un worker plus ancien ne rend jamais le texte générique).
  | "apporteur-examen-appel-non-retenu"
  // Lot L4 2026-08-14 — information RGPD au stock de candidatures avant
  // intégration au vivier (lien d'opposition, fenêtre de 30 jours).
  | "vivier-information"
  // Lot L2 (2026-09-24) — « Votre guide » : le guide IA, envoyé TOUT DE SUITE
  // à la demande (décision n° 1 de Will), avec le bouton de confirmation de la
  // lettre quand la case facultative était cochée. Transactionnel, jamais
  // `marketing: true`.
  | "guide-ia-envoi"
  // Chantier visio (2026-09-29) — PRÉAVIS de 30 jours aux clients actifs avant
  // tout enregistrement de visioconférence (règle B3, ADR 0056). Toujours garé
  // en « E-mails à valider » : Will le relit avant qu'il parte.
  | "preavis-sous-traitants"
  // Chantier visio (PR 4, 2026-09-29) — INVITATION à un rendez-vous de visio
  // créé dans la console (deuxième rendez-vous, hors Calendly). Toujours garée
  // en « E-mails à valider » : Will la relit, l'envoie ou l'écarte.
  | "rencontre-invitation"
  // Chantier visio (PR 7) — e-mail de suivi d'un rendez-vous client, construit
  // sur les faits VALIDÉS. Toujours garé en « E-mails à valider ».
  | "visio-email-suivi"
  // Questionnaire de cadrage EN LIGNE (2026-10-01) — e-mail INTERNE : un client
  // a envoyé ses réponses. Aucune réponse dans le message, un lien vers la console.
  | "questionnaire-reponses-recues"
  // L5c, temps 1 — accusé au CLIENT de ses réponses de cadrage, enfilé par l'action de la page publique.
  | "questionnaire-cadrage-recu"
  // Devis signé par le client (2026-11-04) — e-mail INTERNE (numéro + lien console, aucune donnée
  // personnelle), enfilé après la signature par lien (`notification-interne-devis.ts`).
  | "devis-signe-a-contresigner"
  // Doublon e-mail d'une demande de client (14/11/2026) — INTERNE, enfilé par
  // `notifications/doublon-client.ts`. Nom NOUVEAU : ajouté, rien de retiré (le worker atterrit
  // avant l'app, `axionia/AGENTS.md`).
  | "alerte-demande-client"
  // Récap quotidien des demandes de clients (7 h 30, heure de Paris) — INTERNE, enfilé par
  // `alertes-clients/recap.ts` depuis le worker. Nom NOUVEAU : ajouté, rien de retiré.
  | "recap-demandes-clients"
  // Confirmation de commande au client (CGV 5.2, 6.2) — sur contresignature explicite uniquement.
  | "devis-commande-confirmation"
  // Code à usage unique pour SIGNER un devis (lot 4 bis) — transactionnel, déclenché par le clic
  // « Recevoir mon code » du signataire uniquement ; le code traverse la file scellé.
  | "devis-code-signature"
  // Questionnaire de pré-audit (2026-10-24) — au prospect, par clic de Will uniquement.
  | "questionnaire-avant-audit"
  // Suivi du questionnaire avant audit (2026-10-26) — relances 1 à 3 et confirmation de
  // réception, enfilées UNIQUEMENT par le balayage du worker (`questionnaire-preaudit/suivi.ts`).
  | "questionnaire-avant-audit-relance"
  | "questionnaire-avant-audit-confirmation"
  // Lot B10 (2026-10-29) — brouillon au dirigeant, garé « à valider » depuis la fiche client.
  | "questionnaire-relance-equipe"
  // QNC L03 (2026-10-16) — recueil du besoin, temps 1 : questionnaire envoyé à
  // l'ENTREPRISE dès la demande, puis relancé (J+3, J+6 au plus).
  | "recueil-besoin"
  // Apporteurs (2026-10-05) — alerte INTERNE : une entreprise déclarée par formulaire.
  | "apporteur-declaration-recue"
  // Lot OPCO A8 (2026-10-04) — envoi du dossier prêt à déposer à l'ENTREPRISE et
  // relances de dépôt / de réponse de l'OPCO, avec réponses en un clic à jeton.
  | "opco-suivi-entreprise";

/**
 * Lot L4 — passage quotidien du vivier candidats.
 *
 * ⚠️ Ces types vivent ICI, et non dans le worker, CONTRAIREMENT au motif des
 * autres files. Raison mesurée : `queues.ts` est importé par toute Server
 * Action qui enfile quoi que ce soit ; s'il pointait vers le worker (même en
 * `import type`), l'outil de test résout quand même le module et tire derrière
 * lui `server/vivier/stock` → `crm-sync` → `queues` — un CYCLE, et ~2 s de
 * chargement supplémentaires. Ce coût a fait DÉPASSER le budget de 5 s d'un
 * test sans rapport (`api/calendly/client-event`), qui passait avant.
 * Déclarer les types dans ce module partagé supprime l'arête, donc le cycle.
 */
export type VivierCronJobType = "integrate-stock";

export interface VivierCronJobData {
  readonly type?: VivierCronJobType;
  readonly tick?: string;
}

/**
 * Lot L2 (2026-09-24) — passages du GUIDE IA : rattrapage horaire des envois
 * et des confirmations, sentinelle quotidienne. Types déclarés ICI pour la
 * même raison que ceux du vivier (pas d'arête `queues.ts` → worker).
 */
export type GuideIaCronJobType = "rattrapage" | "sentinelle" | "preuves";

export interface GuideIaCronJobData {
  readonly type?: GuideIaCronJobType;
  readonly tick?: string;
}

/**
 * 2026-09-27 — passages du réseau d'apporteurs : rappels J+3 / J+7 de
 * l'invitation à l'échange. Types déclarés ICI pour la même raison que ceux du
 * vivier (pas d'arête `queues.ts` → worker).
 */
export type ApporteurCronJobType =
  | "relance-invitation"
  // 2026-09-27 — relevé des réponses des candidats dans la boîte Zoho Mail.
  | "reponses-entrantes"
  // 2026-09-28 — invitation automatique 15 minutes après la candidature.
  | "invitation-auto"
  // 2026-10-05 — démarrage manuel du réseau : protections, commissions, vigilance.
  | "reseau-quotidien"
  // 2026-10-06 — facturation des commissions dès qu'elles sont dues : toutes les heures.
  | "reseau-facturation"
  // 2026-11-27 — relevé mensuel des apporteurs : le passage PRÉPARE et alerte, il n'envoie JAMAIS.
  | "releve-mensuel"
  // 2026-12 — relevé du dossier « Envoyés » de Zoho : e-mails écrits à la main → historique des
  // fiches. Planifié ET consommé par le worker ; éteint par `ZOHO_ENVOYES_SYNC`.
  | "emails-zoho-envoyes"
  // 2026-12 (lot L5b) — relevé des réponses des CONTACTS du site dans la boîte Zoho, rangées dans le
  // fil de leur demande. Planifié ET consommé par le worker ; éteint par `CONTACTS_REPONSES_RECUES_ENABLED`.
  // Un ancien worker ignore ce nom (journalisé).
  | "contacts-reponses-entrantes"
  // 2026-12 (e-mails non rangés, PR 2) — inscrit les messages reçus rattachés à aucun dossier. Il n'envoie
  // RIEN. Planifié ET consommé par le worker ; éteint par `EMAILS_NON_RANGES_ENABLED`. Un ancien worker
  // ignore ce nom (journalisé).
  | "emails-non-ranges"
  // 2026-12 (DEM-1c) — à l'échéance de la fenêtre de rappel, inscrit la reprise par Axion-IA.com.
  // Planifié ET consommé par le worker ; éteint par `equipe.fenetre_rappel`.
  | "demandes-reprise"
  | "demandes-pages"
  // 2026-12 (lot 4) — envoi automatique « m'a parlé de vous », 2 h après la déclaration.
  // Éteint par `APPORTEURS_CONTACT_AUTO`. Un ancien worker ignore ce nom (journalisé).
  | "contact-auto"
  // 2026-12 (lot L4e) — sonde de livraison quotidienne (envoi puis lecture). Planifiée ET consommée
  // par le worker ; éteinte par `SONDE_LIVRAISON_ENABLED`. Un ancien worker ignore ce nom (journalisé).
  | "sonde-livraison";

export interface ApporteurCronJobData {
  readonly type?: ApporteurCronJobType;
  readonly tick?: string;
  /** `contact-auto` seulement : l'identifiant de la déclaration (aucune donnée de personne). */
  readonly presentationId?: string;
}

/**
 * 2026-11-15 — récap quotidien des demandes de clients (7 h 30, Paris). La charge ne porte RIEN
 * d'une demande : un horodatage. Le contenu est lu en base au passage.
 */
export interface AlertesClientsCronJobData {
  readonly tick?: string;
}

/**
 * 2026-09-29 (chantier visio, PR 4) — le balayage du dossier client, toutes
 * les 5 minutes. La charge ne porte RIEN du dossier (PA-12) : un horodatage.
 */
export interface VisioBalayageJobData {
  readonly tick?: string;
}

/**
 * Chantier « Avis » (L8) — file `avis` : le balayage quotidien des invitations d'avis. La charge ne
 * porte que le nom de la tâche (aucune donnée de personne).
 */
export interface AvisJobData {
  readonly tache: "avis-invitations";
}

/**
 * Pilotage SEO (P4) — file `seo-pilotage`. La charge ne porte que le nom de la tâche et un
 * horodatage. `tache` est une CHAÎNE LIBRE à dessein : le worker ignore (journalise) toute
 * valeur qu'il ne connaît pas, pour tolérer une app plus récente que lui.
 */
export interface SeoPilotageJobData {
  readonly tache: string;
  readonly tick?: string;
}

/** Suivi des résultats de la chaîne éditoriale (C12) : jamais de donnée de contenu dans la charge. */
export interface ChaineSuiviJobData {
  readonly tache: string;
  readonly tick?: string;
}

/** Analyse hebdomadaire de la chaîne éditoriale (C15) : la charge ne porte qu'un horodatage. */
export interface ChaineAnalyseJobData {
  readonly tache: string;
  readonly tick?: string;
}

/** Porte qualité — cohortes (Q12) : la charge ne porte qu'un horodatage. */
export interface PorteCohortesJobData {
  readonly tick?: string;
}

/**
 * INT-T60-A — import mensuel de la table IDCC → OPCO (SIRO). La charge ne porte
 * qu'un horodatage : la ressource du mois se retrouve par l'API au passage.
 */
export interface OpcoSiroImportJobData {
  readonly tick?: string;
}

/**
 * Chantier visio (PR 6) — la file `visio` du circuit du compte rendu. La
 * charge ne porte QUE des identifiants : jamais une parole, un nom, un texte
 * (Redis, Sentry, journaux). L'état de chaque étape fait foi en base.
 */
export interface VisioJobData {
  readonly v: 1;
  readonly rencontreId?: string;
  readonly etape?: string;
}

/** `etape` : une étape due d'une rencontre ; `balayage` : le passage des 5 minutes. */
export type VisioJobName = "etape" | "balayage";

export interface EmailJobData {
  template: EmailJobName;
  to: string;
  locale: Locale;
  /** Donnees pour interpolation du template (typage runtime — chaque template
   *  parse avec Zod en entree). */
  payload: Record<string, unknown>;
  /** Marketing vs transactionnel (CLAUDE.md §11 — distingue noreply@ vs news@). */
  marketing?: boolean;
  /** Entité liée (traçabilité EmailLog) — ex. AlerteSysteme/alerteId. */
  entityType?: string;
  entityId?: string;
  /**
   * Pièces jointes (Hub facturation — envoi manuel devis/facture). JAMAIS de
   * binaire dans Redis : uniquement la clé R2 ; le worker télécharge puis
   * attache. FAIL-HARD : une pièce introuvable arrête l'envoi (nouvelles tentatives), parce
   * que le gabarit affirme « le document est joint ».
   *
   * `facultative` (2026-11-25, champ FACULTATIF) : pièce que le gabarit ne promet pas (annexes
   * de l'e-mail « contrat signé » d'un apporteur). Introuvable, illisible ou trop lourde à
   * l'envoi, l'e-mail part sans elle ; c'est journalisé et signalé. Un worker qui ne connaît pas
   * ce champ exige la pièce, comme avant.
   */
  attachments?: Array<{
    filename: string;
    r2Key: string;
    contentType?: string;
    facultative?: boolean;
  }>;
  /**
   * Objet FORCÉ — lot 2 (2026-09-02). Posé uniquement quand l'admin a modifié
   * l'objet dans la corbeille de validation. Le worker le préfère à l'objet
   * calculé par le gabarit. Sans lui, l'objet corrigé était persisté en base,
   * journalisé « modifié »… et jeté au rendu.
   */
  sujet?: string;
}

// ============================================================
// Queue: newsletter (campagnes — V1 placeholder)
// ============================================================

export interface NewsletterCampaignJobData {
  campaignId: string;
  locale: Locale;
}

// ============================================================
// Queue: search-indexer (V1 placeholder — FTS GENERATED auto)
// ============================================================

export interface SearchIndexerJobData {
  table: "articles" | "help_articles" | "case_studies";
  rowId: string;
}

// ============================================================
// Queue: retention-purge (Sprint 24 / D3 — RGPD daily 03:00)
// ============================================================

export interface RetentionPurgeJobData {
  tick: string;
}

// ============================================================
// Queue: site-route-inspector (Sprint Site Explorer 2026-05-22 — daily 02:00)
// ============================================================

export interface SiteRouteInspectorJobData {
  tick: string;
  /** Si présent, inspecte uniquement cette route (trigger manuel). */
  siteRouteId?: string;
}

// ============================================================
// Queue: site-route-anomaly-detector (Sprint Site Explorer 2026-05-22 — daily 03:00)
// ============================================================

export interface SiteRouteAnomalyDetectorJobData {
  tick: string;
}

// ============================================================
// Queue: site-route-discovery (Onglet « Toutes les URLs » 2026-06-08 — daily 01:00)
// Énumération unifiée + recalcul indexabilité live. Rend le catalogue « vivant ».
// ============================================================

export interface SiteRouteDiscoveryJobData {
  tick: string;
}

// ============================================================
// Queue: site-route-gsc (Onglet « Toutes les URLs » 2026-06-08 — daily 04:00)
// Tire le trafic réel (clics/impressions/position) par URL depuis Search Console.
// ============================================================

export interface SiteRouteGscJobData {
  tick: string;
}

/**
 * Pages des collaborateurs — file `equipe-textes`. Charge sans contenu ni nom ; `tache` libre :
 * `ameliorer`, `similarite`, `examiner`, `reprendre`, et (connues du worker, pas encore émises par
 * l'application) `chef` et `analyse_locale` ; une valeur inconnue est journalisée et ignorée.
 */
export const EQUIPE_TEXTES_QUEUE_NAME = "equipe-textes";

export interface EquipeTextesTacheClassique {
  readonly tache: string;
  readonly ameliorationId: string;
  /** Tâches `examiner` / `reprendre` : l'examen à traiter (l'émetteur pose aussi `ameliorationId` à la même valeur). */
  readonly examenId?: string;
}

/** Fiche locale par département : le code seul (aucun nom, aucune personne). Pas d'`ameliorationId`. */
export interface EquipeTextesFicheDepartement {
  readonly tache: "fiche_departement";
  readonly codeDepartement: string;
}

export type EquipeTextesJobData = EquipeTextesTacheClassique | EquipeTextesFicheDepartement;
