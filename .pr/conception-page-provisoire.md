# Conception : page provisoire à la contresignature (A) et affectation automatique des demandes venues d'une page (B)

**Nature : CONCEPTION seulement. Aucun code, aucune migration écrite.** Base lue : `origin/main` au 16/12/2026 (`3a19619a`).
Rédigé par une routine planifiée, sans échange avec Will : tout ce qui touche au contrat, au RGPD ou à l'argent est rangé en fin de document dans les **décisions réservées à Will**, chacune avec une recommandation.

---

## 0. En une page

**Ce que demande Will**

- **(A)** Dès la **contresignature**, une **page provisoire** propre se met en ligne toute seule :
  - avatar, sans photo ;
  - prénom, ville et département ;
  - travaillée pour le référencement local, sans texte générique ;
  - visible sur la carte de France.

  Tant que la personne n'a pas rempli « Ma page » et que sa page n'est pas validée, « Écrire à Prénom » arrive **chez Axion-IA.com seulement**. Après validation, la vraie page prend **la même adresse** et le circuit normal s'applique : la personne est prévenue, elle a 4 heures ouvrées, puis la main passe à Axion-IA.com. Démission, blocage ou fin de contrat retirent la page et coupent le routage depuis la console.
- **(B)** Une entreprise qui écrit depuis la page d'une personne, ou qui clique sur sa fiche, lui est **affectée automatiquement**, même sans SIRET.

**Verdict de conception**

- **(A) est faisable presque entièrement avec ce qui existe**, mais il bute sur **trois verrous qui ne sont pas techniques** :
  1. Une décision figée de Will l'interdit : `PHOTO_OBLIGATOIRE_POUR_PUBLIER = true`, avec le commentaire « Pas de page "avatar" : sans photo validée, la page n'est pas publiée » (`src/features/apporteurs-reseau/page-equipe-regles.ts:113`).
  2. **Aucun texte déjà accepté ne permet de publier le prénom et la ville avant l'accord de « Ma page ».** Le contrat 2.8 n'en parle pas. Les articles 22 ter (2.9) et 22 ter v2 (2.10) subordonnent la page à la case de l'écran « Ma page ». La politique de confidentialité n'en dit rien.
  3. Une page provisoire par signature, sur un même gabarit, avec une ville dans l'adresse, correspond **exactement** à la définition d'une page satellite (doorway) chez Google. Elle doit rester **hors index** tant qu'elle n'est pas validée (§ 5).
- **(B) change le contrat.** L'avenant « Demandes reçues par votre page » dit en toutes lettres : « Cette transmission n'est pas une déclaration et ne fait naître **ni réservation, ni attribution, ni commission** » (`src/features/apporteurs-reseau/avenant-page/texte.ts:27`). L'attribution porte sur un **SIRET** (contrat, art. 3.1). Une affectation automatique demande donc :
  - un **nouvel avenant** (ou un contrat 2.12) **accepté** par chaque personne ;
  - une règle pour les demandes **sans SIRET**, qui n'ont aujourd'hui aucune clé d'attribution ;
  - le maintien des exclusions de l'article 3.3 (déjà clientes) et de l'article 3.5 (premier arrivé).
- **Découpage proposé : 13 PR courtes.** Une seule porte une migration, additive et nullable. Tout est derrière des interrupteurs `equipe.*` éteints par défaut, et rien n'est publié tant que les textes (PR 0) ne sont pas validés.

---

## 1. Ce qui existe déjà et se réutilise

### 1.1 Contresignature et ce qui suit

