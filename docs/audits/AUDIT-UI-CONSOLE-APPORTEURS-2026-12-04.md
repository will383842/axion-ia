# Audit UI de la console des apporteurs : boutons, modifications, lisibilité

> **Écrit le** 2026-12-04 sur `origin/main` à `6a972a352` (après la fusion de #2867, #2869 et
> #2881). C'est un **rapport seul** : aucun code produit n'est modifié.
>
> **Demande du dirigeant** :
>
> - vérifier toute l'interface et tester les boutons ;
> - savoir ce qu'on peut modifier et ce qu'on voit ;
> - que tout soit intuitif, facile et modifiable.
>
> **Quatre plaintes précises** :
>
> - les cases de la contresignature sont introuvables ;
> - on ne voit pas les pièces jointes des e-mails ;
> - aucun endroit ne permet de voir ou de remplacer les documents envoyés aux apporteurs ;
> - la photo d'une apporteure n'apparaît pas, et le dépôt d'une photo a affiché « connexion perdue ».
>
> **Lu pour ne pas redemander ce qui est prévu** :
>
> - le plan `docs/plans/REFONTE-CONSOLE-APPORTEURS-2026-12-04.md` (PR #2871) ;
> - les PR brouillons #2874, #2875, #2876, #2878, #2879, #2880, #2882, ainsi que #2889 (lot 1) et
>   #2893 (lot 3).
>
> La branche de la routine `feat/apporteurs-pieces-jointes-visibles-39` **n'existait pas sur
> `origin`** au moment de l'audit. Les constats qu'elle couvre probablement sont marqués
> « routine pièces jointes, à confronter ».

## Résumé (10 lignes)

1. **« Connexion perdue » reproduit en vrai.** Une page ouverte avant une mise en ligne appelle une action serveur que le serveur ne connaît plus : il répond 404, et le `catch` muet de `DeposerPieceAdmin.tsx:83` affiche « Connexion perdue : réessayez. ». En dehors de ce cas, le dépôt de photo fonctionne : 7 Ko, 6,7 Mo et refus propre au-delà de 10 Mo.
2. **Photo invisible.** La fiche ne lit **que** la pièce « photo » déposée depuis la console. La photo donnée par l'apporteure pour la page équipe (questionnaire ou « Ma page ») n'y est jamais affichée. Une fiche équipe créée par le questionnaire générique n'est même pas reliée au dossier.
3. **Cases de contresignature cachées (vérifié en vrai).** Avant le clic sur « Oui, contresigner », il y a **0 case**. Après le clic, la case apparaît **sous** un long aperçu d'e-mail, à côté d'un bouton grisé, sans aucun texte qui explique pourquoi il est grisé.
4. **Pièces jointes fausses (vérifié en vrai).** L'aperçu de la contresignature affiche « Aucune pièce jointe », alors que l'e-mail réel part avec le contrat et les 4 annexes.
5. **Pièces jointes dans l'historique.** On y lit des noms de fichiers seulement : aucun moyen de les ouvrir.
6. **Documents envoyés (livret, guide, fiche des commissions, fiche Loi IA).** Aucune page ne permet de les voir ou de les remplacer. Le seul moyen est un script technique. Le bloc `DocumentsRemis.tsx` existe mais n'est branché nulle part, et la PR #2882 (lot 5) le **supprime**.
7. **Coordonnées non modifiables.** E-mail, téléphone et adresse d'un apporteur : aucune correction possible depuis la console, même pour une faute de frappe.
8. **Une panne fait tomber toute la fiche.** Six actions n'ont aucun filet : une panne de base ou de réseau remplace la fiche entière par l'écran d'erreur générique, sans dire si le geste a été enregistré.
9. **Pied de page public sous la console.** Il apparaît sous **toutes** les pages admin, parce que le sélecteur CSS qui le masque vise une classe qui n'existe plus.
10. **Bilan.** 17 pages ouvertes en vrai, toutes en 200. Le plan de refonte (lots 0 à 10) couvre la navigation, les couleurs, les 403 et le rangement. Ce rapport ajoute **12 lots NOUVEAUX** (§ 3).

---

## 1. Méthode et ce qui a été testé en vrai

### 1.1 Bac à sable local, données fictives

Installation :

- Postgres 16 avec pgvector, et Redis locaux ;
- `prisma migrate deploy`, puis `pnpm db:seed` ;
- faux services de `tests/e2e/apporteur-parcours-complet/outillage/faux-services.mjs` (stockage R2, registre SIRENE, antivirus) ;
- serveur lancé par `pnpm dev`.

Données :

- 3 apporteurs fictifs semés par `tests/e2e/apporteurs-ui/outillage/semer.ts` : un signé, un en cours, un passé « à vérifier » ;
- connexion avec le compte admin de développement.

Tests :

- un script Playwright (non versionné) a ouvert les 17 pages, relevé les boutons, les volets, les cases et les champs fichier, puis fait des captures ;
- il a cliqué « Oui, contresigner », coché la case et envoyé ;
- il a déposé trois photos : 7 Ko, 6,7 Mo et 17 Mo ;
- il a rejoué un dépôt avec un **identifiant d'action périmé** : l'en-tête `Next-Action` est réécrit, pour simuler une page ouverte avant une mise en ligne.

### 1.2 Résultats réels

| Essai                                                                                                                                                                                                    | Résultat observé                                                                                                                                                                                                     |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 17 pages (liste, 3 fiches, entreprises, file d'attente, annulations, commissions, journal, relevés, challenges, nouveau challenge, comptes bancaires, nouvelle demande, reprise IBAN, registre, modèles) | toutes en **200**, aucune erreur serveur                                                                                                                                                                             |
| Fiche « à vérifier », avant le clic                                                                                                                                                                      | boutons « Oui, contresigner », « À compléter », « Non, définitif » ; **0 case visible**                                                                                                                              |
| Après « Oui, contresigner »                                                                                                                                                                              | 1 case, « J'ai vérifié : cette personne a bien le droit d'engager cette entreprise », **sous** l'aperçu de l'e-mail. Bouton « Contresigner et envoyer le contrat » grisé. **Aucun texte « cochez… »** près du bouton |
| Ligne « Pièces jointes » de l'aperçu de contresignature                                                                                                                                                  | « **Aucune pièce jointe** »                                                                                                                                                                                          |
| Case cochée, puis Envoyer                                                                                                                                                                                | bouton activé ; refus propre « La signature de l'apporteur est illisible… » (le semeur ne pose pas d'image de signature)                                                                                             |
| Photo de 7 Ko                                                                                                                                                                                            | « Photo enregistrée. » (2 POST en 200)                                                                                                                                                                               |
| Photo de 6,7 Mo                                                                                                                                                                                          | « Photo enregistrée. » (≈ 15 s)                                                                                                                                                                                      |
| Photo de 17 Mo                                                                                                                                                                                           | refus côté navigateur : « Cette photo est trop lourde (10 Mo au maximum). » Aucun envoi                                                                                                                              |
| Photo avec identifiant d'action périmé                                                                                                                                                                   | POST **404**, puis message « **Connexion perdue : réessayez.** »                                                                                                                                                     |
| Pied de page                                                                                                                                                                                             | le pied de page **public** (prestations, ressources, mentions) s'affiche sous chaque page de la console                                                                                                              |
| `/challenges` et `/challenges/nouveau`                                                                                                                                                                   | « Écran éteint ». Texte : « allumer `APPORTEUR_CHALLENGES_CONSOLE_ENABLED` (workflow « basculer un drapeau ») ». Le titre de `/nouveau` est « Challenges des apporteurs »                                            |

**Non cliqué en vrai** (gestes destructifs, ou état non semé) :

- résiliation, effacement, virements, relevés « envoyer à tous », avenant ;
- décisions sur des entreprises présentées.

Ces boutons sont audités **dans le code** : action, garde, message d'erreur.

---

## 2. Constats par écran

Gravité :

- **B** = bloquant ;
- **G** = gênant ;
- **C** = cosmétique.

Colonne « Vrai » : **oui** si le geste a été cliqué en vrai, **non** s'il est lu dans le code. La dernière colonne renvoie au lot NOUVEAU du § 3, ou au lot ou à la PR qui couvre déjà le constat.

### 2.1 Fiche apporteur — décision et contresignature

Fichiers : `P/[id]/page.tsx`, `C/fiche/DecisionDossier.tsx`, `ApercuEmail.tsx`, `F/verification.ts`.

| #   | Bouton ou élément                                                   | Vrai | Résultat                                                                        | Problème                                                                                                                                                                                | Gr.            | Correctif proposé                                                                                                                                      | Statut                                                                        |
| --- | ------------------------------------------------------------------- | ---- | ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| 1   | Bloc « Dossier signé : à vérifier », avant le clic                  | oui  | 0 case                                                                          | Rien n'annonce qu'il faudra cocher quelque chose. La seule mention (`EtatKbis.tsx:46`) est placée plus bas, dans « Identité »                                                           | G              | Afficher sous la phrase d'intro la liste des cases qui seront demandées (même calcul que `preparerDecision`, sans e-mail)                              | **NOUVEAU → L2**                                                              |
| 2   | « Oui, contresigner » → aperçu → case → « Contresigner et envoyer » | oui  | case **sous** l'aperçu, bouton grisé sans explication                           | La case est perdue sous l'e-mail (`ApercuEmail.tsx:183-197`)                                                                                                                            | G              | Placer `avantEnvoi` au-dessus du lecteur ; écrire sous le bouton grisé « Cochez la case ci-dessus pour activer l'envoi »                               | **NOUVEAU → L2**                                                              |
| 3   | Ligne « Pièces jointes » de l'aperçu                                | oui  | « Aucune pièce jointe »                                                         | Faux : l'e-mail part avec le contrat et 4 annexes. `preparerDecision` ne met pas d'`attachments` (`verification.ts:394-410`), et les pièces ne sont calculées qu'à l'envoi (`:701-706`) | B (confiance)  | Dans `apercuDecision`, pour `contresigner`, joindre `documentsAnnexesAJoindre()` et une ligne « Contrat signé (créé au moment de la contresignature) » | **NOUVEAU → L2**                                                              |
| 4   | Message après envoi                                                 | non  | —                                                                               | Codes bruts possibles : « (e-mail : en-validation) », `retenu`, `indisponible`, `fiche-retiree` (`verification.ts:726, 741, 765, 811, 1160`)                                            | C              | Une fonction `libelleIssueEnvoi(code)` en clair, testée pour chaque valeur                                                                             | **NOUVEAU → L2**                                                              |
| 5   | Trois boutons de décision pour un rôle `secretaire`                 | non  | —                                                                               | Ils sont affichés (`page.tsx:316-325`), puis le serveur refuse avec « Réservé aux administrateurs »                                                                                     | G              | Afficher seulement si `peutEngager(role,"contresigner")`                                                                                               | déjà couvert : lot 2 (D4), via `peutJuger` et `peutModifier` du lot 3 (#2893) |
| 6   | Contrôle « toutes les pièces conformes »                            | oui  | l'aperçu s'ouvre alors qu'**aucune** pièce n'est déposée (état semé artificiel) | `nonConformes` (`verification.ts:373`) ne vérifie pas la **présence** des pièces obligatoires. En pratique, la signature de l'apporteur les exige déjà                                  | C (à vérifier) | Signaler au dirigeant. Ajouter une présence identité + RIB serait une **règle serveur** : décision du dirigeant                                        | **NOUVEAU → point à trancher** (§ 4)                                          |

### 2.2 Fiche apporteur — photo et page équipe

Fichiers : `PhotoApporteur.tsx`, `DeposerPieceAdmin.tsx`, `BlocPageEquipe.tsx`, `F/actions-apporteurs.ts`, `src/server/equipe/**`.

| #   | Bouton ou élément                                              | Vrai              | Résultat                                    | Problème                                                                                                                                                                                                                                                   | Gr.                         | Correctif proposé                                                                                                                                                                                                                                                                                                         | Statut           |
| --- | -------------------------------------------------------------- | ----------------- | ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| 7   | Vignette photo                                                 | oui               | affichée après un dépôt console             | Une seule source : la pièce `photo` (`requetes-console.ts:650-655`, `page.tsx:269, 294-299`). La photo de la page équipe (`TeamMember.photoUrl256`) n'est jamais lue : une apporteure qui a donné sa photo par « Ma page » apparaît avec ses **initiales** | **B**                       | Repli sur `/api/admin/equipe/photo/<membreId>` (route existante, variante 256, `no-store`), avec l'étiquette « Photo de la page équipe — à valider / validée »                                                                                                                                                            | **NOUVEAU → L3** |
| 8   | Fiche équipe créée par le questionnaire générique              | non               | —                                           | Créée **sans** `apporteurReseauId` ni `contactEmailHash` (`questionnaire.ts:303-349`). Le bloc de la fiche affiche alors « Aucune page demandée », et aucun écran ne permet de relier                                                                      | **B**                       | Action console « Relier à ce dossier apporteur » sur la fiche collaborateur                                                                                                                                                                                                                                               | **NOUVEAU → L4** |
| 9   | « Ajouter / Remplacer la photo » → dépôt                       | oui               | 7 Ko et 6,7 Mo OK ; 17 Mo refusé proprement | —                                                                                                                                                                                                                                                          | —                           | —                                                                                                                                                                                                                                                                                                                         | —                |
| 10  | Même dépôt, page ouverte avant une mise en ligne               | **oui**           | 404, puis « Connexion perdue : réessayez. » | `catch {}` muet (`DeposerPieceAdmin.tsx:83-84`). Le message accuse le réseau alors que la page est simplement périmée, et il n'invite pas à recharger                                                                                                      | **B** (cause de la plainte) | Dans le `catch`, utiliser `isStaleServerActionError(err)` (`src/lib/forms/form-errors.ts:17`) pour afficher « La console a été mise à jour : rechargez la page (F5), puis redéposez. » ; sinon « Le dépôt n'a pas abouti : rechargez la page pour voir si la photo a été enregistrée », puis `router.refresh()` et Sentry | **NOUVEAU → L1** |
| 11  | Même dépôt, panne de base ou d'authentification                | non               | —                                           | `auth()`, `findUnique` (l. 129) et `count` (l. 143) sont **avant** le `try` de `deposerPieceAdminAction` : l'action rejette, et l'écran dit « Connexion perdue »                                                                                           | G                           | Envelopper toute l'action dans un `try/catch` qui renvoie un `Retour`                                                                                                                                                                                                                                                     | **NOUVEAU → L1** |
| 12  | Image cassée (antivirus indisponible → 503, type refusé → 404) | non               | —                                           | `PhotoAgrandissable` et `VisionneusePiece` affichent une `<img>` sans `onError`                                                                                                                                                                            | G                           | `onError` → repli sur les initiales, avec « Photo momentanément indisponible »                                                                                                                                                                                                                                            | **NOUVEAU → L3** |
| 13  | « Prendre une photo »                                          | oui (attribut lu) | `accept="image/*"`                          | Le format HEIC est accepté par le sélecteur puis refusé par le serveur                                                                                                                                                                                     | C                           | `accept="image/jpeg,image/png,image/webp"` pour le type photo                                                                                                                                                                                                                                                             | **NOUVEAU → L3** |
| 14  | Supprimer la photo                                             | —                 | aucun bouton                                | On ne peut que remplacer                                                                                                                                                                                                                                   | G                           | Action « Retirer la photo » : garde admin, `remplaceeAt` posé, entrée au journal                                                                                                                                                                                                                                          | **NOUVEAU → L3** |
| 15  | Accord photo (consentement)                                    | —                 | non affiché                                 | Seul « Accord donné le » (clause de page) est lu (`page-equipe-console.ts:78`) ; `photoConsentAt` n'est pas lu                                                                                                                                             | G                           | Afficher « Accord photo : le … (version …) »                                                                                                                                                                                                                                                                              | **NOUVEAU → L3** |
| 16  | Dossier d'inscription                                          | —                 | aucune photo demandée                       | Voulu : la photo sert « pour la console seulement » (`regles-dossier.ts:99-100`). L'apporteur ne fournit de photo que par « Ma page »                                                                                                                      | info                        | Rien, si L3 affiche la photo de « Ma page »                                                                                                                                                                                                                                                                               | —                |

**Les causes de « connexion perdue », classées** (preuves dans `DeposerPieceAdmin.tsx:77-86`, et dans `node_modules/next/dist/…/server-action-reducer.js` pour l'erreur « action introuvable ») :

1. **Page ouverte avant une mise en ligne.** Il y a 6 créneaux de mise en ligne par jour, et une fiche reste souvent ouverte longtemps.
   - **Reproduit en vrai.**
   - Le Dockerfile fige les identifiants d'action seulement si le secret `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` est posé (`Dockerfile:207-219`, `deploy-coolify.yml:383`).
   - La présence de ce secret n'a pas été vérifiable d'ici. Même s'il est posé, une action **ajoutée ou modifiée** change d'identifiant.
2. **Redémarrage du conteneur pendant la requête** (502). La réponse n'est pas du RSC, et le message tombe dans le même `catch`.
3. **Panne de base ou d'authentification avant le `try`** (n° 11).
4. **Délai.** Antivirus jusqu'à 60 s, plus sharp, plus le rendu de la fiche, sous la limite Cloudflare de 100 s. Ce cas est peu probable : 15 s mesurées pour 6,7 Mo.
5. **Vraie coupure réseau.**

La limite de corps des requêtes (28 Mo, `next.config.ts:279, 286`) **n'est pas** en cause : le navigateur bloque à 10 Mo.

**Pour l'incident réel**, à lire en production :

- Sentry, étiquette `action:apporteurs-piece-admin` ;
- `activity_log` avec `action='apporteur_reseau.piece_deposee_admin'`, pour savoir si la photo a été enregistrée malgré le message.

### 2.3 Fiche apporteur — e-mails, pièces jointes, documents

| #   | Élément                                                                                                                                              | Vrai       | Problème                                                                                                                                                                                                                                   | Gr.               | Correctif proposé                                                                                                                          | Statut                                              |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------- |
| 17  | Historique des e-mails, colonne « Pièces jointes » (`EmailsEnvoyesDeLaFiche.tsx:102, 112`)                                                           | oui (vide) | Des noms seuls, aucun lien. Le worker ne garde que `attachmentNames` (`email-worker.ts:497`). Pourtant chaque annexe versionnée est tracée avec sa clé R2 et son `emailJobId` (`apporteur_documents_remis`)                                | G                 | Joindre `apporteur_documents_remis` par `emailJobId`, plus `contratSigneCle`, et afficher un lien « Ouvrir » par pièce (`hrefPieceJointe`) | **routine pièces jointes, à confronter → sinon L6** |
| 18  | Suivi « Contrat et documents envoyés le … (la fiche des commissions, le livret, le guide de démarrage et la fiche Loi IA) » (`BlocsFiche.tsx:79-95`) | non        | Texte figé : une annexe absente de R2 n'est pas jointe (`documents-joints.ts:185-209`), mais le texte la cite quand même                                                                                                                   | G                 | Alimenter le texte depuis `apporteur_documents_remis` ou depuis `attachmentNames`                                                          | **NOUVEAU → L6** (libellé D3 seul : lot 4 #2880)    |
| 19  | « Renvoyer le contrat signé »                                                                                                                        | non        | Part en un clic, sans aperçu ni liste des pièces (`BlocsFiche.tsx:286-298`)                                                                                                                                                                | G                 | `apercuRenvoiContratAction`, puis `ApercuEmail`, puis Envoyer                                                                              | **NOUVEAU → L7**                                    |
| 20  | Avenant : Proposer, Relancer, Retirer                                                                                                                | non        | E-mails envoyés en un clic, sans aperçu (`BlocAvenant.tsx:98, 117, 154`)                                                                                                                                                                   | G                 | Aperçu avant chaque envoi                                                                                                                  | **NOUVEAU → L7**                                    |
| 21  | Documents envoyés aux apporteurs (livret, guide, fiche des commissions, fiche Loi IA)                                                                | —          | Aucune page pour les voir, les télécharger ou les remplacer. Dépôt par `scripts/apporteurs/deposer-document-joint.ts` uniquement. La fiche Loi IA n'est ni versionnée ni tracée (CHECK de `20261128110000_apporteurs_annexes_versionnees`) | **B** (autonomie) | Page `/apporteurs/documents` (voir § 3, L5)                                                                                                | **NOUVEAU → L5**                                    |
| 22  | `DocumentsRemis.tsx` (quelle version de quel document est partie à quel envoi)                                                                       | —          | Code mort. **#2882 (lot 5) le supprime**, alors que c'est exactement ce que demande le dirigeant                                                                                                                                           | G                 | **Ne pas supprimer** : retirer cette suppression de #2882 et le brancher (L5)                                                              | **NOUVEAU, conflit avec #2882**                     |

### 2.4 Fiche apporteur — identité : ce qu'on voit et ce qu'on peut modifier

| Information affichée                                              | Modifiable depuis la console ?                                                                                            | Faut-il pouvoir ?                                                                                                                                                   | Statut                                                   |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| Prénom, nom                                                       | Oui, **avant signature** seulement (« Corriger le nom »)                                                                  | Après signature, non (contrat)                                                                                                                                      | —                                                        |
| **E-mail**                                                        | **Non.** Liste fermée des écritures : `__tests__/l-adresse-e-mail-ne-change-pas-sans-fermer-les-demandes.spec.ts:149-169` | **Oui.** Une faute rend l'apporteur injoignable. Il faut fermer dans la même transaction les demandes d'IBAN ouvertes et prévenir l'ancienne et la nouvelle adresse | **NOUVEAU → L8** (règle serveur : décision du dirigeant) |
| **Téléphone**                                                     | Non (l'apporteur seul, avant signature)                                                                                   | Oui                                                                                                                                                                 | **NOUVEAU → L8**                                         |
| **Adresse**                                                       | Non (l'apporteur seul, avant signature)                                                                                   | Oui : un déménagement doit pouvoir se reporter sur les autofactures                                                                                                 | **NOUVEAU → L8**                                         |
| SIREN, dénomination, NAF, forme juridique                         | Non (« À compléter » avant signature seulement)                                                                           | SIREN : oui, avec trace, et le justificatif repasse « à vérifier »                                                                                                  | **NOUVEAU → L8** (option)                                |
| Régime de TVA                                                     | Oui (dossier signé)                                                                                                       | —                                                                                                                                                                   | présentation : lot 4 #2880                               |
| IBAN                                                              | Pas depuis la fiche (page `changements-de-compte/nouvelle`)                                                               | Ajouter un lien depuis la ligne IBAN                                                                                                                                | déjà couvert : lot 2                                     |
| Parrain, note                                                     | Oui                                                                                                                       | —                                                                                                                                                                   | —                                                        |
| Photo                                                             | Ajouter ou remplacer ; ni retirer ni voir la photo de la page équipe                                                      | voir n° 7, 14                                                                                                                                                       | **NOUVEAU → L3**                                         |
| Libellé « Statut » (forme juridique), à côté du statut du dossier | —                                                                                                                         | Renommer « Forme juridique »                                                                                                                                        | **NOUVEAU → L10**                                        |

### 2.5 Fiche apporteur — boutons, erreurs et retours

| #   | Bouton                                                               | Vrai | Problème                                                                                                                                                                                                                                                                                  | Gr.   | Correctif proposé                                                                                                                                                                                                                                                                                                                                                                                                                     | Statut                                                                            |
| --- | -------------------------------------------------------------------- | ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| 23  | Toute action de la fiche qui **lève** une exception, ou réseau coupé | non  | Aucun composant ne l'attrape (seuls `DeposerPieceAdmin:83` et `LienArchive:28` ont un `catch`). React 19 remonte l'erreur à `(admin)/[adminPrefix]/error.tsx` : la fiche entière est remplacée par « La page admin n'a pas pu se charger », et le lien « Retour » mène au tableau de bord | **B** | Utilitaire `appelSur()` côté client, `try/catch` côté serveur pour les 6 actions sans filet : `apercuLienAction`, `envoyerLienAction`, `ouvrirDossierManuelAction`, `enregistrerNoteAction`, `rattacherParrainAction`, `rechercherCandidatsApporteursAction`. Plus `jugerPieceAction`, dont `findFirst` et `jugerPiece` (`actions-apporteurs.ts:225-232`) sont hors `try`. Et un `error.tsx` sous `apporteurs/` avec « ← Apporteurs » | **NOUVEAU → L1**                                                                  |
| 24  | Recherche de candidat (« Nouvel apporteur »)                         | non  | Un échec est muet (`BlocsFiche.tsx:427`, `r.ok ? … : []`), sans message « aucun résultat »                                                                                                                                                                                                | G     | Message d'échec et état « aucun candidat trouvé »                                                                                                                                                                                                                                                                                                                                                                                     | **NOUVEAU → L1**                                                                  |
| 25  | « Demander les pièces » → Envoyer                                    | non  | Message de réussite perdu (D1)                                                                                                                                                                                                                                                            | G     | —                                                                                                                                                                                                                                                                                                                                                                                                                                     | déjà couvert : lot 2 + lot 3 (#2893)                                              |
| 26  | « Copier le lien d'accès aux pièces »                                | non  | Le lien n'est jamais affiché (D6)                                                                                                                                                                                                                                                         | G     | —                                                                                                                                                                                                                                                                                                                                                                                                                                     | déjà couvert : lot 4 (#2880)                                                      |
| 27  | « Révoquer et renvoyer le lien »                                     | non  | `window.confirm`                                                                                                                                                                                                                                                                          | C     | —                                                                                                                                                                                                                                                                                                                                                                                                                                     | déjà couvert : lot 4 (#2880)                                                      |
| 28  | Résilier, Enregistrer une reprise, Classer, Remettre                 | non  | Après la redirection, le message (`?erreur=`, `?retour=`, `?retraitErreur=`) s'affiche **en bas de page**, hors de l'écran, et réapparaît au rechargement                                                                                                                                 | G     | Redirection avec ancre (`#resiliation`, `#reseau`) dans `versFiche` (`actions-commissions.ts:130`) et `actions-retrait.ts`, ou message en tête de fiche                                                                                                                                                                                                                                                                               | **NOUVEAU → L9** (les onglets du lot 2 n'y suffisent pas)                         |
| 29  | Résiliation, classement : visibles pour les rôles sans droit         | non  | Formulaires affichés à tous (`page.tsx:647, 663`). `actions-retrait.ts:22` code les rôles en dur au lieu d'utiliser `peutEngager`                                                                                                                                                         | G     | Masquer selon `peutEngager(role,"facturer")` et `"contresigner"` ; remplacer la liste codée en dur                                                                                                                                                                                                                                                                                                                                    | partiellement couvert (lot 2 D4 : contrat et pièces seulement) → **NOUVEAU → L9** |
| 30  | « Établir un relevé rectificatif »                                   | non  | Aucune confirmation. Seule `releves` est revalidée, pas la fiche. Le message « vérifiez son PDF » ne donne pas de lien                                                                                                                                                                    | G     | Revalider la fiche, mettre un lien vers le PDF dans le message, demander confirmation                                                                                                                                                                                                                                                                                                                                                 | **NOUVEAU → L9**                                                                  |
| 31  | « Ajouter une entreprise présentée »                                 | non  | L'apporteur n'est pas pré-rempli                                                                                                                                                                                                                                                          | G     | —                                                                                                                                                                                                                                                                                                                                                                                                                                     | déjà couvert : lot 2                                                              |
| 32  | Rendez-vous Calendly « non rattaché »                                | non  | Le constat est affiché sans aucun bouton pour rattacher                                                                                                                                                                                                                                   | G     | Lien vers le rattrapage existant (#2804) ou action « Rattacher »                                                                                                                                                                                                                                                                                                                                                                      | **NOUVEAU → L10**                                                                 |
| 33  | Messages reçus                                                       | non  | Extrait seul, sans lien vers le message complet ni réponse possible                                                                                                                                                                                                                       | G     | Lien vers la fiche contact ou le message                                                                                                                                                                                                                                                                                                                                                                                              | **NOUVEAU → L10**                                                                 |

### 2.6 Liste et sous-pages

| #   | Écran / élément                                                                                                                                                          | Vrai     | Problème                                                                                                                                                                                                                                   | Gr. | Correctif proposé                                                                                                                                                                                                                                   | Statut                                                                   |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| 34  | Liste : recherche                                                                                                                                                        | oui      | Aucune recherche par nom, e-mail ou SIREN                                                                                                                                                                                                  | G   | Champ GET `?q=` sur `listerApporteurs` (nom et dénomination déchiffrés, empreinte de l'e-mail, SIREN exact)                                                                                                                                         | **NOUVEAU → L11** (le plan la reporte, « hors lot »)                     |
| 35  | Liste : « Contrat depuis »                                                                                                                                               | oui      | Affiche la date de **création** quand le contrat n'est pas contresigné (`page.tsx:154, 183`)                                                                                                                                               | G   | « — » si `signeParSocieteAt` est vide                                                                                                                                                                                                               | **NOUVEAU → L10** (ou à glisser dans #2889)                              |
| 36  | Navigation : 7 pages orphelines                                                                                                                                          | oui      | —                                                                                                                                                                                                                                          | G   | —                                                                                                                                                                                                                                                   | déjà couvert : lot 0 (#2879)                                             |
| 37  | Couleurs bleues, `opacity`, 403 DAS2 et autofactures                                                                                                                     | oui (vu) | —                                                                                                                                                                                                                                          | G/C | —                                                                                                                                                                                                                                                   | déjà couvert : lots 0, 5, 6, 7, 8                                        |
| 38  | `/challenges` et `/nouveau`                                                                                                                                              | oui      | Message technique « allumer `APPORTEUR_CHALLENGES_CONSOLE_ENABLED` (workflow…) ». Le titre de `/nouveau` est celui de la liste                                                                                                             | G   | « Les challenges ne sont pas encore ouverts. Demandez leur ouverture à l'équipe technique. » ; titre « Nouveau challenge »                                                                                                                          | **NOUVEAU → L10**                                                        |
| 39  | Pied de page public sous **toute** la console                                                                                                                            | **oui**  | Le layout admin masque `footer.bg-mocha-rich` (`(admin)/[adminPrefix]/layout.tsx:499-505`), mais le pied public porte désormais `bg-sand` (`src/components/nav/Footer.tsx:129`). Les liens publics s'affichent donc sous chaque page admin | G   | Masquer par un attribut stable : `data-chrome="pied-public"` sur `<footer>`, sélecteur `body:has(.admin-layout…) footer[data-chrome="pied-public"]`. Même chose pour l'en-tête. Test : le CSS du layout cible un attribut présent dans `Footer.tsx` | **NOUVEAU → L12** (transverse, hors du périmètre apporteurs, très court) |
| 40  | Jargon : « autofacture », « reprise (art. 4.5) », « 11.1 / 11.2 / 12.5 », « Cumul vers 5 000 € », « Empreinte », « En file », « registre muet », « règle 2.6 (silence) » | oui (vu) | Références d'articles et vocabulaire technique, sans phrase en clair                                                                                                                                                                       | G   | Une phrase en clair à côté de chaque code (le texte juridique reste dans une info-bulle)                                                                                                                                                            | **NOUVEAU → L10**                                                        |

---

## 3. Lots de correction NOUVEAUX (ordonnés)

**Règles communes à tous les lots** :

- une PR en **brouillon** par lot ;
- `pnpm typecheck`, `pnpm lint`, `pnpm test` ciblé et `pnpm bundle:check` verts ;
- aucun nouveau composant client sauf s'il est nommé ;
- mesure du poids des `page-*.js` apporteurs avant et après (AGENTS.md) ;
- `P` = `src/app/[locale]/(admin)/[adminPrefix]/apporteurs`, `C` = `src/components/admin/apporteurs`, `F` = `src/features/apporteurs-reseau`.

**Propriété des fichiers** : les lots L1, L2, L3, L6 et L7 touchent des composants que possèdent les lots 3 et 4 de la refonte (#2893, #2880). Pour éviter les conflits, **chacun part de `main` après la fusion de ces deux PR**. Sinon, il part de leur branche et le dit dans sa PR.

### L1 — Plus jamais « connexion perdue » mensonger ni de fiche qui tombe (priorité 1)

**Fichiers :**

- `C/fiche/DeposerPieceAdmin.tsx` ;
- nouveau `C/fiche/appel-sur.ts` ;
- `C/fiche/{DecisionDossier, PiecesVerification, BlocsFiche, BlocAvenant, ChangerRegimeTva, CorrigerNom, LienArchive}.tsx` (seulement l'appel de l'action) ;
- `F/actions-apporteurs.ts` (`deposerPieceAdminAction`, `jugerPieceAction`, `apercuLienAction`, `envoyerLienAction`, `ouvrirDossierManuelAction`, `enregistrerNoteAction`, `rattacherParrainAction`, `rechercherCandidatsApporteursAction`) ;
- nouveau `P/error.tsx`.

**Comportement attendu :**

- `appelSur(fn)` attrape toute exception et renvoie :
  - si `isStaleServerActionError(err)` (`src/lib/forms/form-errors.ts`) : `{ok:false, message:"La console a été mise à jour pendant que la page était ouverte : rechargez la page (F5), puis recommencez.", recharger:true}` ;
  - sinon : `{ok:false, message:"Le serveur n'a pas répondu. Rechargez la page pour vérifier si votre geste a été enregistré, puis réessayez."}`.

  Il remonte aussi `err.name` à Sentry, sans donnée personnelle.

- Quand `recharger` vaut vrai, le message porte un bouton « Recharger la page » (`location.reload()`).
- Tous les `demarrer(async () => …action…)` des composants listés passent par `appelSur`.
- Côté serveur, chaque action listée est entièrement dans un `try/catch`, qui renvoie `{ok:false, message:"…n'a pas pu être enregistré(e). Réessayez."}` et signale l'erreur à Sentry, sous la même étiquette que l'existant.
- La recherche de candidat affiche son échec et « Aucun candidat trouvé ».
- `P/error.tsx` affiche « Cette page des apporteurs n'a pas pu s'afficher. Rien n'est perdu de ce qui a déjà été enregistré. », avec deux boutons : « Réessayer » (`reset`) et « ← Apporteurs ».

**Tests (vitest et RTL) :**

- `appel-sur.spec.ts` : un `UnrecognizedActionError` donne le message « rechargez » avec `recharger:true` ; un `TypeError("Failed to fetch")` donne le message générique ;
- pour `DeposerPieceAdmin`, `DecisionDossier`, `ParrainEtNote` et `EnvoiLienDossier` : une action simulée qui **rejette** produit un `role="alert"` avec le message, et le composant reste monté ;
- `deposerPieceAdminAction` avec `prisma.apporteurReseau.findUnique` qui rejette renvoie `{ok:false}` **sans** exception ;
- même test pour `jugerPieceAction` ;
- `P/error.tsx` : rendu avec le lien vers la liste.

### L2 — Contresignature lisible et aperçu honnête des pièces jointes

**Fichiers :**

- `C/fiche/DecisionDossier.tsx`, `C/fiche/ApercuEmail.tsx` (prop `avantEnvoiPosition?: "haut" | "bas"`, valeur par défaut `"bas"`) ;
- `P/[id]/page.tsx` (texte d'annonce seulement) ;
- `F/verification.ts` (`apercuDecision`, et une nouvelle fonction pure `casesAContresigner(d, registre)` extraite de `preparerDecision`, sans changer la règle) ;
- nouveau `F/libelle-issue-envoi.ts`.

**Comportement attendu :**

- sous « Vérifiez chaque pièce… », une ligne : « Au clic sur « Oui, contresigner », vous devrez cocher : … » (ou « Aucune case à cocher pour ce dossier ») ;
- dans l'aperçu, l'encadré des cases est **au-dessus** du lecteur ;
- sous le bouton désactivé : « Cochez la case ci-dessus pour activer l'envoi. » ;
- l'aperçu de la contresignature liste : « Contrat signé par les deux parties (créé et joint à l'envoi) », puis les annexes présentes sur R2 (nom, taille, « Ouvrir »), et « non jointe : fichier introuvable » pour celles qui manquent ;
- les codes `en-validation`, `retenu`, `indisponible` et `fiche-retiree` sont traduits en phrases (« e-mail en attente de validation dans la file des e-mails », etc.).

**Tests :**

- `decision-nom-registre.spec.tsx` : avec `alerteNom`, la case précède le lecteur dans le DOM, et le texte d'aide est présent tant qu'elle n'est pas cochée ;
- `apercuDecision("contresigner")` avec R2 simulé : `piecesJointes` contient le contrat et les annexes présentes ;
- `libelle-issue-envoi.spec.ts` : un cas par code ;
- la page affiche l'annonce des cases pour un dossier dont le nom ne correspond pas au registre.

### L3 — Photo : afficher celle de la page équipe, la retirer, voir l'accord

**Fichiers :**

- `P/[id]/page.tsx` (calcul de la source) ;
- `C/fiche/PhotoApporteur.tsx`, `PhotoAgrandissable.tsx`, `VisionneusePiece.tsx`, `DeposerPieceAdmin.tsx` (attribut `accept`) ;
- `C/fiche/BlocPageEquipe.tsx` ;
- `F/page-equipe-console.ts` (lecture de `photoConsentAt` et `photoConsentVersion`) ;
- `F/actions-apporteurs.ts` (nouvelle `retirerPhotoApporteurAction`).

**Comportement attendu :**

- s'il n'y a pas de pièce `photo` et que la fiche équipe liée a une photo, la vignette affiche `/api/admin/equipe/photo/<membreId>`, avec l'étiquette « Photo de sa page équipe : à valider », « validée » ou « refusée ». Le bouton reste « Ajouter une photo de console » ;
- sur une image en erreur (`onError`), on bascule sur les initiales avec « Photo momentanément indisponible » ;
- le type photo accepte JPEG, PNG et WebP sur les deux boutons ;
- un bouton « Retirer la photo » (garde `contresigner`, confirmation `AdminConfirmDialog`) pose `remplaceeAt` sur la pièce photo courante et écrit `apporteur_reseau.photo_retiree` au journal, sans donnée personnelle. Il ne touche pas à la photo de la page équipe, qui se retire depuis la fiche collaborateur (un lien y mène) ;
- le bloc « Page équipe » affiche « Accord photo donné le … (version …) » ou « Pas d'accord photo ».

**Tests :**

- page sans pièce photo avec un `TeamMember` lié en `photoKind:"reelle"` : le `src` pointe vers `/api/admin/equipe/photo/<id>`, avec l'étiquette ;
- RTL : l'événement `error` sur l'image fait apparaître les initiales ;
- l'action de retrait : refus sans le droit, puis `remplaceeAt` posé et journal écrit ;
- le bloc équipe affiche l'accord photo.

### L4 — Relier une fiche équipe à un dossier apporteur

**Fichiers :**

- `src/components/admin/collaborateurs/CollaborateurForm.tsx` (encart) ;
- nouvelle action dans `src/server/actions/equipe/` (ou dans `F/page-equipe.ts`) ;
- `P/[id]/page.tsx` (lien « Relier une fiche équipe existante » quand le bloc affiche « Aucune page demandée »).

**Comportement attendu :**

- sur une fiche collaborateur de catégorie `apporteur` sans `apporteurReseauId`, une liste de recherche des dossiers apporteurs (nom et dénomination) et un bouton « Relier à ce dossier » ;
- `updateMany` conditionné à `apporteurReseauId: null` ;
- un dossier déjà relié à une autre fiche est refusé avec un message clair ;
- journal `equipe.relie_apporteur`.

**Tests :**

- liaison réussie ;
- refus si la fiche est déjà liée ;
- refus si le dossier est déjà lié ;
- refus sans le droit ;
- ensuite, la fiche apporteur affiche la page équipe.

### L5 — Page « Documents envoyés aux apporteurs » (voir, télécharger, remplacer)

⚠️ Ce lot demande une **migration additive**. Elle élargit les deux `CHECK` de `apporteur_annexes_versions` et `apporteur_documents_remis` à `'fiche-loi-ia'`. Elle ne fait qu'élargir, donc l'ancienne et la nouvelle version de l'app et du worker restent compatibles pendant le déploiement. **Accord du dirigeant requis avant de commencer.**

**Fichiers :**

- `prisma/migrations/<date>_annexe_loi_ia_versionnee/` ;
- `F/documents-joints.ts` (`fiche-loi-ia` passe en `versionnee: true`) ;
- nouvelle page `P/documents/page.tsx` et ses composants `C/documents/*` ;
- nouvelle route `P/documents/[doc]/[sha]/route.ts` ;
- nouvelles actions `F/actions-documents.ts` ;
- `C/fiche/DocumentsRemis.tsx` (branché, avec `fiche-loi-ia` ajouté à `LIBELLE_DOCUMENT`) ;
- `P/[id]/page.tsx` (bloc « Documents remis ») ;
- le lien « Documents envoyés » dans `C/SousNavApporteurs.tsx` (après le lot 0).

**Comportement attendu :**

- pour chacun des 4 documents :
  - nom, à quoi il sert, quels e-mails le joignent ;
  - version courante (date, poids, déposé par) ;
  - état sur R2 : présent, **absent** (« les e-mails partent sans lui ») ou trop lourd ;
  - « Télécharger » ;
  - historique des versions ;
- « Remplacer » (garde `contresigner`) :
  - dépôt d'un PDF de 8 Mo au plus, avec vérification de `%PDF-` ;
  - aperçu, puis confirmation « Les prochains e-mails utiliseront cette version ; les envois passés gardent la leur » ;
  - archivage de l'ancienne clé, comme le fait le script ;
  - puis `deposerVersionAnnexe(doc, buf, {deposePar: adminId})` ;
- « Retirer cette version » pose `retireeAt`, après confirmation ;
- sur la fiche, « Documents remis » liste, par envoi, la version jointe, avec un lien « Ouvrir ».

**Tests :**

- action : refus d'un fichier non PDF, refus au-delà du plafond, refus sans le droit, appel de `deposerVersionAnnexe` avec `deposePar` ;
- page avec un document absent : texte « absent » ;
- route de téléchargement : 403 sans le droit ;
- garde : `DocumentsRemis` est importé par `P/[id]/page.tsx`.

**Coordination** : demander à #2882 (lot 5) de **ne pas supprimer** `DocumentsRemis.tsx`.

### L6 — Pièces jointes ouvrables dans l'historique, suivi d'envoi exact

Ce lot est **à confronter avec la routine `feat/apporteurs-pieces-jointes-visibles-39`**. Ne faire que ce qu'elle ne couvre pas.

**Fichiers :**

- `src/components/admin/**/EmailsEnvoyesDeLaFiche.tsx`, `VueDetailEmail.tsx` ;
- leur chargeur (`emails-de-la-personne.ts`) ;
- `C/fiche/BlocsFiche.tsx` (texte du suivi seulement).

**Comportement attendu :**

- pour un e-mail d'apporteur, chaque nom de pièce jointe devient un lien « Ouvrir ». La clé vient de `apporteur_documents_remis`, par `emailJobId`, et de `contratSigneCle` pour `apporteur-contrat-signe`. Le lien passe par `referencePieceJointe` / `hrefPieceJointe`, qui sont déjà signés ;
- une pièce sans trace reste un nom simple, avec « (non conservée) » ;
- le suivi « Contrat et documents envoyés le … » cite les documents **réellement** joints.

**Tests :**

- détail d'un e-mail « contrat signé » avec deux annexes tracées : deux liens « Ouvrir » ;
- suivi avec une annexe absente : elle n'est pas citée ;
- `suivi-envoi-contrat.spec.tsx` mis à jour (texte).

### L7 — Aperçu avant chaque e-mail envoyé depuis la fiche

**Fichiers :**

- `F/verification.ts` (`apercuRenvoiContrat`) ;
- `F/actions-apporteurs.ts` (`apercuRenvoiContratAction`) ;
- `F/avenant/console-actions.ts` (`apercu…Action` pour Proposer, Relancer et Retirer) ;
- `C/fiche/BlocsFiche.tsx`, `C/fiche/BlocAvenant.tsx`.

**Comportement attendu :**

- « Renvoyer le contrat signé », « Proposer l'avenant », « Relancer » et « Retirer » ouvrent d'abord `ApercuEmail`, qui montre le texte et les pièces jointes. L'envoi n'a lieu qu'au second clic ;
- les actions d'envoi existantes ne changent pas de signature.

**Tests :**

- pour chaque bouton, le clic appelle l'aperçu et **pas** l'envoi ; le second clic appelle l'envoi ;
- l'aperçu du renvoi liste le contrat et les annexes.

### L8 — Corriger l'e-mail, le téléphone et l'adresse d'un apporteur depuis la console

⚠️ Ce lot change une **règle serveur** : il ajoute une écriture à une liste fermée. **Décision du dirigeant requise** (§ 4).

**Fichiers :**

- `F/actions-identite.ts` (nouvelles `corrigerEmailAction`, `corrigerTelephoneAction`, `corrigerAdresseAction`) ;
- `C/fiche/CorrigerCoordonnees.tsx` (nouveau, île client) ;
- `P/[id]/page.tsx` ;
- `__tests__/l-adresse-e-mail-ne-change-pas-sans-fermer-les-demandes.spec.ts` (ajout de l'action à la liste fermée).

**Comportement attendu :**

- garde `contresigner` ;
- e-mail : validation du format, `encryptPii` et `hashEmailForLookup`, refus si l'adresse est déjà utilisée. **Dans la même transaction** :
  - fermer les demandes de changement d'IBAN ouvertes ;
  - prévenir l'ancienne et la nouvelle adresse (gabarit existant, ou nouveau gabarit avec un `gabaritRepli` sûr, cf. AGENTS.md D8b) ;
- téléphone et adresse : validation, chiffrement, journal `apporteur_reseau.coordonnees_corrigees` (champ modifié seulement, jamais la valeur) ;
- un volet « Corriger les coordonnées » s'ouvre à côté des lignes concernées, avec une confirmation.

**Tests :**

- chaque action : refus sans le droit, refus d'un format invalide ;
- e-mail : demandes d'IBAN fermées et deux e-mails en file ;
- la spec de liste fermée reste verte avec la nouvelle action.

### L9 — Messages de retour visibles et formulaires réservés aux bons rôles

**Fichiers :**

- `F/actions-commissions.ts` (`versFiche` : ancre) ;
- `F/actions-retrait.ts` (ancre ; `peutEngager` au lieu de la liste codée en dur) ;
- `F/actions-rectificatif.ts` (`revalidatePath` de la fiche, lien vers le PDF dans le message) ;
- `C/fiche/BoutonRectificatif.tsx` (confirmation) ;
- `P/[id]/page.tsx` (affichage conditionnel par rôle).

**Comportement attendu :**

- après une résiliation, une reprise, un classement ou une remise dans le réseau, l'admin arrive **sur** le message, grâce à l'ancre (`#resiliation`, `#reseau`). Le paramètre est retiré de l'URL après affichage (`history.replaceState`, dans une petite île client déjà présente) ;
- résiliation et reprise ne sont visibles qu'avec `peutEngager(role,"facturer")` ; classement et effacement qu'avec le droit attendu par l'action ;
- le rectificatif demande « Établir un relevé rectificatif pour <mois> ? », puis le message donne le lien vers le PDF.

Si le lot 2 est fusionné avant, ses onglets s'appliquent : l'ancre devient `?onglet=fin#resiliation`.

**Tests :**

- l'URL de redirection contient l'ancre ;
- en rôle `secretaire`, ni résiliation ni classement ne sont rendus ;
- `retirerDuReseauFormAction` refuse un rôle sans le droit selon `peutEngager` ;
- le rectificatif demande confirmation, et le message contient le lien.

### L10 — Vocabulaire en clair et petits trous de parcours

**Fichiers :**

- `P/[id]/page.tsx` (« Statut » → « Forme juridique », « règle 2.6 (silence) » expliquée) ;
- `C/fiche/{FinDeVieEtVigilance, RelevesMensuels, NomEtEntreprise, BlocRendezVousCalendly, MessagesRecus}.tsx` ;
- `P/page.tsx` (« Contrat depuis » = « — » si non contresigné) ;
- `P/challenges/page.tsx`, `P/challenges/nouveau/page.tsx`.

À faire **après** les lots 1, 2, 5 et 8 de la refonte, qui possèdent ces fichiers.

**Comportement attendu :**

- chaque référence d'article (« art. 4.5 », « 11.1 / 11.2 / 12.5 », « 12.4 ») est **précédée** d'une phrase en clair ;
- « Cumul vers 5 000 € » devient « Seuil de vigilance URSSAF (5 000 €) » ;
- la colonne « Empreinte » est retirée de la vue (ou passe dans une info-bulle) ;
- « En file » et « Écarté » reçoivent une phrase d'explication ;
- « registre muet » devient « le registre public ne répond pas » ;
- Calendly « non rattaché » : lien vers le rattrapage ;
- messages reçus : lien vers le message complet ;
- challenges éteints : « Les challenges ne sont pas encore ouverts : demandez leur ouverture à l'équipe technique. », sans nom de variable ; titre « Nouveau challenge » sur `/nouveau`.

**Tests :**

- rendu de la fiche : plus aucun libellé « Statut » seul ;
- rendu de `/challenges` éteint : ne contient pas `APPORTEUR_CHALLENGES` ;
- liste : « Contrat depuis » vaut « — » pour un dossier en cours.

### L11 — Recherche dans la liste des apporteurs

**Fichiers :**

- `F/requetes-console.ts` (`listerApporteurs`, paramètre `q`) ;
- `P/page.tsx` (formulaire GET sans JS, modèle `qualiopi/clients`).

**Comportement attendu :**

- recherche sur le SIREN exact ;
- recherche sur l'empreinte de l'e-mail exact (`hashEmailForLookup`) ;
- recherche sur le nom, le prénom et la dénomination.

Le nom et le prénom sont chiffrés : filtrer **après** déchiffrement sur une page bornée, ou sur la dénomination en clair. Dire dans la PR la limite choisie. La pagination et les onglets sont conservés.

**Tests :**

- SIREN exact : une ligne ;
- e-mail exact : une ligne ;
- texte partiel de la dénomination : les lignes attendues ;
- `q` vide : comportement actuel.

### L12 — Pied de page public affiché sous toute la console (transverse)

**Fichiers :**

- `src/components/nav/Footer.tsx` et l'en-tête public (`data-chrome`) ;
- `src/app/[locale]/(admin)/[adminPrefix]/layout.tsx:499-505`.

**Comportement attendu :**

- le masquage vise `[data-chrome="pied-public"]` et `[data-chrome="entete-public"]`, et non plus des classes de couleur, qui changent ;
- aucune page publique ne change d'apparence.

**Tests :**

- test unitaire qui lit les deux fichiers : chaque `data-chrome` ciblé par le layout admin existe dans le composant public ;
- e2e admin : aucun texte du pied public (« Mentions légales ») n'est visible sur `/apporteurs`.

---

## 4. Points à faire trancher par le dirigeant (aucune règle ne change sans lui)

1. **L8** — Autoriser la correction de l'e-mail, du téléphone et de l'adresse par la console, avec fermeture des demandes d'IBAN et double prévenance.
2. **L5** — La migration additive qui versionne la fiche Loi IA, et le remplacement des documents par la console.
3. **Présence des pièces obligatoires au moment de contresigner** (constat 6). Aujourd'hui, seule la conformité des pièces **présentes** est contrôlée. La signature de l'apporteur garantit normalement leur présence.
4. **Rôles `secretaire` et `responsable_qualite`** : déjà au § 4 du plan, sans changement.

## 5. Ce qui n'a pas été vérifié

- **Production.** La présence du secret `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` (la lecture des secrets est refusée d'ici), Sentry et `activity_log` de l'incident réel, et les données réelles de l'apporteure (pièce photo, fiche équipe liée, état de la photo) n'ont pas été vérifiés.
- **Envoi complet d'une contresignature en bac à sable.** Refusé à juste titre, faute d'image de signature dans le semeur.
- **Gestes destructifs et parcours non semés.** Résiliation, effacement, virements, envoi des relevés à tous, avenant, entreprises présentées : audités dans le code seulement.
- **Pied de page public sous la console.** Observé sous `next dev`. La cause (sélecteur périmé) est déterministe et vaut donc aussi pour la production, mais elle n'a pas été vue sur le site en ligne.
- **Erreurs de console en dev.** La console du navigateur montre, en `next dev`, des refus CSP de scripts en ligne et des ressources externes injoignables (bac à sable hors réseau). Elles n'ont pas été comptées comme constats.
