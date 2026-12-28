# E-mails écrits à la main depuis la console : fiche du registre RGPD et allumage

> Fiche du traitement « bouton Écrire un e-mail » (lot F10). Rédigée le 26/12/2026 en lisant le code de `main`, plus, pour les six types de fiches, celui de #5044 (fusionnée **avant** ce lot). **Tout est éteint** : l'interrupteur `EMAIL_MANUEL_ACTIF` n'est pas posé. Cette fiche n'allume rien, n'envoie rien et n'importe rien.
>
> Chaque affirmation cite le fichier qui la prouve. Ce que le code ne prouve pas est écrit « à confirmer ».

## 1. Le traitement

Un administrateur écrit un e-mail depuis une fiche de la console, relit l'aperçu exact, puis l'envoie à **une** personne. Aucun texte n'est écrit par une IA et rien ne part sans un clic (`src/lib/email/templates/email-manuel.tsx`, `src/server/email-manuel/envoyer.ts`).

| Point           | Ce que fait le code                                                                                                                                                                                                        | Preuve                                                                                                                             |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Finalité        | Écrire à une personne connue, depuis sa fiche : relation commerciale, suivi des prestations et des formations, suivi des apporteurs et des formateurs                                                                      | `src/server/email-manuel/fiche.ts`                                                                                                 |
| Personnes       | Six types de fiches, ouverts par #5044 : client, contact, rendez-vous, apporteur, formateur, stagiaire. Donc : contacts des clients et des prospects, personnes ayant pris rendez-vous, apporteurs, formateurs, stagiaires | `ENTITES_DESTINATAIRE` dans `src/server/email-manuel/destinataires.ts`, `ENTITES_OUVERTES` dans `src/server/email-manuel/fiche.ts` |
| Qui peut écrire | Rôles `super_admin` et `admin` seulement. Seul l'auteur modifie, envoie ou relance son e-mail                                                                                                                              | `src/server/auth/habilitations.ts`, `src/server/email-manuel/envoyer.ts`                                                           |
| Débit           | 20 envois par heure et 100 par jour et par auteur ; compteur en panne : refus                                                                                                                                              | `src/server/email-manuel/envoyer.ts`                                                                                               |

**Refus.** Aucun envoi si : fiche introuvable ; stagiaire supprimé ou apporteur effacé ; aucune adresse utilisable (effacée ou illisible) ; adresses de la personne impossibles à vérifier en entier (`src/server/email-manuel/destinataires.ts`) ; opposition, demande d'effacement ou rebond définitif ; fiche d'essai hors liste blanche ; personne à informer d'abord (`src/server/email-manuel/eligibilite.ts`).

### Données

| Donnée                                              | Où                                                                      | Protection                                                                                                                                                                                                                                                                                  | Preuve                                                                                                                                                                        |
| --------------------------------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Adresse du destinataire                             | `emails_manuels`                                                        | Chiffrée (AES-256-GCM), plus une empreinte à clé (HMAC) pour la retrouver. **Elle figure aussi, sous forme décodable sans clé, dans le rendu enregistré** (`corps_html`, `corps_texte`) quand le lien d'opposition est un `op1`, c'est-à-dire sans `OPPOSITION_JETON_V2=true` et son secret | `src/server/email-manuel/brouillon.ts`, `src/server/email-manuel/geler.ts`, `src/server/email/opposition-jeton.ts`, `src/lib/pii-crypto.ts`, `src/lib/security/email-hash.ts` |
| Nom du destinataire, objet, texte, rendu envoyé     | `emails_manuels`                                                        | **Non chiffrés par l'application**                                                                                                                                                                                                                                                          | `src/server/email-manuel/brouillon.ts`, `src/server/email-manuel/geler.ts`                                                                                                    |
| État, dates, motif d'échec, rebond, nom de l'auteur | `emails_manuels`                                                        | Aucune adresse dans le motif                                                                                                                                                                                                                                                                | `prisma/schema.prisma`, `src/server/queue/workers/email-manuel-worker.ts`                                                                                                     |
| Pièces jointes                                      | Fichier dans le stockage R2, ligne dans `emails_manuels_pieces_jointes` | 5 fichiers et 10 Mo au plus ; seule une pièce jugée saine par l'antivirus part. Le fichier n'est pas chiffré par l'application                                                                                                                                                              | `src/lib/email-manuel/pieces-jointes.ts`, `src/server/email-manuel/pieces-jointes.ts`                                                                                         |
| Tâche d'envoi                                       | Redis                                                                   | Identifiants seulement, aucune adresse ni texte                                                                                                                                                                                                                                             | `src/server/email-manuel/envoyer.ts`                                                                                                                                          |
| Journal des gestes                                  | `activity_logs`                                                         | Ni adresse, ni nom, ni objet, ni texte                                                                                                                                                                                                                                                      | `src/server/email-manuel/commun.ts`                                                                                                                                           |

