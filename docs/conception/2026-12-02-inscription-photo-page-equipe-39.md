# Inscription d'un apporteur : RIB, photo de profil et page « Équipe » — conception (lot 39)

> Date : 2026-12-02 · Base lue : `main` à `4a8e58e2` · Tâche de **conception** : aucun code produit.
> Demande de Will : après signature, dans son espace, l'apporteur fournit son **RIB**, une **photo de
> profil** où il présente bien, et coche une case acceptant qu'Axion-IA crée **sa page** dans
> l'**Équipe** du site, catégorie **Apporteurs d'affaires**, avec son **prénom seul**.

## En bref

- **Le RIB existe déjà.** Il est exigé *avant* la signature (IBAN saisi + pièce « rib ») et, après la
  signature, il se change par « Mon compte bancaire », avec une vérification. **Rien à refaire** :
  l'espace n'a qu'à afficher qu'il est bien enregistré.
- **La page Équipe existe déjà presque entièrement** : table `TeamMember` avec la catégorie
  `apporteur`, gabarit unique `ProfilCollaborateur`, prénom seul imposé dans le code, photo privée +
  variantes publiques, trois accords séparés et horodatés, écran « À valider » dans la console, lien
  de retrait en un clic, effacement réel. Une colonne `apporteur_reseau_id` est même déjà prévue.
- **Ce qui manque, c'est le pont avec l'espace apporteur** : aujourd'hui l'apporteur reçoit, à la
  contresignature, un **e-mail séparé** avec un lien de questionnaire. Rien ne se fait dans son espace,
  la colonne de lien n'est jamais remplie, et **la fin du contrat ne retire pas la page** (aucun code
  des apporteurs ne touche `TeamMember`).
- **Il manque aussi une validation propre à la photo** : aujourd'hui l'admin valide la fiche entière.
  Et l'aperçu de la photo dans l'écran « À valider » semble ne pas pouvoir s'afficher (voir §1.6).
- **Une seule migration**, additive et petite (3 colonnes nullables sur `team_members`). Tout le reste
  passe par des chaînes déjà validées côté TypeScript.
- Plan : **7 PR courtes**, dont une migration seule, posée avant ses lecteurs.

---

## 1. Inventaire de l'existant

### 1.1 Le RIB de l'apporteur (déjà en place)

| Quoi | Où |
| --- | --- |
| IBAN chiffré sur la fiche apporteur | `prisma/schema.prisma:16492` (`ApporteurReseau.iban`) |
| Pièces exigées pour signer : identité **et RIB** | `src/features/apporteurs-reseau/regles-dossier.ts:75` (`PIECES_POUR_SIGNER = ["identite", "rib"]`) |
| Types de pièces (`rib` inclus) | `prisma/schema.prisma:16940` (`TypePieceApporteur`) ; pièces : `prisma/schema.prisma:16962` (`PieceApporteur`) |
| Contrôle de l'IBAN (pays SEPA) | `src/features/apporteurs-reseau/regles-dossier.ts:106` (ré-export de `@/lib/iban`) |
| Lecture « IBAN saisi / masqué » pour l'espace | `src/features/apporteurs-reseau/donnees.ts:222-223`, `:281` |
| Changement de compte après signature (demande, double contrôle, historique) | modèles `ApporteurChangementIban`, `ApporteurChangementIbanRib`, `ApporteurIbanHistorique` (`prisma/schema.prisma:16775`, `:16815`, `:16833`) ; espace : `src/app/apporteur/dossier/[id]/[jeton]/MonCompteBancaire.tsx`, monté `page.tsx:405-407` |
| Purge du RIB au refus | `src/features/apporteurs-reseau/verification.ts` (bloc `refuse` : `iban: null` + `purgerContenuPieces(... ["identite","rib"])`) |

**Conclusion** : la demande « fournir son RIB » est déjà satisfaite, et mieux qu'une simple saisie
(chiffrement, pièce justificative, changement encadré). Le lot 39 ne crée **aucun** nouveau champ de
RIB ; il affiche seulement « Votre RIB est bien enregistré (FR76 •••• 1234) » avec un lien vers
« Mon compte bancaire ».

