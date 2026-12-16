# Complétude et allumage — page provisoire, affectation et suivi, supports imprimables

Relu le 16/12/2026, en lecture seule, sur :

- `origin/main` (`c1f53774`, socle #3815 compris) ;
- `origin/feat/page-provisoire` (`3832ebab`, PR #3823, correctif de relecture déjà poussé) ;
- `origin/feat/affectation-suivi` (`f64249ab`, PR #3825, correctif en cours, rien de poussé depuis la relecture).

Références : `.pr/textes-valides.md` (branche `verdict/textes-valides`), `.pr/relecture-3823.md` (`verdict/rel-3823`) et `.pr/relecture-3825.md` (`verdict/rel-3825`).

Abréviations : **R23-n** et **R25-n** désignent le point n de chaque relecture. **TV** désigne les textes validés.

Règle suivie : un point déjà demandé par R23 ou R25 n'est **pas** compté comme manquant. Il figure dans la liste « Visé par une correction » (§ 4), à revérifier quand la correction sera poussée. Les points marqués 🔁 touchent un sujet de relecture, mais le correctif poussé ne les traite pas, ou la relecture n'a pas tranché comme les TV.

---

## 1. BLOQUANT (rien ne s'allume avant)

### B1. Ne pas rappeler fait perdre la réservation : contraire aux TV et à l'avenant v2, art. 4

- `main:src/features/apporteurs-reseau/affectation-demande-regles.ts:140-147` : `perdue` / `priorite_depassee_sans_geste` dès que les 4 heures ouvrées sont passées sans geste. Le commentaire l. 8-9 dit le même chose.
- TV : « Ne pas rappeler sous 4 heures ouvrées ne fait JAMAIS perdre la réservation : la Société rappelle, c'est tout. »
- ⚠️ **R25-5 demande l'inverse** : un passage planifié qui poserait `perdue` à l'échéance. Si la correction en cours suit R25-5 à la lettre, elle aggrave l'écart. Après les TV, les 4 heures ne servent plus qu'à retarder le rappel de la Société. Elles ne changent plus l'affectation : un geste « joint » sert seulement à ne pas solliciter l'entreprise deux fois.
- À corriger dans la règle pure du socle (sur `main`, donc avec une PR séparée ou dans #3825), puis dans les tests `affectation-demande-regles.spec.ts`.

### B2. Date de la réservation : toujours la réception, alors que les TV fixent la règle des 5 jours ouvrés

- `main:…/affectation-demande-regles.ts:36-42` (`horodatageReservation` rend toujours `recueAt`) et `feat/affectation-suivi:src/features/apporteurs-reseau/affectation-demande-page.ts:272-273` (« la réception, jamais l'identification du SIRET »).
- TV et avenant v2, art. 2 : c'est la date de réception si le SIRET est identifié **dans les 5 jours ouvrés**, sinon la date d'identification. Une déclaration d'un autre apporteur faite entre-temps prime.
- R25-2 et R25-3 traitent de la date du contrôle « déjà cliente » et de l'antériorité. **Ni l'une ni l'autre ne vise la borne des 5 jours.** Il faut ajouter une date d'identification sur la demande (colonne existante ou nouvelle). 🔁 Si une colonne est ajoutée, c'est une migration : voir la règle « une seule migration par mise en ligne » d'AGENTS.md.

### B3. Avenant `demandes-page-v2` : ni texte, ni proposition, ni acceptation dans le code

- `feat/affectation-suivi:src/features/apporteurs-reseau/textes-affectation-a-valider.ts:11-14` : « son texte n'est pas encore dans le code ».
- `…/avenant-page/texte.ts:15` : seule la `demandes-page-v1` existe.
- Sans v2 acceptée, `affectation-demande-page.ts:173-179` rend `aucune` pour toute demande avec SIRET, et `affectation-demande-regles.ts:127-128` fait de même sans SIRET. **Allumer `equipe.affectation_auto_page` ne produit donc aucun effet.** La fonction est inutilisable de bout en bout.
- Ce qui manque :
  - le texte TV § 2 dans `avenant-page/texte.ts` (nouvelle version, l'ancienne n'est jamais modifiée) ;
  - la proposition et l'écran d'acceptation dans l'espace ;
  - le retrait de la v1 à l'acceptation, à cause de l'index unique partiel (noté l. 12-13) ;
  - l'export art. 15 de l'acceptation ;
  - un geste de console pour proposer l'avenant.
- Aucune correction ne le vise.

### B4. Les coordonnées ne sont pas transmises à la réservation (avenant v2, art. 2, 4 et 6)

- La décision d'informer est prise **une seule fois, à la réception** : `feat/page-provisoire:src/server/equipe/demandes/enregistrer.ts:123`. Elle n'est jamais rejouée après l'identification du SIRET ni après l'affectation.
  - Sans SIRET, c'est toujours `sans_coordonnees_sans_siret` (`decision.ts:45-46`). Une demande réservée après identification ne transmet donc jamais les coordonnées promises par l'art. 4 (« par e-mail et dans votre espace »).
- La décision ne lit pas `affectation`. Il faudrait au contraire : `provisoire`/`gardee` ⇒ avec coordonnées, `aucune` pour une entreprise déjà connue ⇒ sans coordonnées (art. 3).
- Page provisoire (art. 6, TV § 4) : la personne doit être « informée de la réservation, avec le nom et la ville de l'entreprise ». `decision.ts:40-41` rend `non_envoye_page_provisoire` et n'envoie rien.
- Art. 2 : trois messages à la personne n'existent pas :
  - le SIRET a été identifié ;
  - un autre apporteur prime ;
  - l'identification est impossible.
- Aucune correction ne le vise : R25-8 ne traite que les relances à l'entreprise.

### B5. Une demande arrivée par le repli `/contact` sur une page provisoire est traitée comme une page complète

- Conflit **de sens** entre les deux branches. Il n'y a pas de conflit de texte : `merge-tree` est propre.
- `feat/affectation-suivi:src/features/unified-contact/traiter.ts:401-415` construit `membre` sans `provisoire`. `copie-interne.ts:61-62` ne lit pas `status`.
- `feat/page-provisoire:src/server/equipe/demandes/enregistrer.ts:125` teste `membre.provisoire === true`. Après fusion, le repli d'une page provisoire passe donc la décision normale, qui peut aller jusqu'à `avec_coordonnees`. C'est contraire à D7 et D18 et à la phrase validée « vos coordonnées restent chez Axion-IA.com ».
- Correction : `provisoire: ligne.status === STATUT_PROVISOIRE` dans `resoudreMembreDepuisSource`, plus un test. R25-13 parle du repli, mais pas des pages provisoires.

### B6. Les textes du code ne sont pas les textes validés

`feat/page-provisoire:src/features/apporteurs-reseau/page-provisoire-textes.ts`. Le texte de la case n'a été proposé à personne, il peut encore changer **avant** l'allumage. Son empreinte SHA-256 se calcule sur ce fichier : allumer avec le texte actuel ferait signer un texte non validé.

- l. 32 : « une page **à mon nom** » ; TV : « à mon **prénom** ».
- l. 46 : il manque « Elle n'est pas proposée aux moteurs de recherche. »
- l. 55 : « …à la même adresse » ; TV : « elle remplace cette page. » (l'adresse peut changer avec la ville, D4).
- l. 60 : il manque « ni pour mes commissions ».
- l. 87, mention du formulaire : TV « {Prénom} peut seulement être informé(e) du nom de votre entreprise ». La fonction a besoin du prénom (`ecrire-a.ts`, `mentionTransmission`). 🔁 R23-4 l'avait signalé, et le correctif `3832ebab` ne le reprend pas.
- l. 99 et 106 (politique FR/EN) : il faut retirer « à la même adresse » et ajouter la phrase de conservation « Elle n'est pas supprimée automatiquement à ce jour… lors d'une revue » (et la phrase anglaise).
- l. 4-7 : l'en-tête « À VALIDER » est périmé.
- `feat/affectation-suivi:…/textes-affectation-a-valider.ts:18` et `:21` (notice des demandes) : ce n'est pas le texte de TV § 4. Il manque :
  - la phrase sur la page pas encore complétée ;
  - « qui peut le rémunérer… » ;
  - l'intérêt légitime et le droit d'opposition.

### B7. Politique de confidentialité non publiée 🔁 (R23-4, à revérifier)

- `src/content/legal.ts` (sur les trois branches) : aucun paragraphe « Page des collaborateurs sur notre site ». Le paragraphe des demandes (ancres l. 710 FR et l. 865 EN) n'est pas mis à jour.
- Publication en deux temps, selon les TV :
  - **avec la page provisoire** : seulement la phrase insérée après la première phrase, plus TV § 3 ;
  - **avec l'affectation** : le texte complet de TV § 4, en suivant `la-notice-dit-vrai-sur-les-demandes-des-pages.spec.ts`.
- Le correctif `3832ebab` ne touche pas `legal.ts`.

### B8. Une page provisoire ne peut pas être retirée « depuis mon espace » 🔁 (R23-4, à revérifier)

- C'est promis par la case (TV § 1) et par la politique (TV § 3).
- `feat/page-provisoire:src/app/apporteur/dossier/[id]/[jeton]/ma-page/retirer/page.tsx:50-54` : `retirable` n'accepte que `en_ligne`, `apercu_*` ou `en_relecture`.
- `src/features/apporteurs-reseau/page-equipe-lecture.ts:78-80` : une fiche `status = "provisoire"` sans photo rend `photo_a_refaire`.
- Conséquence : l'écran « Ma page » d'une personne qui a seulement une page provisoire lui demande une photo. Il ne dit pas que sa page est en ligne, ne donne pas son adresse et ne propose pas de lien de retrait. **C'est un écran oublié.**
- Le correctif `3832ebab` branche bien le retrait de l'accord sur `retirerPageEquipeDeLApporteur`, mais aucun écran n'y mène pour une page provisoire.

### B9. Le droit d'accès (art. 15) ne couvre pas l'accord de page provisoire

- `main:src/lib/rgpd-dossier-client.ts:114-117` exclut encore `ApporteurPageProvisoireAccord` au motif « table créée vide, aucun écran ne l'alimente ; export livré avec l'écran de signature ».
- `feat/page-provisoire` livre cet écran (`CasePageProvisoire.tsx`, `signature.ts:185-186`) sans l'export. Une fois la PR fusionnée, le motif devient faux.
- R25-11 ne vise que `TeamMemberSuivi`.
- Même chose pour `main:src/lib/rgpd-erase.ts:2656-2661` (« aucun écrivain encore »). La raison de conservation reste juste, mais le commentaire ne l'est plus.

---

## 2. IMPORTANT (avant l'allumage concerné, sans bloquer la fusion à interrupteurs éteints)

### I1. Égalité d'horodatage

- `main:…/affectation-demande-regles.ts:136-137` rend `a_trancher` / `horodatage_egal`.
- Selon les TV et l'avenant v2, art. 3, il n'y a **aucune réservation** : « la Société traite alors l'entreprise elle-même ».
- 🔁 R25-7 propose d'ajouter une issue en console. Les TV tranchent autrement : `aucune`, sans issue à donner. Il reste à revérifier ce que la correction choisit.

### I2. 90 jours sans « Ma page » : la page est masquée sans prévenir personne

- `feat/page-provisoire:src/features/apporteurs-reseau/page-provisoire.ts:296-301` : le passage quotidien masque la page et expire le cache de la carte.
- Ce qui manque :
  - aucun e-mail à la personne, avant ou après ;
  - aucun retrait de la fiche ;
  - aucune ligne en console.
- La case validée ne parle pas des 90 jours : la personne voit disparaître sa page sans explication.
- 🔁 R23-4 : le cache est réglé, l'e-mail ne l'est pas.

### I3. Le motif « blocage » ne se lève plus

- `feat/page-provisoire:src/components/admin/apporteurs/fiche/RetraitPageProvisoire.tsx:61` et `page-equipe-eligibilite.ts:98-101`.
- Le geste est désormais derrière `equipe.page_provisoire` : c'est l'une des deux options de R23-5. Mais il n'existe aucun « Débloquer » (D10), et `withdrawnBy = blocage` exclut l'invitation à « Ma page » pour toujours.
- À décider par Will avant d'utiliser ce motif.

### I4. Console : pas de vue d'ensemble

- Les pages provisoires et les accords ne se lisent que fiche par fiche (`BlocPageProvisoire.tsx`).
- Il n'y a pas de liste « pages provisoires en ligne / masquées / à 90 jours », ni de liste « avenant v2 proposé / accepté ».
- `collaborateurs/demandes/suivi/page.tsx` existe (partie B). Les issues « à trancher » sont visées par R25-7.

### I5. Conflits avec `main`

- **`feat/affectation-suivi`** : 7 fichiers en conflit.
  - Fichiers : `prisma/schema.prisma`, `rollback.sql` de la migration du socle, `affectation-demande-regles.ts` et son test, `page-provisoire-regles.ts` et son test, `page-provisoire-affectation-suivi-migration-additive.spec.ts`.
  - Cause : la branche porte l'ancienne version du socle, et `main` porte #3815. C'est **la version de `main` qu'il faut garder.** Le `migration.sql` est identique, et aucune migration nouvelle n'est apportée.
  - 🔁 C'est visé par R25-1 (rebase sur le socle corrigé). À revérifier.
- **`feat/page-provisoire`** : 1 conflit add/add, `src/features/apporteurs-reseau/page-provisoire-regles.ts`. Il est trivial (la branche ajoute `departementsProposes` et l'import `NOMS_DEPARTEMENTS`). Il faut fusionner `main` avant de passer la PR en « prête ».
- Les deux branches fusionnent entre elles sans conflit de texte, mais voir B5.

### I6. Carte : éteindre `equipe.provisoire_sur_carte` ne vide pas le cache 🔁 (R23-4, à revérifier)

- Le correctif expire `carte-collaborateurs` quand une page est **masquée** (passage quotidien).
- Éteindre l'interrupteur, en revanche, laisse les points jusqu'à l'expiration naturelle du cache. Le retour arrière n'est donc pas immédiat (voir § 5, étape 3).

### I7. Aucune tâche planifiée pour la partie B

- Après B1, on n'a plus besoin d'un passage qui pose `perdue`.
- Il en faut un en revanche pour :
  - la borne des 5 jours ouvrés (B2) : savoir que la réservation prend date à l'identification ;
  - l'alerte « aucune suite 5 jours ouvrés après le rappel annoncé » (`affectation-demande-regles.ts:20-21`), qui n'est calculée qu'à l'ouverture des écrans.
- 🔁 R25-5 vise le passage planifié, mais sur une règle que les TV ont changée.

---

## 3. MINEUR

- **M1.** Preuve de l'accord conservée 5 ans, « effacée lors d'une revue » (TV § 3) : aucune revue n'est inscrite (runbook ou rappel). Il faut au moins une ligne dans le registre des traitements.
- **M2.** Affiche Journée IA : `main:src/features/apporteurs-reseau/supports/affiche-journee-ia-donnees.ts:50-57` calcule `pageEnLigne` sur la seule page validée. Pour une personne qui a seulement une page provisoire, le QR passe bien par `/c/<code>` (qui mène à la page provisoire après `3832ebab`), mais le texte de l'affiche la traite comme « sans page ». Le texte est à vérifier.
- **M3.** Supports imprimables (`main`) : aucun manque de code trouvé.
  - Toutes les fiches du catalogue sont `valideeParWill: true` (`supports/catalogue.ts`).
  - La carte de visite et les fiches passent par `/c/<code>`, ce qui évite toute 404 sur papier.
  - Le fond perdu est à 1,5 mm (#3837) et les polices sont incorporées (#3725).
  - Il reste à faire, hors code : un bon à tirer réel chez l'imprimeur pour une carte et une fiche, et la vérification de l'état des variables Coolify (§ 5, étape 0).
- **M4.** `feat/affectation-suivi:…/textes-affectation-a-valider.ts` reste « importé nulle part ». Il faudra le remplacer par les TV et le brancher (B3, B6, B7), puis le supprimer.

---

## 4. Visé par une correction en cours (à revérifier après la poussée, pas compté comme manquant)

- **#3823, correctif `3832ebab` déjà poussé :**
  - R23-1 : retrait de l'accord à tout retrait et à l'effacement ;
  - R23-2 : préavis et accord retiré dans `etatPublic` ;
  - R23-3 : ville retirée, adresse recalculée, redirection 308 ;
  - R23-5 : geste derrière l'interrupteur (voir I3 pour le déblocage).
  - Les tests sont ajoutés. La CI n'a pas été relue ici.
- **#3825, correction en cours, rien de poussé :** R25-1 à R25-13. Ce sont :
  - le renommage ;
  - la date du contrôle « déjà cliente » ;
  - l'antériorité ;
  - le court-circuit de l'avenant ;
  - l'échéance (⚠️ voir B1) ;
  - le SIRET saisi par la personne, à confirmer en console (conforme aux TV) ;
  - les issues « à trancher » (⚠️ voir I1) ;
  - les relances arrêtées sur « joint » ;
  - la double présentation ;
  - le filtrage des gestes en console ;
  - l'effacement et l'export des notes ;
  - `affectationEmpreinteEmail` ;
  - le repli `/contact` sous la clé d'affectation ;
  - le refus de `collaborateurAffectable` pendant un préavis ou après retrait de l'accord.

---

## 5. Procédure d'allumage

### Règles communes à chaque interrupteur

- **Qui décide** : Will seul, un interrupteur à la fois, jamais deux le même jour sans avoir fait l'essai du précédent.
- **Commande** (dans le conteneur **worker**) :

  ```bash
  node_modules/.bin/tsx src/server/equipe/cli/interrupteur.ts <clé> allumer --par <super administrateur>
  ```

  - D'abord **sans** `--appliquer` (essai à blanc, la sortie doit annoncer la bonne clé), puis **avec**.
  - Retour arrière : même commande avec `eteindre`.
  - Les interrupteurs `APPORTEUR_*` se posent dans Coolify (variable d'environnement, puis redémarrage).
- **Délai** : l'état est gardé 30 s en mémoire dans chaque processus (`src/server/equipe/interrupteurs.ts:128`). Attendre une minute avant l'essai, côté app comme côté worker.
- **Avant chaque étape** :
  - aucun déploiement en vol (commande de AGENTS.md, « doit rendre 0 ») ;
  - la prod sert le commit qui contient le code concerné (`x-axion-build-sha`) ;
  - le worker contient le même code (contrôle du contenu, AGENTS.md § « DEUX conteneurs »).
- **Retour arrière** : éteindre ne supprime jamais rien. Les accords, réservations, notes et fiches restent en base, et les réservations nées suivent leur cours de 60 jours (avenant v2, art. 10). Ne jamais « nettoyer » une table pour revenir en arrière.

### Étape 0 — Supports imprimables (indépendants, déjà sur `main`)

- **Condition** : lire l'état actuel des variables Coolify du **site** : `APPORTEUR_CARTE_VISITE_ENABLED`, `APPORTEUR_SUPPORTS_FICHES_ENABLED`, `APPORTEUR_KIT_RESEAUX_ENABLED`. Il est illisible d'ici et ne doit pas être supposé.
- **Ordre** :
  1. carte de visite ;
  2. fiches ;
  3. kit réseaux ;
  4. `equipe.apporteur_affiche_journee_ia`, seulement si les quatre conditions de `interrupteurs.ts:58-63` sont réunies ;
  5. `equipe.kit_google_fiche_officielle`, sur décision de Will (éteint depuis le 09/12).
- **Essai** :
  - depuis un dossier de test signé, « Mes supports » : télécharger la carte et une fiche ;
  - le QR imprimé mène à `/c/<code>`, puis à la page ou à l'accueil, jamais à une 404 ;
  - faire un bon à tirer imprimeur.
- **Retour** : variable à `false` (ou retirée), puis redémarrage. Les PDF déjà imprimés restent valides grâce à `/c/`.

### Étape 1 — Préalables à la page provisoire (aucun interrupteur)

- **Conditions** :
  - #3823 corrigée, `main` fusionnée dedans, CI verte, fusionnée et en ligne ;
  - B5, B6, B8 et B9 corrigés ;
  - première partie de B7 publiée (TV § 3 et la phrase insérée dans § 4) ;
  - I2 et I3 décidés.
  - Aucune migration nouvelle : celle du socle est sur `main` (#3815). Vérifier qu'elle est passée (`prisma migrate status`, AGENTS.md § « Un déploiement vert… »).
- Vérifier que `equipe.contact_page` est **allumé**. Sinon, la page « Écrire à » d'une page provisoire n'existe pas (`src/app/[locale]/equipe/[slug]/contact/page.tsx`, `lireContexte`).

### Étape 2 — `equipe.page_provisoire`

- **Condition** : étape 1 faite. Il n'y a encore aucun accord en base, donc aucune page ne se crée.
- **Essai** :
  - rien de visible au public ;
  - en console, le bloc « page provisoire » apparaît sur une fiche signée ;
  - le passage quotidien du lendemain (journal du worker, tâches `pages-provisoires` et `pages-provisoires-masquees`) se termine sans erreur et ne crée rien.
- **Retour** : `eteindre`. Toute page provisoire rend aussitôt 404 (`provisoire-lecture.ts:53`), et le QR revient à l'accueil.

### Étape 3 — `equipe.accord_provisoire_signature`

- **Condition** : étape 2 essayée. Le texte de la case est exactement celui de TV § 1 (B6), puisque sa preuve SHA-256 est calculée dessus.
- **Essai sur un dossier de test** :
  1. cocher la case, choisir le département, signer, contresigner ;
  2. contrôler la page `/fr/equipe/<prénom>` :
     - elle a `noindex` et un avatar ;
     - le mot « provisoire » n'apparaît nulle part ;
     - elle ne figure ni dans le plan du site ni dans `llms` ;
  3. contrôler « Écrire à » :
     - les textes de TV § 5 s'affichent ;
     - une demande de test reste chez Axion-IA.com : motif `non_envoye_page_provisoire`, aucun e-mail à la personne ;
     - la même chose par le repli `/contact?depuis=equipe-<slug>` (B5) ;
  4. contrôler le QR `/c/<code>` : il mène à la page ;
  5. retirer la page depuis l'espace (B8) :
     - 404 sans délai ;
     - accord retiré ;
     - le lendemain, aucune recréation par le filet ;
  6. vérifier que l'export art. 15 contient l'accord (B9).
- **Retour** : `eteindre`. La case disparaît, mais les pages déjà créées restent tant que l'étape 2 est allumée. Pour les ôter aussi, éteindre `equipe.page_provisoire`.

### Étape 4 — `equipe.provisoire_sur_carte`

- **Condition** : au moins une page provisoire réelle en ligne et vérifiée à l'étape 3.
- **Essai** :
  - le point apparaît sur la carte de France et sur la page du département ;
  - les coordonnées sont arrondies et aucun nom de famille n'apparaît ;
  - retirer la page de test : le point disparaît au plus tard au passage quotidien suivant.
- **Retour** : `eteindre`, **puis expirer le cache `carte-collaborateurs`**, sinon les points restent jusqu'à l'expiration naturelle (I6). Tant que I6 n'est pas réglé, le retour n'est pas immédiat.

### Étape 5 — Préalables à l'affectation (aucun interrupteur)

- **Conditions** :
  - #3825 corrigée (§ 4), rebasée sur `main`, avec B1, B2 et B4 corrigés ;
  - avenant v2 livré (B3) et accepté par au moins un compte de test ;
  - texte complet de TV § 4 publié dans `legal.ts` **le jour même** de l'étape 7, pas avant (B7) ;
  - `equipe.informer_collaborateur` allumé : sans lui, rien n'est transmis (`decision.ts`, premier test) ;
  - `equipe.relances_entreprise` dans l'état voulu.
- Si B2 ajoute une colonne : une seule migration dans ce lot.

### Étape 6 — `equipe.suivi_demande_page`

- **Condition** : étape 5 faite. L'écran n'affiche rien tant qu'aucune demande n'est affectée (`textes-demandes.ts:54`) : l'allumer avant l'affectation est sans effet visible.
- **Essai** :
  - l'espace de test s'ouvre sans erreur ;
  - la console « Demandes de page → suivi » s'ouvre ;
  - le test d'isolation A/B passe.
- **Retour** : `eteindre`. Les écrans disparaissent, les gestes et les notes restent en base, et la purge en fin de contrat continue (R25-11).

### Étape 7 — `equipe.affectation_auto_page`

- **Condition** : étape 6 essayée, politique complète publiée le même jour, Will présent pour la première journée.
- **Essai** : avec l'apporteur de test (avenant v2 accepté), faire trois demandes de test.

  | Demande de test | Résultat attendu |
  | --- | --- |
  | avec SIRET libre | `provisoire`, une présentation `reservee` datée de la réception, e-mail **avec** coordonnées à la personne, rappel de la Société retardé de 4 heures ouvrées puis fait ; aucune perte après les 4 heures (B1) |
  | sans SIRET | SIRET saisi par la personne ⇒ « à confirmer » en console ; SIRET identifié en console sous 5 jours ouvrés ⇒ date de réception, au-delà ⇒ date d'identification (B2) ; la personne est informée (B4) |
  | sur une entreprise déjà cliente | `aucune`, e-mail sans coordonnées |

  - Puis noter « joint » : les relances à l'entreprise s'arrêtent (R25-8).
- **Retour** :
  - `eteindre`. Les nouvelles demandes ne sont plus affectées et l'ancien comportement reprend.
  - Les réservations déjà nées **restent** et suivent leurs 60 jours (avenant v2, art. 10) : ne pas les fermer à la main.
  - Si une erreur a créé une présentation à tort, la clore (`terminee`) depuis la console, sans la supprimer, et prévenir la personne par écrit.

### Après chaque étape

Noter dans le journal du chantier : date, clé, commit en ligne, résultat de l'essai. En cas d'échec, revenir en arrière **avant** de chercher la cause.
