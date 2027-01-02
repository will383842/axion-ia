import { createEnv } from "@t3-oss/env-nextjs";
import { z } from "zod";

export const env = createEnv({
  server: {
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    // Interrupteur des encarts de parrainage du blog (Finom, BoursoBank, Systeme.io). "off" les éteint ; absent = allumés.
    PARRAINAGE_BLOC: z.enum(["on", "off"]).optional(),
    DATABASE_URL: z.string().url().optional(),
    DIRECT_URL: z.string().url().optional(),
    REDIS_URL: z.string().url().optional(),

    // Sprint 15 fix Fork 3 C3-3 : superRefine en prod (min 32, refuse dev_*).
    AUTH_SECRET: z
      .string()
      .min(32)
      .optional()
      .superRefine((val, ctx) => {
        if (process.env.NODE_ENV !== "production") return;
        if (!val) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "AUTH_SECRET is required in production",
          });
          return;
        }
        if (val.startsWith("dev_") || val.startsWith("dev-")) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "AUTH_SECRET must not start with 'dev_' in production",
          });
        }
      }),
    AUTH_URL: z.string().url().optional(),
    // Console : double authentification exigée des super_admin et admin. Absent = non.
    ADMIN_2FA_OBLIGATOIRE: z.enum(["true", "false"]).optional(),
    // Console : durée maximale depuis la connexion, en heures (1 à 720). Absent :
    // 30 jours d'inactivité, comme avant. Valeur mal écrite : refusée par cette
    // validation ; là où elle n'est pas jouée, elle est ignorée.
    ADMIN_SESSION_MAX_HEURES: z
      .string()
      .regex(/^[1-9]\d*$/)
      .refine((v) => Number(v) <= 720, "720 heures au plus.")
      .optional(),

    // Segment d'URL de l'admin (cf. src/lib/admin-path.ts ; fallback dev
    // `admin-dev-x7k2n9`). Optionnel.
    // NB : décision Will 2026-06-05 — validation assouplie (l'ancien durcissement
    // OWASP P2 imposait min(16) + refus du fallback dev en prod pour cacher l'admin
    // du brute-force). Compromis ASSUMÉ : URL d'admin simple/mémorisable >
    // obfuscation. Protection restante = mot de passe + rate-limit + lockout /login.
    // ⚠️ Si tu poses `ADMIN_URL_PREFIX=admin-dev-x7k2n9` (valeur publique du repo),
    // l'URL de login est connue de tous → repose uniquement sur le mot de passe.
    ADMIN_URL_PREFIX: z.string().min(1).optional(),
    // Kit réseaux : liens de la fiche Google OFFICIELLE d'Axion-IA.com. Vides par défaut : tant que
    // `equipe.kit_google_fiche_officielle` est éteint OU le lien de la fiche vide, l'apporteur ne voit rien de Google.
    GOOGLE_FICHE_OFFICIELLE_URL: z.string().optional(),
    GOOGLE_FICHE_AVIS_URL: z.string().optional(),
    ADMIN_EMAIL: z.string().email().optional(),

    SMTP_HOST: z.string().default("localhost"),
    SMTP_PORT: z.coerce.number().int().positive().default(2525),
    // 🔴 Audit du 2026-08-16 — ces deux variables n'étaient déclarées NULLE
    // PART, alors qu'elles décident à elles seules si la production parle à
    // Zoho en TLS authentifié ou retombe sur `localhost:2525` en clair (cf.
    // `assertTransportUtilisable` dans `src/lib/email/client.ts`).
    //
    // Volontairement `.optional()` et NON requises en production : le dev et
    // les tests tournent sans, et surtout une exigence bloquante ici ferait
    // échouer le BOOT du conteneur si les variables portaient un autre nom côté
    // Coolify — on transformerait un défaut d'e-mail en panne de site. Le refus
    // dur vit dans `client.ts`, au moment de l'envoi. Les déclarer ici les rend
    // typées, documentées, et visibles de quiconque lit la configuration.
    SMTP_USER: z.string().optional(),
    SMTP_PASS: z.string().optional(),
    // 🔴 Le defaut valait `noreply@axion-ia.com` jusqu'au 2026-08-31, et la
    // variable n'est posee nulle part : c'est donc ce defaut qui signait tous
    // les envois. Le referentiel e-mail (§3.2) l'interdit, et `client.ts`
    // refuse desormais activement toute adresse en `noreply@` (repli + log).
    // Le defaut est aligne ici pour que les deux disent la meme chose.
    SMTP_FROM_ADDRESS: z.string().email().default("contact@axion-ia.com"),
    SMTP_FROM_NAME: z.string().default("Axion-IA.com"),
    SMTP_FROM_MARKETING: z.string().email().default("news@axion-ia.com"),
    PMTA_API_URL: z.string().url().optional(),
    PMTA_API_KEY: z.string().optional(),
    MAILWIZZ_API_URL: z.string().url().optional(),
    MAILWIZZ_API_KEY: z.string().optional(),

    // ── Synchro sortante vers Axion CRM Pro (lot L2, 2026-08-14) ───────────
    // Drapeau MAÎTRE : tant qu'il ne vaut pas exactement "true", aucune ligne
    // d'outbox n'est écrite et aucun appel réseau n'est émis — le site se
    // comporte EXACTEMENT comme avant le lot. Rollback = repasser à "false".
    // Optionnelles toutes les quatre : un site sans CRM doit démarrer.
    CRM_SYNC_ENABLED: z.enum(["true", "false"]).optional(),
    // ── Gabarits d'articles de blog (chantier gabarits-articles, PR S1) ─────
    // Éteint par défaut : SEULE la valeur exacte "true" allume les nouveaux
    // gabarits (lue par `gabaritsV2Actifs()`, côté serveur, à chaque rendu).
    // Toute autre valeur = pages actuelles, balisage identique.
    BLOG_GABARITS_V2: z.enum(["true", "false"]).optional(),
    // ── Chantier visio (PR 4, 2026-09-29) — balayage du dossier client ──────
    // Lu par le WORKER seulement. Le worker et son entrée répétable tournent
    // TOUJOURS (ils portent l'enregistreur : clôture d'office, purges, témoin de
    // clé) ; absent ou "false", seul le passage « dossier client » est sauté
    // (`visio-balayage-worker.ts`). Passé à "true" après la reprise réelle de
    // l'historique Calendly.
    DOSSIER_BALAYAGE_ENABLED: z.enum(["true", "false"]).optional(),
    // E-mails écrits à la main depuis la console (lot I4). ABSENT = ÉTEINT : actif
    // SEULEMENT si "true". Rien ne lit encore ces trois variables (fiche F5).
    // Le nom d'expéditeur réel se pose dans la configuration du serveur, jamais
    // dans le dépôt.
    EMAIL_MANUEL_ACTIF: z.enum(["true", "false"]).optional(),
    EMAIL_MANUEL_NOM_EXPEDITEUR: z.string().min(1).max(100).default("Axion-IA.com"),
    EMAIL_MANUEL_SIGNATURE: z.string().min(1).max(200).default("L'équipe Axion-IA.com"),
    // Dégel des 4 générateurs annexes de pages ville (écosystème, secteurs, FAQ
    // étendue, cas d'usage), gelés par défaut : aucune page ne lit leurs tables.
    // Actif SEULEMENT si "true" (villes/generateurs-annexes-geles.ts).
    VILLES_GENERATEURS_ANNEXES_ACTIFS: z.enum(["true", "false"]).optional(),
    // Porte qualité des contenus EN OBSERVATION (Q7) : le worker note chaque contenu généré et écrit
    // son verdict, sans rien bloquer. Actif SEULEMENT si "true" ; absent = éteint. Lu par le WORKER.
    CONTENT_PORTE_OBSERVATION: z.enum(["true", "false"]).optional(),
    // Fiche prospect créée toute seule à la réservation d'un rendez-vous Calendly
    // de la liste blanche (décision de Will, 24/10/2026). Lu par le WORKER (balayage).
    // Actif SEULEMENT si "true" (comme DOSSIER_BALAYAGE_ENABLED) ; "essai" = à blanc
    // (journal de ce qui serait fait, rien d'écrit) ; absent ou "false" = coupé.
    // ⚠️ La fiche auto tourne DANS le balayage du dossier client : elle ne fait rien si
    // DOSSIER_BALAYAGE_ENABLED n'est pas "true" (visio-balayage-worker.ts), quel que
    // soit DOSSIER_FICHE_AUTO. Il faut donc les DEUX, plus DOSSIER_FICHE_AUTO_DEPUIS.
    // Sans DOSSIER_FICHE_AUTO_DEPUIS (date ISO d'activation) : rien n'est traité, et
    // le stock créé avant cette date reste à classer à la main.
    DOSSIER_FICHE_AUTO: z.enum(["true", "false", "essai"]).optional(),
    DOSSIER_FICHE_AUTO_DEPUIS: z.string().optional(),
    // Fiche prospect depuis une DEMANDE écrite (2026-11-04, `fiche-demande.ts`) : même mécanique que
    // DOSSIER_FICHE_AUTO, même balayage (DOSSIER_BALAYAGE_ENABLED exigé). ABSENT = COUPÉ ; "essai" =
    // à blanc. Ne l'ouvrir qu'APRÈS la preuve que la colonne `submissions.fiche_client_id` existe.
    // DOSSIER_FICHE_DEMANDE_DEPUIS (date ISO) absente : rien n'est traité.
    DOSSIER_FICHE_DEMANDE: z.enum(["true", "false", "essai"]).optional(),
    DOSSIER_FICHE_DEMANDE_DEPUIS: z.string().optional(),
    // Lot OPCO A8 — envoi du dossier prêt à déposer à l'entreprise et relances.
    // Lu par le site ET le worker. Absent : ACTIF (hors tests) ; "false" coupe
    // tout (envoi automatique, bouton, relances, réponses par lien).
    OPCO_SUIVI_ENTREPRISE_ENABLED: z.enum(["true", "false"]).optional(),
    // Questionnaire de pré-audit (2026-10-24) : dépôt, essai et envoi par clic de Will. ABSENT =
    // ÉTEINT. L'envoi RÉEL exige en plus les deux mentions de la notice RGPD ci-dessous.
    QUESTIONNAIRE_AVANT_AUDIT_ENABLED: z.enum(["true", "false"]).optional(),
    QUESTIONNAIRE_PREAUDIT_RGPD_CONTACT: z.string().optional(),
    QUESTIONNAIRE_PREAUDIT_RGPD_CONSERVATION: z.string().optional(),
    // Suivi du questionnaire (2026-10-26) : relances, confirmations, salon Telegram. Lus par
    // le WORKER. ABSENT = ÉTEINT ; "true" allume ; "essai" calcule sans rien écrire ni envoyer.
    // Texte libre (revue du 25/10) : une valeur mal saisie ne fait JAMAIS planter app ni worker ;
    // seules « true » et « essai » allument (`drapeaux-suivi.ts`), tout le reste éteint.
    QUESTIONNAIRE_RELANCES_ENABLED: z.string().optional(),
    QUESTIONNAIRE_CONFIRMATIONS_ENABLED: z.string().optional(),
    QUESTIONNAIRE_TELEGRAM_ENABLED: z.string().optional(),
    // Suivi des ouvertures du questionnaire (2026-10-27), lus par le SITE. ABSENT = ÉTEINT ; seule
    // « true » allume (`ouvertures.ts`). Texte libre pour la même raison que ci-dessus.
    //   · SUIVI_ENABLED : la page note ses ouvertures, la fiche les affiche avec l'avancée, le
    //     super-administrateur lit un brouillon (tracé) ;
    //   · SUIVI_NOTICE_VISIBLE : ne commande QUE le texte d'information de la page.
    QUESTIONNAIRE_SUIVI_ENABLED: z.string().optional(),
    QUESTIONNAIRE_SUIVI_NOTICE_VISIBLE: z.string().optional(),
    // Copie complète des réponses d'un questionnaire (super-administrateur) : ABSENT = ÉTEINT.
    QUESTIONNAIRE_EXPORT_COMPLET_ENABLED: z.string().optional(),
    // Alerte Telegram du Tour France IA (2026-10-29) : nouvelle mini-demande et ville qui atteint
    // 5 demandes comptées. Lu par le SITE (`features/tour-de-france/alertes.ts`). ⚠️ EXCEPTION à la
    // convention du dépôt (absent = éteint) : ici ABSENT = ALLUMÉ, seule la valeur "false" éteint
    // (décision de Will). Texte libre : une valeur mal saisie ne fait jamais planter l'application.
    // Le salon se règle par `TELEGRAM_CHAT_ID_TOUR` (lu par `process.env`, comme les autres salons).
    TOUR_TELEGRAM_ENABLED: z.string().optional(),
    // Réseau d'apporteurs : validation d'une entreprise par rendez-vous (future règle du contrat
    // 2.8). Lu par le SITE et le WORKER (`apporteurs-reseau/interrupteur-rendez-vous.ts`). ABSENT =
    // ÉTEINT ; seule « true » allume. Texte libre : une valeur mal saisie ne fait jamais planter
    // l'application. Lot 2 (2026-11-25) : rien ne le lit encore.
    APPORTEURS_VALIDATION_RDV: z.string().optional(),
    // Lien de réservation personnel d'une déclaration (`/rdv/<code>`). ABSENT = ÉTEINT ; seule « true » allume.
    // Lu par le SITE et le WORKER (`apporteurs-reseau/interrupteur-lien-reservation.ts`).
    APPORTEURS_LIEN_RESERVATION_ENABLED: z.string().optional(),
    // Espace apporteur : page « Mes commissions » (lecture seule) et route de téléchargement des
    // factures. Lu par le SITE (`apporteurs-reseau/interrupteur-mes-commissions.ts`). ABSENT =
    // ÉTEINT ; seule « true » allume. Texte libre : une valeur mal saisie ne fait jamais planter.
    APPORTEUR_MES_COMMISSIONS_ENABLED: z.string().optional(),
    // Challenges d'apporteurs (invitation libre) : absents = éteints, valeur exacte "true".
    // Nouveau dessin de la console apporteurs (lot 6-H1) : absent = éteint, valeur exacte "true".
    APPORTEUR_CONSOLE_DESSIN_ENABLED: z.string().optional(),
    APPORTEUR_CHALLENGES_CONSOLE_ENABLED: z.string().optional(),
    APPORTEUR_CHALLENGES_ESPACE_ENABLED: z.string().optional(),
    // Constat des primes de challenge (worker, étape « challenges-constat ») : absent = éteint, valeur exacte "true".
    APPORTEUR_CHALLENGES_PRIMES_ENABLED: z.string().optional(),
    // Annonce d'un challenge par e-mail (worker, étape « annonce-challenge ») : absent = éteint, valeur exacte "true".
    APPORTEUR_CHALLENGES_ANNONCE_ENABLED: z.string().optional(),
    // E-mails de réservation à l'apporteur (accusé de déclaration, rappel des 10 jours, fin de réservation) : absent = éteint, valeur exacte "true". À poser sur le site ET le worker.
    APPORTEURS_DECLARATION_EMAILS_ENABLED: z.string().optional(),
    // Déclarés pour être documentés (#2464, point 26) ; leur COMPORTEMENT n'est pas changé : ils
    // restent lus par `process.env`, absents = éteints, seule « true » allume. Texte libre.
    // APPORTEURS_EMAIL_REFUS : site (à allumer APRÈS le worker, cf. `refus-annonce.ts`).
    APPORTEURS_EMAIL_REFUS: z.string().optional(),
    // APPORTEURS_EMAIL_PRIME_VALIDEE_ENABLED : site, ÉTEINT (cf. `interrupteur-email-prime-validee.ts`).
    APPORTEURS_EMAIL_PRIME_VALIDEE_ENABLED: z.string().optional(),
    // APPORTEURS_CONTACT_AUTO : site ET worker, éteinte par défaut, seule la valeur exacte « true »
    // allume l'envoi automatique « m'a parlé de vous » (`apporteurs-reseau/contact-auto.ts`).
    APPORTEURS_CONTACT_AUTO: z.string().optional(),
    // APPORTEURS_PURGE_RGPD : worker (`apporteurs-reseau/purge-rgpd.ts`).
    // décision de Will du 03/12/2026 : ne jamais poser APPORTEURS_PURGE_RGPD, ni "essai" ni "appliquer" (aucun effacement automatique des pièces ; une demande d'effacement alerte Will, qui décide).
    APPORTEURS_PURGE_RGPD: z.string().optional(),
    // APPORTEUR_CHANGEMENT_IBAN_ENABLED : site (cf. `interrupteur-changement-iban.ts`).
    APPORTEUR_CHANGEMENT_IBAN_ENABLED: z.string().optional(),
    // APPORTEUR_ENCAISSEMENT_REJETE_ENABLED : site et worker, éteint par défaut (`facturation.ts`).
    APPORTEUR_ENCAISSEMENT_REJETE_ENABLED: z.string().optional(),
    // APPORTEUR_PRIMES_SUR_FACTURE_ENABLED : site et worker, éteint par défaut.
    APPORTEUR_PRIMES_SUR_FACTURE_ENABLED: z.string().optional(),
    // APPORTEUR_PRIMES_ACCORD_FACTURE_ENABLED : accord « faites la facture de ma prime », site et worker, éteint.
    APPORTEUR_PRIMES_ACCORD_FACTURE_ENABLED: z.string().optional(),
    // APPORTEUR_CARTE_VISITE_ENABLED et APPORTEUR_SUPPORTS_FICHES_ENABLED : site, éteints par défaut.
    APPORTEUR_CARTE_VISITE_ENABLED: z.string().optional(),
    APPORTEUR_SUPPORTS_FICHES_ENABLED: z.string().optional(),
    // APPORTEUR_KIT_RESEAUX_ENABLED : site, éteint par défaut (4e famille « Mon kit réseaux » de « Mes supports »).
    APPORTEUR_KIT_RESEAUX_ENABLED: z.string().optional(),
    // APPORTEUR_OUTILS_COMMUNICATION_ENABLED : site, éteint par défaut (« Mes outils » par le moteur du kit,
    // nouvel espace ; choix des couleurs des images).
    APPORTEUR_OUTILS_COMMUNICATION_ENABLED: z.string().optional(),
    // APPORTEUR_FLYERS_PRIX_ENABLED : site, éteint par défaut (flyers 2027 qui impriment un prix).
    APPORTEUR_FLYERS_PRIX_ENABLED: z.string().optional(),
    // APPORTEUR_CATALOGUE_2027_ENABLED : site, éteint par défaut (catalogue 2027 dans « Mes supports »).
    APPORTEUR_CATALOGUE_2027_ENABLED: z.string().optional(),
    // APPORTEUR_FLYERS_A5_ENABLED : site, éteint par défaut (flyers à remplir, fonds sur le stockage privé).
    APPORTEUR_FLYERS_A5_ENABLED: z.string().optional(),
    // APPORTEUR_EFFACEMENT_CONSOLE_ENABLED : site, éteint par défaut (effacer un apporteur à sa demande).
    APPORTEUR_EFFACEMENT_CONSOLE_ENABLED: z.string().optional(),
    // APPORTEUR_KIT_IMPRIMER_ENABLED : site, éteint par défaut (onglet « Mon kit à imprimer »).
    APPORTEUR_KIT_IMPRIMER_ENABLED: z.string().optional(),
    // APPORTEUR_GUIDES_ENABLED : site, éteint par défaut (guides « Pour moi » et dossier média du nouvel espace).
    APPORTEUR_GUIDES_ENABLED: z.string().optional(),
    // APPORTEUR_SUPPORTS_TIROIRS_ENABLED : site, éteint par défaut (supports rangés en quatre tiroirs).
    APPORTEUR_SUPPORTS_TIROIRS_ENABLED: z.string().optional(),
    // APPORTEUR_ONGLET_JOURNEE_IA_ENABLED : site, éteint par défaut (onglet « La Journée IA » du nouvel espace).
    APPORTEUR_ONGLET_JOURNEE_IA_ENABLED: z.string().optional(),
    // Réglages apporteurs posables, ÉTEINTS par défaut (chacun lu par son module `interrupteur-*.ts`) ;
    // les deux PLAFOND sont des nombres (absents : défaut du code). Cibles : `coolify-drapeau.yml`.
    APPORTEUR_VERSEMENT_MENSUEL_ENABLED: z.string().optional(),
    // Suite d'accueil après la contresignature : site ET worker, éteinte par défaut.
    APPORTEUR_SUITE_ACCUEIL_ENABLED: z.string().optional(),
    APPORTEURS_CONTRAT_2_13: z.string().optional(),
    APPORTEUR_CARNET_ENABLED: z.string().optional(),
    APPORTEUR_CARNET_TRANSMISSION_ENABLED: z.string().optional(),
    APPORTEUR_ANNUAIRE_ENABLED: z.string().optional(),
    APPORTEUR_ANNUAIRE_PLAFOND: z.string().optional(),
    APPORTEUR_VERIFIER_ENABLED: z.string().optional(),
    APPORTEUR_VERIFIER_PLAFOND: z.string().optional(),
    APPORTEUR_COMPLETER_ENABLED: z.string().optional(),
    APPORTEUR_COMPLETER_ENVOI_ENABLED: z.string().optional(),
    APPORTEUR_CHALLENGES_COOPTATION_ENABLED: z.string().optional(),
    APPORTEUR_CHALLENGES_NATURE_ENABLED: z.string().optional(),
    // RESERVATION_DIRECTE_ACTIVE : site.
    RESERVATION_DIRECTE_ACTIVE: z.string().optional(),
    // APPEL_RAPPEL_ACTIF : site. Formulaire « On vous rappelle » de la page de rendez-vous.
    APPEL_RAPPEL_ACTIF: z.string().optional(),
    // Boîte d'Axion IA qui reçoit les essais de la console (jamais le prospect). Lue par le WORKER.
    // Texte libre (une faute de frappe ne doit jamais empêcher le démarrage) : `adresseEssai()`
    // la vérifie et l'essai échoue, visible au journal, si elle est invalide.
    QUESTIONNAIRE_PREAUDIT_ADRESSE_ESSAI: z.string().optional(),
    // Essais des e-mails apporteurs (page des gabarits) : UNE adresse, lue par le SITE. Texte libre :
    // `adresseEssaiApporteur()` la vérifie ; absente = le bouton refuse. Jamais dans le dépôt.
    APPORTEUR_EMAILS_ESSAI_ADRESSE: z.string().optional(),
    // INT-T60-A — import mensuel de la table IDCC → OPCO (SIRO, data.gouv.fr),
    // lu par le WORKER (`opco-siro-import-worker.ts`). Absent : ACTIF (hors
    // tests) ; "false" coupe le téléchargement et l'import.
    IDCC_OPCO_IMPORT_ENABLED: z.enum(["true", "false"]).optional(),
    // ── Chantier visio (correctif P-2, ADR 0061) — adresses de test du pilote ─
    // Lu par le site ET le worker (`src/server/visio/adresses-de-test.ts`, à
    // l'exécution). Adresses (ou empreintes) séparées par des virgules : un
    // « Discutons » réservé par l'une d'elles naît rencontre de TEST, sans fiche.
    // Absente : aucune adresse n'est de test. Jamais dans le dépôt (public).
    VISIO_ADRESSES_DE_TEST: z.string().optional(),
    // Second verrou, propre aux flux CANDIDATS. Ne s'ouvre qu'après que les
    // textes de consentement v2 sont servis en production (le CRM rejette de
    // toute façon toute fiche candidat sans consentement v2).
    CRM_SYNC_CANDIDATES_ENABLED: z.enum(["true", "false"]).optional(),
    // Troisième verrou (lot L4-S, 2026-09-25) : flux LETTRE ET GUIDE vers les
    // « personnes » du CRM (`lead_magnet_requested` au clic sur le lien du
    // guide, inscription transmise au même clic, `email_hard_bounced`). Fermé
    // par défaut ; ne s'ouvre qu'après le drapeau `crm.ingest.personnes_enabled`
    // du CRM, contrôlé sur un premier événement réel. Web ET worker.
    CRM_SYNC_GUIDE_ENABLED: z.enum(["true", "false"]).optional(),
    // Synchro AUTOMATIQUE du dossier client (25/10/2026) : FERMÉ par défaut.
    CRM_SYNC_DOSSIER_ENABLED: z.enum(["true", "false"]).optional(),
    // Retour du CRM vers le dossier client (25/10/2026) : FERMÉ par défaut.
    CRM_INBOUND_DOSSIER_ENABLED: z.enum(["true", "false"]).optional(),
    // Retour du CRM pour le réseau d'apporteurs (opposition « réseau ») : FERMÉ par défaut.
    CRM_INBOUND_RESEAU_ENABLED: z.enum(["true", "false"]).optional(),
    // Réseau apporteurs vers le CRM (lot V2-24) : ÉTEINT par défaut. Envoi d'une photo minimale
    // des apporteurs contresignés, par le worker seulement. URL, kid et secret sont contrôlés à
    // l'usage (`crm-sync/config.ts`, `configReseau`) : une valeur fausse ne bloque pas le démarrage.
    CRM_SYNC_RESEAU_ENABLED: z.enum(["true", "false"]).optional(),
    CRM_RESEAU_URL: z.string().optional(),
    CRM_RESEAU_KID: z.string().optional(),
    CRM_RESEAU_SECRET: z.string().optional(),
    // Lien « Voir dans le CRM Pro » de la fiche apporteur : origine https seule, contrôlée à
    // l'usage (`crm-sync/lien-crm.ts`). Vide : aucun lien.
    CRM_RESEAU_LIEN_BASE_URL: z.string().optional(),
    // Déclarations d'entreprise vers le CRM : ÉTEINT par défaut (exige aussi les deux drapeaux
    // ci-dessus). La date est contrôlée à l'usage (`dateDeclarationsDepuis`).
    // Étapes des contrats vers le CRM (ADR 0051 § m), éteint par défaut. Lu par le worker.
    // Les empreintes commandent : sans elles, ni étape, ni nom, ni pré-contrat ne partent.
    CRM_SYNC_RESEAU_ETAPES_ENABLED: z.enum(["true", "false"]).optional(),
    CRM_SYNC_RESEAU_EMPREINTES_ENABLED: z.enum(["true", "false"]).optional(),
    CRM_SYNC_RESEAU_CANDIDATS_ENABLED: z.enum(["true", "false"]).optional(),
    CRM_SYNC_RESEAU_NOMS_ENABLED: z.enum(["true", "false"]).optional(),
    CRM_SYNC_RESEAU_NOMS_RETIRER_ENABLED: z.enum(["true", "false"]).optional(),
    CRM_RESEAU_INFORMES_DEPUIS: z.string().optional(),
    CRM_RESEAU_ETAPES_CONSOLE_ENABLED: z.enum(["true", "false"]).optional(),
    CRM_SYNC_RESEAU_DECLARATIONS_ENABLED: z.enum(["true", "false"]).optional(),
    CRM_RESEAU_DECLARATIONS_DEPUIS: z.string().optional(),
    CRM_SYNC_RESEAU_INDICATEURS_ENABLED: z.enum(["true", "false"]).optional(),
    // Démentis de présentation vers le CRM : ÉTEINT par défaut (exige aussi les drapeaux maître,
    // réseau et déclarations).
    CRM_SYNC_RESEAU_DEMENTIS_ENABLED: z.enum(["true", "false"]).optional(),
    // Liste « ne pas démarcher » vers le CRM : ÉTEINT par défaut (exige aussi les drapeaux maître
    // et réseau).
    CRM_SYNC_RESEAU_ABSTENTION_ENABLED: z.enum(["true", "false"]).optional(),
    // Apporteurs à ne pas démarcher, envoyés au CRM : ÉTEINT par défaut (exige le drapeau maître
    // seulement, indépendant des deux drapeaux « réseau » et « ne pas démarcher »).
    CRM_SYNC_RESEAU_APPORTEURS_EXCLUS_ENABLED: z.enum(["true", "false"]).optional(),
    // Historique d'attribution vers le CRM : ÉTEINT par défaut (exige la chaîne des déclarations).
    // La date est contrôlée à l'usage (`dateHistoriqueDepuis`).
    CRM_SYNC_RESEAU_HISTORIQUE_ENABLED: z.enum(["true", "false"]).optional(),
    CRM_RESEAU_HISTORIQUE_DEPUIS: z.string().optional(),
    // Base unique du chatbot (V3-3) : ÉTEINT par défaut, seule la valeur exacte "true" l'allume.
    CHATBOT_KB_UNIFIED: z.enum(["true", "false"]).optional(),
    // Couche « Méthode » (ADR 0076) : ÉTEINTE par défaut, seule la valeur exacte "true"
    // l'allume. Éteinte, `obtenirContexteMethode` rend un contexte vide sans lire la base.
    METHODE_ACTIVE: z.enum(["true", "false"]).optional(),
    // Porte du Studio vers la couche Méthode (lot suivant, ADR 0076) : ÉTEINTE par défaut,
    // seule la valeur exacte "true" l'ouvre. Déclarée ici, aucune route ne la lit encore.
    METHODE_STUDIO_OUVERT: z.enum(["true", "false"]).optional(),
    // Secret partagé de cette porte (en-tête dédié, jamais le secret MCP). Absent = porte close.
    METHODE_STUDIO_SECRET: z.string().min(32).optional(),
    // Secret de la réception de la copie backlinks (`/api/internal/backlinks`). Absent = route close.
    BACKLINKS_SYNC_SECRET: z.string().min(32).optional(),
    // Exclusions PERSISTANTES du flux lettre et guide (lot L4-S, décision D4) :
    // empreintes SHA-256 de l'adresse normalisée (trim + minuscules), séparées
    // par des virgules. Jamais une adresse en clair. Voir `crm-sync/exclusions.ts`.
    CRM_SYNC_EXCLUSIONS_SHA256: z.string().optional(),
    CRM_SYNC_URL: z.string().url().optional(),
    // Secret partagé du canal signé (64 hex). Jamais dans un commit.
    SITE_SYNC_HMAC_SECRET: z.string().optional(),
    // ── Reprise du STOCK de candidatures (lot L4, 2026-08-14) ──────────────
    // Autorise l'ENVOI de l'email d'information au stock existant (fenêtre
    // d'opposition de 30 jours avant intégration au vivier). Distinct de
    // CRM_SYNC_CANDIDATES_ENABLED à dessein : on informe les candidats AVANT
    // d'ouvrir le canal CRM — c'est même l'ordre imposé, la fenêtre de 30 jours
    // devant s'écouler d'abord. Tant qu'il n'est pas à "true", la campagne
    // refuse de s'exécuter sans même lire la base.
    VIVIER_STOCK_ENABLED: z.enum(["true", "false"]).optional(),

    // ── Enregistrement des visios (chantier visio, PR 5) ────────────────────
    // Drapeau à trois états lu À L'EXÉCUTION (`src/server/visio/drapeau.ts`) :
    // aucun des deux = `ferme` (toutes les routes de l'enregistreur en 503).
    ENREGISTREMENT_VISIO_PILOTE: z.enum(["true", "false"]).optional(),
    ENREGISTREMENT_VISIO_OUVERT: z.enum(["true", "false"]).optional(),

    // `TELEGRAM_CHAT_ID` : salon général, nommé « 🔧 Axion-IA — Technique » dans Telegram (14/11/2026).
    TELEGRAM_BOT_TOKEN: z.string().optional(),
    TELEGRAM_CHAT_ID: z.string().optional(),

    // Bot Telegram DÉDIÉ au groupe 📅 Calendly (2026-08-09). Absent = les
    // rendez-vous repartent sur le bot historique, dans le salon de repli
    // (`TELEGRAM_CHAT_ID_RDV`) — jamais dans le salon Calendly, où ce bot-là
    // n'est pas membre. Cf. `resolveTelegramTarget()` dans notifications/routing.ts.
    //
    // Les `TELEGRAM_CHAT_ID_<GROUPE>` (dont `TELEGRAM_CHAT_ID_APPORTEURS`, 2026-11-27, et `TELEGRAM_CHAT_ID_MESSAGES_APPORTEURS`, 2026-12-09, salon « Message apporteur » ; à poser sur l'app ET le worker) ne sont volontairement PAS déclarés ici :
    // ils sont lus par `process.env` direct dans `routing.ts`, comme les 3
    // existants depuis 2026-07-09. Les déclarer ici obligerait à toucher deux
    // fichiers pour ajouter un groupe.
    TELEGRAM_CALENDLY_BOT_TOKEN: z.string().optional(),

    // Doublon des demandes de CLIENTS (14/11/2026) : conversation PRIVÉE du fondateur avec le robot
    // (son identifiant, obtenu via @userinfobot après un /start), SANS repli sur un salon : absent =
    // pas de doublon Telegram, l'e-mail part quand même. À poser sur l'app ET le worker.
    TELEGRAM_CHAT_ID_PRIVE: z.string().optional(),
    // Destinataire de l'e-mail « IMPORTANT DEMANDE CLIENT … ». Absent = contact@axion-ia.com
    // (`destinataireAlertesClients`, `src/lib/destinataires-internes.ts`).
    ALERTES_CLIENTS_EMAIL: z.string().optional(),

    TURNSTILE_SECRET_KEY: z.string().optional(),

    // Personal Access Token Calendly (API v2) — OPTIONNEL, cf. ADR 0036.
    // Absent = l'enrichissement des réservations est inerte et le produit se
    // comporte exactement comme avant (URI captées, contact à compléter à la
    // main). Posé = le serveur résout les URI du postMessage et remplit
    // automatiquement nom / email / téléphone / horaire / lien d'annulation.
    // À générer sur https://calendly.com/integrations/api_webhooks.
    // ⚠️ Server-only : ne JAMAIS l'exposer via NEXT_PUBLIC_*.
    CALENDLY_API_TOKEN: z.string().optional(),

    // Clé de signature du webhook Calendly (2026-08-09, ADR 0039).
    // Absente = `/api/calendly/webhook` répond 200 sans rien faire, et le
    // sondage BullMQ (≤ 60 s) reste le chemin nominal. Posée = livraison
    // instantanée (~2 s).
    //
    // 🔴 ÉTAT CONSTATÉ EN PRODUCTION LE 2026-08-31 : cette clé est ABSENTE, et
    // elle l'a toujours été — `calendly_events` ne contient pas une seule ligne
    // de source `webhook` depuis la création de la table. Le sondage porte donc
    // seul la découverte (≤ 60 s pour une création, ≤ 10 min pour une
    // annulation via le cron `refresh`). Ce n'est pas un oubli de configuration
    // mais une conséquence : voir ci-dessous.
    //
    // ⚠️ LA CAUSE N'EST PAS LE PLAN — ce commentaire a affirmé jusqu'au
    // 2026-08-31 qu'un plan Standard était exigé et que « le plan gratuit n'y a
    // pas droit ». C'est une cause qui n'avait jamais été mesurée. Mesuré
    // depuis : le jeton `CALENDLY_API_TOKEN` de production ne porte que
    // `event_types:read scheduled_events:read users:read`, sans aucune portée
    // `webhooks:*` — et Calendly ne crée un webhook QUE par API. Le script de
    // souscription ne pouvait donc pas aboutir, quel que soit le plan.
    // `GET /organizations/{uuid}` répondant lui aussi 403 faute de
    // `organizations:read`, le plan réel reste à ce jour NON VÉRIFIÉ : on sait
    // que la portée manque, on ne sait pas si le plan suffirait ensuite.
    //
    // ⛔ Geste pour activer : régénérer un jeton personnel Calendly incluant
    // `webhooks:read` ET `webhooks:write`, le poser dans CALENDLY_API_TOKEN,
    // puis lancer `pnpm calendly:webhook:subscribe` — il distingue désormais un
    // 403 de portée d'un 403 de plan au lieu de conclure au second.
    // La clé n'est affichée qu'UNE SEULE FOIS, à la création.
    CALENDLY_WEBHOOK_SIGNING_KEY: z.string().optional(),

    // Lien de réservation de l'ÉCHANGE DE 15 MINUTES proposé aux candidats
    // apporteurs d'affaires (2026-09-19). Il PRÉ-REMPLIT le champ « lien
    // Calendly » de l'invitation envoyée depuis la console — jamais distribué
    // automatiquement : Will l'envoie à qui il choisit, pour ne pas saturer son
    // agenda. Absent = le champ est vide et se colle à la main.
    //
    // ⚠️ Le NOM de l'événement dans Calendly doit contenir « apporteur » :
    // c'est ce qui l'exclut des e-mails « appel de découverte » et du CRM des
    // ventes (`server/calendly/appel-apporteur.ts`).
    //
    // Variable SERVEUR, lue à l'exécution : un `NEXT_PUBLIC_*` serait figé au
    // build GitHub Actions, où il n'est pas posé.
    CALENDLY_APPORTEUR_URL: z.string().url().optional(),

    // Lien de réservation de l'ÉCHANGE DE 20 MINUTES proposé aux formateurs
    // indépendants (chantier « formateurs freelance », lot F-CAL-1, 2026-10-09).
    // Calque de `CALENDLY_APPORTEUR_URL`. Absent = le défaut du code
    // (`URL_CALENDLY_FORMATEUR_PAR_DEFAUT`), qui est l'adresse réelle du compte.
    //
    // ⚠️ Le NOM de l'événement dans Calendly doit contenir « formateur » : c'est
    // ce qui l'exclut des e-mails client, du CRM des ventes, du dossier client
    // et de la visio (`server/calendly/echange-formateur.ts`).
    //
    // Variable SERVEUR, lue à l'exécution (jamais au chargement d'un module) :
    // le build GitHub Actions ne la porte pas (contrat `stub.invalid`).
    CALENDLY_FORMATEUR_URL: z.string().url().optional(),

    // ── Zoho Mail, LECTURE SEULE — réponses des candidats apporteurs (2026-09-27)
    // Le worker relève toutes les 15 minutes, dans la boîte de réception de
    // contact@axion-ia.com, les réponses des personnes invitées à l'échange :
    // une réponse arrête leurs rappels et s'affiche sur la fiche
    // (`server/zoho-mail/client.ts`, `reponses-entrantes-apporteur.ts`).
    //
    // Client OAuth « Self Client » de la console API Zoho (api-console.zoho.eu),
    // jeton de rafraîchissement généré avec les portées MINIMALES :
    //   ZohoMail.messages.READ,ZohoMail.folders.READ,ZohoMail.accounts.READ
    // (la dernière est inutile si ZOHO_MAIL_ACCOUNT_ID est posé).
    //
    // TOUTES FACULTATIVES : une des trois premières absente = le relevé ne fait
    // rien et le dit une fois dans le journal du worker. À poser sur le WORKER
    // (c'est lui qui relève) ; l'app ne lit que ZOHO_MAIL_DC, pour le lien
    // « Ouvrir dans Zoho » de la fiche. Lues par `process.env` dans le worker,
    // qui ne charge pas ce module.
    // O12 : boîte Zoho DÉDIÉE aux messages de la Search Console (autre compte, autre jeton que contact@),
    // lue par le WORKER seulement. Portées de lecture seules. Facultatives : absentes = rien n'est lu.
    GSC_BOITE_ZOHO_CLIENT_ID: z.string().optional(),
    GSC_BOITE_ZOHO_CLIENT_SECRET: z.string().optional(),
    GSC_BOITE_ZOHO_REFRESH_TOKEN: z.string().optional(),
    GSC_BOITE_ZOHO_ACCOUNT_ID: z.string().optional(),
    ZOHO_MAIL_CLIENT_ID: z.string().optional(),
    ZOHO_MAIL_CLIENT_SECRET: z.string().optional(),
    ZOHO_MAIL_REFRESH_TOKEN: z.string().optional(),
    // Identifiant du compte à lire. Absent : premier compte visible avec le jeton.
    ZOHO_MAIL_ACCOUNT_ID: z.string().optional(),
    // Centre de données : `eu` (défaut) → accounts.zoho.eu / mail.zoho.eu.
    ZOHO_MAIL_DC: z.string().optional(),
    // 2026-12 — relevé du dossier « Envoyés » de Zoho Mail : les e-mails écrits à la main
    // à une personne connue apparaissent dans l'historique de sa fiche. Lue par `process.env`
    // dans le WORKER seulement. Éteinte par défaut : « true » pour allumer.
    ZOHO_ENVOYES_SYNC: z.enum(["true", "false"]).optional(),

    // ── Tunnel Facebook — API Conversions Meta (2026-09-03) ────────────────
    // Jeton « système » généré dans le Gestionnaire d'événements Meta (Pixel →
    // Paramètres → API Conversions → Générer un token). SERVEUR UNIQUEMENT.
    // Absent = l'envoi serveur de l'événement `Lead` est inerte, le pixel
    // navigateur continue seul. Cf. `src/server/meta/conversions-api.ts`.
    META_CAPI_ACCESS_TOKEN: z.string().optional(),
    // Code « Événements de test » du Gestionnaire d'événements : posé, les
    // envois apparaissent dans l'onglet de test et non en production. Le
    // temps de vérifier l'installation, puis à RETIRER.
    META_CAPI_TEST_EVENT_CODE: z.string().optional(),

    // ── Agenda Google — console « Agenda » (2026-08-26) ────────────────────
    // Accès en LECTURE ET ÉCRITURE à l'agenda de Will, par compte de service.
    // Les trois vont ensemble : il en manque une, le module est inerte et la
    // console affiche les seules réservations Calendly, en le disant.
    //
    // Pourquoi cet agenda et pas Calendly : il est le pivot mesuré de toute la
    // disponibilité. Calendly y écrit ses réservations, l'iPhone de Will y
    // écrit les siennes, et un événement posé ici ferme le créneau Calendly
    // correspondant en 11 secondes (mesuré le 2026-08-26). Lire cet agenda =
    // tout voir ; y écrire = fermer Calendly sans jamais lui parler.
    //
    // Mise en service : créer un compte de service dans Google Cloud, puis
    // PARTAGER l'agenda avec son adresse en « Apporter des modifications aux
    // événements ». Pas de délégation à l'échelle du domaine, pas d'écran de
    // consentement — ça fonctionne avec un Gmail personnel.
    GOOGLE_CALENDAR_CLIENT_EMAIL: z.string().optional(),
    // ⚠️ Clé privée PEM. Coolify et GitHub Actions transportent les sauts de
    // ligne en `\n` littéraux ; `auth.ts` les redéveloppe. Ne pas tenter de les
    // « corriger » à la main dans l'interface : les deux formes sont acceptées.
    GOOGLE_CALENDAR_PRIVATE_KEY: z.string().optional(),
    // L'agenda visé — l'adresse Gmail elle-même.
    GOOGLE_CALENDAR_ID: z.string().optional(),
    /**
     * 🔴 `D5-3-02` — clé d'authentification du webhook de rebonds ZeptoMail
     * (Agent > Webhooks > « Authentication Key »).
     *
     * `optional()` DÉLIBÉRÉMENT : tant qu'elle n'est pas posée, la route répond
     * 200 muet plutôt que d'échouer. ZeptoMail désabonne un webhook qui échoue
     * plusieurs fois de suite — la rendre obligatoire ferait détruire
     * l'abonnement par le déploiement qui précède sa configuration.
     */
    ZEPTOMAIL_WEBHOOK_KEY: z.string().optional(),

    // ────────────────────────────────────────────────────────────────
    // Stripe Checkout V1 (Sprint X.2 — Booking V1) + ADR 0013.
    // Cert plateforme 2026-05-16 — fail-fast au boot prod si une clé manque
    // (avant fix : throw lazy au premier appel SDK = revenu perdu sans alerte).
    // ────────────────────────────────────────────────────────────────
    /// Secret Stripe (server-only). Format `sk_(live|test)_*`. Required en prod.
    /// Si `STRIPE_LIVE_MODE=true` → DOIT être `sk_live_*` (refuse `sk_test_*`).
    STRIPE_SECRET_KEY: z
      .string()
      .regex(/^sk_(live|test)_/, "STRIPE_SECRET_KEY must start with sk_live_ or sk_test_")
      .optional()
      .superRefine((val, ctx) => {
        // Stripe NEUTRALISÉ par défaut → clé NON requise au boot prod (paiement
        // par virement/manuel). On vérifie seulement la cohérence LIVE si une
        // clé est fournie.
        if (val && process.env.STRIPE_LIVE_MODE === "true" && val.startsWith("sk_test_")) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "STRIPE_SECRET_KEY must be sk_live_* when STRIPE_LIVE_MODE=true",
          });
        }
      }),
    /// Clé publishable Stripe (server-validée mais exposable client via prop).
    /// Format `pk_(live|test)_*`. Required en prod.
    STRIPE_PUBLISHABLE_KEY: z
      .string()
      .regex(/^pk_(live|test)_/, "STRIPE_PUBLISHABLE_KEY must start with pk_live_ or pk_test_")
      .optional()
      .superRefine((val, ctx) => {
        // Stripe neutralisé → non requis au boot prod. Cohérence LIVE seulement.
        if (val && process.env.STRIPE_LIVE_MODE === "true" && val.startsWith("pk_test_")) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "STRIPE_PUBLISHABLE_KEY must be pk_live_* when STRIPE_LIVE_MODE=true",
          });
        }
      }),
    /// Secret webhook Stripe (HMAC `constructEvent`). Format `whsec_*`. Required prod.
    STRIPE_WEBHOOK_SECRET: z
      .string()
      .regex(/^whsec_/, "STRIPE_WEBHOOK_SECRET must start with whsec_")
      .min(20)
      .optional(),
    /// Interrupteur Stripe. ABSENT/false par défaut → paiement par virement /
    /// saisie manuelle. `true` (+ clés Stripe) réactive le paiement carte en ligne.
    STRIPE_ENABLED: z
      .string()
      .optional()
      .transform((v) => v === "true" || v === "1"),
    /// Toggle mode LIVE vs TEST. Si `true` → keys doivent être `sk_live_` + `pk_live_`.
    STRIPE_LIVE_MODE: z
      .string()
      .optional()
      .transform((v) => v === "true" || v === "1"),
    /// Version API Stripe pinnée (ex. `2024-11-20.acacia`). Optional — fallback SDK default.
    STRIPE_API_VERSION: z.string().optional(),

    // ────────────────────────────────────────────────────────────────
    // DocuSeal self-hosted (Sprint X.3 — Booking V1) + ADR 0014.
    // Cert plateforme 2026-05-16 — clés optionnelles par design (fallback mode
    // dégradé hybride manuel admin upload PDF). Mais si une seule est définie,
    // toutes doivent l'être : superRefine cohérence trio URL+API+webhook.
    // ────────────────────────────────────────────────────────────────
    /// URL base DocuSeal self-hosted (ex. `https://signature.axion-ia.com`).
    DOCUSEAL_BASE_URL: z.string().url().optional(),
    /// Token X-Auth-Token DocuSeal API.
    DOCUSEAL_API_KEY: z.string().min(16).optional(),
    /// HMAC secret webhook DocuSeal (header `X-Docuseal-Signature`).
    DOCUSEAL_WEBHOOK_SECRET: z.string().min(16).optional(),
    /// IDs templates DocuSeal — devis + contrat. Optionnels (skip flow auto si absents).
    DOCUSEAL_QUOTE_TEMPLATE_ID: z.string().optional(),
    DOCUSEAL_CONTRACT_TEMPLATE_ID: z.string().optional(),

    // 🔴 AJOUTÉ LE 2026-09-20 — ces variables existaient en production depuis
    // la mise en service du stockage, lues par `process.env` dans `src/lib/r2-storage.ts`
    // et dans les scripts de sauvegarde, mais n'étaient déclarées NULLE PART
    // ici. Conséquence : `src/content/__tests__/sous-traitants-serveur.spec.ts`
    // dérive sa liste de tiers de CE fichier — R2 lui était donc structurellement
    // invisible, et Cloudflare a pu héberger des pièces nominatives — conservées
    // cinq ans — sans figurer au registre à ce titre. Même angle mort que
    // ZeptoMail.
    //
    // `.optional()` est délibéré : ces variables ne conditionnent pas le
    // démarrage (le code échoue à l'usage, avec un message explicite), et une
    // exigence stricte ici empêcherait le conteneur de démarrer sur une
    // instance qui ne stocke rien. Le but est de les rendre VISIBLES.
    // 🔴 AJOUTÉ LE 2026-09-20, dans la même livraison que le miroir immuable —
    // et pour la MÊME raison que les `R2_*` juste en dessous : ces deux
    // variables sont lues en `process.env` brut (`src/server/cache/revalidate-
    // and-purge.ts`, `infra/page.tsx`), n'étaient déclarées NULLE PART ici, et
    // échappaient donc au recensement de
    // `src/content/__tests__/sous-traitants-serveur.spec.ts`, qui dérive sa
    // liste de ce fichier. Un secret de production ni validé, ni documenté dans
    // `.env.example`, ni recensé comme sous-traitant — chez le prestataire qui
    // héberge par ailleurs toutes les pièces. C'est la même classe de défaut
    // que ZeptoMail et que R2, la troisième fois.
    //
    // `.optional()` : le code est fail-soft, il n'appelle simplement pas
    // Cloudflare quand elles manquent. Le but est la VISIBILITÉ.
    //
    // ⛔ Périmètre nécessaire, relevé usage par usage le 2026-09-20 :
    // `Zone → Cache Purge → Purge` sur la seule zone axion-ia.com (purge après
    // publication, depuis l'app ET depuis le worker), plus éventuellement
    // `Zone → Zone → Read` pour la carte Cloudflare de la console Infra. AUCUN
    // droit de niveau Account n'est justifié par le dépôt — et c'est ce qui
    // garantit qu'un jeton bien dimensionné ne peut pas lever l'Object Lock du
    // compartiment de sauvegarde.
    CLOUDFLARE_API_TOKEN: z.string().optional(),
    CLOUDFLARE_ZONE_ID: z.string().optional(),
    // Jeton de LECTURE « Analytics:Read », distinct du jeton de purge (P-obs-6).
    CLOUDFLARE_ANALYTICS_TOKEN: z.string().optional(),

    // Plafonds de dépense de l'équipe SEO (affichage console). Dépôt public : aucune valeur par
    // défaut. Absente ou invalide = « plafond non renseigné » — `plafonds-equipe.ts`.
    SEO_EQUIPE_PLAFOND_PASSAGE_USD: z.string().optional(),
    SEO_EQUIPE_PLAFOND_JOUR_USD: z.string().optional(),
    SEO_EQUIPE_PLAFOND_SEMAINE_USD: z.string().optional(),
    SEO_EQUIPE_PLAFOND_MENSUEL_USD: z.string().optional(),
    // Réarmement du disjoncteur de l'équipe SEO : date ISO (UTC), posée par le dirigeant seulement.
    SEO_EQUIPE_DISJONCTEUR_REARME_LE: z.string().optional(),

    R2_ACCOUNT_ID: z.string().optional(),
    R2_ACCESS_KEY_ID: z.string().optional(),
    R2_SECRET_ACCESS_KEY: z.string().optional(),
    R2_BUCKET_NAME: z.string().optional(),
    R2_ENDPOINT: z.string().optional(),
    R2_BUCKET_IMMUTABLE: z.string().optional(),
    // Candidatures unifiées L4 (ADR 0065, 2026-10-07) — la bibliothèque de
    // fichiers partagés (LUT, rushs, vidéos d'exemple). Compartiment R2 DÉDIÉ,
    // distinct des sauvegardes. TOUTES facultatives : tant que le compartiment
    // ou `PARTAGES_SECRET` manque, la bibliothèque est ÉTEINTE (la console le
    // dit) — `src/server/partages/config.ts`. Ne casse pas `SKIP_ENV_VALIDATION`.
    // Les clés d'accès dédiées (jeton R2 limité à ce seul compartiment) sont
    // OBLIGATOIRES : jamais de repli sur `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY`.
    R2_PARTAGES_BUCKET_NAME: z.string().optional(),
    R2_PARTAGES_ACCESS_KEY_ID: z.string().optional(),
    R2_PARTAGES_SECRET_ACCESS_KEY: z.string().optional(),
    /// Clé des liens privés envoyés aux candidats (HMAC, L5). Indépendante
    /// d'`AUTH_SECRET` : sa rotation couperait tous les liens. 32 caractères au moins.
    PARTAGES_SECRET: z.string().min(32).optional(),
    /// Clé des jetons d'opposition opaques `op2` (e-mails). Indépendante d'`AUTH_SECRET` :
    /// sa rotation ne doit pas couper les liens. Ne se supprime JAMAIS (les liens n'expirent
    /// pas) ; une rotation ajoute un `kid` et `OPPOSITION_JETON_SECRET_<KID>`. Lue à
    /// l'exécution par `opposition-jeton.ts` (app ET worker). Facultative : absente → `op1`.
    OPPOSITION_JETON_SECRET: z.string().min(32).optional(),

    HETZNER_STORAGE_ENDPOINT: z.string().optional(),
    HETZNER_STORAGE_BUCKET: z.string().optional(),
    HETZNER_STORAGE_KEY: z.string().optional(),
    HETZNER_STORAGE_SECRET: z.string().optional(),
    // P0-OPS-1 fix audit OWASP-RUNTIME — vars SSH rsync requises pour
    // scripts/backup-postgres.sh + restore-postgres-test.sh. Sans elles
    // le cron quotidien crash → 0 backup chiffré pendant N jours.
    HETZNER_STORAGE_USER: z.string().optional(),
    HETZNER_STORAGE_HOST: z.string().optional(),
    // P0-OPS-2 fix — passphrase AES-256 backups. ≥ 32 chars random,
    // refuse fallback dev en prod (superRefine).
    BACKUP_ENCRYPTION_PASSPHRASE: z
      .string()
      .min(32)
      .optional()
      .superRefine((val, ctx) => {
        if (process.env.NODE_ENV !== "production") return;
        if (!val) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "BACKUP_ENCRYPTION_PASSPHRASE is required in production",
          });
          return;
        }
        if (val.startsWith("dev_") || val.startsWith("dev-")) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "BACKUP_ENCRYPTION_PASSPHRASE must not start with 'dev_' in production",
          });
        }
      }),

    SENTRY_DSN: z.string().url().optional(),
    SENTRY_AUTH_TOKEN: z.string().optional(),
    SENTRY_READ_TOKEN: z.string().optional(),

    INDEXNOW_KEY: z.string().min(8).max(128).optional(),

    // D3 cert 2026-05-08 — verification meta GSC + Bing Webmaster Tools.
    // Sans property vérifiée, pas de coverage report ni URL Inspection API.
    // En prod 2026-05-13 : GSC vérifié par DNS TXT (Domain property),
    // Bing par Import OAuth GSC → ces env vars restent optional pour
    // fallback méthode meta tag si on en a besoin un jour.
    GOOGLE_SITE_VERIFICATION: z.string().optional(),
    BING_SITE_VERIFICATION: z.string().optional(),

    // P2-29 (audit re-run 2026-05-15) — PageSpeed Insights API key (gratuit
    // illimité avec clé, throttled 1 req/60s sans clé). Server-only car la
    // clé peut être restrictée par referrer côté GCP Console. Si absent,
    // le worker `content-psi-monitor-worker` skip silencieusement.
    GOOGLE_PSI_API_KEY: z.string().optional(),

    // 2026-05-13 — URL Plausible "Shared Dashboard" pour embed iframe dans
    // l'admin (/fr/{prefix}/analytics). Format :
    //   https://plausible.axion-ia.com/share/axion-ia.com?auth=TOKEN&embed=true&theme=light
    // Générée depuis Plausible UI > Site Settings > Visibility > Add a shared link.
    // Server-only (URL = token d'accès, ne doit pas leak dans le bundle public).
    PLAUSIBLE_SHARED_LINK: z.string().url().optional(),

    // ⚠️ 2026-08-31 — CES QUATRE VARIABLES N'ONT PLUS AUCUN LECTEUR.
    //
    // Elles alimentaient le pied de page légal des e-mails. Leur repli était la
    // CHAÎNE VIDE, filtrée en silence : un e-mail rendu sans elles partait sans
    // adresse de siège ni SIREN — ce que la LCEN art. 1-1 impose d'afficher. Et
    // le worker qui rend les e-mails est une application Coolify DISTINCTE, avec
    // son propre environnement : rien ne garantissait qu'elles y soient posées.
    //
    // L'identité légale est désormais figée dans `src/lib/email/legal-footer.ts`,
    // pour le même motif que l'adresse du siège dans `src/lib/seo.ts` : une
    // adresse immatriculée n'est pas un réglage, et la rendre configurable
    // garantissait la divergence (constatée le 02/08/2026, deux adresses en
    // production pour la même entité).
    //
    // Elles restent DÉCLARÉES pour ne pas faire échouer un environnement qui les
    // porte encore — mais les poser ne change plus rien. Ne pas les rétablir
    // comme source : modifier `legal-footer.ts`, que `legal-footer.spec.ts` tient
    // aligné sur les SSOT du dépôt.
    COMPANY_NAME: z.string().optional(),
    COMPANY_REGISTRATION_NUMBER: z.string().optional(),
    COMPANY_VAT_NUMBER: z.string().optional(),
    COMPANY_ADDRESS: z.string().optional(),
    COMPANY_EMAIL: z.string().email().optional(),
    COMPANY_DPO_EMAIL: z.string().email().optional(),
    COMPANY_PHONE: z.string().optional(),

    // Sprint 24 / D3 — retention-purge worker (cron daily 03:00 UTC).
    // Toutes optionnelles (defaults dans le worker). Doit être ≥ 1 mois sinon
    // ignorée (anti-misconfig accidentel qui supprimerait toute la base).
    // 🛑 2026-10-07 (Will : « coupe tous les effacements ») : le worker ne purge
    // plus que des tables techniques. `RETENTION_LOGS_MONTHS`,
    // `RETENTION_NEWSLETTER_UNSUB_MONTHS`, `RETENTION_COST_LEDGER_MONTHS`,
    // `RETENTION_IMAGE_LOGS_MONTHS`, `RETENTION_CANDIDATURES_MONTHS` et
    // `RETENTION_SUBS_ARCHIVE_MONTHS` sont retirées avec leurs purges.
    RETENTION_GENERATION_LOGS_MONTHS: z.coerce.number().int().min(1).optional(),
    RETENTION_WEB_VITALS_MONTHS: z.coerce.number().int().min(1).optional(),
    // Tunnels d'acquisition. Défaut 12 mois côté worker — sous le plafond de
    // 13 mois de la CNIL pour la mesure d'audience, dont dépend l'absence de
    // bannière sur les pages de tunnel.
    RETENTION_FUNNEL_EVENTS_MONTHS: z.coerce.number().int().min(1).optional(),

    // Content Generator V1 (Sprint 1 Day 1 AGT-B) — providers IA + KB ingest.
    // Toutes optional V1 : le BUILD continue sans elles ; seul le RUN (génération
    // live) les exige. Mockés tant que les clés ne sont pas dans Coolify env.
    // Cf. _AUDIT/PROMPT-CONTENT-GENERATOR-MASTER-2026.md § 24.1 + Annexe A.
    OPENAI_API_KEY: z.string().optional(),
    ANTHROPIC_API_KEY: z.string().optional(),
    ANTHROPIC_API_KEY_2: z.string().optional(),
    ANTHROPIC_API_KEY_3: z.string().optional(),
    ANTHROPIC_KEY_ORDER_CONTENT_GEN: z.string().optional(),
    // Types de contenu autorisés via Claude (interrupteur général : CONTENT_GEN_BLOG_CLAUDE).
    // Absent/vide/`blog` = les 4 types blog ; `tous` ; ou liste de types séparés par des
    // virgules (type inconnu ignoré + avertissement). Cf. providers/types-claude.ts.
    CONTENT_GEN_CLAUDE_TYPES: z.string().optional(),
    // Fact-check par Claude avec recherche web (PR 5). Éteint par défaut : seule la valeur
    // exacte `true` allume (et seulement si CONTENT_GEN_BLOG_CLAUDE=true et type autorisé).
    CONTENT_GEN_FACTCHECK_CLAUDE: z.string().optional(),
    // Contrôle de fidélité du contenu généré : ÉTEINT par défaut. Contrôle par Claude (K5) :
    // SEULE la valeur exacte "true" l'allume. Lu dans process.env par fact-check/fidelite-*.ts.
    CONTENT_FIDELITY_CHECK: z.string().optional(),
    PERPLEXITY_API_KEY: z.string().optional(),
    UNSPLASH_ACCESS_KEY: z.string().optional(),
    /// Voyage AI key pour embeddings KB V4 (`voyage-3-lite` dim 1024).
    /// Sans clé → fallback stub déterministe SHA-256 (cf. src/lib/knowledge/embeddings.ts).
    VOYAGE_API_KEY: z.string().optional(),
    /// Plafond quotidien de tokens des embeddings Voyage à la publication des articles
    /// (défaut 1 000 000 si absent). Cf. src/server/content-gen/dedup/voyage-embedder.ts.
    VOYAGE_EMBEDDINGS_MAX_TOKENS_PER_DAY: z.string().optional(),
    /// HMAC secret factory ingest API (cf. src/lib/knowledge/hmac.ts).
    /// Min 32 chars enforcé runtime par `getKbIngestSecret()` quand utilisé.
    KB_INGEST_SECRET: z.string().min(32).optional(),
    /// HMAC secret ingestion statut backups depuis scripts cron VPS + CI (ADR 0032).
    /// Min 32 chars enforcé runtime par `getBackupIngestSecret()` (src/lib/backups/hmac.ts).
    BACKUP_INGEST_SECRET: z.string().min(32).optional(),
    /// Toggle publication immédiate KB depuis factory content-gen (V1 default OFF
    /// → audience='team' review manuel admin /connaissances/).
    KB_AUTO_PUBLISH: z
      .string()
      .optional()
      .transform((v) => v === "true" || v === "1"),
    /// Mode dégradé V0 transitoire : désactive hard gate KB ≥ 50 entries.
    /// Banner rouge admin si actif. Jamais en prod.
    KB_BYPASS: z
      .string()
      .optional()
      .transform((v) => v === "true" || v === "1"),

    // ────────────────────────────────────────────────────────────────
    // Image Bank (Sprint M? — axionia-image-bank skill v1.0).
    // Cf. `.claude/skills/axionia-image-bank/SKILL.md` + spec maître
    // `_AUDIT/PROMPT-IMAGE-BANK-MASTER-2026.md` § 9.
    // ────────────────────────────────────────────────────────────────
    /// Salt SHA-256 pour hash IP RGPD (`ImageUsageLog.ip_hash`).
    /// Required ≥ 32 chars en prod (superRefine). Fallback dev gracieux
    /// pour `pnpm dev` sans secret (warn log + salt non-secret prévisible).
    IP_HASH_SALT: z
      .string()
      .min(32)
      .optional()
      .superRefine((val, ctx) => {
        if (process.env.NODE_ENV !== "production") return;
        if (!val) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "IP_HASH_SALT is required in production (image-bank RGPD)",
          });
          return;
        }
        if (val.startsWith("dev_") || val.startsWith("dev-") || val === "dev-insecure-salt") {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "IP_HASH_SALT must not use the dev fallback in production",
          });
        }
      }),
    /// Auto-publish image translations dès SEO score ≥ ce seuil (worker enrich).
    /// Default 999 = jamais auto-publish (review admin manuel). En prod recommandé
    /// 80 pour pipeline FR-only fluide, 999 pour gate humain strict.
    IMAGE_AUTO_PUBLISH_SCORE: z.coerce.number().int().min(0).max(100).optional(),

    // ────────────────────────────────────────────────────────────────
    // PII at-rest encryption — Méta-cert 2026-05-15 AGENT 12 P0 OWASP A02.
    // Cf. `src/lib/pii-crypto.ts` + ADR 0025.
    // ────────────────────────────────────────────────────────────────
    /// Clé AES-256-GCM hex 64 chars (32 bytes) pour chiffrement application-level
    /// des champs PII Submission (contactEmail/Name/Phone). En dev sans clé →
    /// pass-through clear text (fallback gracieux + warn log). En prod sans clé
    /// → fail-fast au boot (superRefine).
    /// Génération : `openssl rand -hex 32` (à archiver 1Password + papier).
    PII_ENCRYPTION_KEY: z
      .string()
      .regex(/^[0-9a-fA-F]{64}$/, "PII_ENCRYPTION_KEY must be 64 hex chars (32 bytes)")
      .optional()
      .superRefine((val, ctx) => {
        if (process.env.NODE_ENV !== "production") return;
        if (!val) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "PII_ENCRYPTION_KEY is required in production (Submission PII at-rest)",
          });
        }
      }),

    /// Clés de DÉCHIFFREMENT SEUL pendant une rotation de PII_ENCRYPTION_KEY
    /// (#2464 PR O) : 64 caractères hexadécimaux, séparées par des virgules.
    /// À poser identique sur l'app ET le worker. Jamais utilisées pour chiffrer.
    PII_ENCRYPTION_KEYS_LECTURE: z
      .string()
      .regex(
        /^\s*[0-9a-fA-F]{64}\s*(,\s*[0-9a-fA-F]{64}\s*)*$/,
        "PII_ENCRYPTION_KEYS_LECTURE must be a comma-separated list of 64-hex-char keys",
      )
      .optional(),

    /// Secret des empreintes HMAC dérivées de données personnelles (e-mail RGPD, Tour de France,
    /// guides réseau, audit terrain), découplé de PII_ENCRYPTION_KEY pour que la rotation de la clé
    /// de chiffrement ne change pas les empreintes (runbook R30, PR-1). Optionnel : absent, on
    /// retombe sur PII_ENCRYPTION_KEY (mêmes empreintes qu'avant). À poser avec la VALEUR ACTUELLE
    /// de PII_ENCRYPTION_KEY, sur l'app ET le worker, AVANT toute rotation. 64 caractères hexadécimaux.
    /// OBLIGATOIRE dès que PII_ENCRYPTION_KEYS_LECTURE est remplie (sinon échec au démarrage).
    PII_EMPREINTE_SECRET: z
      .string()
      .regex(/^[0-9a-fA-F]{64}$/, "PII_EMPREINTE_SECRET must be 64 hex chars (32 bytes)")
      .optional()
      .superRefine((val, ctx) => {
        // Garde-fou rotation : clés de lecture posées sans secret d'empreinte = empreintes recalculées en silence.
        if (!val && process.env.PII_ENCRYPTION_KEYS_LECTURE?.trim()) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message:
              "PII_EMPREINTE_SECRET is required when PII_ENCRYPTION_KEYS_LECTURE is set (R30)",
          });
        }
      }),

    // ─── Banque d'images — GEO-094 (audit GEO/AEO 2026-08-14) ────────────────
    //
    // 🔴 Ces deux variables étaient utilisées dans le code SANS être déclarées
    // ici ni dans aucun `.env*.example`. Conséquence mesurée : chaque appelant
    // repliait sur SON propre défaut, et ces défauts divergeaient
    // (`/var/data/image-bank` à l'écriture, `/data/image-bank` à la lecture) —
    // on lisait dans un dossier où rien n'a jamais été écrit.
    //
    // Les déclarer ici ne change aucun comportement par défaut ; ça rend
    // simplement la configuration VISIBLE, et une divergence future détectable.
    /** Racine du volume de stockage des variantes. Défaut : `/var/data/image-bank`. */
    IMAGE_BANK_STORAGE_PATH: z.string().min(1).optional(),
    /** Préfixe CDN servant `/image-bank/*`. Vide = servi par la même origine. */
    IMAGE_BANK_CDN_URL: z.string().url().optional(),

    // ─── Console éditoriale — stockage des médias ────────────────────────
    //
    // 🔴 Même défaut que GEO-094 ci-dessus, reproduit un an plus tard :
    // `EDITORIAL_STORAGE_PATH` était lu par `server/editorial/stockage.ts`
    // sans être déclaré ici ni dans aucun `.env*.example`. La leçon de la
    // banque d'images était écrite à trois lignes de distance, et je ne
    // l'ai pas appliquée.
    //
    // ⚠️ Volume DÉDIÉ, distinct de celui de la banque d'images. Les deux
    // stockent des fichiers utilisateur, mais avec des cycles de vie sans
    // rapport : une variante d'image se régénère, un rush de tournage ne se
    // régénère pas. Les mélanger ferait qu'un nettoyage de l'un emporterait
    // l'autre.
    //
    // 🔑 Sans volume monté à ce chemin, les fichiers déposés vivent dans la
    // couche éphémère du conteneur et DISPARAISSENT au redéploiement — sans
    // erreur, sans trace, et la fiche continuera d'afficher un asset qui
    // pointe vers un fichier absent.
    /** Racine du volume des médias éditoriaux. Défaut : `/var/data/editorial-media`. */
    EDITORIAL_STORAGE_PATH: z.string().min(1).optional(),
  },
  client: {
    NEXT_PUBLIC_SITE_URL: z.string().url().default("http://localhost:3000"),
    NEXT_PUBLIC_APP_ENV: z.enum(["development", "staging", "production"]).default("development"),
    NEXT_PUBLIC_DEFAULT_LOCALE: z.enum(["fr", "en"]).default("fr"),
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: z.string().optional(),
    NEXT_PUBLIC_PLAUSIBLE_DOMAIN: z.string().optional(),
    NEXT_PUBLIC_PLAUSIBLE_API_URL: z.string().url().optional(),
    NEXT_PUBLIC_SENTRY_DSN: z.string().url().optional(),
    // Microsoft Clarity project ID (heatmaps + session replay + frustration signals).
    // Public alphanumeric (~10 chars). Méta-cert 2026-05-15 AGENT 21 — Clarity
    // est désormais GATÉ sur consent CMP (`src/components/analytics/CookieConsent.tsx`)
    // donc cookies déposés uniquement post-accept visiteur. No-op si non défini.
    // DPA Microsoft à signer côté Will + entry dans `subprocessors.ts` (déclarée).
    NEXT_PUBLIC_CLARITY_PROJECT_ID: z.string().optional(),
    /**
     * LinkedIn Insight Tag — « Partner ID » numérique fourni par LinkedIn
     * Campaign Manager (Paramètres du compte → Insight Tag). Absent tant
     * qu'aucun compte publicitaire n'existe : le composant rend alors `null`
     * et AUCUNE requête n'est émise. Ne sert QU'au retargeting publicitaire —
     * la mesure d'audience passe par Plausible, et l'attribution des
     * réservations par les UTM lus dans `/appel`.
     */
    NEXT_PUBLIC_LINKEDIN_PARTNER_ID: z.string().optional(),
    /**
     * Pixel Meta (Facebook / Instagram) — identifiant numérique du pixel
     * (Gestionnaire d'événements → Sources de données). Absent = le composant
     * `MetaPixel` rend `null` et aucune requête n'est émise. Chargé UNIQUEMENT
     * sur les pages du tunnel Facebook (`/apporteur-affaires`, `/apporteur-affaires/merci`) et
     * UNIQUEMENT après consentement. Même identifiant côté serveur pour l'API
     * Conversions (`META_CAPI_ACCESS_TOKEN`).
     */
    NEXT_PUBLIC_META_PIXEL_ID: z.string().optional(),
    // Kill-switch PUBLIC du widget chatbot (T-08). "true" → la bulle se monte
    // côté client (île idle). Tant que non défini / != "true", le widget ne
    // monte rien et n'émet aucune requête. Pendant client de la garde serveur
    // `CHATBOT_ENABLED` (route SSE) — D-PROD : Will active les deux pour la prod.
    NEXT_PUBLIC_CHATBOT_ENABLED: z.enum(["true", "false"]).optional(),
    // Canary par page (T-25) : liste de préfixes de chemin séparés par des
    // virgules où le widget est autorisé (ex. "/fr/audit,/fr/implementation").
    // Vide / non défini = toutes les pages (rollout global). Permet d'activer
    // d'abord sur une page avant généralisation.
    NEXT_PUBLIC_CHATBOT_PAGES: z.string().optional(),
  },
  runtimeEnv: {
    ADMIN_2FA_OBLIGATOIRE: process.env.ADMIN_2FA_OBLIGATOIRE,
    ADMIN_SESSION_MAX_HEURES: process.env.ADMIN_SESSION_MAX_HEURES,
    SEO_EQUIPE_PLAFOND_PASSAGE_USD: process.env.SEO_EQUIPE_PLAFOND_PASSAGE_USD,
    SEO_EQUIPE_PLAFOND_JOUR_USD: process.env.SEO_EQUIPE_PLAFOND_JOUR_USD,
    SEO_EQUIPE_PLAFOND_SEMAINE_USD: process.env.SEO_EQUIPE_PLAFOND_SEMAINE_USD,
    SEO_EQUIPE_PLAFOND_MENSUEL_USD: process.env.SEO_EQUIPE_PLAFOND_MENSUEL_USD,
    SEO_EQUIPE_DISJONCTEUR_REARME_LE: process.env.SEO_EQUIPE_DISJONCTEUR_REARME_LE,
    NODE_ENV: process.env.NODE_ENV,
    PARRAINAGE_BLOC: process.env.PARRAINAGE_BLOC,
    IMAGE_BANK_STORAGE_PATH: process.env.IMAGE_BANK_STORAGE_PATH,
    EDITORIAL_STORAGE_PATH: process.env.EDITORIAL_STORAGE_PATH,
    IMAGE_BANK_CDN_URL: process.env.IMAGE_BANK_CDN_URL,
    DATABASE_URL: process.env.DATABASE_URL,
    DIRECT_URL: process.env.DIRECT_URL,
    REDIS_URL: process.env.REDIS_URL,
    AUTH_SECRET: process.env.AUTH_SECRET,
    AUTH_URL: process.env.AUTH_URL,
    ADMIN_URL_PREFIX: process.env.ADMIN_URL_PREFIX,
    GOOGLE_FICHE_OFFICIELLE_URL: process.env.GOOGLE_FICHE_OFFICIELLE_URL,
    GOOGLE_FICHE_AVIS_URL: process.env.GOOGLE_FICHE_AVIS_URL,
    ADMIN_EMAIL: process.env.ADMIN_EMAIL,
    SMTP_HOST: process.env.SMTP_HOST,
    SMTP_PORT: process.env.SMTP_PORT,
    SMTP_USER: process.env.SMTP_USER,
    SMTP_PASS: process.env.SMTP_PASS,
    SMTP_FROM_ADDRESS: process.env.SMTP_FROM_ADDRESS,
    SMTP_FROM_NAME: process.env.SMTP_FROM_NAME,
    SMTP_FROM_MARKETING: process.env.SMTP_FROM_MARKETING,
    PMTA_API_URL: process.env.PMTA_API_URL,
    PMTA_API_KEY: process.env.PMTA_API_KEY,
    MAILWIZZ_API_URL: process.env.MAILWIZZ_API_URL,
    MAILWIZZ_API_KEY: process.env.MAILWIZZ_API_KEY,
    CRM_SYNC_ENABLED: process.env.CRM_SYNC_ENABLED,
    BLOG_GABARITS_V2: process.env.BLOG_GABARITS_V2,
    DOSSIER_BALAYAGE_ENABLED: process.env.DOSSIER_BALAYAGE_ENABLED,
    CONTENT_PORTE_OBSERVATION: process.env.CONTENT_PORTE_OBSERVATION,
    EMAIL_MANUEL_ACTIF: process.env.EMAIL_MANUEL_ACTIF,
    EMAIL_MANUEL_NOM_EXPEDITEUR: process.env.EMAIL_MANUEL_NOM_EXPEDITEUR,
    EMAIL_MANUEL_SIGNATURE: process.env.EMAIL_MANUEL_SIGNATURE,
    CHATBOT_KB_UNIFIED: process.env.CHATBOT_KB_UNIFIED,
    METHODE_ACTIVE: process.env.METHODE_ACTIVE,
    METHODE_STUDIO_OUVERT: process.env.METHODE_STUDIO_OUVERT,
    METHODE_STUDIO_SECRET: process.env.METHODE_STUDIO_SECRET,
    BACKLINKS_SYNC_SECRET: process.env.BACKLINKS_SYNC_SECRET,
    VILLES_GENERATEURS_ANNEXES_ACTIFS: process.env.VILLES_GENERATEURS_ANNEXES_ACTIFS,
    DOSSIER_FICHE_AUTO: process.env.DOSSIER_FICHE_AUTO,
    DOSSIER_FICHE_AUTO_DEPUIS: process.env.DOSSIER_FICHE_AUTO_DEPUIS,
    DOSSIER_FICHE_DEMANDE: process.env.DOSSIER_FICHE_DEMANDE,
    DOSSIER_FICHE_DEMANDE_DEPUIS: process.env.DOSSIER_FICHE_DEMANDE_DEPUIS,
    OPCO_SUIVI_ENTREPRISE_ENABLED: process.env.OPCO_SUIVI_ENTREPRISE_ENABLED,
    QUESTIONNAIRE_AVANT_AUDIT_ENABLED: process.env.QUESTIONNAIRE_AVANT_AUDIT_ENABLED,
    QUESTIONNAIRE_PREAUDIT_RGPD_CONTACT: process.env.QUESTIONNAIRE_PREAUDIT_RGPD_CONTACT,
    QUESTIONNAIRE_PREAUDIT_RGPD_CONSERVATION: process.env.QUESTIONNAIRE_PREAUDIT_RGPD_CONSERVATION,
    QUESTIONNAIRE_RELANCES_ENABLED: process.env.QUESTIONNAIRE_RELANCES_ENABLED,
    QUESTIONNAIRE_CONFIRMATIONS_ENABLED: process.env.QUESTIONNAIRE_CONFIRMATIONS_ENABLED,
    QUESTIONNAIRE_TELEGRAM_ENABLED: process.env.QUESTIONNAIRE_TELEGRAM_ENABLED,
    QUESTIONNAIRE_SUIVI_ENABLED: process.env.QUESTIONNAIRE_SUIVI_ENABLED,
    QUESTIONNAIRE_SUIVI_NOTICE_VISIBLE: process.env.QUESTIONNAIRE_SUIVI_NOTICE_VISIBLE,
    QUESTIONNAIRE_EXPORT_COMPLET_ENABLED: process.env.QUESTIONNAIRE_EXPORT_COMPLET_ENABLED,
    TOUR_TELEGRAM_ENABLED: process.env.TOUR_TELEGRAM_ENABLED,
    APPORTEURS_VALIDATION_RDV: process.env.APPORTEURS_VALIDATION_RDV,
    APPORTEURS_LIEN_RESERVATION_ENABLED: process.env.APPORTEURS_LIEN_RESERVATION_ENABLED,
    APPORTEUR_MES_COMMISSIONS_ENABLED: process.env.APPORTEUR_MES_COMMISSIONS_ENABLED,
    APPORTEUR_CONSOLE_DESSIN_ENABLED: process.env.APPORTEUR_CONSOLE_DESSIN_ENABLED,
    APPORTEUR_CHALLENGES_CONSOLE_ENABLED: process.env.APPORTEUR_CHALLENGES_CONSOLE_ENABLED,
    APPORTEUR_CHALLENGES_ESPACE_ENABLED: process.env.APPORTEUR_CHALLENGES_ESPACE_ENABLED,
    APPORTEUR_CHALLENGES_PRIMES_ENABLED: process.env.APPORTEUR_CHALLENGES_PRIMES_ENABLED,
    APPORTEUR_CHALLENGES_ANNONCE_ENABLED: process.env.APPORTEUR_CHALLENGES_ANNONCE_ENABLED,
    APPORTEURS_DECLARATION_EMAILS_ENABLED: process.env.APPORTEURS_DECLARATION_EMAILS_ENABLED,
    APPORTEURS_EMAIL_REFUS: process.env.APPORTEURS_EMAIL_REFUS,
    APPORTEURS_EMAIL_PRIME_VALIDEE_ENABLED: process.env.APPORTEURS_EMAIL_PRIME_VALIDEE_ENABLED,
    APPORTEURS_CONTACT_AUTO: process.env.APPORTEURS_CONTACT_AUTO,
    APPORTEURS_PURGE_RGPD: process.env.APPORTEURS_PURGE_RGPD,
    APPORTEUR_CHANGEMENT_IBAN_ENABLED: process.env.APPORTEUR_CHANGEMENT_IBAN_ENABLED,
    APPORTEUR_ENCAISSEMENT_REJETE_ENABLED: process.env.APPORTEUR_ENCAISSEMENT_REJETE_ENABLED,
    APPORTEUR_PRIMES_SUR_FACTURE_ENABLED: process.env.APPORTEUR_PRIMES_SUR_FACTURE_ENABLED,
    APPORTEUR_PRIMES_ACCORD_FACTURE_ENABLED: process.env.APPORTEUR_PRIMES_ACCORD_FACTURE_ENABLED,
    APPORTEUR_CARTE_VISITE_ENABLED: process.env.APPORTEUR_CARTE_VISITE_ENABLED,
    APPORTEUR_SUPPORTS_FICHES_ENABLED: process.env.APPORTEUR_SUPPORTS_FICHES_ENABLED,
    APPORTEUR_KIT_RESEAUX_ENABLED: process.env.APPORTEUR_KIT_RESEAUX_ENABLED,
    APPORTEUR_OUTILS_COMMUNICATION_ENABLED: process.env.APPORTEUR_OUTILS_COMMUNICATION_ENABLED,
    APPORTEUR_FLYERS_PRIX_ENABLED: process.env.APPORTEUR_FLYERS_PRIX_ENABLED,
    APPORTEUR_CATALOGUE_2027_ENABLED: process.env.APPORTEUR_CATALOGUE_2027_ENABLED,
    APPORTEUR_FLYERS_A5_ENABLED: process.env.APPORTEUR_FLYERS_A5_ENABLED,
    APPORTEUR_EFFACEMENT_CONSOLE_ENABLED: process.env.APPORTEUR_EFFACEMENT_CONSOLE_ENABLED,
    APPORTEUR_KIT_IMPRIMER_ENABLED: process.env.APPORTEUR_KIT_IMPRIMER_ENABLED,
    APPORTEUR_GUIDES_ENABLED: process.env.APPORTEUR_GUIDES_ENABLED,
    APPORTEUR_SUPPORTS_TIROIRS_ENABLED: process.env.APPORTEUR_SUPPORTS_TIROIRS_ENABLED,
    APPORTEUR_ONGLET_JOURNEE_IA_ENABLED: process.env.APPORTEUR_ONGLET_JOURNEE_IA_ENABLED,
    APPORTEUR_VERSEMENT_MENSUEL_ENABLED: process.env.APPORTEUR_VERSEMENT_MENSUEL_ENABLED,
    APPORTEUR_SUITE_ACCUEIL_ENABLED: process.env.APPORTEUR_SUITE_ACCUEIL_ENABLED,
    APPORTEURS_CONTRAT_2_13: process.env.APPORTEURS_CONTRAT_2_13,
    APPORTEUR_CARNET_ENABLED: process.env.APPORTEUR_CARNET_ENABLED,
    APPORTEUR_CARNET_TRANSMISSION_ENABLED: process.env.APPORTEUR_CARNET_TRANSMISSION_ENABLED,
    APPORTEUR_ANNUAIRE_ENABLED: process.env.APPORTEUR_ANNUAIRE_ENABLED,
    APPORTEUR_ANNUAIRE_PLAFOND: process.env.APPORTEUR_ANNUAIRE_PLAFOND,
    APPORTEUR_VERIFIER_ENABLED: process.env.APPORTEUR_VERIFIER_ENABLED,
    APPORTEUR_VERIFIER_PLAFOND: process.env.APPORTEUR_VERIFIER_PLAFOND,
    APPORTEUR_COMPLETER_ENABLED: process.env.APPORTEUR_COMPLETER_ENABLED,
    APPORTEUR_COMPLETER_ENVOI_ENABLED: process.env.APPORTEUR_COMPLETER_ENVOI_ENABLED,
    APPORTEUR_CHALLENGES_COOPTATION_ENABLED: process.env.APPORTEUR_CHALLENGES_COOPTATION_ENABLED,
    APPORTEUR_CHALLENGES_NATURE_ENABLED: process.env.APPORTEUR_CHALLENGES_NATURE_ENABLED,
    RESERVATION_DIRECTE_ACTIVE: process.env.RESERVATION_DIRECTE_ACTIVE,
    APPEL_RAPPEL_ACTIF: process.env.APPEL_RAPPEL_ACTIF,
    QUESTIONNAIRE_PREAUDIT_ADRESSE_ESSAI: process.env.QUESTIONNAIRE_PREAUDIT_ADRESSE_ESSAI,
    APPORTEUR_EMAILS_ESSAI_ADRESSE: process.env.APPORTEUR_EMAILS_ESSAI_ADRESSE,
    IDCC_OPCO_IMPORT_ENABLED: process.env.IDCC_OPCO_IMPORT_ENABLED,
    VISIO_ADRESSES_DE_TEST: process.env.VISIO_ADRESSES_DE_TEST,
    CRM_SYNC_CANDIDATES_ENABLED: process.env.CRM_SYNC_CANDIDATES_ENABLED,
    CRM_SYNC_GUIDE_ENABLED: process.env.CRM_SYNC_GUIDE_ENABLED,
    CRM_SYNC_DOSSIER_ENABLED: process.env.CRM_SYNC_DOSSIER_ENABLED,
    CRM_INBOUND_DOSSIER_ENABLED: process.env.CRM_INBOUND_DOSSIER_ENABLED,
    CRM_INBOUND_RESEAU_ENABLED: process.env.CRM_INBOUND_RESEAU_ENABLED,
    CRM_SYNC_RESEAU_ENABLED: process.env.CRM_SYNC_RESEAU_ENABLED,
    CRM_RESEAU_URL: process.env.CRM_RESEAU_URL,
    CRM_RESEAU_KID: process.env.CRM_RESEAU_KID,
    CRM_RESEAU_SECRET: process.env.CRM_RESEAU_SECRET,
    CRM_RESEAU_LIEN_BASE_URL: process.env.CRM_RESEAU_LIEN_BASE_URL,
    CRM_SYNC_RESEAU_ETAPES_ENABLED: process.env.CRM_SYNC_RESEAU_ETAPES_ENABLED,
    CRM_SYNC_RESEAU_EMPREINTES_ENABLED: process.env.CRM_SYNC_RESEAU_EMPREINTES_ENABLED,
    CRM_SYNC_RESEAU_CANDIDATS_ENABLED: process.env.CRM_SYNC_RESEAU_CANDIDATS_ENABLED,
    CRM_SYNC_RESEAU_NOMS_ENABLED: process.env.CRM_SYNC_RESEAU_NOMS_ENABLED,
    CRM_SYNC_RESEAU_NOMS_RETIRER_ENABLED: process.env.CRM_SYNC_RESEAU_NOMS_RETIRER_ENABLED,
    CRM_RESEAU_INFORMES_DEPUIS: process.env.CRM_RESEAU_INFORMES_DEPUIS,
    CRM_RESEAU_ETAPES_CONSOLE_ENABLED: process.env.CRM_RESEAU_ETAPES_CONSOLE_ENABLED,
    CRM_SYNC_RESEAU_DECLARATIONS_ENABLED: process.env.CRM_SYNC_RESEAU_DECLARATIONS_ENABLED,
    CRM_RESEAU_DECLARATIONS_DEPUIS: process.env.CRM_RESEAU_DECLARATIONS_DEPUIS,
    CRM_SYNC_RESEAU_INDICATEURS_ENABLED: process.env.CRM_SYNC_RESEAU_INDICATEURS_ENABLED,
    CRM_SYNC_RESEAU_DEMENTIS_ENABLED: process.env.CRM_SYNC_RESEAU_DEMENTIS_ENABLED,
    CRM_SYNC_RESEAU_ABSTENTION_ENABLED: process.env.CRM_SYNC_RESEAU_ABSTENTION_ENABLED,
    CRM_SYNC_RESEAU_APPORTEURS_EXCLUS_ENABLED:
      process.env.CRM_SYNC_RESEAU_APPORTEURS_EXCLUS_ENABLED,
    CRM_SYNC_RESEAU_HISTORIQUE_ENABLED: process.env.CRM_SYNC_RESEAU_HISTORIQUE_ENABLED,
    CRM_RESEAU_HISTORIQUE_DEPUIS: process.env.CRM_RESEAU_HISTORIQUE_DEPUIS,
    CRM_SYNC_EXCLUSIONS_SHA256: process.env.CRM_SYNC_EXCLUSIONS_SHA256,
    CRM_SYNC_URL: process.env.CRM_SYNC_URL,
    SITE_SYNC_HMAC_SECRET: process.env.SITE_SYNC_HMAC_SECRET,
    VIVIER_STOCK_ENABLED: process.env.VIVIER_STOCK_ENABLED,
    ENREGISTREMENT_VISIO_PILOTE: process.env.ENREGISTREMENT_VISIO_PILOTE,
    ENREGISTREMENT_VISIO_OUVERT: process.env.ENREGISTREMENT_VISIO_OUVERT,
    TELEGRAM_BOT_TOKEN: process.env.TELEGRAM_BOT_TOKEN,
    TELEGRAM_CALENDLY_BOT_TOKEN: process.env.TELEGRAM_CALENDLY_BOT_TOKEN,
    TELEGRAM_CHAT_ID: process.env.TELEGRAM_CHAT_ID,
    TELEGRAM_CHAT_ID_PRIVE: process.env.TELEGRAM_CHAT_ID_PRIVE,
    ALERTES_CLIENTS_EMAIL: process.env.ALERTES_CLIENTS_EMAIL,
    TURNSTILE_SECRET_KEY: process.env.TURNSTILE_SECRET_KEY,
    CALENDLY_API_TOKEN: process.env.CALENDLY_API_TOKEN,
    CALENDLY_WEBHOOK_SIGNING_KEY: process.env.CALENDLY_WEBHOOK_SIGNING_KEY,
    CALENDLY_APPORTEUR_URL: process.env.CALENDLY_APPORTEUR_URL,
    CALENDLY_FORMATEUR_URL: process.env.CALENDLY_FORMATEUR_URL,
    GSC_BOITE_ZOHO_CLIENT_ID: process.env.GSC_BOITE_ZOHO_CLIENT_ID,
    GSC_BOITE_ZOHO_CLIENT_SECRET: process.env.GSC_BOITE_ZOHO_CLIENT_SECRET,
    GSC_BOITE_ZOHO_REFRESH_TOKEN: process.env.GSC_BOITE_ZOHO_REFRESH_TOKEN,
    GSC_BOITE_ZOHO_ACCOUNT_ID: process.env.GSC_BOITE_ZOHO_ACCOUNT_ID,
    ZOHO_MAIL_CLIENT_ID: process.env.ZOHO_MAIL_CLIENT_ID,
    ZOHO_MAIL_CLIENT_SECRET: process.env.ZOHO_MAIL_CLIENT_SECRET,
    ZOHO_MAIL_REFRESH_TOKEN: process.env.ZOHO_MAIL_REFRESH_TOKEN,
    ZOHO_MAIL_ACCOUNT_ID: process.env.ZOHO_MAIL_ACCOUNT_ID,
    ZOHO_MAIL_DC: process.env.ZOHO_MAIL_DC,
    ZOHO_ENVOYES_SYNC: process.env.ZOHO_ENVOYES_SYNC,
    META_CAPI_ACCESS_TOKEN: process.env.META_CAPI_ACCESS_TOKEN,
    META_CAPI_TEST_EVENT_CODE: process.env.META_CAPI_TEST_EVENT_CODE,
    GOOGLE_CALENDAR_CLIENT_EMAIL: process.env.GOOGLE_CALENDAR_CLIENT_EMAIL,
    GOOGLE_CALENDAR_PRIVATE_KEY: process.env.GOOGLE_CALENDAR_PRIVATE_KEY,
    GOOGLE_CALENDAR_ID: process.env.GOOGLE_CALENDAR_ID,
    ZEPTOMAIL_WEBHOOK_KEY: process.env.ZEPTOMAIL_WEBHOOK_KEY,
    // Stripe Checkout V1 (Booking V1 — ADR 0013)
    STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY,
    STRIPE_PUBLISHABLE_KEY: process.env.STRIPE_PUBLISHABLE_KEY,
    STRIPE_WEBHOOK_SECRET: process.env.STRIPE_WEBHOOK_SECRET,
    STRIPE_ENABLED: process.env.STRIPE_ENABLED,
    STRIPE_LIVE_MODE: process.env.STRIPE_LIVE_MODE,
    STRIPE_API_VERSION: process.env.STRIPE_API_VERSION,
    // DocuSeal self-hosted (Booking V1 — ADR 0014)
    DOCUSEAL_BASE_URL: process.env.DOCUSEAL_BASE_URL,
    DOCUSEAL_API_KEY: process.env.DOCUSEAL_API_KEY,
    DOCUSEAL_WEBHOOK_SECRET: process.env.DOCUSEAL_WEBHOOK_SECRET,
    DOCUSEAL_QUOTE_TEMPLATE_ID: process.env.DOCUSEAL_QUOTE_TEMPLATE_ID,
    DOCUSEAL_CONTRACT_TEMPLATE_ID: process.env.DOCUSEAL_CONTRACT_TEMPLATE_ID,
    CLOUDFLARE_API_TOKEN: process.env.CLOUDFLARE_API_TOKEN,
    CLOUDFLARE_ZONE_ID: process.env.CLOUDFLARE_ZONE_ID,
    CLOUDFLARE_ANALYTICS_TOKEN: process.env.CLOUDFLARE_ANALYTICS_TOKEN,
    R2_ACCOUNT_ID: process.env.R2_ACCOUNT_ID,
    R2_ACCESS_KEY_ID: process.env.R2_ACCESS_KEY_ID,
    R2_SECRET_ACCESS_KEY: process.env.R2_SECRET_ACCESS_KEY,
    R2_BUCKET_NAME: process.env.R2_BUCKET_NAME,
    R2_ENDPOINT: process.env.R2_ENDPOINT,
    R2_BUCKET_IMMUTABLE: process.env.R2_BUCKET_IMMUTABLE,
    R2_PARTAGES_BUCKET_NAME: process.env.R2_PARTAGES_BUCKET_NAME,
    R2_PARTAGES_ACCESS_KEY_ID: process.env.R2_PARTAGES_ACCESS_KEY_ID,
    R2_PARTAGES_SECRET_ACCESS_KEY: process.env.R2_PARTAGES_SECRET_ACCESS_KEY,
    PARTAGES_SECRET: process.env.PARTAGES_SECRET,
    OPPOSITION_JETON_SECRET: process.env.OPPOSITION_JETON_SECRET,
    HETZNER_STORAGE_ENDPOINT: process.env.HETZNER_STORAGE_ENDPOINT,
    HETZNER_STORAGE_BUCKET: process.env.HETZNER_STORAGE_BUCKET,
    HETZNER_STORAGE_KEY: process.env.HETZNER_STORAGE_KEY,
    HETZNER_STORAGE_SECRET: process.env.HETZNER_STORAGE_SECRET,
    HETZNER_STORAGE_USER: process.env.HETZNER_STORAGE_USER,
    HETZNER_STORAGE_HOST: process.env.HETZNER_STORAGE_HOST,
    BACKUP_ENCRYPTION_PASSPHRASE: process.env.BACKUP_ENCRYPTION_PASSPHRASE,
    SENTRY_DSN: process.env.SENTRY_DSN,
    SENTRY_AUTH_TOKEN: process.env.SENTRY_AUTH_TOKEN,
    SENTRY_READ_TOKEN: process.env.SENTRY_READ_TOKEN,
    INDEXNOW_KEY: process.env.INDEXNOW_KEY,
    GOOGLE_SITE_VERIFICATION: process.env.GOOGLE_SITE_VERIFICATION,
    GOOGLE_PSI_API_KEY: process.env.GOOGLE_PSI_API_KEY,
    BING_SITE_VERIFICATION: process.env.BING_SITE_VERIFICATION,
    PLAUSIBLE_SHARED_LINK: process.env.PLAUSIBLE_SHARED_LINK,
    COMPANY_NAME: process.env.COMPANY_NAME,
    COMPANY_REGISTRATION_NUMBER: process.env.COMPANY_REGISTRATION_NUMBER,
    COMPANY_VAT_NUMBER: process.env.COMPANY_VAT_NUMBER,
    COMPANY_ADDRESS: process.env.COMPANY_ADDRESS,
    COMPANY_EMAIL: process.env.COMPANY_EMAIL,
    COMPANY_DPO_EMAIL: process.env.COMPANY_DPO_EMAIL,
    COMPANY_PHONE: process.env.COMPANY_PHONE,
    RETENTION_GENERATION_LOGS_MONTHS: process.env.RETENTION_GENERATION_LOGS_MONTHS,
    RETENTION_WEB_VITALS_MONTHS: process.env.RETENTION_WEB_VITALS_MONTHS,
    RETENTION_FUNNEL_EVENTS_MONTHS: process.env.RETENTION_FUNNEL_EVENTS_MONTHS,
    // Content Generator V1 (Sprint 1 Day 1 AGT-B)
    OPENAI_API_KEY: process.env.OPENAI_API_KEY,
    ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY,
    ANTHROPIC_API_KEY_2: process.env.ANTHROPIC_API_KEY_2,
    ANTHROPIC_API_KEY_3: process.env.ANTHROPIC_API_KEY_3,
    ANTHROPIC_KEY_ORDER_CONTENT_GEN: process.env.ANTHROPIC_KEY_ORDER_CONTENT_GEN,
    CONTENT_GEN_CLAUDE_TYPES: process.env.CONTENT_GEN_CLAUDE_TYPES,
    CONTENT_GEN_FACTCHECK_CLAUDE: process.env.CONTENT_GEN_FACTCHECK_CLAUDE,
    CONTENT_FIDELITY_CHECK: process.env.CONTENT_FIDELITY_CHECK,
    PERPLEXITY_API_KEY: process.env.PERPLEXITY_API_KEY,
    UNSPLASH_ACCESS_KEY: process.env.UNSPLASH_ACCESS_KEY,
    VOYAGE_API_KEY: process.env.VOYAGE_API_KEY,
    VOYAGE_EMBEDDINGS_MAX_TOKENS_PER_DAY: process.env.VOYAGE_EMBEDDINGS_MAX_TOKENS_PER_DAY,
    KB_INGEST_SECRET: process.env.KB_INGEST_SECRET,
    BACKUP_INGEST_SECRET: process.env.BACKUP_INGEST_SECRET,
    KB_AUTO_PUBLISH: process.env.KB_AUTO_PUBLISH,
    KB_BYPASS: process.env.KB_BYPASS,
    // Image Bank (Sprint M? — axionia-image-bank skill v1.0)
    IP_HASH_SALT: process.env.IP_HASH_SALT,
    IMAGE_AUTO_PUBLISH_SCORE: process.env.IMAGE_AUTO_PUBLISH_SCORE,
    // PII at-rest (Méta-cert 2026-05-15 AGENT 12 P0)
    PII_ENCRYPTION_KEY: process.env.PII_ENCRYPTION_KEY,
    PII_ENCRYPTION_KEYS_LECTURE: process.env.PII_ENCRYPTION_KEYS_LECTURE,
    PII_EMPREINTE_SECRET: process.env.PII_EMPREINTE_SECRET,
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
    NEXT_PUBLIC_APP_ENV: process.env.NEXT_PUBLIC_APP_ENV,
    NEXT_PUBLIC_DEFAULT_LOCALE: process.env.NEXT_PUBLIC_DEFAULT_LOCALE,
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY,
    NEXT_PUBLIC_PLAUSIBLE_DOMAIN: process.env.NEXT_PUBLIC_PLAUSIBLE_DOMAIN,
    NEXT_PUBLIC_PLAUSIBLE_API_URL: process.env.NEXT_PUBLIC_PLAUSIBLE_API_URL,
    NEXT_PUBLIC_SENTRY_DSN: process.env.NEXT_PUBLIC_SENTRY_DSN,
    NEXT_PUBLIC_CLARITY_PROJECT_ID: process.env.NEXT_PUBLIC_CLARITY_PROJECT_ID,
    NEXT_PUBLIC_LINKEDIN_PARTNER_ID: process.env.NEXT_PUBLIC_LINKEDIN_PARTNER_ID,
    NEXT_PUBLIC_META_PIXEL_ID: process.env.NEXT_PUBLIC_META_PIXEL_ID,
    NEXT_PUBLIC_CHATBOT_ENABLED: process.env.NEXT_PUBLIC_CHATBOT_ENABLED,
    NEXT_PUBLIC_CHATBOT_PAGES: process.env.NEXT_PUBLIC_CHATBOT_PAGES,
  },
  emptyStringAsUndefined: true,
  skipValidation: process.env.SKIP_ENV_VALIDATION === "true",
});
