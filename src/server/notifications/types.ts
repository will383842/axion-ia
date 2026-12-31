// Hub notifications — types (Sprint Notif Infra 2026-05-26 / ADR 0027).
//
// Discriminated union strict sur `category` : TypeScript force la bonne forme
// du `payload` pour chaque catégorie. Plus jamais de magic string.
//
// Cf. `src/server/notifications/index.ts` pour l'API publique `notify(event)`.

export type NotificationSeverity = "info" | "warn" | "error" | "critical";

export type NotificationChannel = "telegram" | "email" | "sentry" | "whatsapp";

/**
 * Ce qu'une demande de CLIENT apporte en plus de l'identité — tout ce qui permet
 * à Will de répondre sans ouvrir la console (décision Will 15/10).
 *
 * Champs FACULTATIFS : chaque émetteur n'a pas la même information (le
 * simulateur ROI n'a pas de message, le chatbot n'a pas d'UTM). Seul le salon
 * « Clients » les affiche (`format-clients.ts`) ; les autres salons gardent le
 * gabarit allégé du 11/10/2026.
 */
export interface DetailsDemandeClient {
  /** Type de demande du formulaire unifié (`audit`, `formation`, `simulateur_roi`…). */
  formType?: string;
  subType?: string;
  companySize?: string;
  companySector?: string;
  budgetIndicative?: string;
  timingWeeks?: string;
  /** Page d'où la demande est partie. */
  pageUrl?: string;
  /** La personne a coché « Je préfère être rappelé(e) » : l'équipe doit la rappeler. */
  rappelSouhaite?: boolean;
  /** Demande venue de la page d'un collaborateur : « Page de {Prénom} ». */
  pageDe?: string;
  /** Vrai seulement si la copie interne complète a été mise en file : le doublon générique se tait. */
  copieInterneMise?: boolean;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmContent?: string;
  /** Ville déduite du référent (cookie), distincte de la ville saisie. */
  referrerCity?: string;
  /** Instant de la demande (ISO 8601) ; à défaut, l'heure d'envoi. */
  submittedAt?: string;
}