### Base légale

La qualification juridique ne se lit pas dans le code. **À confirmer par le fondateur** avant l'importation :

- client, stagiaire, formateur, apporteur : exécution du contrat (RGPD art. 6.1.b) ;
- prospect professionnel et personne ayant pris rendez-vous : intérêt légitime (art. 6.1.f), avec opposition possible dans chaque message.

Deux limites constatées dans le code :

- **Adresse personnelle.** Rien ne distingue une adresse personnelle d'une adresse professionnelle, et aucun écran ne recueille un consentement (`src/server/email-manuel/eligibilite.ts`). Ne pas prospecter un particulier avec ce bouton.
- **Premier contact.** Une personne dont les coordonnées viennent d'un tiers (origine « mention ») ne peut pas recevoir l'e-mail : elle doit d'abord être informée (art. 14). L'envoi est refusé à l'écran et retenu au départ (`src/server/email-manuel/eligibilite.ts`, `src/server/queue/workers/email-manuel-worker.ts`).

### Destinataires

| Destinataire             | Ce qu'il reçoit                                                                                                                                                                                       | Lieu                                                                                                                             |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| ZeptoMail (groupe Zoho)  | Le message complet et ses pièces jointes                                                                                                                                                              | Relais de l'Union européenne (`src/content/subprocessors.ts`)                                                                    |
| Cloudflare (stockage R2) | Les pièces jointes, **et les sauvegardes de la base entière**, chiffrées avant envoi : donc aussi les noms, objets et textes (`scripts/backup-postgres-r2.sh`, `scripts/vps/run-pg-hourly-backup.sh`) | Société américaine, clauses contractuelles types ; **aucune garantie de stockage dans l'Union** (`src/content/subprocessors.ts`) |
| Hetzner                  | Base de données, Redis, et une copie chiffrée de sauvegardes (Storage Box, `scripts/vps/run-storagebox-mirror.sh`)                                                                                    | Allemagne (`src/content/subprocessors.ts`)                                                                                       |

En interne : les administrateurs qui ont le droit d'écrire voient l'historique de la fiche, sans l'adresse.

### Durée réelle

**Rien n'est supprimé automatiquement.** Aucune ligne de code ne supprime une ligne d'`emails_manuels` ni de ses pièces jointes, et les clés de la base (`RESTRICT`) empêchent qu'elles disparaissent avec une fiche (`prisma/schema.prisma`).

| Élément                                                         | Durée constatée                                                                           | Preuve                                                                                                     |
| --------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| E-mails, brouillons compris, et lignes de pièces jointes        | Sans limite                                                                               | `prisma/schema.prisma`                                                                                     |
| Fichiers joints, y compris refusés ou temporaires               | Sans limite côté application ; règle éventuelle du stockage : à confirmer                 | `src/server/email-manuel/pieces-jointes.ts`                                                                |
| Journal des gestes                                              | Sans limite                                                                               | `src/server/queue/workers/retention-purge-worker.ts`                                                       |
| Tâche dans Redis                                                | 7 jours si réussie, 30 jours si échouée                                                   | `src/server/queue/queues.ts`                                                                               |
| Verrou d'envoi, marqueur « parti »                              | 24 heures, 30 jours                                                                       | `src/server/queue/workers/email-worker.ts`, `src/lib/email/reponse-manuelle-etat.ts`                       |
| Sauvegardes de la base sur R2                                   | 24 horaires, 7 quotidiennes, 4 hebdomadaires, 12 mensuelles : **jusqu'à environ 12 mois** | `scripts/vps/run-pg-hourly-backup.sh`, `scripts/backup-postgres-r2.sh`, `scripts/vps/crontab.snapshot.txt` |
| Seconde copie quotidienne de la base sur R2, bucket verrouillé  | Non modifiable pendant 35 jours, expiration à 36 jours (réglages du bucket, hors du code) | `scripts/backup-postgres-r2.sh`, `scripts/controle-copie-verrouillee.sh`                                   |
| Copie des sauvegardes horaire et quotidienne sur la Storage Box | Le script de copie ne supprime rien : durée à confirmer, elle peut dépasser 12 mois       | `scripts/vps/run-storagebox-mirror.sh`                                                                     |
| Copie chez ZeptoMail                                            | À confirmer                                                                               | (hors du code)                                                                                             |

