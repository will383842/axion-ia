# Note d'expert : écrans et Telegram du chantier « échanges » (11/12/2026)

Lecture seule de `main` (`bd41aa96a`). Aucun code, aucune migration. Maquette :
`docs/plans/maquettes/echanges-composeur-fil-telegram.html`. Le cas vivant du 11/12
n'est pas nommé ici : un fichier versionné ne porte pas le nom d'une cliente.

## 1. Ce qui existe (et sert de socle)

- **Composeur** `src/components/admin/contacts/ReplyComposer.tsx` : fenêtre modale, machine
  d'états `idle/sending/queued/sent/failed` (l. 15-20), sondage du statut réel 6 × 2 s
  puis « arrière-plan » (l. 149-175), pied collant (l. 381), confirmation avant perte
  (l. 228-234). Monté sur toute fiche (`SubmissionDetailContent.tsx:260`).
- **Action** `src/features/admin-submissions/reply-actions.ts:67-240` : pré-vol de l'adresse,
  rendu du gabarit, ligne `SubmissionReply` + compteurs en transaction, mise en file
  `submission-reply` sans donnée personnelle dans la charge (l. 164-168).
- **Gabarit** `src/lib/email/templates/submission-reply.tsx` (famille B, bouton « Réserver un
  appel », signature « Williams »).
- **Grammaire** `src/lib/email/markdown-leger.ts` : pure, sans import, gras/italique/lien,
  liste blanche des schémas de lien (`hrefEstSur`, l. 80-88).
- **Historique** `src/components/admin/contacts/ReplyHistory.tsx` : envois seulement, avec
  lecteur de la mise en forme envoyée.
- **Fiche personne** `contacts/personne/[empreinte]/page.tsx` : traces (`lireFichePersonne`)
  - e-mails envoyés (`lireEmailsAdressesA`, journal + envois Zoho, l. 78-79 et 156-159).
- **Réponses entrantes : le modèle existe déjà trois fois** :
  `features/commercial-application/reponses-entrantes-apporteur.ts`,
  `features/admin-job-applications/reponses-entrantes-candidature.ts`,
  `server/qualiopi/formateurs-independants/reponses-entrantes.ts` (une seule lecture Zoho,
  un seul curseur, une ligne par `zoho_message_id` unique, alerte à la création seulement,
  `estReponseAutomatique` → gardée sans alerte). **Le 4ᵉ relevé (« demandes du site ») doit se
  greffer sur ce même passage, pas en ouvrir un cinquième.**

## 2. Pièges trouvés (preuves)

1. **L'aperçu ment sur les retours à la ligne.** Aperçu : `whitespace-pre-line`
   (`ReplyComposer.tsx:80`). E-mail : `paragraphStyle` sans `white-space`
   (`templates/_layout.tsx:519-524`) → une ligne simple est fusionnée. Le modèle « Suivi
   intervention » (`ReplyComposer.tsx:124`, trois lignes « - … ») s'affiche en liste à
   l'écran et part **sur une seule ligne** chez la personne.
2. **Deux grammaires, encore.** `submission-reply.tsx:9-13` affirme qu'il n'en reste qu'une ;
   faux : `ReplyComposer.tsx:43-102` garde sa copie, **sans `hrefEstSur`** (un lien
   `javascript:` s'affiche cliquable dans l'aperçu ; il est retiré à l'envoi). Le composeur
   des candidatures, lui, importe bien `fragmenter` (`candidatures/[id]/ComposerReponse.tsx:42`).
3. **Couleurs hors charte dans l'e-mail.** Liens `emailStyles.COLORS.accent = C.blue`
   (`_layout.tsx:1307`, `#1a4dd9`, l. 446) et liseré `terracotta = #c24a1b` (l. 442,
   `submission-reply.tsx:103`). La charte § 13.2 : liens `#b23f16`, « plus de `#c24a1b`
   […] ni de liens bleus ». L'aperçu de la console utilise `--color-admin-info` (bleu,
   `ReplyComposer.tsx:91`). Le changement touche **tous** les gabarits famille B : décision de
   Will via § 17 de la charte avant d'y toucher ; pour le composeur, aligner sur le gabarit.