export type NotificationEvent =
  // === Formulaires publics ===
  | {
      category: "CONTACT_FORM_SUBMITTED";
      payload: {
        submissionId: string;
        contactName: string;
        contactEmail: string;
        contactPhone?: string;
        formType: string;
        ville?: string;
        companyName?: string;
        companySize?: string;
        budgetIndicative?: string;
        timingWeeks?: string;
        subType?: string;
        message?: string;
        source?: string;
        locale: "fr" | "en";
      } & DetailsDemandeClient;
    }
  | {
      category: "AUDIT_REQUEST_SUBMITTED";
      payload: {
        submissionId: string;
        contactName: string;
        contactEmail: string;
        contactPhone?: string;
        ville?: string;
        companyName?: string;
        companySize?: string;
        subType?: string;
        budgetIndicative?: string;
        timingWeeks?: string;
        message?: string;
        source?: string;
        locale: "fr" | "en";
      } & DetailsDemandeClient;
    }
  | {
      category: "INTERVENTION_REQUEST_SUBMITTED";
      payload: {
        submissionId: string;
        contactName: string;
        contactEmail: string;
        contactPhone?: string;
        ville?: string;
        companyName?: string;
        subType?: string;
        urgency?: string;
        message?: string;
        source?: string;
        locale: "fr" | "en";
      } & DetailsDemandeClient;
    }
  | {
      category: "IMPLEMENTATION_REQUEST_SUBMITTED";
      payload: {
        submissionId: string;
        contactName: string;
        contactEmail: string;
        contactPhone?: string;
        ville?: string;
        companyName?: string;
        scope?: string;
        message?: string;
        source?: string;
        locale: "fr" | "en";
      } & DetailsDemandeClient;
    }
  | {
      category: "QUOTE_REQUEST_RECEIVED";
      payload: {
        submissionId: string;
        contactName: string;
        contactEmail: string;
        contactPhone?: string;
        ville?: string;
        companyName?: string;
        budget?: string;
        timingWeeks?: string;
        message?: string;
        source?: string;
        locale: "fr" | "en";
      } & DetailsDemandeClient;
    }
  // === Demandes périphériques (Form v2 2026-05-28) ===
  // 5 catégories séparées (et non MISC générique) car chacune a une routing
  // différente : presse → comms, recrutement → talents, investisseur → CEO,
  // speaker → comms, support → ops. Distinction fine en Telegram + email
  // dispatch downstream.
  | {
      category: "PRESS_REQUEST_SUBMITTED";
      payload: {
        submissionId: string;
        contactName: string;
        contactEmail: string;
        contactPhone?: string;
        outlet?: string;
        deadline?: string;
        message?: string;
        source?: string;
        locale: "fr" | "en";
      };
    }
  | {
      category: "RECRUITMENT_RECEIVED";
      payload: {
        submissionId: string;
        contactName: string;
        contactEmail: string;
        contactPhone?: string;
        position?: string;
        message?: string;
        source?: string;
        locale: "fr" | "en";
      };
    }
  | {
      // `VIDEO_EDITOR_APPLICATION_RECEIVED` = même payload, mais catégorie SÉPARÉE
      // (demande Will 2026-08-12) : les candidatures à l'offre monteur vidéo
      // freelance ont leur propre groupe Telegram +, pour ne pas
      // être mélangées aux autres candidatures. Le choix de catégorie se fait au
      // call-site sur le slug de l'offre (cf. `videoEditorNotificationCategory`).
      category: "JOB_APPLICATION_RECEIVED" | "VIDEO_EDITOR_APPLICATION_RECEIVED";
      payload: {
        applicationId: string;
        contactName: string;
        contactEmail: string;
        contactPhone?: string;
        offerTitle: string;
        offerCategory?: string;
        city?: string;
        salaryExpectation?: string;
        /** Début du texte de motivation (tronqué côté émetteur). */
        motivationExcerpt?: string;
        /**
         * Réponses aux questions propres à l'offre, avec leur libellé (tronquées
         * côté émetteur). C'est là qu'arrivent les prix des monteurs vidéo.
         */
        answers?: Array<{ label: string; value: string }>;
        hasCv: boolean;
        hasPhoto?: boolean;
        locale: "fr" | "en";
        /** Vérification anti-spam non aboutie : candidature à relire. */
        antispamNonVerifie?: true;
        /** CV ou photo non gardés (volume des fichiers non vérifiés). */
        fichiersEcartes?: true;
        /** Dernière alerte avant le plafond horaire : d'autres ne seront pas annoncées. */
        autresEnAttente?: true;
      };
    }
  | {
      // Candidature commerciale — tunnel sans CV `/devenir-commercial-ia/candidature`
      // (annonce presse Mémorial de l'Isère, 2026-08-12). Catégorie SÉPARÉE des
      // autres candidatures : salon Telegram dédié 🧲, comme
      // le monteur vidéo. Message volontairement COURT : les 6 champs qui
      // permettent de juger depuis le téléphone, le reste vit en console.
      category: "COMMERCIAL_APPLICATION_RECEIVED";
      payload: {
        submissionId: string;
        contactName: string;
        contactEmail: string;
        contactPhone?: string;
        ville?: string;
        /** Zone souhaitée (labels lisibles) ou « Mobile — peu importe ». */
        zone?: string;
        /** Années d'expérience B2B (« 3-5 ans ») ou « aucune ». */
        b2bYears?: string;
        /** Disponibilité annoncée (« septembre 2026 »). */
        availability?: string;
        /** Utilise déjà l'IA au quotidien. */
        usesAi: boolean;
        /** Personne déjà connue, revenue par la publicité (le titre le précise). */
        dejaConnu?: boolean;
        locale: "fr" | "en";
      };
    }
  | {
      // Rappel hebdo du cron `formation-crons.offres-fraicheur` : offres
      // d'emploi dont le datePosted (celui que Google for Jobs voit) dépasse le
      // seuil de republication. La republication reste HUMAINE (bouton console) —
      // jamais de bump automatique de date (fausse fraîcheur = spam Google).
      category: "JOB_OFFERS_STALE";
      payload: {
        thresholdDays: number;
        offers: Array<{
          title: string;
          daysOld: number;
          /** "db" = republiable en console ; "statique" = page code (Claude). */
          kind: "db" | "statique";
        }>;
      };
    }
  | {
      // Lot 4 recrutement — passage quotidien `formation-crons.candidatures-en-sommeil`.
      // ALERTE SEULE : rien n'est écrit sur les dossiers, rien ne part au candidat.
      //
      // 🔴 AUCUNE IDENTITÉ DANS CE PAYLOAD, ET C'EST DÉLIBÉRÉ. Le message part
      // sur Telegram, où la durée de conservation ne nous appartient pas. Les
      // compteurs, l'intitulé de l'offre et l'âge suffisent à décider d'agir ;
      // le nom se lit dans la console, derrière l'habilitation qui existe pour
      // ça (`peutOuvrirDossierCandidat`).
      category: "JOB_APPLICATIONS_STALE";
      payload: {
        seuilSansReponseJours: number;
        seuilSansActiviteJours: number;
        jamaisRepondu: number;
        sansActivite: number;
        /** L'examen a mordu son plafond : des dossiers n'ont pas été vus. */
        plafondAtteint: boolean;
        pires: Array<{
          offre: string;
          motif: "jamais_repondu" | "sans_activite";
          jours: number;
        }>;
      };
    }
  | {
      category: "REVIEW_SUBMITTED";
      payload: {
        reviewId: string;
        /** Identité publique : prénom + initiale (ex. "Marie D."). */
        authorName: string;
        rating: number;
        companyName?: string;
        clientSector?: string;
        city?: string;
        serviceLine?: string;
        hasPhoto: boolean;
        /** Début du commentaire (aperçu). */
        excerpt?: string;
        locale: "fr" | "en";
        /** Vérification anti-spam non aboutie : à relire. */
        antispamNonVerifie?: true;
        /** Dernière alerte avant le plafond horaire : d'autres ne seront pas annoncées. */
        autresEnAttente?: true;
      };
    }
  | {
      // Avis d'un collaborateur (chantier « Avis », L5). Table et file de modération séparées des
      // avis clients. Aucune donnée de contact : prénom + initiale seulement.
      category: "COLLABORATOR_REVIEW_SUBMITTED";
      payload: {
        reviewId: string;
        /** Identité publique : prénom + initiale (ex. "Sami M."). */
        authorName: string;
        rating: number;
        hasPhoto: boolean;
        /** Début du commentaire (aperçu). */
        excerpt?: string;
      };
    }
  | {
      // Demande de tournage podcast dirigeant (page publique `/podcast`).
      // Offre gratuite, sans lien avec l'achat d'une formation (décision Will
      // 2026-07-21) — c'est un lead d'entrée, pas une commande.
      category: "PODCAST_REQUEST_SUBMITTED";
      payload: {
        requestId: string;
        companyName: string;
        leaderName: string;
        contactEmail: string;
        contactPhone: string;
        /** Ville + code postal : on se déplace, la géo pilote la faisabilité. */
        city: string;
        postalCode: string;
        /** Début de la description d'activité (aperçu). */
        activityExcerpt?: string;
        message?: string;
        source?: string;
        locale: "fr" | "en";
        /** Vérification anti-spam non aboutie : à relire. */
        antispamNonVerifie?: true;
        /** Dernière alerte avant le plafond horaire : d'autres ne seront pas annoncées. */
        autresEnAttente?: true;
      };
    }
  | {
      // Demande RGPD déposée depuis le portail stagiaire (2026-08-13).
      //
      // 🔴 Sévérité `warn`, et ce n'est pas de la prudence : le délai de
      // réponse est d'UN MOIS et il court dès le dépôt. Avant cette
      // catégorie, la demande n'était signalée à PERSONNE — elle pouvait
      // dormir jusqu'à ce que la personne saisisse la CNIL.
      category: "RGPD_REQUEST_SUBMITTED";
      payload: {
        demandeId: string;
        /** `export` (art. 15) ou `suppression` (art. 17). */
        type: string;
        /**
         * 🔴 2026-08-20 — champs RENOMMÉS `…Masque` (constat `D5-5-06`).
         *
         * Ils portaient l'identité EN CLAIR, et cette catégorie est routée vers
         * **Telegram**, hors UE — c'est-à-dire qu'exercer un droit RGPD
         * expédiait l'identité du demandeur hors de l'Union **à l'occasion même
         * de la demande**. `redactName`/`redactEmail` existaient et n'étaient
         * pas appelés.
         *
         * Le nom porte le CONTRAT parce qu'un `traineeNom: string` n'apprend
         * rien à celui qui écrit le prochain appel, alors qu'un
         * `traineeNomMasque` ne se remplit pas par distraction avec une valeur
         * brute. La rédaction se fait **à la source** (`rgpd-service.ts`) et non
         * dans le formateur : `dispatchChannels` passe le payload BRUT à
         * `sendSentryBreadcrumb`, hors UE lui aussi — rédiger au rendu n'aurait
         * fermé qu'un canal sur deux.
         *
         * ⚠️ Ceci ne se généralise PAS au hub : `CONTACT_FORM_SUBMITTED`,
         * `JOB_APPLICATION_RECEIVED` et consorts portent nom et e-mail **à
         * dessein** — l'équipe doit pouvoir rappeler. Ce qui distingue la
         * demande RGPD, c'est que la référence suffit à la traiter.
         */
        traineeNomMasque: string;
        traineeEmailMasque: string;
        /** Échéance légale, déjà formatée. */
        echeance: string;
      };
    }
  | {
      category: "SPEAKER_INVITATION_RECEIVED";
      payload: {
        submissionId: string;
        contactName: string;
        contactEmail: string;
        contactPhone?: string;
        eventName?: string;
        eventDate?: string;
        message?: string;
        source?: string;
        locale: "fr" | "en";
      };
    }
  | {
      category: "INVESTOR_INQUIRY_RECEIVED";
      payload: {
        submissionId: string;
        contactName: string;
        contactEmail: string;
        contactPhone?: string;
        firm?: string;
        message?: string;
        source?: string;
        locale: "fr" | "en";
      };
    }
  | {
      category: "CUSTOMER_SUPPORT_REQUEST";
      payload: {
        submissionId: string;
        contactName: string;
        contactEmail: string;
        contactPhone?: string;
        ville?: string;
        companyName?: string;
        message?: string;
        source?: string;
        locale: "fr" | "en";
      } & DetailsDemandeClient;
    }
  // === Newsletter ===
  | {
      category: "NEWSLETTER_PENDING" | "NEWSLETTER_CONFIRMED" | "NEWSLETTER_UNSUBSCRIBED";
      payload: { email: string; locale?: "fr" | "en" };
    }
  // === Tour France IA (2026-10-29) : salon « Tour » ===
  // 🔴 MINIMISÉES : la ville du référentiel (ou « ville hors liste »), des nombres, un booléen.
  // Jamais de nom, d'e-mail, de téléphone, d'IP ni de ville saisie. Envoyées APRÈS la réponse
  // par `features/tour-de-france/alertes.ts`. `villeCle` nul = ville hors liste (pas de fiche).
  | {
      category: "TOUR_DEMANDE_RECUE";
      payload: {
        ville: string;
        villeCle: string | null;
        comptees: number;
        seuil: number;
        compte: boolean;
      };
    }
  | {
      category: "TOUR_VILLE_OUVERTE";
      payload: { ville: string; villeCle: string; comptees: number; seuil: number };
    }
  // === Guide IA (lot L2, 2026-09-24) ===
  //
  // `email` est TOUJOURS masqué à l'appel (`redactEmail`, ADR 0010) : le hub
  // n'a pas à apprendre une adresse en clair pour dire qu'un guide est parti.
  | {
      category: "GUIDE_REQUESTED";
      payload: {
        email: string;
        locale: "fr" | "en";
        source: string;
        lettre:
          | "inscrite"
          | "deja-abonnee"
          | "reinscription-proposee"
          | "opposition-maintenue"
          | "opposee"
          | "non-demandee";
        envoi: string;
        nouvelle: boolean;
      };
    }
  // Récapitulatif QUOTIDIEN : des nombres, jamais une adresse.
  | {
      category: "GUIDE_RECAP";
      payload: {
        demandes: number;
        envois: number;
        clics: number;
        enAttente: number;
        inscriptionsLettre: number;
      };
    }
  // === Booking interne (existant) ===
  | {
      category: "BOOKING_CREATED";
      payload: {
        bookingId: string;
        contactName?: string;
        contactEmail?: string;
        serviceType: string;
        bookingDate?: string;
      };
    }
  | {
      category: "BOOKING_CANCELLED";
      payload: { bookingId: string; reason?: string; cancelledBy?: string };
    }
  | {
      category: "OPTION_POSTED";
      payload: { bookingId: string; expiresAt?: string };
    }
  | {
      category: "OPTION_CONFIRMED";
      payload: { bookingId: string; admin?: string };
    }
  | {
      category: "OPTION_REFUSED";
      payload: { bookingId: string; admin?: string; reason?: string };
    }
  | {
      category: "OPTION_EXPIRED";
      payload: { bookingId: string };
    }
  // === Calendly (Chantier 3) ===
  | {
      // `CLIENT_CALL_BOOKED` = même payload, catégorie SÉPARÉE (décision Will
      // 15/10) : la réservation d'un CLIENT part au salon « Clients » avec tout
      // le détail ; celle d'un candidat apporteur ou d'un formateur reste dans
      // 📅 Calendly. Le choix se fait au point d'appel
      // (`categorieAlerteCalendly`, `server/calendly/categorie-alerte.ts`).
      category: "CALENDLY_INVITEE_CREATED" | "CLIENT_CALL_BOOKED";
      payload: {
        eventUri: string;
        inviteeEmail: string;
        inviteeName: string;
        /** ISO si connu, sinon texte libre (« (voir mail Calendly) »). */
        eventStartTime: string;
        eventName: string;
        /**
         * Format du rendez-vous — `telephone`, `visio`, `sur_place` ou `inconnu`.
         *
         * Optionnel parce que DEUX émetteurs alimentent cette catégorie
         * (`discover.ts` et `POST /api/calendly/client-event`) et qu'ils ne
         * disposent pas de la même information : la capture depuis /appel n'a
         * pas encore vu la charge Calendly. Le rendre obligatoire forcerait
         * l'émetteur qui ne sait pas à inventer une valeur.
         */
        format?: string;
        /**
         * Le lieu : lien de réunion pour une visio, numéro pour un appel.
         *
         * 🔴 Il MANQUAIT. L'alerte annonçait « Format : Visio » sans donner le
         * lien — il fallait ouvrir la console pour l'obtenir, à l'heure du
         * rendez-vous. Une alerte qui nomme un canal sans donner le moyen de
         * l'emprunter oblige à un détour qu'elle était censée éviter.
         */
        lieu?: string;
        pageUrl?: string;
        utmSource?: string;
        utmCampaign?: string;
        utmMedium?: string;
        /** Champs enrichis depuis l'API Calendly (2026-08-09). */
        inviteePhone?: string;
        cancelUrl?: string;
        /** Réponses libres du formulaire Calendly (hors téléphone), « Q : R » concaténées. */
        answersText?: string;
        /**
         * Type classé du rendez-vous (2026-10-04, lot L3) — `diagnostic`,
         * `echange_projet`, `apporteur`, `salon`, `autre`. Facultatif : un
         * payload d'avant se classe par `eventName` (`format.ts`).
         */
        typeRendezVous?: string;
        /** Service choisi pour un échange projet (« Formation »…), s'il est connu. */
        besoin?: string;
      };
    }
  | {
      // `CLIENT_CALL_CANCELED` : même payload, pour l'annulation d'un CLIENT
      // (décision Will 15/10, cf. `CLIENT_CALL_BOOKED`).
      category: "CALENDLY_INVITEE_CANCELED" | "CLIENT_CALL_CANCELED";
      payload: {
        eventUri: string;
        inviteeEmail: string;
        /**
         * Le MOTIF ÉCRIT par la personne qui annule (`cancellation.reason` de
         * l'API Calendly v2). Absent quand elle n'a rien écrit.
         */
        reason?: string;
        /** Nom de la personne qui a annulé (`cancellation.canceled_by`). */
        canceledBy?: string;
        /** `invitee` ou `host` (`cancellation.canceler_type`). */
        cancelerType?: string;
        /**
         * Annulé par la page du site (lien de la personne). Calendly affiche alors
         * « hôte », car l'appel part avec notre jeton, et refuse tout motif.
         */
        annuleDepuisLeSite?: boolean;
        /** Annulé d'office par le site : adresse interdite de réservation. */
        annuleCarInterdit?: boolean;
        inviteePhone?: string;
        typeRendezVous?: string;
        // Ajoutés le 2026-08-09 : une annulation qui ne dit ni QUI ni QUAND
        // oblige à ouvrir la console pour comprendre de quel RDV il s'agit.
        inviteeName?: string;
        eventName?: string;
        eventStartTime?: string;
      };
    }
  | {
      // `CLIENT_CALL_RESCHEDULED` : même payload, pour le report d'un CLIENT
      // (décision Will 15/10, cf. `CLIENT_CALL_BOOKED`).
      category: "CALENDLY_INVITEE_RESCHEDULED" | "CLIENT_CALL_RESCHEDULED";
      payload: {
        eventUri: string;
        inviteeEmail: string;
        oldStart: string;
        newStart: string;
        inviteeName?: string;
        eventName?: string;
        inviteePhone?: string;
        typeRendezVous?: string;
        format?: string;
        lieu?: string;
        cancelUrl?: string;
      };
    }
  // === Chatbot : lead capturé et question escaladée (décision Will 15/10) ===
  // Partaient en `sendTelegram` legacy → `MONITORING_ALERT`, silencieux et
  // noyés dans 🔔 Système. Ce sont des CLIENTS : salon « Clients ».
  | {
      category: "CHATBOT_LEAD_CAPTURED";
      payload: {
        submissionId: string;
        contactName: string;
        contactEmail: string;
        contactPhone?: string;
        companyName?: string;
        /** Le besoin résumé dans la conversation, en entier. */
        message?: string;
        submittedAt?: string;
      };
    }
  | {
      category: "CHATBOT_ESCALATION";
      payload: {
        escalationId: string;
        /** La question posée, en entier. */
        question: string;
        /** Contexte de la conversation transmis par le bot. */
        contexte?: string;
        contactEmail?: string;
        submittedAt?: string;
      };
    }
  // === Réponse entrante d'un candidat apporteur (2026-09-27) ===
  // Relevée dans la boîte Zoho Mail par le passage `reponses-entrantes` : la
  // personne a répondu à son invitation, ses rappels viennent de s'arrêter.
  // Ni adresse ni extrait : le nom, l'objet, et le lien vers la fiche.
  | {
      category: "APPORTEUR_REPLIED";
      payload: {
        submissionId: string;
        contactName: string;
        subject: string;
        /** ISO 8601. */
        receivedAt: string;
      };
    }
  // === Réponse reçue d'un candidat EMPLOI (lot L3, 2026-10-07) ===
  // Relevée dans la boîte Zoho Mail par le passage
  // `formation-crons.reponses-entrantes-candidatures` — monde « emploi », distinct
  // de `APPORTEUR_REPLIED` (jamais d'alerte commune aux deux mondes). Ni nom,
  // ni objet, ni adresse, ni extrait : le poste et le lien vers la fiche.
  | {
      category: "CANDIDAT_REPLIED";
      payload: {
        applicationId: string;
        offerTitle: string;
        /** ISO 8601. */
        receivedAt: string;
      };
    }
  // === Formateur indépendant : dossier envoyé, à vérifier (lot L-ENV, F11) ===
  // 🔴 MINIMISÉE : ni nom, ni adresse, ni IBAN, ni numéro d'entreprise. Un
  // identifiant court, la couleur du registre, le lien de la console.
  | {
      category: "TRAINER_DOSSIER_RECU";
      payload: {
        trainerId: string;
        registre: "vert" | "orange" | "rouge" | "muet";
      };
    }
  // === Questionnaire avant audit (2026-10-26) : salon « Questionnaire audit » ===
  // 🔴 MINIMISÉES (ADR 0010) : la société, le prénom et l'initiale seulement, des nombres, un
  // motif sans adresse, un chemin RELATIF de la console. Ni adresse, ni nom complet, ni réponse.
  // Envoyées UNIQUEMENT par le balayage du worker (`features/questionnaire-preaudit/suivi.ts`).
  | {
      category: "QUESTIONNAIRE_PREAUDIT_REPONSE";
      payload: QuestionnairePreauditTelegram;
    }
  | {
      category: "QUESTIONNAIRE_PREAUDIT_SUIVI";
      payload: QuestionnairePreauditTelegram;
    }
  // === Formateur indépendant : pièce déposée depuis son espace (lot E, F42) ===
  // 🔴 MINIMISÉE : ni nom, ni fichier. Un identifiant de fiche et le type de pièce.
  | {
      category: "TRAINER_PIECE_DEPOSEE";
      payload: {
        trainerId: string;
        type: string;
      };
    }
  // === Formateur indépendant : demande de changement d'IBAN ou d'adresse (lot E, M12) ===
  // 🔴 MINIMISÉE : jamais l'IBAN, ni l'adresse, ni le nom. Des identifiants et la nature.
  | {
      category: "TRAINER_CHANGEMENT_DEMANDE";
      payload: {
        trainerId: string;
        demandeId: string;
        nature: "iban" | "adresse";
      };
    }
  // === Formateur indépendant : réponse reçue par e-mail (lot CAMP-4) ===
  // 🔴 MINIMISÉE : ni nom, ni objet, ni adresse. Un identifiant court et l'heure.
  | {
      category: "FORMATEUR_REPLIED";
      payload: {
        trainerId: string;
        /** ISO 8601. */
        receivedAt: string;
      };
    }
  // === Candidat emploi : effacement de SON dossier en un clic (2026-10-11) ===
  // Depuis le lien « Supprimer ma candidature » de nos e-mails. Le dossier
  // n'existe plus : ni lien vers la fiche, ni nom — le poste et l'heure.
  | {
      category: "CANDIDAT_SELF_ERASED";
      payload: {
        offerTitle: string;
        /** ISO 8601. */
        erasedAt: string;
      };
    }
  // === Reply admin (Chantier 5) ===
  | {
      category: "ADMIN_REPLIED_TO_SUBMISSION";
      payload: {
        submissionId: string;
        replyId: string;
        repliedBy: string;
        toEmail: string;
        subject: string;
      };
    }
  // === Ops / infra ===
  | {
      category: "DEPLOY_SUCCESS" | "DEPLOY_FAILED" | "CONTROLE_MISE_EN_LIGNE";
      /**
       * Contexte ajouté le 2026-07-29 avec le premier émetteur réel de ces
       * catégories (`api/internal/deploy-notify`, appelé par GitHub Actions).
       * Un SHA seul ne dit pas quoi regarder quand une alerte tombe la nuit :
       * la branche, l'auteur, le sujet du commit et le lien vers le run sont
       * ce qui permet de décider en dix secondes s'il faut se lever.
       */
      payload: {
        sha: string;
        duration?: number;
        error?: string;
        branch?: string;
        actor?: string;
        subject?: string;
        runUrl?: string;
      };
    }
  | {
      /** P-mesure-5 : alerte GRAVE du pilotage SEO (clé stable, texte fixe : aucune donnée personnelle). */
      category: "SEO_ALERTE_GRAVE";
      payload: { cle: string; titre: string; quoi: string; action: string; lien?: string };
    }
  | {
      category: "BACKUP_SUCCESS" | "BACKUP_FAILED";
      payload: { type: string; size?: number; error?: string };
    }
  | {
      category: "INCIDENT_DETECTED";
      payload: {
        title: string;
        url?: string;
        statusCode?: number;
        error?: string;
        userId?: string;
      };
    }
  | {
      category: "SECURITY_ALERT";
      payload: { kind: string; ip?: string; details: Record<string, unknown> };
    }
  | {
      category: "STRIPE_EVENT";
      payload: { eventType: string; objectId?: string; amount?: number };
    }
  | {
      category: "STRIPE_WEBHOOK_SIGNATURE_FAIL";
      payload: { ip?: string };
    }
  | {
      category: "MONITORING_ALERT";
      payload: { kind: string; details: Record<string, unknown> };
    }
  // === Synchro CRM (lot L5) ===
  //
  // Une seule catégorie pour les QUATRE anomalies de la synchro, et pas une par
  // anomalie : c'est `kind` qui distingue, ce qui permet de router, de dédupliquer
  // et de couper les quatre d'un seul geste. L'anti-bruit vit au call-site
  // (`crm-sync/alerts.ts`) sous forme de clé de dédup HORAIRE par `kind` — une
  // synchro en panne produit une alerte par heure, pas une par ligne.
  | {
      category: "CRM_SYNC_ALERT";
      payload: {
        kind: CrmSyncAlertKind;
        /** Volume concerné (backlog, nombre de sources sans ligne d'outbox…). */
        count?: number;
        /** Message d'erreur ou précision libre. */
        detail?: string;
        /** Référence de l'enregistrement source, pour un abandon unitaire. */
        subjectRef?: string;
      };
    }
  // === Incidents de données (conformité RGPD, 2026-10-11) ===
  //
  // 🔴 AUCUN CONTENU SAISI DANS CE PAYLOAD, ET C'EST DÉLIBÉRÉ. La description
  // d'un incident peut décrire des personnes (elle est chiffrée en base pour
  // cette raison) ; Telegram est un canal tiers. Le numéro, le palier et
  // l'échéance suffisent à agir ; le reste se lit dans la console.
  | {
      category: "DATA_INCIDENT_ALERT";
      payload: {
        numero: number;
        palier: PalierAlerteIncident;
        /** Échéance des 72 h (ISO 8601). */
        echeance: string;
      };
    }
  // === Réponse écrite à la main qui n'est pas arrivée (lot L4b, 2026-12) ===
  //
  // 🔴 AUCUNE DONNÉE PERSONNELLE DANS CE PAYLOAD : ni adresse, ni nom, ni objet, ni extrait.
  // Seuls un identifiant de demande (pour le lien console), un libellé de catalogue (« Audit IA »),
  // la nature du problème et deux dates. Le détail se lit dans la console.
  | {
      category: "REPONSE_NON_REMISE";
      payload: {
        submissionId: string;
        /** Libellé de catalogue du type de demande (jamais un champ saisi). */
        typeDemande?: string;
        nature: NatureReponseNonRemise;
        /** Date d'envoi de la réponse (ISO 8601). */
        envoyeeLe?: string;
        /** Date de réception de la demande (ISO 8601). */
        recueLe?: string;
      };
    }
  // === Pièce à contresigner : le client vient de signer (devis par lien, etc.) ===
  //
  // 🔴 AUCUNE DONNÉE PERSONNELLE (ADR 0010) : `texte` est composé par l'appelant de libellé,
  // numéros de pièce/devis, code de partie et parties restantes — jamais de nom ni d'adresse.
  | {
      category: "PIECE_A_CONTRESIGNER";
      payload: { texte: string };
    }
  // === Réponse reçue d'une personne qui a écrit par le site (lot L5c, 2026-12) ===
  //
  // 🔴 AUCUNE DONNÉE PERSONNELLE DANS CE PAYLOAD : ni nom, ni initiale, ni adresse, ni objet, ni
  // extrait. Un identifiant de demande (lien console), un libellé de catalogue (« Audit IA »),
  // l'état commercial (Prospect / Client) et deux dates. Le message se lit dans la console.
  | {
      category: "CONTACT_REPLIED";
      payload: {
        submissionId: string;
        /** Libellé de catalogue du type de demande (jamais un champ saisi). */
        typeDemande?: string;
        /** Date de réception de la demande (ISO 8601). */
        recueLe?: string;
        /** Date de réception de la réponse (ISO 8601). */
        receivedAt: string;
        /** Option d'appel en cours : heure (ISO 8601) avant laquelle on ne rappelle pas le client. */
        pasRappelerAvant?: string;
        /** Prospect tant qu'aucun devis n'est accepté. */
        etat: "prospect" | "client";
      };
    };