Un contenu neutralisé peut donc rester dans une sauvegarde jusqu'à environ 12 mois (davantage sur la Storage Box, à confirmer). La seconde copie verrouillée ne peut être ni modifiée ni supprimée avant 35 jours, même sur demande ; elle expire à 36 jours, donc avant les copies mensuelles : elle n'allonge pas cette durée. Après une restauration, le rejeu des effacements le neutralise de nouveau, à condition que le journal des effacements ait été sauvé puis réinjecté (`docs/runbooks/R33-disaster-recovery-cold-start.md`). L'état réel des sauvegardes en production est à confirmer.

### Droits

- **Opposition : stricte.** Une personne opposée ne reçoit jamais l'e-mail, même avec un échange en cours. L'opposition, comme la demande d'effacement, vaut pour toutes les adresses **connues** de la personne, anciennes comprises (`src/server/email-manuel/personne.ts`) ; liste impossible à compléter = refus. Elle est relue à l'ouverture, à l'aperçu, à l'envoi, puis au départ par le worker ; une lecture impossible empêche l'envoi (`src/server/email-manuel/eligibilite.ts`, `src/server/email/verdict-envoi.ts`, `src/server/queue/workers/email-manuel-worker.ts`). Chaque message porte un lien d'opposition (`src/server/email-manuel/rendu.ts`). Les liens suivis, ceux qui ne le sont pas et pourquoi : « Adresses suivies », ci-dessous.
- **Accès.** L'export RGPD rend les e-mails écrits à la personne : dates, état, objet, texte, nom, format et taille des pièces (`src/lib/rgpd-dossier-client.ts`).
- **Effacement : il neutralise, il ne supprime pas.** La demande met la personne à l'écart : plus aucun envoi (`src/server/rgpd/ecarter-au-lieu-d-effacer.ts`). Vider le contenu est ensuite un **geste manuel du fondateur** : l'adresse devient un pseudonyme, le nom, l'objet et le texte sont vidés, le nom des pièces est neutralisé, un envoi en attente est retenu. Le geste se fait **une fois par adresse de la personne**. Les e-mails écrits depuis sa fiche mais envoyés à **une autre adresse** sont seulement listés, et ne sont vidés qu'avec l'option `aussiRattachesAutreAdresse`. Pour un stagiaire, seule l'adresse est masquée ; **limite** : le masquage ne cherche pas la forme codée d'un ancien lien `op1`, l'adresse s'y relit encore après masquage (`masquerAdresseDansTexte`). Les lignes restent, et **les fichiers joints restent dans le stockage** : le fondateur décide (`neutraliserEmailsManuelsPour` dans `src/lib/rgpd-erase.ts`, procédure dans `docs/dpo-templates/03-effacement-art-17.md`).
- **Rectification.** Un brouillon se corrige ; un e-mail parti ne se modifie plus (`src/server/email-manuel/brouillon.ts`). Procédure pour une demande de rectification : à confirmer.

### Adresses suivies

Inventaire du 27/12/2026, fait en lisant toutes les colonnes de `prisma/schema.prisma` qui portent une adresse e-mail (en clair, chiffrée ou en empreinte) ou qui relient deux fiches d'une même personne. La règle est dans `src/server/email-manuel/personne.ts`, le point de départ de chaque fiche dans `src/server/email-manuel/destinataires.ts`.

**Suivies**, de proche en proche et dans les deux sens :

| Table                                        | Colonnes                                                                                                             |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `emails_manuels`                             | `destinataire_hash`, `destinataire_chiffre`, `contact_id`, fiche d'origine (sauf fiche client)                       |
| `client_contact_adresses`                    | `email_hash`, `email`, `contact_id`                                                                                  |
| `rencontre_participants`                     | `email_hash` avec `contact_id` (adresse du contact relevée à un rendez-vous)                                         |
| `rencontres`                                 | `calendly_event_id` avec les participants (`contact_id`, `email_hash`) : contact, rencontre, rendez-vous             |
| `trainers`                                   | `email`, `email_remplace`, `candidature_id`                                                                          |
| `job_applications`                           | `email_hash`, `email`, `trainer_id`                                                                                  |
| `job_interviews`                             | `application_id` avec `calendly_event_id`                                                                            |
| `document_recipients`                        | `email` avec `trainer_id`                                                                                            |
| `trainees`                                   | `email`                                                                                                              |
| `calendly_events`                            | `invitee_email`, `linked_submission_id`, `linked_job_application_id`                                                 |
| `submissions`                                | `contact_email_hash`, `contact_email`                                                                                |
| `apporteurs_reseau`                          | `email_hash`, `email`, `submission_id`                                                                               |
| `apporteur_changements_email`                | `ancien_email_hash`, `ancien_email`, changements `confirmee` seulement                                               |
| `team_members`, `team_questionnaire_invites` | `contact_email_hash`, `contact_email_enc`, `apporteur_reseau_id` ; `email_hash`, `contact_email_enc` des invitations |

