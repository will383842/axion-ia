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
| Copie des sauvegardes horaire et quotidienne sur la Storage Box | Le script de copie ne supprime rien : durée à confirmer, elle peut dépasser 12 mois       | `scripts/vps/run-storagebox-mirror.sh`                                                                     |
| Copie chez ZeptoMail                                            | À confirmer                                                                               | (hors du code)                                                                                             |

Un contenu neutralisé peut donc rester dans une sauvegarde jusqu'à environ 12 mois (davantage sur la Storage Box, à confirmer). Après une restauration, le rejeu des effacements le neutralise de nouveau, à condition que le journal des effacements ait été sauvé puis réinjecté (`docs/runbooks/R33-disaster-recovery-cold-start.md`). L'état réel des sauvegardes en production est à confirmer.

### Droits

- **Opposition : stricte.** Une personne opposée ne reçoit jamais l'e-mail, même avec un échange en cours. L'opposition, comme la demande d'effacement, vaut pour toutes les adresses **connues** de la personne, anciennes comprises (`src/server/email-manuel/personne.ts`) ; liste impossible à compléter = refus. Elle est relue à l'ouverture, à l'aperçu, à l'envoi, puis au départ par le worker ; une lecture impossible empêche l'envoi (`src/server/email-manuel/eligibilite.ts`, `src/server/email/verdict-envoi.ts`, `src/server/queue/workers/email-manuel-worker.ts`). Chaque message porte un lien d'opposition (`src/server/email-manuel/rendu.ts`). Sont aussi suivis, même sans e-mail écrit : l'adresse remplacée d'un formateur, les adresses quittées par un apporteur (changements confirmés) et les adresses des contacts clients de la personne. Ce qui reste hors d'atteinte est écrit en tête de `src/server/email-manuel/personne.ts`.
- **Accès.** L'export RGPD rend les e-mails écrits à la personne : dates, état, objet, texte, nom, format et taille des pièces (`src/lib/rgpd-dossier-client.ts`).
- **Effacement : il neutralise, il ne supprime pas.** La demande met la personne à l'écart : plus aucun envoi (`src/server/rgpd/ecarter-au-lieu-d-effacer.ts`). Vider le contenu est ensuite un **geste manuel du fondateur** : l'adresse devient un pseudonyme, le nom, l'objet et le texte sont vidés, le nom des pièces est neutralisé, un envoi en attente est retenu. Le geste se fait **une fois par adresse de la personne**. Les e-mails écrits depuis sa fiche mais envoyés à **une autre adresse** sont seulement listés, et ne sont vidés qu'avec l'option `aussiRattachesAutreAdresse`. Pour un stagiaire, seule l'adresse est masquée ; **limite** : le masquage ne cherche pas la forme codée d'un ancien lien `op1`, l'adresse s'y relit encore après masquage (`masquerAdresseDansTexte`). Les lignes restent, et **les fichiers joints restent dans le stockage** : le fondateur décide (`neutraliserEmailsManuelsPour` dans `src/lib/rgpd-erase.ts`, procédure dans `docs/dpo-templates/03-effacement-art-17.md`).
- **Rectification.** Un brouillon se corrige ; un e-mail parti ne se modifie plus (`src/server/email-manuel/brouillon.ts`). Procédure pour une demande de rectification : à confirmer.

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
  "conservationReelle": "Aucune suppression automatique. Mise à l'écart sur opposition ou demande d'effacement ; l'effacement neutralise la ligne sans la supprimer. Toute suppression est décidée par le fondateur. Sauvegardes chiffrées de la base : jusqu'à environ 12 mois sur Cloudflare R2 ; durée de la copie sur la Storage Box à confirmer.",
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

- **Règle des 23 h du worker, à coder.** Le verrou d'envoi dure 24 heures. Si le worker s'arrête en plein envoi et ne revient qu'après, une tâche reprise peut renvoyer l'e-mail, et la ligne peut dire à tort « rien n'est parti ». La veille applique déjà cette règle (`PREUVE_ABSENCE_VERROU_MS` dans `src/server/email/veille-reponses-en-cours.ts`), pas le worker.
- **Migration `20261226100000_emails_manuels_projet_origine`.** Dès que le code qui la porte est en ligne, vérifier en production qu'elle est passée. `src/server/email-manuel/envoyer.ts` lit la ligne entière : une colonne absente ferait échouer tous les envois.
- **Masquage d'un ancien lien `op1`, à corriger dans le code.** Les stagiaires étant ouverts par #5044, `masquerAdresseDansTexte` (`src/lib/rgpd-erase.ts`) doit aussi retirer l'adresse codée dans le lien.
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
