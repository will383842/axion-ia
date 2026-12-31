# Allumer le réseau d'apporteurs

> Page unique : variables, conteneur, ordre d'allumage. Créée le 2026-11-27 (critique #2464,
> point 26). **Aucune valeur réelle ici** : les secrets se posent dans Coolify, jamais dans le dépôt.

## Règle générale

Les interrupteurs sont **éteints par défaut** : absents = éteints, **seule la valeur exacte
`true`** les allume. Ils sont lus à chaque appel (pas figés au démarrage) mais Coolify demande un
**redémarrage du conteneur** pour qu'une variable change.

Il y a **deux conteneurs** (voir `AGENTS.md`, « DEUX conteneurs, DEUX vitesses ») : l'**app**
(site, console, espace apporteur) et le **worker** (passages planifiés, e-mails). Une variable
lue par les deux se pose sur les deux.

## Variables

| Variable                                            | Conteneur                        | Rôle                                                                                                                                                                     |
| --------------------------------------------------- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `APPORTEURS_VALIDATION_RDV`                         | app **et** worker                | Validation d'une entreprise par rendez-vous (règle du contrat 2.8).                                                                                                      |
| `APPORTEURS_EMAIL_REFUS`                            | app (après le worker)            | E-mail à l'apporteur quand une entreprise est écartée (`refus-annonce.ts`).                                                                                              |
| `APPORTEURS_DECLARATION_EMAILS_ENABLED`             | site ET worker (après le worker) | E-mails de réservation à l'apporteur : accusé de déclaration, point des 10 jours, fin de réservation (`emails-reservation.ts`). Éteint par défaut, valeur exacte `true`. |
| `APPORTEUR_MES_COMMISSIONS_ENABLED`                 | app                              | Page « Mes commissions » et téléchargement des factures.                                                                                                                 |
| `APPORTEUR_CHALLENGES_CONSOLE_ENABLED`              | app                              | Challenges : écrans de la console.                                                                                                                                       |
| `APPORTEUR_CHALLENGES_ESPACE_ENABLED`               | app                              | Challenges visibles dans l'espace. ⛔ Ne pas allumer tant qu'aucun chemin ne verse la prime (point 4 de #2464).                                                          |
| `APPORTEUR_CHALLENGES_ANNONCE_ENABLED`              | app **et** worker                | Annonce d'un challenge par e-mail (une seule fois par personne). Éteint par défaut.                                                                                      |
| `APPORTEUR_CHALLENGES_PRIMES_ENABLED`               | app **et** worker                | Constat des primes de challenge (étape « constat-primes » du worker). Éteint par défaut.                                                                                 |
| `APPORTEUR_CHANGEMENT_IBAN_ENABLED`                 | app (après #2453)                | Changement de RIB par l'apporteur. Voir `apporteurs-changement-iban-retour-arriere.md`.                                                                                  |
| `RESERVATION_DIRECTE_ACTIVE`                        | app                              | Formulaire de réservation directe et liens de rendez-vous.                                                                                                               |
| `PII_ENCRYPTION_KEY`                                | app **et** worker, **identique** | Chiffre IBAN et pièces. Une valeur différente rend les données illisibles d'un côté.                                                                                     |
| `CALENDLY_APPORTEUR_URL`, `CALENDLY_API_TOKEN`      | app **et** worker                | Lien et lecture des rendez-vous. Lien absent = passage suspendu (dit au journal).                                                                                        |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID_APPORTEURS` | app **et** worker                | Alertes Telegram (facultatives). Sur le worker : alertes de surveillance (passage absent). Sans elles, seul l'e-mail interne part.                                       |

L'alerte « entreprise présentée » a son propre salon : `TELEGRAM_CHAT_ID_PRESENTATIONS` (app seulement, facultative).

## Ordre d'allumage

1. **Worker d'abord** pour tout ce qui touche un contrat app↔worker : poser `PII_ENCRYPTION_KEY`
   (identique), Calendly, Telegram, `APPORTEURS_VALIDATION_RDV` ; redémarrer le worker.
2. **Vérifier le worker** : le contenu, pas l'étiquette d'image (voir `AGENTS.md`). Un passage
   quotidien (07:00 UTC) puis un passage horaire (minute 10) doivent tourner sans étape en erreur.
3. **App ensuite** : `PII_ENCRYPTION_KEY`, `APPORTEUR_MES_COMMISSIONS_ENABLED`, puis
   `APPORTEURS_EMAIL_REFUS` (après le worker), `RESERVATION_DIRECTE_ACTIVE`, puis
   `APPORTEUR_CHANGEMENT_IBAN_ENABLED` (après #2453) ; redémarrer l'app.
4. **Challenges en dernier** : `APPORTEUR_CHALLENGES_CONSOLE_ENABLED`, puis
   `…_ESPACE_ENABLED` seulement quand une prime peut réellement être versée.
   **Annonce d'un challenge** : n'allumer `APPORTEUR_CHALLENGES_ANNONCE_ENABLED` que si
   `APPORTEUR_CHALLENGES_ESPACE_ENABLED` est allumé : l'e-mail mène à l'onglet Challenge. Allumer sur le
   worker **et** sur le site. Éteindre le site seul empêche de nouvelles décisions d'annonce, mais
   **n'arrête pas une annonce déjà décidée** : site éteint et worker allumé, elle part quand même.
   Pour l'arrêter : éteindre le worker, ou suspendre le challenge (proposé seulement avec les niveaux
   allumés, sur un challenge déjà « annoncé » ; sinon éteindre le worker). Se pose par le workflow
   `coolify-drapeau.yml` (cible « les-deux », imposée), avec la confirmation écrite (voir « Poser par
   les workflows »).
   ⛔ **Aucun temps fort** (challenge d'une semaine au plus) **n'est annoncé tant que les niveaux ne sont pas
   allumés** (`APPORTEUR_CHALLENGES_PALIERS_ENABLED`), sur le site **et** le worker : l'e-mail partirait
   quelques jours avant le temps fort et renverrait à un onglet qui ne le montre pas encore.
   Pour le constat des primes, voir `APPORTEUR_CHALLENGES_PRIMES_ENABLED`
   (le règlement publié doit porter une date limite de paiement).
   **Un challenge publié avant la fonction** n'est jamais annoncé tout seul : le rôle le plus élevé
   (super administrateur) décide l'annonce par un geste explicite, bouton « Annoncer ce challenge » sur la
   fiche, avec case de confirmation. L'e-mail part ensuite du worker, une seule fois par apporteur.
5. **Retour arrière** : retirer la variable (ou la passer à autre chose que `true`) et
   redémarrer. Aucune donnée n'est effacée.
   ⚠️ **Challenge suspendu** : la suspension reste appliquée même si `APPORTEUR_CHALLENGES_PALIERS_ENABLED`
   est ensuite éteint, mais la fiche ne la montre plus et ne peut plus la lever. Reprendre le challenge
   **avant** d'éteindre ce réglage, ou le rallumer le temps de le reprendre.

## Versement mensuel, contrat 2.13, primes

Un seul réglage par jour. Un accord écrit par geste.

1. `APPORTEUR_ENCAISSEMENT_REJETE_ENABLED` (site et worker) : d'abord compter, en lecture seule, les
   factures client « payées » sans encaissement enregistré (attendu : 0). Sinon leurs commissions se
   bloquent.
2. `APPORTEUR_PRIMES_SUR_FACTURE_ENABLED` (site et worker), avant de valider la première prime.
3. `APPORTEUR_PRIMES_ACCORD_FACTURE_ENABLED` (site et worker), « Mes commissions » allumé.
4. `APPORTEURS_EMAIL_PRIME_VALIDEE_ENABLED` (site) : le worker en ligne connaît déjà le gabarit
   `apporteur-prime-validee`.
5. `APPORTEUR_VERSEMENT_MENSUEL_ENABLED` : site et worker le même jour. Jamais site éteint et worker
   allumé longtemps. Avant d'éteindre : virer ou solder les factures qui portent un avoir en attente.
6. `APPORTEURS_CONTRAT_2_13` (site) : sans effet tant que le contrat 2.11 et le versement mensuel ne
   sont pas allumés sur le site. Le site ne voit pas le réglage du worker : le lire avant.

⚠️ Dès la première signature en 2.13, ne plus éteindre le versement mensuel : l'espace redirait
30 jours à une personne payée le 10. Ne pas allumer `APPORTEURS_CONTRAT_2_12`.

Arrêt d'urgence des primes : `APPORTEUR_CHALLENGES_PRIMES_ENABLED` à `false`, site et worker.

## Poser par les workflows

- **Confirmation écrite** : pour allumer par `coolify-drapeau.yml` un réglage `APPORTEUR_*` ou
  `APPORTEURS_*`, remplir le champ `confirmation_allumage` avec `ALLUMER <NOM_DU_REGLAGE>`. Sans elle,
  l'outil refuse et n'écrit rien. Éteindre (`false`) ou retirer les pilotes (valeur vide) ne la demande pas.
- `APPORTEUR_CHALLENGES_PRIX_MINIMUM_CENTS` (cible `les-deux`) : un montant en centimes, entier de 1 à
  100 000 000, jamais imprimé ; valeur vide pour le retirer.
- Cible imposée pour chaque réglage des challenges et du registre. Après l'écriture, l'outil relit : une clé
  absente ou une valeur différente arrête tout avant le redéploiement. Si Coolify ne rend pas la valeur (jeton
  sans ce droit), l'outil l'écrit en avertissement : contrôler alors avec `printenv <NOM>` dans le conteneur
  du site et dans celui du worker, une fois le redéploiement fini.
- Essai sans rien écrire : cocher `simulation`.
- `APPORTEURS_PURGE_RGPD` ne se pose par aucun outil (décision du fondateur).
- `APPORTEUR_ESPACE_V10_PILOTES` (cible `site`) : identifiants de dossiers en minuscules, 20 au plus,
  séparés par des virgules, sans espace. Les outils n'en affichent que le nombre.
- `APPORTEURS_DECLARATION_EMAILS_ENABLED` et `APPORTEURS_LIEN_RESERVATION_ENABLED` (lien personnel
  `/rdv/<code>`, site et worker) : `coolify-drapeau.yml`, cible `les-deux` (imposée), `true` ou `false`.
  La pose vise les deux applications à la fois : « après le worker » veut dire que le **code** du worker
  est déjà en ligne.
- Remettre `APPORTEURS_LIEN_RESERVATION_ENABLED` à `false` fait répondre **404** aux liens `/rdv/<code>`
  déjà transmis.
- Jeton de désinscription des e-mails, dans l'ordre : secret
  (`coolify-poser-secret-jeton-opposition.yml`, une seule fois) → drapeau `OPPOSITION_JETON_V2`
  (`coolify-drapeau.yml`, `les-deux`) → contrôle (`coolify-lire-drapeaux.yml`). Voir
  `docs/guides-reseau-interrupteurs.md`.
- **Retour arrière** : repasser le drapeau à `false`. Ne jamais changer ni supprimer
  `OPPOSITION_JETON_SECRET`.

## Surveillance des passages (à connaître avant d'allumer)

- Le worker note dans Redis (`apporteurs:dernier-passage-reussi:<nom>`) le dernier passage
  **réussi** (sans étape en erreur) de `reseau-quotidien` et `reseau-facturation`.
- Alerte interne (e-mail + Telegram si configuré, une fois par jour) au-delà de **26 h** et
  **3 h**, ou si la clé est absente (Redis vidé : **une alerte le premier jour est normale**).
- Une étape en erreur dans le passage alerte aussi (une fois par jour et par étape).
- Un apporteur « à vérifier » depuis plus de 2 jours ouvrés déclenche une alerte interne.
- Limite : un worker entièrement arrêté ne peut pas s'alerter lui-même ; la supervision
  Coolify reste nécessaire.

## Paiements Telegram

Le salon Telegram « paiements apporteurs » annonce chaque autofacture à virer (prénom + initiale, montant, numéro, date limite : jamais d'IBAN ni de nom complet) et porte le bouton « Payé ». Le bouton n'envoie aucun argent : il enregistre « Virement fait » (`marquerVerse`) après un virement fait à la main. La console affiche alors la pastille « Payé via Telegram » sur la ligne de l'autofacture (page Commissions).

**Variables** (noms seulement ; les valeurs se posent dans Coolify, site, runtime) :

| Variable                                     | Rôle                                                                                   |
| -------------------------------------------- | -------------------------------------------------------------------------------------- |
| `TELEGRAM_CHAT_ID_PAIEMENTS_APPORTEURS`      | identifiant du salon (voir ci-dessous : il change quand le groupe devient supergroupe) |
| `APPORTEUR_PAIEMENT_TELEGRAM_ENABLED`        | annonces et rappels                                                                    |
| `APPORTEUR_PAIEMENT_TELEGRAM_BOUTON_ENABLED` | webhook : le bouton « Payé » répond                                                    |
| `APPORTEUR_PAIEMENT_TELEGRAM_ADMINS`         | liste blanche `idTelegram:uuidAdmin`, séparés par des virgules                         |
| `TELEGRAM_PAIEMENTS_BOT_TOKEN`               | jeton du bot dédié aux paiements                                                       |
| `TELEGRAM_PAIEMENTS_WEBHOOK_SECRET`          | secret du webhook (en-tête `X-Telegram-Bot-Api-Secret-Token`) ; absent ou faux → 401   |

Absent = éteint pour chaque interrupteur : seule la valeur exacte `true` allume.

**Webhook.** Dans le terminal Coolify du conteneur du site :

```bash
node scripts/telegram-paiements-webhook.ts            # pose le webhook
node scripts/telegram-paiements-webhook.ts --info     # état du webhook
node scripts/telegram-paiements-webhook.ts --retirer  # retire le webhook
node scripts/telegram-paiements-webhook.ts --purger   # s'ajoute à la pose du webhook ou à --retirer ; jette aussi les mises à jour en attente ; employé seul il repose le webhook
```

**Supergroupe.** Quand le bot est promu administrateur du groupe, Telegram convertit le groupe en supergroupe et son identifiant change : relever le nouvel identifiant, mettre à jour `TELEGRAM_CHAT_ID_PAIEMENTS_APPORTEURS`, redémarrer, puis vérifier avec `--info`. Tant que l'identifiant est ancien, le webhook ignore le salon.

**Encaissement rejeté** : `APPORTEUR_ENCAISSEMENT_REJETE_ENABLED` (site et worker, éteint). Allumé, il ajoute en console (super administrateur) le geste qui rouvre une facture client, et refuse tout versement sur une facture dont les encaissements ne sont pas enregistrés : avant d'allumer, vérifier que les factures « payées » des commissions dues ont leurs encaissements.

**Primes sur facture** : `APPORTEUR_PRIMES_SUR_FACTURE_ENABLED` (site et worker, éteint). Ne pas l'allumer sans l'accord du fondateur.

À savoir avant d'allumer :

- Après un rejet, la suspension se lève à la main, une fois le nouveau paiement enregistré. Ne reprenez pas à la main une commission déjà versée tant que le client peut repayer : s'il ne paie pas, l'avoir de la facture déclenche la reprise.
- Mauvais encaissement choisi : ressaisissez-le à sa vraie date, puis levez la suspension. Restent la ligne en échec et le journal. Aucun e-mail n'est envoyé à la levée d'une suspension venue d'un rejet.
- Un paiement reçu mais non enregistré bloque le virement : enregistrer l'encaissement sans attendre.
- Un client qui repaie après la date limite de paiement d'un challenge : la Journée ne compte plus (conforme au règlement).
- Éteindre le réglage après un rejet : la suspension reste, mais le contrôle des encaissements avant virement s'arrête.
- Un rejet sur une commande qui n'a pas encore de commission est refusé. La liste montre les 100 derniers encaissements, tirés des 500 dernières lignes de commission.
- Rien n'est émis vers Partners, qui garde le « paiement reçu » : à décider avant d'allumer avec le lien Partners. Les dossiers de financement et le relevé mensuel (« en litige ») ne sont pas adaptés.

**Outil de test 1 €** : `APPORTEUR_COMMISSION_TEST_ENABLED` (valeur exacte `true`). Il est posé à la main dans Coolify (site, runtime) et se pose aussi par `coolify-drapeau.yml` (cible `site`). Il crée UNE commission de 1,00 € HT (1,20 € TTC si l'apporteur facture la TVA) par apporteur signé, pour essayer le circuit complet ; réservé au super administrateur. Éteindre (retirer la variable) après l'essai.