Une ligne sans empreinte (demande, candidature, changement d'apporteur) est relue en clair pour recalculer la sienne. Une adresse ou une empreinte neutralisée ne relie jamais deux personnes. Adresse illisible, lignes trop nombreuses ou lecture impossible : refus.

**Fiches vidées par un effacement.** Une fiche liée à la personne dont l'adresse a été remplacée ne mène plus à cette adresse : refus, et texte du brouillon masqué. Comptent : `submissions`, `calendly_events`, `trainees`, `trainers` et ses lignes `document_recipients`, `apporteurs_reseau` (ou un changement d'adresse confirmé vidé, `efface_at`), et une participation (`rencontre_participants`) d'un contact renommée « Personne effacée ». Un contact client (`client_contacts`) dont le nom vaut « Personne effacée » compte aussi, même sans aucun rendez-vous. Un dossier apporteur jamais engagé, effacé par ménage (`efface_le`), ne compte pas. L'adresse du réservant d'un rendez-vous n'est suivie que si ce rendez-vous est rattaché à la personne.

`rgpd_demandes` (demandes des stagiaires) est lue à la composition et au départ, sans rien écrire : suppression demandée ou traitée = refus ; demande d'accès ou suppression refusée = pas de blocage ; type ou état inconnu, ou lecture impossible = refus (`src/server/email-manuel/suppression-stagiaire.ts`).