| Élément | Où | Réutilisation |
| --- | --- | --- |
| Contresignature : `statut: "signe"`, `signeParSocieteAt` | `src/features/apporteurs-reseau/verification.ts:682-688` | Point d'accroche de (A). Les étapes suivantes sont toutes non bloquantes, chacune dans son `try/catch`. |
| Suite non bloquante : e-mail `apporteur-contrat-signe`, Telegram, avis, `assurerCodeCarte`, puis `programmerInvitationPageApresContresignature` | `verification.ts:810-848` | Ajouter **une étape de plus**, `creerPageProvisoire(apporteurId)`, sur le même modèle. |
| `invitation_auto` : e-mail « Ma page » 15 min après la contresignature, filet quotidien, rappels à J+5 et J+12 | `page-equipe-invitation.ts:103,242` ; interrupteur `equipe.invitation_auto` (éteint) | Inchangé. L'e-mail « contrat signé » ou l'invitation peut donner l'adresse de la page provisoire. |
| Éligibilité à l'invitation : exclut `non_signe`, `retire`, `preavis`, `refus`, `page_demandee`, `brouillon` | `page-equipe-eligibilite.ts:57-66` | ⚠️ Une fiche créée par la page provisoire **ne doit pas** tomber dans `brouillon` ou `page_demandee`, sinon l'invitation ne part plus (§ 4, PR 4). |
| `preparation_auto` : les agents préparent les textes après l'envoi de « Ma page » et ne publient jamais | `src/server/equipe/chef/demander.ts`, `chef/executer.ts` ; interrupteur `equipe.preparation_auto` | Inchangé. Il agit **après** le questionnaire, pas à la contresignature. |
| Pas de fiche `TeamMember` créée à la contresignature (choix délibéré, l. 494 : « plus d'invitation au questionnaire ») | test `__tests__/contresigner-sans-invitation-equipe.spec.ts` | (A) **revient sur ce choix**. Le test doit évoluer : fiche **provisoire** créée, mais toujours aucune invitation au questionnaire hérité. |

### 1.2 La fiche publique

- **Modèle** `TeamMember` (`prisma/schema.prisma` ≈ l. 19947) :
  - `status` est une **chaîne** (`TEAM_STATUSES` : `brouillon | a_valider | en_apercu | en_preparation | publie | retire`, `src/lib/equipe/donnees/categories.ts:34`). **Ajouter une valeur ne demande aucune migration.**
  - Champs déjà prêts pour (A) : `photoKind` (défaut `"avatar"`), `avatarSeed`, `citySlug`, `departmentCode`, `locationLabel`, `latitude`, `longitude` (arrondies à 2 décimales), `showOnMap`, `afficherVille`, `apporteurReseauId`.
- **Avatar** : `PortraitCollaborateur` affiche l'`AvatarInitiales` quand la photo n'a pas de consentement daté (`src/components/equipe/PortraitCollaborateur.tsx`, `initiales()` dans `src/lib/equipe/regles.ts:204`). `sansChampsDeValidation` rétrograde déjà en avatar un apporteur dont la photo n'est pas validée (`src/lib/equipe/collaborateurs.ts:70-85`). **L'affichage avatar existe ; seule la publication le refuse.**
- **Adresse de la page** : `racineSlugPage(prenom, {ville, codeDepartement, afficherVille})` donne `prenom-ville`, sinon `prenom-<département>`, avec un suffixe `-n` si besoin (`src/lib/equipe/regles.ts:284-298`).
  - Le slug est « figé après la 1re publication » ; `previousSlugs` renvoie en 308.
  - `publier.ts:52-76` refuse une ville dans le slug sans consentement (`slug_ville_non_consentie`).
- **Résolution** : `resoudreFicheEquipe` (`src/lib/equipe/collaborateurs.ts:203-218`) suit l'ordre Williams, `publie`, `deplace` (308), `AuthorProfile`, `retire` (404 et `noindex`). On ajoute **une branche « provisoire »**.
- **Métadonnées et JSON-LD** :
  - `buildProductMetadata` et `buildGrapheCollaborateur` (`src/lib/seo/collaborateur-jsonld.ts:437`).
  - Depuis la décision de Will du 13/12/2026, une page apporteur publiée est toujours `index, follow`.
  - `estIndexable` (`regles.ts:342-354` : vraie photo, longueur des réponses, éléments distinctifs) ne sert plus qu'à Williams. **Il se réutilise tel quel pour dire « la provisoire n'est pas indexable ».**
- **Gardes de texte** : `fichePublique` (`regles.ts:365`) retire le nom de famille et les tournures interdites. `src/lib/equipe/garde-independance.ts` interdit « indépendant », « apporteur », « réseau », « commercial » sur les pages publiques. **Le gabarit provisoire doit passer par les deux.**

### 1.3 Carte, sitemaps, llms, pages locales

- **Carte** : source unique `src/lib/equipe/carte-source.ts`.
  - Elle croise `listPublishedMembers` et `listMapPoints` (`collaborateurs.ts:165`, filtre `publie` et `showOnMap`), sous le tag de cache `carte-collaborateurs`, expiré à la publication et au retrait.
  - Point au chef-lieu du département, ou à la ville si `afficherVille` (`src/lib/equipe/geo.ts:131`).
  - Elle sert le hub `/equipe`, les hubs par type, la fiche et `CarteDepartement`.
  - **Pour (A), seul le filtre change.**
- **Sitemaps et llms** : filtre unique `membresIndexablesEquipe` (`src/lib/equipe/hub.ts:128-137`), qui exige le statut publié. Il sert à `src/app/sitemap.ts`, `sitemaps/equipe.xml`, `images-equipe.xml` et `_llms/collaborateurs.ts`. **La provisoire en est exclue sans rien toucher**, à condition qu'elle ne soit pas `publie` (§ 2).
- **Pages locales** :
  - `/implantations/[region]/departement/[code]` : toujours indexée ; liste les collaborateurs du département, avec repli sur les voisins.
  - `/implantations/[region]/[ville]` : `noindex` sans copie propre (`isVilleIndexable`, `src/content/villes/core.ts:149`, garde « anti-doorway HCU 2024 »).
  - Bloc `CollaborateursProches` (`equipe.bloc_regions`, `src/lib/equipe/zone.ts`).
  - **Ce sont ces pages, déjà indexées, qui doivent porter le gain local de la provisoire** (§ 5).
- **Contrôles qualité** : `src/server/equipe/examen/seo-local.ts` (`equipe.analyse_locale`) et la détection de doublons de textes `src/server/equipe/textes/similarites.ts` (`equipe.anti_doublon`).

### 1.4 Formulaire et routage des demandes

- **« Écrire à Prénom »** : `/equipe/[slug]/contact`, `FormulaireEcrireA`, puis `submitContactEquipeAction` (`src/features/unified-contact/actions-equipe.ts:42-70`).
  - L'action exige `status: "publie"`, la catégorie `apporteur` et un `apporteurReseauId`, et écrase `source` en `equipe:<slug>`.
  - Elle appelle ensuite `traiterContactUnifie`, qui envoie toujours la **copie interne** (`copie-interne.ts`, gabarit `alerte-demande-client`), puis `enregistrerDemandePage`.
- **Décision unique** `decisionInformation` (`src/server/equipe/demandes/decision.ts`), dans cet ordre : interrupteur, pause, accord v2, opposition, sans SIRET, déjà suivie, avec coordonnées.
  - `informe` est un `VarChar(40)`, pas une énumération : **un nouveau motif ne demande aucune migration**.
- **Sans information** : `reprendreSansFenetre` donne la main à Axion-IA.com dès la réception (`demandes/fenetre.ts`). **C'est exactement le comportement voulu pendant la provisoire.**
- **Après validation**, le circuit normal existe déjà en entier :
  - e-mail n° 7 ;
  - 4 heures ouvrées (`fenetreRappelFinAt`, `equipe.fenetre_rappel`) ;
  - reprise toutes les 5 minutes (`reprise.ts`) ;
  - relances de l'entreprise à J+2 et J+7 (`relances.ts`) ;
  - fenêtre de 10 jours de l'avenant (`fenetre-page.ts`).

  **Aucun changement n'est nécessaire** : la décision lit l'état de la page **au moment de la demande**.

### 1.5 Retrait et fin de contrat

- **`retirerPageEquipeDeLApporteur(id, motif)`** (`src/features/apporteurs-reseau/page-equipe-retrait.ts:135`, motifs `personne | fin_contrat | retrait_reseau | purge`) :
  - passe la fiche en `retire`, met `showOnMap: false`, vide les consentements ;
  - efface les variantes publiques de la photo ;
  - écrit une `TeamMemberRedirection` (le slug n'est jamais réattribué et répond 404) ;
  - revalide les caches et prévient les moteurs.
- **Résiliation** (`resiliation.ts`) :
  - `notifierResiliation` ouvre le préavis : la page reste en ligne et la transmission continue (W33) ;
  - `executerResiliation`, passage quotidien, appelle le retrait avec le motif `fin_contrat` à la prise d'effet.
- **« Classer / retirer du réseau »** (`retrait.ts`) retire la page tout de suite.
- **Console** (`src/server/actions/equipe/collaborateurs.ts`) : `depublierCollaborateur`, `retirerConsentementCollaborateur`, `effacerCollaborateurDefinitivement`.
- **Couper le routage** : `TeamMemberReglage` (`active | pause`, motifs `demande_collaborateur | fin_de_contrat | choix_commercial`, `src/server/equipe/demandes/reglages.ts`) existe, mais se règle **à la main**.
- **Il n'existe ni action « bloquer » ni statut « suspendu »** (`ApporteurReseauStatut` : `dossier_en_cours | a_verifier | a_completer | signe | refuse | resilie`).

### 1.6 Attribution, présentations, commissions (pour B)

- **Attribution** :
  - porte sur un **SIRET** (art. 3.1, `contrat-v2.ts:151-153`) ;
  - verrou par SIREN `apporteurs-siren:<siren>`, transactions Serializable ;
  - réservation provisoire de **60 jours**, validée par un rendez-vous (ou par sa simple réservation en 2.11) ou par une commande ;
  - protection de **6 mois**, prolongeable une fois de 3 mois ;
  - **premier horodatage** gagnant (art. 3.5), file d'attente de 2 au plus ;
  - **art. 3.3** : aucune réservation sur un établissement déjà connu (facture de moins de 24 mois, devis de moins de 6 mois, devis signé non facturé) ;
  - « La validation ne fait naître par elle-même aucune commission » (art. 3.2).
- **Affectation forcée** (`affectation-forcee.ts`, `equipe.affectation_forcee`) :
  - crée une `PresentationEntreprise` `confirmee` pour 6 mois et, sous la règle du rendez-vous, une `PresentationReservation` avec `validationSource: "affectation"` ;
  - relie `TeamMemberDemande.presentationId` ;
  - même verrou, même refus si un autre collaborateur occupe l'établissement.
  - **C'est le modèle à copier pour (B)**, sans motif écrit et avec un statut `reservee` (§ 6).
- **Lien demande → présentation** : `TeamMemberDemande.presentationId` et `declareeAt` **existent déjà** (`schema.prisma` ≈ l. 20509).
- **Commissions** : `etapeCommissions` (`passage-quotidien.ts:1253`) part des présentations protégées et des factures payées, puis rattache par le SIRET de la commande. Une commande sans SIRET ouvre un cas « à attribuer » (art. 3.1 : « la Société procède elle-même au rattachement dans les quinze jours de l'encaissement intégral »). **(B) n'a pas besoin de toucher au calcul** : une présentation de plus suffit.
- **« Clic sur sa fiche »** :
  - **Aucun suivi n'existe** : pas de témoin, pas de fenêtre d'attribution. Il n'y a que des évènements Plausible et le témoin UTM générique (30 jours, sous consentement), jamais lu pour attribuer.
  - Repli `/contact?depuis=equipe-<slug>` : `sourceContactDepuis` envoie la **copie interne seulement**. Il n'écrit **aucune** `TeamMemberDemande` et ne prévient personne (`traiter.ts:379-394`).
  - Les visios réservées depuis `/appel?depuis=equipe-<slug>-email` se rattachent par l'empreinte de l'e-mail (`src/server/calendly/rattachement-demande-page.ts`, `equipe.visio_rattachee`).

---

## 2. Modèle d'état de (A)

### 2.1 Le piège à éviter

Le parcours « Ma page » réécrit `status` :

- `en_apercu`, puis `en_preparation`, puis `a_valider` (`page-equipe.ts:300-370`, `ma-page/actions-v2.ts:380,549`) ;
- la console passe ensuite la fiche en `publie` (`publier.ts:120`, seul point de publication).

Si « page provisoire visible » se lisait dans `status`, **la page disparaîtrait du site dès que la personne enverrait son questionnaire**, puis reviendrait à la validation : un trou de plusieurs jours sur l'adresse qu'on veut garder.

### 2.2 Proposition

La visibilité publique et l'avancement du parcours sont **deux informations distinctes** :

- `status` garde son sens de parcours, avec **une valeur ajoutée, `provisoire`** : fiche créée à la contresignature, aucun questionnaire envoyé.
- **Nouvelle colonne** `TeamMember.provisoireEnLigneAt DateTime?` : posée à la mise en ligne provisoire, **remise à `null`** à la publication définitive et à tout retrait.
- **Règle publique**, une seule fonction pure `etatPublic(fiche)` :
  - `publie` : `status = "publie"` (inchangé) ;
  - `provisoire` : `provisoireEnLigneAt != null` **et** `status ∈ {provisoire, en_apercu, en_preparation, a_valider}` **et** `erasureRequestedAt = null` **et** dossier `signe` ;
  - sinon : non visible (404, comme aujourd'hui).
- **Le slug est figé dès la mise en ligne provisoire.** Dans `page-equipe.ts:347`, la règle B1 (« tant que la page n'a JAMAIS été en ligne, l'adresse suit la case Afficher ma ville ») teste `publishedAt === null`. Elle doit tester `publishedAt === null && provisoireEnLigneAt === null`. Sinon le slug change à l'envoi du questionnaire, et l'adresse partagée tombe en 404 au lieu de 308 :
  - soit on fige le slug ;
  - soit on pousse l'ancien dans `previousSlugs`. **Recommandé : figer**, voir la décision D4.
- La provisoire n'a **pas** `publicationConsentAt` (l'accord de « Ma page » n'est pas encore donné). Sa base est l'**accord provisoire donné à la signature** (§ 3), rangé ailleurs. `publier.ts` reste le seul point de passage à `publie` et garde **toutes** ses gardes : accord v2, photo réelle validée, examen.

### 2.3 Cycle

```
contresignature ──(accord provisoire coché à la signature, interrupteur equipe.page_provisoire)──►
  TeamMember{status: provisoire, provisoireEnLigneAt: now, photoKind: avatar, showOnMap: true}
      │ « Ma page » envoyée → en_apercu → (en_preparation) → a_valider      [page provisoire TOUJOURS visible]
      ▼
  publierFicheEquipe → status: publie, provisoireEnLigneAt: null, publishedAt: now   [même slug, index, IndexNow]

  à tout moment : démission / blocage / fin de contrat / retrait par la personne / effacement
      → retirerPageEquipeDeLApporteur → status: retire, provisoireEnLigneAt: null, showOnMap: false, redirection 404
```

### 2.4 Schéma et migration (une seule, additive, nullable, dans la même PR)

| Table | Colonne | Type | Rôle |
| --- | --- | --- | --- |
| `team_members` | `provisoire_en_ligne_at` | `timestamptz(3) NULL` | Visibilité de la page provisoire |
| `team_members` | `provisoire_gabarit` | `varchar(40) NULL` | Version du gabarit de texte (« `provisoire-v1` ») : sert à rejouer ou à corriger en lot |
| **nouvelle** `apporteur_page_provisoire_accords` | `apporteur_id` (uuid, unique, **sans FK**, comme `TeamMember.apporteurReseauId`), `accord_at`, `version` (varchar 64), `preuve` (json : case, empreinte IP, navigateur, empreinte du texte), `departement_code` (varchar 3), `commune_insee` (varchar 5, null), `afficher_ville` (bool, défaut false), `retire_at` (null) | | Accord et lieu public choisis **à la signature**. Table séparée pour ne pas toucher `ApporteurReseau`, que le schéma protège volontairement (coordonnées bancaires). |
| `team_member_demandes` | `affectation` | `varchar(24) NULL` | (B) `reservee \| a_identifier \| refusee_deja_connue \| refusee_occupee \| refusee_accord \| hors_regle` |
| `team_member_demandes` | `affectation_at` | `timestamptz(3) NULL` | (B) horodatage de l'affectation (ou de l'identification du SIRET) |
| `presentations_entreprise` (`PresentationEntreprise`) | `origine` | `varchar(20) NULL` | (B) `null` = déclaration (inchangé) ; `demande_page` |

**Hors migration** :

- les valeurs `provisoire` dans `TEAM_STATUSES` ;
- le motif `non_envoye_page_provisoire` dans `Informe` ;
- les nouvelles clés d'interrupteurs ;
- l'accord `team-publication-provisoire-v1` dans `consentements.ts`.

**Fenêtre app ↔ worker** (règle symétrique d'`AGENTS.md`) :

- toutes les colonnes sont nullables ;
- le worker ne lit ni `team_members` ni `affectation`. `fenetre-page.ts` filtre `informe: "avec_coordonnees"` : une nouvelle valeur d'`informe` y est donc ignorée ;
- `relances.ts` relance toutes les demandes sans regarder `informe` : les demandes provisoires seront relancées au nom d'Axion-IA.com, ce qui est le comportement souhaité ;
- aucune forme de tâche BullMQ ne change.

**Une migration par mise en ligne** : `precheck` refuse deux dossiers `prisma/migrations/*` dans un même lot. La migration part seule, en PR 2.

---

## 3. RGPD : base légale pour publier prénom et ville avant tout accord de publication

### 3.1 Ce qui est déjà accepté, et pourquoi ça ne suffit pas

| Texte accepté | Contenu | Couvre la page provisoire ? |
| --- | --- | --- |
| Case `art_7` à la signature (`regles-dossier.ts`, « J'accepte l'article 7 (données personnelles) ») | Art. 7 du contrat : données des **prospects** (7.1 à 7.7) ; 7.8 : données de l'apporteur « pour conclure et exécuter le contrat … obligations légales » | **Non.** Publier sur Internet n'est pas nécessaire à l'exécution d'un contrat d'apport d'affaires, et le contrat ne prévoit pas cette publication. |
| Contrat 2.8 (`contrat-v2.ts`) | Aucune clause de page | **Non.** |
| Contrat 2.9, art. 22 ter (`CLAUSE_PAGE_EQUIPE`, **en service**) | Page « à son prénom seulement », « photo que l'Apporteur remet », « L'Apporteur **confirme cette clause en cochant la case** prévue à cet effet » | **Non, pas avant la case.** Le contrat lui-même renvoie l'accord à la case de « Ma page ». Le texte est marqué « Texte de travail, À VALIDER par Will » (`page-equipe-regles.ts:58`). |
| Contrat 2.10, art. 22 ter v2 (rédigé, pas en service) | « **Si l'Apporteur le souhaite** … sa ville s'il la choisit, sinon son département » ; accord « par la case de l'écran Ma page » | **Non.** La page y est explicitement facultative et soumise à la case. |
| Accord v2 `team-publication-apporteur-v2` | Donné sur l'écran « Ma page » | Il **arrive après** la provisoire, par définition. |
| Politique de confidentialité, « Réseau d'apporteurs d'affaires » (`src/content/legal.ts` ≈ l. 695, bases 6.1.b et 6.1.f) | Candidature et dossier | **Non.** Elle ne dit rien d'une publication de prénom, de ville ou de photo. |
| Mentions légales | Rien sur les pages de collaborateurs | — |

**Conclusion : aucun texte signé aujourd'hui ne fonde la publication du prénom et de la ville à la contresignature.** Publier sur cette base serait un traitement sans base légale déclarée, et contraire à la lettre des articles 22 ter, qui font de la page un choix de la personne.

### 3.2 Les trois bases possibles

1. **Consentement (art. 6.1.a), recommandé.**
   - Une case **distincte, facultative et non cochée** à l'étape de signature : « J'accepte qu'Axion-IA.com publie dès la signature de mon contrat une page provisoire à mon prénom, avec un avatar, ma ville ou mon département… ».
   - **Ne pas la cocher n'empêche pas de signer** (art. 7.4 du RGPD : un consentement ne conditionne pas un contrat).
   - Retrait à tout moment depuis l'espace, et par le lien de retrait existant.
   - Cohérent avec la logique déjà retenue pour l'accord v2 (« accord autonome, valable quel que soit le contrat »).
2. **Clause obligatoire d'un contrat 2.12 (art. 6.1.b), déconseillée.**
   - La page n'est pas *nécessaire* à l'apport d'affaires.
   - Une clause imposée de publication nominative fragilise la base, et contredit la position déjà prise dans 2.10 (« si l'Apporteur le souhaite »).
3. **Intérêt légitime (art. 6.1.f), défendable pour un prénom seul et un département, plus fragile pour la ville.**
   - Il faut une mise en balance écrite et un droit d'opposition simple.
   - Le code a déjà fait ce constat : « prénom + petite ville = reconnaissable » (`localisationAffichee`, `page-equipe-regles.ts`).
   - À garder en **appui** du consentement, pas comme base unique.

### 3.3 Ce qu'il faut ajouter à la signature (PR 0 pour les textes, PR 3 pour l'écran)

- **Case facultative** `publication_provisoire`, versionnée `team-publication-provisoire-v1`.
  - Le texte est figé dans `src/lib/equipe/donnees/consentements.ts` et n'est jamais modifié ensuite : on ajoute une version.
  - Il dit, en six phrases :
    - ce qui est publié : prénom, avatar, ville **ou** département, date d'arrivée ;
    - ce qui ne l'est jamais : nom de famille, photo, adresse ;
    - où : page à son prénom, carte, pages de son département ;
    - que les messages reçus par cette page arrivent **chez Axion-IA.com seulement** tant que « Ma page » n'est pas validée ;
    - que la page devient sa vraie page **à la même adresse** après validation ;
    - comment la retirer : sans délai et sans conséquence ; elle est retirée de toute façon à la fin du contrat.
- **Choix du lieu public**, juste sous la case : « Afficher : ○ mon département (par défaut) ○ ma ville : [commune] ».
  - **Ne jamais déduire la ville de `ApporteurReseau.adresse`.** C'est l'adresse du registre, souvent le **domicile** d'un micro-entrepreneur. La ville demandée est « la ville où vous travaillez », saisie ou confirmée.
  - Commune résolue par code INSEE, comme `resoudreLieu` dans `page-equipe.ts:302`.
- **Preuve** : comme `PreuveAvenantPage` (case, empreinte IP, navigateur, empreinte SHA-256 du texte), plus une ligne `ConsentEvent`.
- **Politique de confidentialité** : ajouter à « Réseau d'apporteurs d'affaires » un paragraphe « Page provisoire et page de présentation » (finalité, base 6.1.a, données, durée : fin du contrat, retrait). Ajouter au paragraphe « Demandes envoyées depuis la page d'un collaborateur » le cas provisoire (§ 6.6). Penser au miroir anglais (≈ l. 864).
- **Registre des traitements** : ajouter une entrée (dossier `docs/rgpd/`).
- **Collaborateurs déjà signés** : ils n'ont rien coché, donc **pas de page provisoire automatique**. Ils reçoivent l'accord par l'invitation « Ma page » existante, ou un accord provisoire en ligne depuis leur espace (décision D11).
- **Durée** : la provisoire est retirée si « Ma page » n'est pas validée sous N jours (décision D8), puis à la fin du contrat dans tous les cas (règle existante `momentRetraitPage`).

**À relire par la DPO ou un juriste avant la PR 3.** Dossier `docs/dpo-templates/`.

---

## 4. Étapes en petites PR

Toutes passent par **brouillon**, puis « prête » une seule fois, après `pnpm pre-pr`. **Chaque interrupteur est éteint à la fusion** et allumé par la CLI `src/server/equipe/cli/interrupteur.ts`.

| # | Titre | Fichiers principaux | Migration | Dépend de |
| --- | --- | --- | --- | --- |
| **0** | **Textes à valider par Will** : accord provisoire, phrase du formulaire, paragraphes de la politique de confidentialité, avenant « demandes-page-v2 » (B) | `docs/conception/page-provisoire-textes.md` (nouveau), brouillons seulement | — | Décisions D1, D2, D12 |
| 1 | Règles pures de la provisoire et tests | `src/features/apporteurs-reseau/page-provisoire-regles.ts` (nouveau) : `peutCreerProvisoire(dossier, accord)`, `etatPublic(fiche)`, `gabaritProvisoire(lieu, contexteLocal)`, `PHOTO_OBLIGATOIRE_POUR_PUBLIER` **inchangé** et nouvelle constante `AVATAR_AUTORISE_EN_PROVISOIRE` ; `src/lib/equipe/donnees/categories.ts` (+ `provisoire`) ; `__tests__/page-provisoire-regles.spec.ts` | non | D1 |
| 2 | **Migration unique** | `prisma/schema.prisma`, `prisma/migrations/<date>_page_provisoire_et_affectation/` (§ 2.4) | **oui, seule dans le lot** | — |
| 3 | Case et lieu à la signature | écran de signature `src/app/apporteur/dossier/[id]/[jeton]/…` (étape des déclarations), `regles-dossier.ts` (la case n'entre **pas** dans `ACCEPTATIONS`, qui sont obligatoires), `src/lib/equipe/donnees/consentements.ts` (+ v1), écriture `apporteur_page_provisoire_accords` + `ConsentEvent` ; interrupteur `equipe.accord_provisoire_signature` | non | 0, 2 |
| 4 | Création à la contresignature | `verification.ts` (étape après l. 848, dans son propre `try/catch`) appelle `creerPageProvisoire` (nouveau, `src/features/apporteurs-reseau/page-provisoire.ts`). Crée la fiche `TeamMember` (`status: provisoire`, slug par `racineSlugPage` + `premierSlugLibre`, `photoKind: avatar`, `avatarSeed`, lieu, `showOnMap: true`, `provisoireEnLigneAt`, `contactEmailHash`, `withdrawTokenHash`), puis revalide et écrit un évènement. **Filet quotidien** dans le passage existant pour les créations manquées. `page-equipe-eligibilite.ts` : `provisoire` n'exclut pas de l'invitation. `page-equipe.ts:283-370` : réutiliser la fiche provisoire (même `id`, slug figé, garde `status notIn [publie, en_preparation]` inchangée). Mise à jour de `contresigner-sans-invitation-equipe.spec.ts`. Interrupteur `equipe.page_provisoire` | non | 1, 2, 3 |
| 5 | Rendu public provisoire | `src/lib/equipe/collaborateurs.ts` (branche `provisoire` dans `resoudreFicheEquipe`, lecture par `etatPublic`), `src/app/[locale]/equipe/[slug]/page.tsx` (métadonnées `noindex, follow`, canonique sur soi, JSON-LD réduit : `ProfilePage` + `Person` au prénom + `BreadcrumbList`, **pas** de `FAQPage`), composant `ProfilProvisoire` (avatar, lieu, blocs locaux réels, § 5.3), `/api/og/equipe/<slug>` (vignette avatar), `fichePublique` et `garde-independance` appliqués au gabarit. **Sitemaps et llms** : vérifier par un test que `membresIndexablesEquipe` exclut la provisoire | non | 4 |
| 6 | Carte et pages de département | `src/lib/equipe/carte-source.ts`, `listMapPoints` (`publie` **ou** provisoire visible), `CarteDepartement`, `CollaborateursProches` ; tag `carte-collaborateurs` expiré à la création et au retrait de la provisoire. Interrupteur `equipe.provisoire_sur_carte` | non | 5 |
| 7 | Routage provisoire vers Axion-IA.com | `actions-equipe.ts` (accepte une page provisoire visible), `decision.ts` (nouveau motif `non_envoye_page_provisoire`, testé **juste après l'interrupteur**), `enregistrer.ts` (ce motif mène à `reprendreSansFenetre` ; et si `equipe.fenetre_rappel` est éteint, la copie interne suffit), `FormulaireEcrireA.tsx` + `src/lib/equipe/ecrire-a.ts` (phrase « Votre message est reçu par l'équipe Axion-IA.com, qui vous répond », pas « peut transmettre à Prénom »), libellé du motif dans la console des demandes (`demandes/console.ts`) | non | 5 |
| 8 | Bascule à la validation | `publier.ts` : depuis une fiche à `provisoireEnLigneAt` non nul, garde le slug, remet `provisoireEnLigneAt: null` et pose `publishedAt`. Le **premier** signalement IndexNow part à ce moment (`equipe.signalement_moteurs`) ; `showOnMap` est conservé. E-mail « Votre page est en ligne » inchangé. Test : une demande reçue **avant** la bascule reste `non_envoye_page_provisoire`, une demande reçue **après** suit le circuit normal | non | 7 |
| 9 | Retrait et coupure depuis la console | `page-equipe-retrait.ts` (accepte `provisoire` ; nouveaux motifs `demission` et `blocage`), action console « Retirer la page et couper les demandes » sur le dossier de l'apporteur (`src/server/actions/equipe/…`, composant du dossier) : retrait **et** `TeamMemberReglage = pause` (motif `fin_de_contrat` ou `choix_commercial`) **et** révocation des invitations ouvertes. `resiliation.ts` : à la notification d'une démission, retrait immédiat de la **provisoire** ; la définitive suit la règle actuelle (D9). Action « Bloquer » réversible (D10). Les posts `TeamPagePost` restent manuels, avec un rappel affiché | non | 4 |
| 10 | (B) Affectation automatique avec SIRET | `src/features/apporteurs-reseau/affectation-demande-page.ts` (nouveau, calqué sur `affectation-forcee.ts` : même verrou SIREN, Serializable, `lireAutresOccupants`, art. 3.3 par `entrepriseLibre`), crée `PresentationEntreprise{statut: reservee, origine: demande_page, recueAt: creeAt de la demande}` + `PresentationEtablissement` ; relie `presentationId`, `affectation`, `affectationAt` ; `annoncerAttribution`. Appelé depuis `enregistrer.ts` **après** l'écriture de la demande, jamais bloquant. Éligibilité : avenant v2 accepté (D12). Interrupteur `equipe.affectation_auto_page` | non | 2, D11 à D16 |
| 11 | (B) Demandes sans SIRET | `affectation = a_identifier` ; fiche « SIRET à identifier » dans la console des demandes (suggestions depuis `lireEtablissementParSiret` et l'annuaire public, par nom et ville) ; action `identifierSiretDemande`, qui appelle la PR 10 avec l'horodatage choisi (D13) ; alerte si rien n'est identifié sous 2 jours ouvrés (`ajouterJoursOuvres`) | non | 10 |
| 12 | (B) « Clic sur la fiche » | `/contact?depuis=equipe-<slug>` écrit une `TeamMemberDemande` (aujourd'hui copie interne seulement, `traiter.ts:379-394`) ; `/appel?depuis=equipe-<slug>` : une visio réservée depuis la fiche crée ou rattache une demande ; correction de `sourceContactDepuis`, qui prend `equipe-<slug>-email` pour le slug `<slug>-email` ; **aucun témoin** (D17) | non | 10 |
| 13 | Textes publics de (B) | `src/content/legal.ts` (FR + EN), mention du formulaire, e-mails à l'entreprise et au collaborateur (gabarits : **nouveau nom ⇒ `gabaritRepli`**, règle du lot S3) | non | 10 à 12 |

**Ordre de fusion** :

- PR 2 seule, puis 1 et 3 dans un même lot, puis 4 à 9 ;
- (B) ensuite, et **pas avant l'acceptation de l'avenant v2 par au moins une personne**.

**Interrupteurs à allumer dans l'ordre** : `accord_provisoire_signature`, `page_provisoire`, `provisoire_sur_carte`, puis, plus tard, `affectation_auto_page`.

---

## 5. Risque SEO de pages quasi identiques, et règle d'indexation

### 5.1 Le risque, concrètement

- Google range parmi les pratiques sanctionnées (*spam policies*) les **pages satellites** : plusieurs pages ciblant des villes ou des régions, qui se ressemblent et servent surtout à capter une requête locale pour renvoyer ailleurs.
- Il y range aussi l'**abus de contenu à grande échelle**, en particulier quand le texte est produit en série. Le dépôt documente ce risque : `_AUDIT/CONTENT-GEN-PERFECTION-2026/phase-1/agents/A18-scaled-content-abuse-policy-google.md`, et la garde « anti-doorway HCU 2024 » des pages ville (`/implantations/[region]/[ville]`).
- Une page provisoire réunit **tous** les signaux :
  - gabarit commun ;
  - nom de ville dans l'URL et le titre ;
  - aucun contenu propre à la personne (pas de réponses, pas de photo) ;
  - appel à l'action unique ;
  - pages nombreuses, créées automatiquement à chaque signature.
- Ces pages **disparaissent aussi** à chaque démission ou fin d'essai. Le site déjà indexé en pâtirait : la sanction manuelle « contenu à faible valeur » touche souvent tout le site, pas seulement les pages en cause.

### 5.2 Règle recommandée

| Page | `robots` | Sitemap / llms / IndexNow | Carte, liens internes |
| --- | --- | --- | --- |
| **Provisoire** | `noindex, follow`, canonique sur elle-même | **exclue** (déjà le cas par `membresIndexablesEquipe`) ; **aucun** IndexNow | **oui** : sur la carte, sur la page de son département et dans `CollaborateursProches` |
| Définitive (validée) | `index, follow` (décision de Will du 13/12) | incluse ; IndexNow au **premier** passage à `publie` | oui |
| Retirée | 404, `noindex` (inchangé) | signalée aux moteurs si elle l'avait été (`signalerRetraitAuxMoteurs`) | non |

**Pourquoi** :

- Le gain local ne vient pas de l'indexation de la provisoire. Il vient de ce qu'elle **enrichit des pages déjà indexées et uniques** : la page du département passe de « 0 collaborateur, repli sur les voisins » (le risque de page maigre relevé par l'audit) à « Prénom, à Ville, depuis décembre 2026 ».
- Le jour de la validation, la même URL devient indexable, avec un vrai contenu, et part aussitôt à IndexNow.
- La personne garde **une adresse stable à partager dès le premier jour**.

**Variante possible (D5)** : indexer la provisoire seulement si sa ville a une copie propre (`isVilleIndexable`) **et** qu'aucune autre page de collaborateur indexée n'existe dans cette ville. Déconseillé : la page resterait maigre, et l'effet ne se mesure pas avant des semaines.

### 5.3 « Optimisée local et non générique » sans être indexée

Tout ce qui suit sert l'utilisateur dès maintenant, et la page indexée plus tard.

- **Titre et H1** : « Prénom, à Ville (Département) · Axion-IA.com ». La ville n'apparaît que si `afficher_ville` est vrai, sinon le département.
- **Blocs factuels tirés des données réelles, jamais d'un texte rédigé pour l'occasion** :
  - date d'arrivée (« depuis décembre 2026 », `signeParSocieteAt`, déjà lu par `lireReperesFiche`) ;
  - lien vers la page du département et, si elle est indexée, vers la page Journée IA de la ville ;
  - prochaines dates ou formats proposés dans ce département, s'il en existe ;
  - collaborateurs proches (`zone.ts`).
- **Aucune phrase inventée sur la personne.** `fichePublique` et `garde-independance` s'appliquent. Pas de « Prénom vous aide à… », qui ne serait pas vrai et qui fragiliserait la non-subordination (art. 22 ter : « ne crée aucun lien de subordination »).
- **Contrôle de similarité** (`textes/similarites.ts`) entre provisoires : il sert d'alerte interne, pas de garde.

---

## 6. (B) Affectation automatique : effets

### 6.1 Ce que veut dire « affecté »

**Recommandé (D11)** : une **réservation provisoire** au sens du contrat :

- 60 jours ;
- validée par le premier rendez-vous ou par une commande ;
- puis 6 mois de protection ;
- `PresentationEntreprise.statut = reservee`, `origine = demande_page`, horodatée **à la demande**.

**Pas une attribution confirmée de 6 mois** (comme l'affectation forcée) :

- un formulaire rempli ne vaut pas une relation commerciale ;
- la réservation est le mécanisme que tout le code (file d'attente, rendez-vous, commissions, 30 jours sans déclaration après une fin) sait déjà traiter.

### 6.2 Contrat : véhicule obligatoire

- L'avenant `demandes-page-v1` exclut expressément « réservation, attribution, commission ».
- L'art. 3.2 fait de la déclaration le seul canal.
- Il faut donc un **avenant `demandes-page-v2`**, proposé par l'art. 13.1 et accepté par la case existante (`avenant-page/acceptation.ts`), puis l'article correspondant dans un **contrat 2.12** pour les nouveaux contrats.

**À écrire dans ce texte (PR 0)** :

- une demande écrite depuis la page, ou venue de sa fiche (§ 6.7), **vaut déclaration** à sa date, pour le SIRET indiqué ou identifié ;
- les art. 3.3 (déjà connue) et 3.5 (premier arrivé) s'appliquent ;
- **la visio tenue avec la Société valide la réservation** (D14). Le texte v1 dit l'inverse : « Le rappel de l'entreprise par la Société ne vaut jamais rendez-vous pour vous » ;
- on garde la clause anti-détournement de la v1 : « Une demande que vous avez rédigée vous-même, ou que vous avez demandé à l'entreprise d'envoyer depuis votre page alors que vous l'aviez déjà jointe… ». Elle **compte plus** avec (B), parce que l'horodatage devient un avantage ;
- la fenêtre de 10 jours devient sans objet pour une demande affectée. Elle reste pour les cas non affectés.

**Sans avenant accepté** : le comportement actuel est inchangé (motif `refusee_accord`).

### 6.3 Commissions

- **Aucun changement au calcul** : `etapeCommissions` trouve la présentation et applique la grille, l'art. 4.4 et l'encaissement intégral.
- Une commande signée **avant** la demande n'est pas commissionnée : `recueAt` est postérieur.
- **Coût réel** : Axion-IA.com commissionnera des demandes entrantes qu'elle aurait peut-être reçues sans la page, puisque le trafic vient de **son** site et de **son** référencement. C'est la question d'argent de (B). D15 recommande la même grille pendant un essai mesuré de 3 mois : part des demandes de page devenues commandes, montant versé, comparé au taux des demandes générales.
- **Commande sans SIRET** : l'art. 3.1 joue déjà (rattachement par la Société sous 15 jours). Le cas « à attribuer » (`passage-quotidien.ts:1418-1438`) couvre l'ambiguïté.

### 6.4 Présentations

- Les nouvelles présentations ont `origine = demande_page`, visible en console.
- Pas de réponse « Bien reçu » à donner : l'affectation est automatique.
- La file d'attente (`DeclarationEnAttente`) s'applique quand l'établissement est occupé.
- La personne reçoit l'annonce habituelle (`annoncerAttribution`) **et** l'e-mail n° 7. Pas de second e-mail séparé : les fusionner relève de la PR 13.

### 6.5 Entreprises déjà clientes ou suivies

| Cas | Effet |
| --- | --- |
| Déjà cliente (facture de moins de 24 mois), devis de moins de 6 mois, devis signé non facturé (art. 3.3) | **Pas d'affectation** (`refusee_deja_connue`). Information sans coordonnées, comme aujourd'hui (`sans_coordonnees_deja_suivie`). |
| Prise en charge vivante par Axion-IA.com (`priseEnChargeSocieteOccupe`) | Pas d'affectation. Information sans coordonnées. |
| Réservée ou attribuée à **un autre** collaborateur | L'autre garde l'entreprise (art. 3.5). `refusee_occupee`, ajout en file d'attente (2 au plus), **son prénom n'est jamais révélé**. |
| Déjà suivie par **la même** personne | Rien à créer. La demande est reliée à la présentation existante. |
| Contrôle impossible (`entrepriseLibre` = `null`) | Pas d'affectation ; reprise manuelle en console (même prudence que `decision.ts` : « dans le doute »). |

### 6.6 Doublons entre collaborateurs

- **Même entreprise, deux pages** : la première demande horodatée gagne. La seconde personne est informée sans coordonnées et mise en file.
- **Fiche de A cliquée, formulaire envoyé depuis la page de B** : la page où le formulaire **est envoyé** gagne. Sans témoin, il n'y a pas d'autre fait vérifiable (D16).
- **Une même entreprise sous deux SIRET** (deux établissements) : deux affectations possibles, comme l'art. 3.1 le prévoit (attribution à l'établissement). L'extension au SIREN reste « à la seule discrétion » de l'entreprise.
- **Sans SIRET, puis identifiée** : D13 tranche l'horodatage. Recommandé : **la date d'identification**, pour ne jamais déposséder rétroactivement une personne qui aurait déclaré l'établissement entre-temps, avec un délai d'identification de 2 jours ouvrés tenu par la console (PR 11).

### 6.7 Sans SIRET

Aujourd'hui c'est le motif `sans_coordonnees_sans_siret` : la personne est prévenue, sans coordonnées.

Avec (B) :

- `affectation = a_identifier` ;
- Axion-IA.com, qui répond de toute façon à l'entreprise, trouve le SIRET (nom de l'entreprise, ville, échange) ;
- `identifierSiretDemande` crée la réservation ;
- tant que l'identification n'est pas faite, la personne n'est **pas** affectée, mais une commande signée par cette entreprise passe par le rattachement de l'art. 3.1 ;
- l'entreprise reste **obligatoire** dans le formulaire (déjà le cas : `schema-equipe.ts`), et le SIRET reste facultatif.

### 6.8 Notice légale et formulaire

- **Politique de confidentialité**, paragraphe « Demandes envoyées depuis la page d'un collaborateur » (`src/content/legal.ts` ≈ l. 709, ancre `demandes-depuis-la-page-d-un-collaborateur`, plus le miroir EN) :
  - il conditionne aujourd'hui la transmission au SIRET (« Si votre demande porte le numéro SIRET d'une entreprise qui n'est ni cliente… ») ;
  - à ajouter :
    - (i) pendant une page provisoire, la demande reste chez Axion-IA.com ;
    - (ii) Axion-IA.com peut rechercher le SIRET de l'entreprise dans les registres publics à partir du nom indiqué ;
    - (iii) l'entreprise est rattachée au collaborateur pour le suivi commercial.

    Les deux derniers ne concernent pas des données personnelles nouvelles, mais l'entreprise doit savoir à qui ses coordonnées vont.
- **Formulaire** : phrase `mentionTransmission` (`src/lib/equipe/ecrire-a.ts:26`) en deux variantes, provisoire et définitive. Il n'y a pas de nouveau champ ni de nouvelle case.
- **Mentions légales** : rien à changer.
- **Transparence commerciale** : Will doit décider s'il faut dire à l'entreprise que Prénom est rémunéré (relation B2B, aucune obligation identifiée dans le dépôt). Le mot « apporteur » est interdit sur les pages publiques par `garde-independance`. À trancher avec la PR 13, sans en faire une décision séparée.

---

## 7. Décisions que seul Will peut prendre

| # | Décision | Recommandation |
| --- | --- | --- |
| **D1** | Lever « pas de page avatar » (`PHOTO_OBLIGATOIRE_POUR_PUBLIER`, décision du 02/12/2026) ? | **Oui, pour la provisoire seulement.** La définitive garde la photo réelle validée. Constante séparée `AVATAR_AUTORISE_EN_PROVISOIRE`. |
| **D2** | Base légale de la provisoire | **Consentement distinct et facultatif à la signature** (§ 3.3), politique de confidentialité mise à jour, relecture par la DPO. Pas de clause obligatoire. |
| **D3** | Ville ou département | **Département par défaut, ville seulement si cochée**, « ville où vous travaillez ». Jamais déduite de l'adresse du registre. C'est la règle actuelle (`localisationAffichee`), étendue à la signature. |
| **D4** | Slug figé dès la provisoire ? | **Oui.** L'adresse partagée le premier jour ne change plus, et c'est elle que la vraie page reprend. Si la personne change d'avis sur la ville dans « Ma page », l'ancien slug va dans `previousSlugs` (308). |
| **D5** | Indexation de la provisoire | **`noindex, follow`**, hors sitemap, llms et IndexNow, mais présente sur la carte et sur la page du département. Indexée à la validation. |
| **D6** | Mention publique du caractère provisoire | **Aucun mot « provisoire »** sur le site. Une page simple, avec avatar et « Arrivé(e) en décembre 2026 ». Le seul signal visible est l'absence de texte personnel. |
| **D7** | Libellé du bouton pendant la provisoire | **Garder « Écrire à Prénom »**, avec sous le titre du formulaire : « Votre message est reçu par l'équipe Axion-IA.com, qui vous répond. » C'est loyal envers l'entreprise et conforme à ce que Will demande. |
| **D8** | Durée maximale d'une provisoire sans « Ma page » validée | **90 jours**, puis retrait automatique et e-mail à la personne (la page revient dès que « Ma page » est validée). Évite des pages vides permanentes. |
| **D9** | Démission | **Provisoire : retrait immédiat à la notification**. Définitive : règle actuelle, retrait à la prise d'effet, transmission continuée pendant le préavis (W33). Bouton console pour un retrait immédiat dans les deux cas. |
| **D10** | « Blocage » (n'existe pas aujourd'hui) | **Action réversible « Bloquer »** : retrait de la page, pause de la transmission (`choix_commercial`), invitations révoquées, contrat inchangé. La base contractuelle existe : art. 4 de l'avenant (« La Société peut, à tout moment, cesser de vous transmettre … ou retirer la page ; ce n'est ni un avertissement ni une mesure disciplinaire ») et art. 22 ter. |
| **D11** | (B) Nature de l'affectation | **Réservation provisoire de 60 jours**, pas une attribution confirmée de 6 mois. |
| **D12** | (B) Véhicule contractuel | **Avenant `demandes-page-v2` accepté par la personne**, et article dans le contrat 2.12 pour les nouveaux. Jamais d'application unilatérale aux contrats signés. |
| **D13** | (B) Horodatage d'une demande sans SIRET | **Date d'identification du SIRET**, avec un délai interne de 2 jours ouvrés. Jamais la date de la demande, qui pourrait déposséder rétroactivement un autre collaborateur. |
| **D14** | (B) La visio tenue avec Axion-IA.com valide-t-elle la réservation ? | **Oui pour une réservation d'origine `demande_page`.** C'est la seule visio possible quand l'entreprise est venue par la page. |
| **D15** | (B) Taux de commission | **Même grille**, essai mesuré de 3 mois, puis révision si les demandes de page convertissent au même taux que les demandes générales (signe d'un effet d'aubaine). |
| **D16** | (B) Deux collaborateurs touchés par la même entreprise | **La page où le formulaire est envoyé gagne**, puis le premier horodatage entre pages. Le nom de l'autre n'est jamais révélé. |
| **D17** | (B) « Clic sur sa fiche » | **Paramètre `?depuis=` seulement, aucun témoin.** Pas de consentement à ajouter au bandeau, et un fait vérifiable : le lien cliqué menait au formulaire ou à `/appel`. Une simple consultation de la fiche **sans** formulaire ni rendez-vous n'affecte rien. |
| **D18** | (B) Demandes reçues **pendant** la provisoire | **Affectées à la personne une fois (B) allumé et l'avenant v2 accepté**, mais **aucune coordonnée transmise** pendant la provisoire. La personne apprend la réservation sans coordonnées ; Axion-IA.com traite l'entreprise. |
| **D19** | Collaborateurs déjà signés (sans la case) | **Pas de page provisoire automatique.** Accord proposé dans leur espace, ou par l'invitation « Ma page » existante. |

---

## 8. Constats faits en route (hors périmètre, à ranger)

- `docs/adr/0080-…` dit « pas d'`areaServed` », mais `collaborateur-jsonld.ts` émet `areaServed: areaServedV2(fiche)` : l'un des deux est périmé.
- `sourceContactDepuis` accepte toute valeur `equipe-<slug>`, donc `equipe-<slug>-email` donnerait le slug `<slug>-email`. Aujourd'hui sans effet : ces valeurs ne vont qu'à `/appel`. Corrigé en PR 12.
- L'en-tête de `src/server/equipe/questionnaire/inviter.ts` mentionne encore une source `contrat_apporteur` à la contresignature, supprimée depuis.
- Le commentaire de `TeamMember.status` dans `schema.prisma` liste 4 statuts ; le code en a 6 (`en_apercu`, `en_preparation`).
- `CLAUSE_PAGE_EQUIPE`, l'art. 22 ter du contrat 2.9 **en service**, porte toujours « Texte de travail, À VALIDER par Will ».
- `docs/fonctionnement-reseau-apporteurs.md:252` défend une attribution au SIREN ; le contrat 2.6+ (art. 3.1) attribue au SIRET.
- Les posts de réseaux sociaux (`TeamPagePost`) ne sont pas retirés automatiquement au retrait de la page. L'art. 22 ter v2 promet pourtant « ses présentations sont retirées des réseaux sociaux ».

---

VERDICT : conception rendue. (A) est réalisable avec une migration additive et 9 PR, sous réserve de D1 et D2 (avatar, base légale). (B) exige un avenant accepté (D12) avant toute ligne de code.