/**
 * Pourquoi une réponse n'est pas arrivée. `retardee` : plusieurs rebonds mous espacés de plus de
 * 24 h (boîte pleine qui dure).
 */
export type NatureReponseNonRemise =
  "adresse-inexistante" | "refusee" | "indesirable" | "echec" | "incertain" | "retardee";

/**
 * Le moment de l'alerte : la déclaration, puis les rappels tant que la décision
 * CNIL n'est pas prise (48 h, 24 h, 6 h restantes, puis délai dépassé).
 */
export type PalierAlerteIncident = "declare" | "48h" | "24h" | "6h" | "depasse";

/**
 * Les anomalies que la synchro sait signaler.
 *
 *  · `gave_up`          — une ligne d'outbox est DÉFINITIVEMENT abandonnée
 *                         (refus 422 du CRM ou plafond de tentatives). C'est un
 *                         lead qui n'arrivera jamais sans intervention humaine.
 *  · `backlog`          — la file dépasse le seuil ferme du plan (50).
 *  · `reconcile_gap`    — le batch quotidien a trouvé des enregistrements
 *                         SOURCE sans ligne d'outbox (la fenêtre post-commit).
 *  · `reconcile_failed` — le batch lui-même a échoué. Sans cette alerte, la
 *                         garantie quotidienne s'éteindrait en silence.
 */