**Trace durable d'un effacement** (`empreintes_interdites`, `src/server/email-manuel/trace-effacement.ts`). Chaque geste d'effacement y écrit des empreintes (adresses et fiches de la personne), jamais une adresse. Seul le bouton la lit, à la composition, au départ et pour masquer un brouillon ; les convocations, factures et autres envois ne changent pas. Un ménage (dossier apporteur jamais engagé, page « Équipe », retrait d'une personne, d'un client, d'un rendez-vous ou d'une ligne d'annuaire, fin de conservation des rendez-vous, purge à 24 mois, demande supprimée pour un autre motif que « Demande de la personne ») n'écrit que si la personne était déjà opposée ou effacée. Une personne effacée qui revient d'elle-même reste bloquée tant que le blocage n'est pas levé.

- **Durée et base légale** : à confirmer avant la mise en service. Aucune suppression automatique dans l'état actuel.
- **Trace incomplète** (tous les liens n'ont pas pu être lus) : l'effacement a eu lieu, et **tous** les envois du bouton sont refusés (cause au journal) jusqu'à ce qu'elle soit levée à la main.
- **Sortir d'une trace incomplète.** Relancer le geste **ne suffit pas** : le premier passage a pu effacer la ligne qui reliait la personne à une autre de ses fiches, le geste relancé ne la voit plus, et rien ne le dirait. L'arrêt général reste donc en place. Dans cet ordre : 1. corriger la cause (ligne illisible, voir le journal) ; 2. retrouver toutes les adresses connues de la personne, y compris celles des fiches qui lui étaient liées (formateur, apporteur, stagiaire, rendez-vous, contact client), et mettre chacune « à l'écart » (Conformité RGPD) ; 3. seulement ensuite, lever la trace (requête ci-dessous) ; 4. relancer le geste s'il peut l'être : il repose alors une trace complète. **Ne jamais lever avant l'étape 2** : la levée débloque tout le monde, y compris la personne effacée si seule la trace la protégeait.
- **Suivi impossible pendant un ménage** : retrait d'un client ou d'un rendez-vous à la main, retrait d'une ligne d'annuaire, fin de conservation des rendez-vous et purge à 24 mois ne suppriment rien et le disent (à l'écran ou au journal). Ils se refont une fois la cause corrigée.
- **Trace impossible à préparer** (table absente, lecture en échec) : candidature, demande (à l'unité ou en lot), page « Équipe » et stagiaire répondent « Rien n'a été effacé » ; la demande RGPD d'un stagiaire reste à traiter.
- **Un ménage rend une opposition permanente.** La trace qu'il pose reste même si l'opposition est levée ensuite dans la console : la personne reste bloquée pour le bouton tant que la trace n'est pas levée à la main, elle aussi.
- **Lever une erreur** (la personne n'aurait pas dû être bloquée), sans jamais supprimer la ligne : `UPDATE empreintes_interdites SET levee_le = now() WHERE origine = '<origine>' AND cible_id = '<identifiant>';`, puis une ligne au journal d'activité. Si la personne a aussi une demande de suppression ou une fiche vidée, lever la trace ne suffit pas. Un nouveau geste d'effacement repose la trace levée.
- **Effacements faits avant cette table** : `tsx scripts/reprise-effacements-passes.ts` (à blanc par défaut, des nombres seulement ; `--appliquer` sur décision du fondateur). Le reste se reprend à la main à partir des demandes reçues, avec « Mettre une adresse à l'écart » dans Conformité RGPD, une fois par adresse connue ; ce geste coupe **tous** les envois, pas seulement le bouton.

**Écartées**, avec la raison :

| Colonnes                                                                                                                                                                                     | Raison                                                                                                             |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `clients.contact_email`, `submissions.fiche_client_id` et les autres `client_id`                                                                                                             | Une fiche client porte plusieurs personnes : elle ne relie rien, ses autres contacts restent joignables            |
| `trainers.email_hash`                                                                                                                                                                        | Recalculée depuis `email`, qui est en clair                                                                        |
| `apporteur_changements_email.nouvel_email` et `nouvel_email_hash`                                                                                                                            | Devenue l'adresse de la fiche si le changement est confirmé ; sinon, peut être celle d'un tiers                    |
| `demandes_changement_formateur.valeur`                                                                                                                                                       | Aucun code n'y enregistre d'adresse e-mail : le changement laisse `email_remplace`                                 |
| `coaching_sessions.beneficiaire_email`                                                                                                                                                       | Aucun code n'enregistre cette adresse avec un stagiaire (`trainee_id`) : elle ne relie rien                        |
| `coaching_sessions.tuteur_entreprise_email`, `financeur_contact_email`, `sous_traitants_of`, `partenariats`, `reclamations`, `ed_invites`                                                    | Autre personne, ou ligne qui ne mène à aucune autre fiche                                                          |
| `submission_replies.to_email`, `job_application_replies.to_email`, `apporteur_messages_recus`                                                                                                | Copie de l'adresse de la fiche : aucun code ne modifie ensuite celle d'une demande ou d'une candidature            |
| `submission_inbound_replies`, `job_application_inbound_replies`                                                                                                                              | Une réponse à l'adresse de la fiche n'apprend rien ; venue d'une autre adresse, elle peut être celle d'un collègue |
| `team_member_demandes`, `apporteur_blocages_declaration`                                                                                                                                     | Empreinte recopiée de la demande ; le rendez-vous y est rattaché par la même adresse                               |
| `presentations_contact.presente_id`, `chat_escalations.submission_id`                                                                                                                        | Aucun code ne les remplit                                                                                          |
| `chat_escalations.contact_email`, `newsletter_subscribers`, `guide_requests`, `knowledge_bookmarks`, `podcast_requests`, `authors`, `prospection_company`, `prospection_health_practitioner` | Une seule adresse, aucun lien vers une autre fiche de la personne                                                  |
| `tour_demandes`                                                                                                                                                                              | `doublon_de_id` peut désigner un collègue (même domaine) : il ne désigne pas une personne                          |
| `questionnaires_avant_audit` et leurs courriers                                                                                                                                              | Le lien peut être envoyé à un collègue de la personne du rendez-vous                                               |
| `presentations_entreprise.personne_email`                                                                                                                                                    | Personne présentée par l'apporteur, pas l'apporteur                                                                |
| `customer_reviews`, `collaborator_reviews`, `review_invitations`                                                                                                                             | Copie de l'adresse au moment de l'invitation                                                                       |
| `admin_users`, `ed_membres`, `content_gen_audit_log`, `acquisition_spend`                                                                                                                    | Comptes de l'équipe                                                                                                |
| `crm_inbound_events.email_hash`                                                                                                                                                              | Empreinte calculée autrement par le CRM : elle ne se compare pas aux autres                                        |
| `email_oppositions`, `reservations_interdites`                                                                                                                                               | Refus par adresse, sans lien vers une fiche                                                                        |

**Limites acceptées**

- **Changement d'apporteur annulé (`annulee_retour`) : non suivi.** La personne a déclaré que le changement n'était pas d'elle, donc la nouvelle adresse peut être celle d'un tiers. Si elle était en réalité la sienne, une demande posée sur cette seule adresse n'est pas vue depuis l'ancienne. Rien en base ne distingue les deux cas.
- **Copies figées non lues** : adresse du signataire (`document_signatures`, `coaching_seance_signatures`, jetons de signature et d'émargement, feuilles de présence sans inscription) et journaux d'envoi (`email_logs`, `email_outbox`, `emails_suivi`, `emails_zoho_envoyes`). Elles peuvent porter une ancienne adresse de stagiaire que sa fiche n'a plus. Seule exception : les feuilles de présence signées par un stagiaire (`emargement_signatures` avec inscription), lues sans jamais être modifiées.
- **Adresse que la base n'a plus** : ancienne adresse d'un stagiaire ou d'un rendez-vous à qui rien n'a été écrit d'ici, avant-dernière adresse d'un formateur, demande liée dont l'adresse a déjà été effacée.
- **Stagiaire déjà anonymisé** : sa fiche ne porte plus son adresse. Il n'est retrouvé depuis une autre fiche que s'il a signé une feuille de présence, ou si un e-mail lui avait été écrit depuis la sienne.
- **Adresse remplacée ou retirée d'une fiche qui reste** : pour l'adresse d'un stagiaire, l'adresse vidée d'un contact de facturation et l'adresse perdue d'un formateur, une trace est posée si la personne était déjà opposée ou effacée ; si elle ne peut pas l'être, l'adresse n'est pas modifiée. La suppression d'une ligne de l'annuaire des documents (`document_recipients`) est couverte de la même façon (origine `retrait_annuaire`). Non couvertes : les adresses remplacées avant cette version.
- **Faute de frappe sur l'adresse d'un tiers opposé** : la corriger pose la trace sur la bonne personne, qui reste bloquée tant que le blocage n'est pas levé à la main.
- **Opposition reçue après la correction** : une opposition enregistrée sur l'ancienne adresse après son remplacement (ou pendant l'écriture) n'est pas reliée à la nouvelle.
- **Adresse partagée** : elle relie ses porteurs. L'opposition de l'un bloque les autres ; c'est voulu.

## 2. Ligne à importer dans Conformité RGPD

⛔ **Ne jamais importer cette ligne seule.** Un import remplace la liste : toute activité absente du fichier passe « archivée » (`src/features/conformite-rgpd/base.ts`). Ajouter l'objet ci-dessous à la liste `traitements` du fichier `registre.json` **complet et à jour**, puis importer ce fichier. L'objet seul est refusé par la console, exprès.

La clé d'une activité s'écrit `id` dans le fichier et devient `cle` en base. Non importée à ce jour.

```json
{
  "id": "emails-manuels-console",
  "nom": "E-mails écrits à la main depuis la console",
  "personnes": [
    "Contacts des clients",
    "Contacts des prospects",
    "Personnes ayant pris rendez-vous",
    "Apporteurs",
    "Formateurs",
    "Stagiaires"
  ],
  "donnees": [
    "Adresse e-mail (chiffrée, avec empreinte ; décodable dans le rendu enregistré si le lien d'opposition est un op1)",
    "Nom",
    "Objet et texte du message",
    "Pièces jointes",
    "Dates, état de l'envoi et rebond",
    "Nom de l'auteur"
  ],
  "finalite": "Relation commerciale, suivi des prestations et des formations, suivi des apporteurs et des formateurs ; prospection auprès des professionnels.",
  "baseLegale": "Exécution du contrat (art. 6.1.b) pour les clients, stagiaires, formateurs et apporteurs ; intérêt légitime (art. 6.1.f) pour les prospects professionnels et les personnes ayant pris rendez-vous. À confirmer par le fondateur.",
  "conservationAnnoncee": "Clients : durée de la relation, puis délais légaux de réclamation. Prospects : trace des échanges, sans suppression automatique, effacement sur demande.",
  "conservationReelle": "Aucune suppression automatique. Mise à l'écart sur opposition ou demande d'effacement ; l'effacement neutralise la ligne sans la supprimer. Toute suppression est décidée par le fondateur. Sauvegardes chiffrées de la base : jusqu'à environ 12 mois sur Cloudflare R2, dont une seconde copie quotidienne verrouillée 35 jours et expirée à 36 jours ; durée de la copie sur la Storage Box à confirmer.",
  "destinataires": [
    { "nom": "ZeptoMail (groupe Zoho)", "pays": "Union européenne", "horsUE": false },
    {
      "nom": "Cloudflare (stockage R2 : pièces jointes et sauvegardes chiffrées de la base)",
      "pays": "États-Unis, clauses contractuelles types",
      "horsUE": true
    },
    { "nom": "Hetzner (hébergement et copie de sauvegarde)", "pays": "Allemagne", "horsUE": false }
  ],
  "securite": "Adresse chiffrée (AES-256-GCM) et empreinte HMAC, mais décodable dans le rendu enregistré si le lien d'opposition est un op1 (le jeton opaque op2 est une condition de l'allumage) ; sauvegardes chiffrées avant envoi ; nom, objet, texte et pièces jointes non chiffrés par l'application. Accès réservé aux administrateurs. Antivirus sur les pièces. Journal des gestes sans donnée de personne.",
  "droits": "Opposition stricte par le lien de chaque message ; accès par l'export RGPD ; effacement par neutralisation, geste manuel du fondateur."
}
```

À compléter quand on pourra écrire à une adresse sans fiche.

## 3. Avant l'allumage

À faire **avant** la première étape :

**Avant la fusion de F15, déjà** (et pas seulement avant l'allumage) : corriger une adresse (stagiaire, contact de facturation, formateur) suit la personne même bouton éteint. Un suivi impossible refuse la correction, y compris pour une personne non opposée. Il faut donc, avant cette fusion : les trois comptages ci-dessous (demandes, candidatures liées, changements d'adresse d'apporteur) sans ligne illisible et sous 2 000, à relire juste avant de fusionner ; et la migration `20261227090000_empreintes_interdites` passée en production.

- **Règle des 23 h du worker, à coder.** Le verrou d'envoi dure 24 heures. Si le worker s'arrête en plein envoi et ne revient qu'après, une tâche reprise peut renvoyer l'e-mail, et la ligne peut dire à tort « rien n'est parti ». La veille applique déjà cette règle (`PREUVE_ABSENCE_VERROU_MS` dans `src/server/email/veille-reponses-en-cours.ts`), pas le worker.
- **Migration `20261226100000_emails_manuels_projet_origine`.** Dès que le code qui la porte est en ligne, vérifier en production qu'elle est passée. `src/server/email-manuel/envoyer.ts` lit la ligne entière : une colonne absente ferait échouer tous les envois.
- **Masquage d'un ancien lien `op1`, à corriger dans le code.** Les stagiaires étant ouverts par #5044, `masquerAdresseDansTexte` (`src/lib/rgpd-erase.ts`) doit aussi retirer l'adresse codée dans le lien.
- **Aucune demande sans empreinte.** Une seule demande sans empreinte et illisible, ou 2 000 sans empreinte, bloquent tous les envois (cause au journal : « envois bloqués »). À lire en production, résultat attendu `0` : `SELECT count(*) FROM submissions WHERE contact_email_hash IS NULL AND contact_email NOT LIKE 'erased:%';`. Sinon, `pnpm backfill:cle-personne` (essai à blanc), puis `--appliquer` sur décision du fondateur ; il saute les lignes effacées.
- **Aucune candidature liée ni changement d'adresse d'apporteur sans empreinte.** Résultat attendu `0` pour chacune des deux requêtes ci-dessous (mêmes filtres que `lignesSansEmpreinte`, `src/server/email-manuel/personne.ts`). Le script de rattrapage ne traite **que** les demandes : un nombre non nul ne bloque que si une ligne est illisible ou s'il atteint 2 000 ; toute correction passe par le fondateur.

```sql
SELECT count(*) FROM job_applications c WHERE c.email_hash IS NULL AND (c.trainer_id IS NOT NULL
  OR EXISTS (SELECT 1 FROM trainers t WHERE t.candidature_id = c.id)
  OR EXISTS (SELECT 1 FROM calendly_events e WHERE e.linked_job_application_id = c.id)
  OR EXISTS (SELECT 1 FROM job_interviews i WHERE i.application_id = c.id AND i.calendly_event_id IS NOT NULL));
SELECT count(*) FROM apporteur_changements_email WHERE statut = 'confirmee'
  AND ancien_email IS NOT NULL AND (ancien_email_hash IS NULL OR ancien_email_hash = '');
```

- **Table des empreintes.** `prisma migrate status` à jour (migration `20261227090000_empreintes_interdites`) : table absente, le bouton refuse tout et les effacements échouent. Aucune trace incomplète, résultat attendu `0` : `SELECT count(*) FROM empreintes_interdites WHERE NOT complete AND levee_le IS NULL;`
- **Durée et base légale des empreintes** : à confirmer avant la mise en service.
- Les autres points de la liste privée « à faire avant tout allumage » du chantier.

### Les trois variables

| Variable                      | Où                 | Rôle                                                                                                                        |
| ----------------------------- | ------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| `EMAIL_MANUEL_ACTIF`          | site **et** worker | Allumé seulement si `true`. Le worker la relit au départ : posée sur le site seul, chaque envoi finit en échec, sans partir |
| `EMAIL_MANUEL_NOM_EXPEDITEUR` | site               | Nom d'expéditeur, 80 caractères utiles. Figé à la création du brouillon                                                     |
| `EMAIL_MANUEL_SIGNATURE`      | site               | Signature, 200 caractères au plus. Figée à l'aperçu                                                                         |

Aucun workflow du dépôt ne connaît ces clés : elles se posent à la main dans Coolify, puis le conteneur redémarre. Les vraies valeurs ne s'écrivent jamais dans ce dépôt.

### Ordre d'allumage

Chaque étape bloque la suivante.

1. Accord **écrit** du fondateur pour l'allumage (l'accord donné pour le code ne suffit pas).
2. Lots 1 à 6 et règle des 23 h en ligne, sur le site **et** dans le contenu du conteneur worker ; migration vérifiée.
3. Ligne `emails-manuels-console` importée dans le registre, après avoir complété personnes, finalité et base légale selon les fiches réellement en ligne (#5044). **Condition** : `OPPOSITION_JETON_V2=true` et son secret `OPPOSITION_JETON_SECRET` (32 caractères au moins) sur le site **et** sur le worker, à relire dans les deux conteneurs avant l'allumage. Sans eux, l'adresse est lisible dans le lien d'opposition et dans le rendu enregistré (`src/server/email/opposition-jeton.ts`).
4. `EMAIL_MANUEL_NOM_EXPEDITEUR` et `EMAIL_MANUEL_SIGNATURE` posés sur le site.
5. `EMAIL_MANUEL_ACTIF=true` sur le worker, puis sur le site, à un moment calme.
6. Essai depuis une fiche de test vers une adresse du fondateur **réservée aux essais**. Une fiche d'essai n'écrit qu'aux adresses de la liste blanche : l'y ajouter d'abord, sinon l'essai est refusé (`src/server/email-manuel/eligibilite.ts`). Vérifier : objet, nom d'expéditeur, pièce `docx` qui s'ouvre, lien d'opposition (son jeton commence par `op2.`), `Message-ID` reçu.
7. Cliquer sur ce lien d'opposition, puis réécrire à la même adresse : l'envoi doit être refusé. Ce clic enregistre une **vraie opposition** : d'où l'adresse réservée aux essais.
8. Surveiller 48 heures : aucun e-mail `en_file` depuis plus de 30 minutes.

### Arrêt

Retirer `EMAIL_MANUEL_ACTIF` du site, puis du worker, et redémarrer les deux. Le bouton et l'historique disparaissent de la fiche. Une tâche encore en file ne part pas, **sauf envoi déjà commencé** : le worker relit la variable et écrit « échec, rien n'est parti ». Mais il contrôle d'abord la trace d'un envoi précédent : marqueur présent, la ligne passe « envoyé » ; verrou resté seul, « issue inconnue », et la tâche peut être reportée jusqu'à environ 30 minutes. Attendre que la file ne porte plus aucune tâche `email-manuel-*`. Un envoi déjà remis au relais ne se rattrape pas. Aucune donnée n'est supprimée.

### Jamais de retour arrière du worker

Un worker antérieur au lot 3 ne connaît ni le verrou, ni le marqueur, ni les contrôles au départ de ce gabarit. La règle d'`AGENTS.md` (« Worker d'e-mails : jamais de retour arrière ») s'étend donc à lui. Si un retour est forcé malgré tout, **avant** de démarrer l'ancien worker :

1. Éteindre `EMAIL_MANUEL_ACTIF` (site et worker) et redémarrer.
2. Laisser le worker en place vider la file, **sauf envoi déjà commencé** (cf. « Arrêt ») : attendre qu'elle ne porte plus de tâche `email-manuel-*`, jusqu'à environ 30 minutes.
3. S'il en reste : mettre la file `emails` en pause et **attendre 3 minutes** l'expiration des verrous BullMQ avant de retirer une tâche `active` (procédure « Worker d'e-mails : jamais de retour arrière » d'`AGENTS.md`). Chercher les tâches `email-manuel-*` dans les états `active`, `waiting`, `paused`, `delayed` et `prioritized`. Noter leur `emailManuelId` et l'existence des clés `verrou:envoi-reponse:email-manuel:<id>` et `envoye:envoi-reponse:email-manuel:<id>`, puis retirer ces tâches de la file.
4. Clé présente : un humain vérifie dans ZeptoMail avant tout nouvel envoi.
5. **La ligne.** Une tâche retirée à la main laisse l'e-mail `en_file`, et un worker antérieur au lot 6 n'a pas la veille qui le clôt. Garder le worker en place (file toujours en pause) jusqu'à ce que sa veille ait clos ces lignes, passé 30 minutes après leur mise en file (`src/server/email/veille-reponses-en-cours.ts`). S'il ne peut plus tourner, noter leurs identifiants : un humain tranche chacune dans ZeptoMail. Ensuite seulement, démarrer l'ancien worker et reprendre la file.