### 1.2 L'espace apporteur (après signature)

| Quoi | Où |
| --- | --- |
| Page d'accueil de l'espace, états du dossier | `src/app/apporteur/dossier/[id]/[jeton]/page.tsx` (état `signe` à partir de `:202`) |
| Calcul de l'état (`signe`, `a_verifier`…) | `src/features/apporteurs-reseau/signature-regles.ts:34` (`etatDeLaPage`) |
| Accès par lien personnel (id + jeton), mode restreint si retiré ou résilié | `src/features/apporteurs-reseau/donnees.ts:296` (`lireDossierParLien`), `:319` et `:328` (`restreint: true`) |
| Cadre et onglets (accueil, entreprises, commissions, stats, challenge, documents, factures, aide) | `src/app/apporteur/dossier/[id]/[jeton]/EspaceCadre.tsx:14-37` ; libellés : `textes-espace.ts:5` (`ONGLETS`) |
| Dépôt de pièces (modèle de composant de dépôt de fichier) | `src/app/apporteur/dossier/[id]/[jeton]/DepotPiece.tsx` |
| Statuts du dossier (`dossier_en_cours` → `signe` → `resilie`) | `prisma/schema.prisma:16445` (`ApporteurReseauStatut`) |

### 1.3 Le modèle de données de l'Équipe