export type CrmSyncAlertKind =
  | "gave_up"
  | "backlog"
  | "reconcile_gap"
  | "reconcile_failed"
  // Le balayage d'abonnés a atteint son plafond : la correspondance par
  // empreinte n'est plus exhaustive — un optout CRM peut être raté.
  | "scan_capped"
  // Réseau apporteurs (V2-24), dédoublonnées PAR JOUR : panne du canal (arrêt du passage),
  // ou envoi propre à un apporteur à vérifier (refus, anomalie, retrait).
  | "reseau_canal"
  | "reseau_refus";

export type NotificationCategory = NotificationEvent["category"];

/** Argument complet passé à `notify()`. */
export type NotifyInput<C extends NotificationCategory = NotificationCategory> = Extract<
  NotificationEvent,
  { category: C }
> & {
  /** Override severity (sinon utilise la valeur du routing par défaut). */
  severity?: NotificationSeverity;
  /** Override channels (sinon utilise le routing par défaut). */
  channels?: NotificationChannel[];
  /** Clé de déduplication Redis. Empêche un doublon dans le TTL. */
  dedupKey?: string;
  /** TTL dedup en secondes (défaut 300). */
  dedupTtlSec?: number;
  /** Bypass le rate-limit par catégorie. */
  force?: boolean;
  /** Forcer le mode synchrone (sinon dispatch selon severity). */
  sync?: boolean;
};