4. **Le mot interdit est à l'écran** : `ReplyComposer.tsx:317` (« markdown léger : **gras** »),
   `:338`, champ en police à chasse fixe `admin-input-mono` (`:327`). Le nom du paramètre
   `bodyMarkdown` (`reply-actions.ts:54`) est interne : le garder, il est dans la charge des
   jobs en vol (règle app↔worker d'AGENTS.md).
5. **« Réessayer » sur une issue inconnue = doublon possible.** Le sondage met
   `st.errorMsg` en message (`ReplyComposer.tsx:164`) puis propose « Réessayer » sans
   distinction (`:391-397`) ; `retryFailedReplyAction` n'accepte que `failed`
   (`reply-actions.ts:697`) mais ne refuse pas le préfixe `[issue-inconnue]`
   (`src/lib/email/reponse-manuelle-etat.ts:10-18`, `estIssueInconnue` l. 34). L'écran doit
   bifurquer sur `estIssueInconnue` : bouton « J'ai vérifié dans ZeptoMail : renvoyer » +
   confirmation, jamais un « Réessayer » nu.
6. **« Envoyée » est trop fort.** `sent` = le relais a accepté, pas la remise. Libellé honnête :
   « Envoyée (acceptée par le relais à HH:MM) » ; `delivered`/`bounced` viennent ensuite.
7. **Le brouillon ne survit à rien.** État React seulement (`ReplyComposer.tsx:141-142`) :
   rechargement, déconnexion ou `router.refresh` côté parent = perdu. Les tests figent « fermer
   confirmé vide le brouillon » (`__tests__/ReplyComposer.fenetre-et-brouillon.spec.tsx:87`) :
   à garder pour la fermeture confirmée, pas pour la fermeture accidentelle.
8. **Bouton à retirer + test qui l'exige.** « Convertir en client »
   (`SubmissionDetailContent.tsx:257`) est exigé par
   `submissions/_v2/__tests__/la-fiche-apporteur-ne-propose-rien-de-client.spec.tsx:152-158`.
   Retirer les deux dans la même PR ; garder « Créer le devis » quand le client existe
   (`:250`), et le pré-remplissage `qualiopi/clients/new?fromSubmission=` comme chemin
   interne (la règle « client selon nos conditions » relève du plan global).
9. **Échelle typographique.** Jetons `--text-admin-*` (`src/app/admin.css:167-173`, corps 16).
   `ReplyHistory.tsx` est en `text-sm`/`text-xs` (12 px) pour l'erreur (`:110`, `:118`) :
   la charte § 13.8 fixe 14 px au moins. Le fil neuf : `--text-admin-base` pour les messages,
   `--text-admin-md` (14) pour les métadonnées, jamais `xs`.
10. **Telegram : le précédent apporteur n'est pas le bon modèle.** `APPORTEUR_REPLIED` porte
    `contactName` → prénom + initiale (`notifications/format.ts:745-760`). La règle du dépôt
    l'autorise (`__tests__/telegram-sans-donnees-personnelles.spec.ts:4-8`), mais Will
    demande « sans donnée personnelle » : suivre `CANDIDAT_REPLIED` (`format.ts:766-784`,
    ni nom ni objet). `ADMIN_REPLIED_TO_SUBMISSION` existe, canal vide
    (`routing.ts:86`), aucun émetteur : ne pas le réveiller.
11. **La déduplication du hub ne suffit pas** : clé Redis 300 s (`notifications/dedup.ts:18`).
    L'idempotence vient de la ligne unique par `zoho_message_id`, alerte **à la création de
    la ligne** seulement (`formateurs-independants/reponses-entrantes.ts:1-11`).
12. **Double alerte apporteur.** Une demande apporteur est déjà relevée et alertée
    (`reponses-entrantes-apporteur.ts`, salon « 💬 Message apporteur », `routing.ts:178`). Le
    relevé des demandes du site doit **exclure** `estApporteur(details)` ou se substituer, pas
    s'ajouter.

## 3. Conception des écrans

**Composeur (refonte de `ReplyComposer.tsx`, même machine d'états).**

- Barre à 4 boutons (Gras, Italique, Lien, Liste), `role="toolbar"`, cibles 44 × 44,
  raccourcis Ctrl+B/I/K. Les boutons **écrivent la même grammaire** dans un `<textarea>`
  (pas d'éditeur riche, pas de `contenteditable`, pas de dépendance : budget bundle admin
  470 KB, ADR 0049). Le texte reste lisible tel quel s'il part en version texte.
- **Liste** : seul ajout de grammaire, dans `markdown-leger.ts` (lignes commençant par « - »
  dans un paragraphe → `<ul>`), rendue par `_markdown-leger.tsx` et par l'aperçu. Corrige le
  piège 1 à la racine. Ajouter aussi `<br>` pour une ligne simple, à décider (change le rendu
  de réponses déjà écrites ? non : seuls les nouveaux envois sont rendus).
- **Aperçu fidèle** : onglets « Écrire / Aperçu de l'e-mail » sur mobile, côte à côte ≥ 1024 px.
  Idéal : l'aperçu = HTML rendu par le serveur (`renderEmailTemplate`, même appel que
  `reply-actions.ts:107-116`) dans le `LecteurEmail` déjà utilisé par `ReplyHistory`, appelé
  à la demande (bouton ou anti-rebond 600 ms). Zéro écart possible, zéro octet de React Email
  dans le bundle client. À défaut, l'aperçu local importe `fragmenter` (piège 2).
- **Brouillon** : enregistré côté serveur (ligne brouillon par fiche et par auteur, objet +
  corps + note), sauvegarde après 1,5 s d'inactivité, mention « Brouillon enregistré à
  HH:MM ». Pas de `localStorage` : un corps de message est une donnée personnelle sur un poste
  partagé, et l'effacement RGPD doit pouvoir le purger. La fermeture confirmée l'efface.
- **États** : textes de la maquette ; `role="status"` pour l'attente, `role="alert"` pour
  l'échec ; jamais « Envoyée » avant `sent`.
- **Mobile** : fenêtre plein écran sous 640 px (`inset-0`, `100dvh`), barre et pied collants.
  Les modèles de réponse restent, sans la valeur technique `default/custom` affichée.

**Fil unifié** (un composant serveur, deux montages) : remplace `ReplyHistory` sur la fiche
message, s'ajoute à la fiche personne. Sources fusionnées et triées : message initial
(`Submission`), accusé automatique, réponses envoyées (`SubmissionReply`), réponses reçues
(nouvelle table du plan global), et sur la fiche personne les autres dossiers de la même
empreinte. Bulles « reçu » sable à gauche, « envoyé » blanc à droite, pastille forme + libellé
(✓ / ◆ / ✕, jamais la couleur seule), `<ol reversed>`, ancre `#echanges`, « Voir l'e-mail tel
qu'il est parti » replié. Un message reçu affiche le **texte** seul (jamais le HTML entrant :
injection), pièces jointes en liens. « Nouveau » tant que non lu, lu = `markInboxRead`
(`contacts/messages/[id]/page.tsx:9`). Lecture derrière `peutVoirEmailsDesFiches`
(fiche personne l. 75) : même garde pour les messages reçus.