| Quoi | Où |
| --- | --- |
| Fiche collaborateur `TeamMember` (prénom seul, catégorie, statut, photo, accords, retrait) | `prisma/schema.prisma:19539` ; migration `prisma/migrations/20261127130000_team_members/migration.sql:9` |
| Photo : `photoKind`, chemin privé, variantes 256/1024 | `prisma/schema.prisma:19577` et suivantes |
| Trois accords séparés et horodatés + version + source | `prisma/schema.prisma:19585` et suivantes (`publicationConsentAt`, `photoConsentAt`, `linkedinConsentAt`, `consentSource`, `consentNote`) |
| Retrait : `withdrawnAt`, `withdrawnBy` (chaîne libre de 20 car.) | `prisma/schema.prisma:19607-19608` |
| **Lien vers l'apporteur, déjà prévu, jamais rempli** (sans clé étrangère, volontairement) | `prisma/schema.prisma:19613` (`apporteurReseauId`, unique) ; `migration.sql:56` |
| Invitations au questionnaire (jeton haché, source `contrat_apporteur`) | `prisma/schema.prisma:19631` (`TeamQuestionnaireInvite`) |
| Réponses brutes conservées (avec photo proposée) | `prisma/schema.prisma:19664` (`TeamQuestionnaireSubmission.photoStoragePath`) |
| Journal sans donnée personnelle, qui survit à l'effacement | `prisma/schema.prisma:19693` (`TeamMemberEvent`) |
| Catégories (dont `apporteur` → « Apporteurs d'affaires ») et statuts, en chaînes TypeScript | `src/lib/equipe/donnees/categories.ts:8-20`, `:31` |
| Slugs réservés (`williams`, `questionnaire`, `retrait`, `carte`) | `src/lib/equipe/donnees/categories.ts:49-60` |
| Textes d'accord versionnés (publication, photo, LinkedIn) + attestation | `src/lib/equipe/donnees/consentements.ts:23-55`, `:68-78` |
| Questionnaire « apporteur » (questions propres) et schémas Zod | `src/lib/equipe/donnees/questionnaires.ts:58` et suivantes, `:274`, `:342` (prénom : un mot) |

### 1.4 Le hub, le gabarit et la règle du prénom seul

| Quoi | Où |
| --- | --- |
| Hub `/fr/equipe` (sections par catégorie, carte de France, Williams en tête) | `src/app/[locale]/equipe/page.tsx` ; assemblage : `src/lib/equipe/hub.ts` ; sections : `src/components/equipe/SectionsCategorie.tsx` |
| Fiche `/fr/equipe/[slug]` : Williams en statique, sinon `TeamMember` publié, sinon `AuthorProfile` | `src/app/[locale]/equipe/[slug]/page.tsx:1-20` (ISR 24 h : `:58`) |
| Gabarit **unique** | `src/components/equipe/ProfilCollaborateur.tsx` (+ `HeroCollaborateur`, `PortraitCollaborateur`, `AvatarInitiales`…) |
| Adaptateur base → gabarit (prénom seul, photo seulement avec accord, LinkedIn seulement avec accord) | `src/lib/equipe/depuis-membre.ts:1-10` |
| Modèle de contenu de la catégorie apporteur (« mise en relation seulement, pas salarié ») | `src/lib/equipe/modeles-categorie.ts:265` et suivantes, `:365` |
| Catégorie publique « apporteur » | `src/lib/equipe/categories.ts:52-60` |
| **Exception Williams Jullin** : seul le dirigeant principal affiche un nom complet | `src/lib/equipe/regles.ts:5`, `:35`, `:189` (`nomAffiche`) |
| Contrôle « le prénom n'est pas le nom de famille » | `src/lib/equipe/regles.ts:157` (`validerPrenom(prenom, nomComplet)`) |
| Lecture publique (statut `publie` seulement, contrat stub respecté) | `src/lib/equipe/collaborateurs.ts:1-9`, `:17`, `:58` |
| Règle unique d'affichage de la vraie photo | `src/lib/equipe/photo-publique.ts:19` (`photoAffichable`) |
| Indexabilité (fiche trop pauvre = non indexée) | `src/lib/equipe/donnees/indexabilite.ts` |

### 1.5 Photo, questionnaire, retrait (serveur)

| Quoi | Où |
| --- | --- |
| Traitement de la photo : type lu dans les octets, 400 px min., ré-encodage WebP sans EXIF, original privé | `src/server/equipe/photo-collaborateur.ts:1-14`, `:29-30`, `:81` (`traiterPhoto`) |
| Racines : original **privé** (volume des CV), variantes publiques (volume des médias d'avis) | `src/server/equipe/photo-collaborateur.ts:41-50` |
| Dépôt / retrait de la photo | `src/server/equipe/photo-collaborateur.ts:193` (`deposerPhotoCollaborateur`), `:283` (`retirerPhotoCollaborateur`) |
| Route qui sert la photo, base relue à chaque requête | `src/app/api/equipe/photo/[jeton]/[taille]/route.ts` (cache public 5 min : `:44`) |
| Invitation au questionnaire (e-mail, jeton 14 jours) | `src/server/equipe/questionnaire/inviter.ts:1-20`, `:35` |
| **Invitation automatique à la contresignature** | `src/features/apporteurs-reseau/verification.ts:525-559` (bloc séparé, jamais bloquant) |
| Soumission du questionnaire (une transaction, fiche en `a_valider`, jamais publiée seule, `ConsentEvent`) | `src/server/equipe/questionnaire/questionnaire.ts:1-17`, `:199`, `:268-421` |
| Retrait en un clic (total, photo seule, LinkedIn seul) et effacement réel | `src/server/equipe/retrait/retrait.ts:1-20`, `:184`, `:316`, `:370` |
| Revalidation fiche + hub + sitemap | `src/lib/equipe/revalider.ts` (⚠️ `revalidatePath` : sans effet dans le worker) |
| Revalidation **depuis le worker** (POST interne) | `src/server/content-gen/shared/revalidate-content.ts:68` (`revalidateContent`) |

### 1.6 Console d'administration

| Quoi | Où |
| --- | --- |
| Écrans | `src/app/[locale]/(admin)/[adminPrefix]/collaborateurs/` (`page.tsx`, `[id]/page.tsx`, `a-valider/page.tsx`, `nouveau/page.tsx`) |
| Décisions « À valider » : brouillon, valider et publier, refuser | `src/server/actions/equipe/a-valider.ts:100`, `:125`, `:170` |
| Publication : refuse sans accord de publication, refuse une photo réelle sans accord photo | `src/server/actions/equipe/a-valider.ts:104-111` ; `src/server/actions/equipe/collaborateurs.ts:521` |
| Fiche apporteur dans la console | `src/app/[locale]/(admin)/[adminPrefix]/apporteurs/[id]/page.tsx`, composants `src/components/admin/apporteurs/fiche/` |

⚠️ **Défaut probable, à vérifier sur un cas réel** : l'aperçu « Photo proposée » de l'écran
« À valider » (`a-valider/page.tsx:159-170`) affiche `m.photoUrl256`, c'est-à-dire la **route
publique**, qui répond 404 tant que la fiche n'est pas `publie` (`route.ts`, via `photoAffichable`).
L'admin verrait donc une image cassée au moment même où il doit juger la photo. Le lot 39 corrige ce
point (PR 6), puisque Will veut justement que la photo soit validée avant la mise en ligne.

### 1.7 Fin de contrat et retrait du réseau : aucun lien avec la page

| Quoi | Où |
| --- | --- |
| Prise d'effet de la résiliation (seule écriture du statut `resilie`), lancée par le passage quotidien **dans le worker** | `src/features/apporteurs-reseau/resiliation.ts:225`, `:407` ; `passage-quotidien.ts:421` |
| Retrait du réseau / suppression définitive (console) | `src/features/apporteurs-reseau/retrait.ts:96`, `:269` |
| Purge RGPD des apporteurs | `src/features/apporteurs-reseau/purge-rgpd.ts:195` ; étape quotidienne `passage-quotidien.ts:487` |

Aucun de ces fichiers ne lit ni n'écrit `TeamMember`. **Aujourd'hui, une page d'apporteur publiée
resterait en ligne après la fin de son contrat**, jusqu'à ce qu'un admin la retire à la main.

---

## 2. Plan d'exécution en PR courtes

Principes communs à toutes les PR :

- **Deux conteneurs** (AGENTS.md, D8b) : le worker et l'app peuvent tourner sur des versions
  différentes pendant ~35 à 50 min, **dans les deux sens**. Donc : migration seule et en premier,
  colonnes nullables, aucun nouveau nom de tâche BullMQ, aucune valeur d'énumération Postgres.
  Les valeurs nouvelles (`consentSource = "espace_apporteur"`, `withdrawnBy = "fin_contrat"`) sont
  des **chaînes** déjà libres en base.
- **Contrat de build stub** : toute nouvelle lecture côté page passe par les lecteurs existants qui
  rendent du vide sur `stub.invalid` (`collaborateurs.ts`) ; la page de l'espace n'est pas en SSG.
- **Budgets Web Vitals** : rien ne change sur le site public (le gabarit existe). L'espace apporteur
  reste en composants serveur ; seul le formulaire photo est un petit composant client.
- La page n'est **jamais publiée automatiquement** : elle passe toujours par la console.

### PR 1 — Textes et règles pures (aucune migration, aucun écran)

- `src/lib/equipe/donnees/consentements.ts` : ajouter une **nouvelle version** de l'accord de
  publication propre aux apporteurs (on ne modifie jamais un texte déjà proposé), par exemple :
  > « J'accepte qu'Axion-IA crée ma page dans l'équipe de son site, catégorie Apporteurs d'affaires,
  > avec mon prénom seul (jamais mon nom de famille) et ma photo. Je pourrai la relire avant sa mise
  > en ligne. Je peux retirer mon accord à tout moment depuis mon espace : la page est alors retirée
  > sans délai. Elle est aussi retirée automatiquement à la fin de mon contrat. Cet accord est
  > facultatif et ne change rien à mon contrat ni à mes commissions. »
- Fonction pure `peutDemanderSaPage(dossier)` : statut `signe`, pas en mode restreint, pas retiré du
  réseau.
- Liste fermée des **critères « présente bien »** (texte affiché à l'apporteur et à l'admin) :
  visage seul, de face, net, bien éclairé, fond neutre, tenue professionnelle, pas de lunettes de
  soleil, pas de logo ni de texte, photo récente.
- Contrôle du prénom : appeler `validerPrenom(prenom, prenom + " " + nom)` avec le **nom connu dans
  `ApporteurReseau`**, pour refuser un prénom qui contiendrait le nom de famille.
- Tests unitaires : textes figés (instantané), règle d'éligibilité, prénom refusé s'il contient le nom.

### PR 2 — Migration additive seule (posée avant tout lecteur)

Trois colonnes **nullables** sur `team_members`, aucune autre table touchée :

| Colonne | Type | Rôle |
| --- | --- | --- |
| `photo_validee_at` | `timestamptz(3)` null | date de validation de la photo **actuelle** par un admin |
| `photo_validee_par_admin_id` | `varchar(64)` null | identifiant de l'admin (jamais un nom) |
| `photo_refus_motif` | `varchar(40)` null | motif fermé (`floue`, `cadrage`, `pas_professionnelle`, `pas_la_personne`, `autre`) |

- Pas de clé étrangère vers `apporteurs_reseau` : on garde le choix déjà fait (`schema.prisma:19613`,
  « pour ne pas toucher ce modèle (coordonnées bancaires) »).
- Aucun remplissage rétroactif : la règle « photo validée » ne s'applique **qu'aux nouvelles
  publications** (PR 6). Les fiches déjà en ligne ne changent pas.
- Commentaire `/// rgpd:` à jour dans le schéma ; test de la migration (colonnes nullables).
- Le worker ne lit pas ces colonnes : aucune fenêtre app/worker à craindre.

### PR 3 — Le serveur : « demander ma page » depuis l'espace

Nouveau module `src/features/apporteurs-reseau/page-equipe.ts`, appelé par une action de l'espace :

1. Authentification par le lien de l'espace (`lireDossierParLien`) ; refus si `peutDemanderSaPage`
   est faux ; limite de débit (IP hachée + apporteur).
2. **Extraire le cœur de `soumettreQuestionnaire`** (`questionnaire.ts:268-421`) dans une fonction
   commune, pour que le lien e-mail et l'espace écrivent **exactement** la même chose (fiche
   `a_valider`, réponse conservée, `ConsentEvent` par accord, journal sans donnée personnelle).
   Seule l'entrée change : pas de jeton ni de Turnstile côté espace, l'identité vient du dossier.
3. Retrouver une fiche existante par `apporteurReseauId`, sinon par `contactEmailHash` (fiche créée
   par l'ancien lien e-mail) ; **sinon** créer la fiche, catégorie `apporteur`, avec
   `apporteurReseauId` rempli, `contactEmailEnc`/`contactEmailHash` copiés du dossier,
   `consentSource = "espace_apporteur"`.
4. Photo : `traiterPhoto` puis `deposerPhotoCollaborateur` (aucune nouvelle logique de fichier) ;
   original **privé**, variantes publiques non servies tant que la fiche n'est pas publiée **et** la
   photo validée. Toute nouvelle photo remet `photo_validee_at` à `null`.
5. Révoquer l'invitation e-mail encore active pour la même adresse (plus de double chemin).
6. Alerte Telegram « Apporteurs » : « une page équipe attend votre relecture » (prénom seul).
- Tests : fiche créée une seule fois (double clic), lien rempli, accords horodatés et versionnés,
  photo refusée sans case cochée, refus si contrat non signé, résilié ou retiré du réseau.

### PR 4 — L'écran dans l'espace apporteur

- Un bloc « **Ma page sur le site** » sur l'accueil de l'espace (état `signe`), qui mène à une page
  dédiée `…/[jeton]/ma-page` :
  - **RIB** : rappel en lecture seule (« bien enregistré », IBAN masqué), lien vers « Mon compte
    bancaire » — aucune saisie ici ;
  - **Photo** : dépôt avec les critères « présente bien » affichés à côté, aperçu local ;
  - **Questions** de la catégorie apporteur (déjà écrites), prénom **pré-rempli** depuis le dossier ;
  - **Case d'accord** (texte de la PR 1), non cochée par défaut ;
  - **État** visible : « en relecture », « en ligne » (lien vers la page), « photo à refaire » (avec
    le motif), « retirée » ;
  - bouton **« Retirer mon accord »** (voir PR 5).
- Rien n'est proposé en mode restreint (retiré ou résilié).
- Pas de nouvel onglet dans la barre (8 déjà) : on passe par l'accueil et l'onglet Documents.
  (Point à trancher n° 9.)
- Tests de rendu : bloc absent avant signature et en mode restreint, case non cochée par défaut,
  aucun nom de famille dans la page.

### PR 5 — Retrait : par l'apporteur, et automatique à la fin du contrat

Une fonction unique `retirerPageEquipeDeLApporteur(apporteurId, motif)` :

- retrouve la fiche par `apporteurReseauId` ; si aucune, ne fait rien ;
- met `status = "retire"`, `withdrawnAt`, `withdrawnBy` = `personne` | `fin_contrat` |
  `retrait_reseau`, `showOnMap = false`, retire l'accord de publication et l'accord photo
  (`ConsentEvent` de retrait, comme `retrait.ts`), puis retire la photo
  (`retirerPhotoCollaborateur`) ;
- revalide la fiche, le hub et le sitemap : `revaliderFicheEquipe` côté app, **`revalidateContent`
  côté worker** (sinon la page resterait jusqu'à 24 h en cache ISR) ;
- ne fait **jamais** échouer l'opération appelante (bloc séparé, erreur signalée, comme
  l'invitation dans `verification.ts`).

Branchée à quatre endroits :

| Événement | Où brancher | Conteneur |
| --- | --- | --- |
| L'apporteur retire son accord dans l'espace | action de la PR 4 | app |
| Prise d'effet de la résiliation | `resiliation.ts:225` (`executerResiliation`), après l'écriture `resilie` | **worker** (passage quotidien) et app (11.2 / 12.5) |
| Retrait du réseau par l'admin | `retrait.ts:96` | app |
| Suppression définitive / purge RGPD | `retrait.ts:269`, `purge-rgpd.ts:195` → **effacement réel** (`effacerDefinitivement`) | app / worker |

- Fenêtre app/worker : le worker qui exécute la résiliation n'a besoin que de colonnes **déjà
  existantes** (`apporteur_reseau_id`, `status`, `withdrawn_*`). Si l'ancien worker tourne encore, la
  page ne sera pas retirée par lui : ajouter au passage quotidien une **étape de rattrapage** (« toute
  fiche publiée liée à un apporteur `resilie` ou retiré du réseau est retirée ») qui corrige au
  passage suivant.
- Le cache public de la photo est de 5 min (`route.ts:44`) : délai maximal d'affichage résiduel,
  acceptable et à écrire dans le texte d'aide.
- Tests : retrait à la prise d'effet et **pas** pendant le préavis ; retrait du réseau ; rattrapage
  idempotent ; une erreur de retrait ne bloque pas la résiliation.

### PR 6 — Console : valider la photo avant publication

- **Aperçu admin réparé** : une route d'aperçu réservée aux admins (`exigerAdministrateur`) qui sert
  la variante 256 quel que soit le statut, `Cache-Control: no-store`. L'écran « À valider » l'utilise
  au lieu de l'URL publique.
- Deux boutons sur la photo : **« Photo validée »** (pose `photo_validee_at` + admin) et **« Photo à
  refaire »** (motif fermé, e-mail à l'apporteur avec le motif, photo retirée, fiche gardée).
- Règle de publication (`a-valider.ts`, `collaborateurs.ts:521`) : pour une fiche **liée à un
  apporteur** avec une photo réelle, publication refusée tant que `photo_validee_at` est vide.
- Une photo **remplacée** sur une fiche déjà publiée ne s'affiche qu'après validation : l'ancienne
  reste en ligne entre-temps (la réponse est déjà conservée dans `TeamQuestionnaireSubmission`).
- Fiche apporteur de la console : bloc « Page équipe » (état, lien vers la fiche collaborateur,
  date de l'accord, motif de retrait).
- Tests : publication refusée sans photo validée, aperçu refusé sans rôle admin, journal sans
  donnée personnelle.

### PR 7 — Contresignature : un seul chemin

- Dans `verification.ts:525-559`, remplacer l'e-mail de questionnaire par une phrase dans l'e-mail de
  contrat signé : « Vous pouvez demander votre page sur le site depuis votre espace, rubrique Ma page
  sur le site. » (Point à trancher n° 8.)
- Garder la route `/fr/equipe/questionnaire/[jeton]` pour les autres catégories (développeurs,
  partenaires…).
- Tests : plus d'invitation créée à la contresignature pour la catégorie apporteur.

**Ordre de mise en ligne** : PR 1 → **PR 2 seule sur un créneau** → PR 3 → PR 5 → PR 6 → PR 4 → PR 7.
La PR 5 (retrait automatique) et la PR 6 (validation photo) passent **avant** l'écran (PR 4) : on
n'ouvre pas la porte avant d'avoir les garde-fous.

---

## 3. Points à trancher par Will

| # | Question | Ma recommandation |
| --- | --- | --- |
| 1 | **La case est-elle obligatoire ?** | **Non, facultative.** Un accord donné pour pouvoir garder son contrat n'est pas un accord libre au sens du RGPD. Le texte le dit : « facultatif, ne change rien à vos commissions ». |
| 2 | **La photo est-elle obligatoire pour avoir une page ?** | **Oui pour les apporteurs.** Pas de page avec un simple avatar : c'est la photo qui rend la page crédible. Sans photo validée, la page n'est pas publiée. |
| 3 | **Qui valide la photo ?** | Toi ou un admin de la console. Les critères « présente bien » sont écrits (PR 1) pour que la décision soit la même quel que soit l'admin. |
| 4 | **Questionnaire complet ou juste photo + case ?** | **Complet** (les questions apporteur existent déjà). Une page avec seulement un prénom et une photo serait trop pauvre : Google la jugerait vide, et elle ne serait pas indexée (règle `indexabilite.ts`). |
| 5 | **Quand retire-t-on la page à la fin du contrat ?** | **Le jour de la prise d'effet**, pas pendant le préavis (l'apporteur travaille encore). Retrait du réseau par toi : **tout de suite**. |
| 6 | **Après la fin du contrat : on garde la fiche cachée, ou on efface tout ?** | **On efface la photo tout de suite**, et la fiche cachée au bout de 30 jours (le temps d'un éventuel retour). Rien ne justifie de garder plus longtemps la photo d'un ancien apporteur. |
| 7 | **Lien LinkedIn sur la page d'un apporteur ?** | **Non.** Un profil LinkedIn montre le nom de famille, ce qui contredit « prénom seul ». On ne propose pas cette case aux apporteurs. |
| 8 | **L'e-mail automatique de questionnaire envoyé à la contresignature : on le garde ?** | **On le remplace** par une phrase dans l'e-mail de contrat signé qui renvoie vers l'espace. Un seul chemin = pas de fiche en double. |
| 9 | **Où placer l'écran dans l'espace ?** | Un bloc sur l'**accueil** + une page dédiée, **sans nouvel onglet** (il y en a déjà 8, la barre de téléphone est pleine). |
| 10 | **Ville affichée ?** | **Le département par défaut**, la ville seulement si l'apporteur la choisit. Prénom + petite ville peut suffire à reconnaître quelqu'un. |
| 11 | **Le RIB** | **Rien à ajouter** : il est déjà exigé avant la signature et se change par « Mon compte bancaire ». L'écran se contente de rappeler qu'il est bien enregistré. |

---

## 4. Ce que ce rapport ne fait pas

- Aucun code, aucune migration, aucun texte légal mis en ligne. Les textes d'accord proposés au §2
  sont des **brouillons à valider** par Will avant la PR 1.
- Le défaut d'aperçu photo (§1.6) est déduit de la lecture du code (route publique + statut
  `a_valider`) et **n'a pas été reproduit** : à confirmer sur une fiche réelle avant la PR 6.