/** Le doublon d'une demande de client : conversation privée Telegram et e-mail instantané. */
export interface DoublonsClient {
  prive: "sent" | "skipped" | "failed" | "deduped";
  email: "queued" | "skipped" | "failed" | "deduped";
}

/** Résultat de `notify()` — soft-fail, jamais de throw. */
export interface NotifyResult {
  ok: boolean;
  deduped?: boolean;
  rateLimited?: boolean;
  /** Présent pour une demande de client, en envoi synchrone (14/11/2026). */
  doublons?: DoublonsClient;
  channels: Partial<Record<NotificationChannel, "sent" | "queued" | "skipped" | "failed">>;
}

/** Charge des 2 catégories du questionnaire avant audit (2026-10-26). Voir l'ADR 0010. */
export interface QuestionnairePreauditTelegram {
  readonly evenement: "reponse" | "invitation" | "relance" | "arret" | "retenu";
  /** Essai depuis la console : préfixe « ESSAI · ». */
  readonly essai?: boolean;
  readonly societe: string;
  /** « Flora P. » (prénom + initiale, `prenomEtInitiale`). */
  readonly qui?: string;
  readonly parcours?: "dirigeant" | "collaborateur" | "referent_it";
  readonly recues?: number;
  /** `null` : inconnu tant que le dirigeant n'a pas répondu (« ? »). */
  readonly attendues?: number | null;
  readonly dirigeantARepondu?: boolean;
  readonly rang?: number;
  /** Motif SANS adresse (arrêt, retenue). */
  readonly motif?: string;
  /** Texte pré-formaté : « mer. 4 nov. à 9 h 30 », « 27/10, 30/10, 04/11 ». */
  readonly prochaine?: string;
  /** Chemin RELATIF de la console, rendu par `lienConsole`. */
  readonly chemin: string;
}