## 4. Telegram

- Catégorie neuve, ex. `CONTACT_REPLIED`, payload `{ submissionId, typeDemande, numeroEchange,
receivedAt }` — **ni nom, ni initiale, ni adresse, ni objet, ni extrait**.
- Salon `messages` (`TELEGRAM_CHAT_ID_MESSAGES`, `routing.ts:483`), sévérité `info`, hors
  `CATEGORIES_SANS_ALERTE` (`routing.ts:166`).
- Lien : `lienConsole(\`contacts/messages/${id}#echanges\`)`, comme `format.ts:778-781`.
- Émise par le **worker** (le relevé Zoho), donc `notify` direct, pas `notifyApresReponse`
  (réservé aux requêtes web, `notifications/apres-reponse.ts:16-19`).
- Pas d'alerte pour une réponse automatique ni pour un message de plus de 24 h
  (`RECENT_FORMATEUR_MS`, même règle).
- Le type `Record<NotificationCategory, …>` du test anti-données oblige à fournir le jeu
  d'essai de la nouvelle catégorie : c'est voulu, ne pas le contourner.
- Contrat app↔worker (AGENTS.md, D8b) : catégorie, table et énumération ajoutées **avant**
  d'être émises ; colonne nullable ; le worker part après l'app.

## 5. Ordre de PR proposé (écrans)

1. Grammaire « liste » + aperçu branché sur `fragmenter` + suppression du mot et de la police
   mono (pièges 1, 2, 4). 2. États honnêtes et bifurcation issue inconnue (5, 6).
2. Brouillon serveur (7). 4. Fil unifié sur la fiche message puis la fiche personne (9).
3. Telegram, avec le relevé (10-12). 6. Retrait de « Convertir en client » + test (8).
   Couleurs de l'e-mail (3) : à part, après décision de Will dans la charte.
