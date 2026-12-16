# Audit final : pages collaborateurs et images (16/12/2026)

Routine AX-AUDIT-FINAL. Code audité : `origin/main` au commit `e8b3d107` (#3776). Chaque affirmation porte sa preuve (fichier:ligne).

## Verdict en bref

| Point                                 | Verdict                                           | Action                                                                   |
| ------------------------------------- | ------------------------------------------------- | ------------------------------------------------------------------------ |
| 1. Notice « demandes depuis la page » | **2 écarts de fait**                              | Corrigés, PR #3788                                                       |
| 2. Affiche S03 Journée IA             | **NO-GO**                                         | Rien d'allumé ; 4 arbitrages pour Williams                               |
| 3. Recette du chantier                | Conforme sur la plupart des points ; **4 écarts** | 1 corrigé (PR #3797), 3 laissés à une décision |
| 4. Budgets TBT et CLS                 | **Aucune cause dans nos changements récents**     | Aucun correctif (rien de prouvé)                                         |

---

## 1. Notice de confidentialité : rubrique `demandes-depuis-la-page-d-un-collaborateur`

Textes audités : `src/content/legal.ts:711-714` (FR) et `src/content/legal.ts:863-866` (EN).

### Ce qui est vrai

- **La demande est enregistrée.** L'action serveur `src/features/unified-contact/actions-equipe.ts:20-75` décide du rattachement à partir du slug et écrase la `source` envoyée par le navigateur. Ensuite :
  - `traiterContactUnifie` crée la `Submission` ;
  - `enregistrerDemandePage` (`src/server/equipe/demandes/enregistrer.ts:131-191`) écrit une ligne `team_member_demandes`.
- **« arrive chez Axion-IA.com »** : c'est vrai. La copie interne (#3707) part **toujours** vers `destinataireAlertesClients()`, qui vaut `contact@axion-ia.com` par défaut (`src/features/unified-contact/traiter.ts:430-441`, `src/lib/destinataires-internes.ts:47,100`).
- **« peut être informé »** : c'est vrai. La décision tient compte de l'interrupteur, du réglage pause, de l'accord v2, de l'opposition, du SIRET et de l'entreprise libre (`src/server/equipe/demandes/decision.ts:27-42`). Dans le doute, aucune coordonnée n'est transmise.
- **Message et coordonnées transmis seulement avec un SIRET d'entreprise libre** : c'est vrai.
  - `avec_coordonnees` n'est posé que si `entrepriseLibre === true` (`decision.ts:37-41`).
  - L'entreprise libre exclut toute facture, tout devis, toute présentation et toute prise en charge (`entreprise-libre.ts:15-31`).
  - Le contenu transmis correspond à la liste : nom, e-mail, téléphone, ville, entreprise, SIRET et message, tronqué à 1 000 caractères (`informer.ts:120-130`).
- **Sans SIRET, ou entreprise déjà suivie : sans coordonnées.** C'est vrai : seuls `prenom`, la date et l'identifiant partent (`informer.ts:110-119`).
- **« au plus deux fois », avec opposition possible** : c'est vrai.
  - Il y a deux étapes, j2 et j7 (`relances.ts:16-19`).
  - Le gabarit est soumis à l'opposition et porte le lien (`src/lib/email/templates/__tests__/entreprise-demande-page-relance.spec.tsx:81-90`).
- **Page « Écrire à » (#3760)** : même action serveur, même chemin de données (`src/app/[locale]/equipe/[slug]/contact/page.tsx:29`, `src/components/forms/FormulaireEcrireA.tsx:6`).
  - La ville n'est pas demandée et le téléphone est facultatif (`src/features/unified-contact/schema-equipe.ts:6-31`).
  - La liste « (nom, téléphone, …, ville, …) » reste donc un maximum : elle n'affirme rien de faux.
- **Conservation « comme les autres demandes »** : c'est vrai.
  - `team_member_demandes` ne garde ni nom, ni e-mail, ni téléphone, ni message (`prisma/schema.prisma:20479`).
  - La personne est dans `submissions`, que traite `eraseSubmissionsForEmail` (`src/lib/rgpd-erase.ts:96-123`).

### Écarts de fait (corrigés par la PR #3788)

1. **« qui vous répond et vous rappelle »** est écrit sans condition (FR :714, EN :866). Or le rappel n'existe que si la personne le demande :
   - case « Je souhaite, si possible, être rappelé(e) » (`FormulaireEcrireA.tsx:232-241`) ;
   - étape « Si vous avez demandé un rappel, Axion-IA.com vous appelle. » (`src/lib/equipe/ecrire-a.ts:44`) ;
   - téléphone facultatif (`schema-equipe.ts:17-26`).

   Correction : « qui vous répond et, si vous demandez à être rappelé, vous rappelle » (EN : « if you ask to be called back, calls you back »).

2. **« Sans réponse de votre part, nous vous écrivons au plus deux fois »** (EN : « If we do not hear back from you »). Les relances ne s'arrêtent **pas** sur une réponse de la personne. Elles s'arrêtent sur :
   - un rendez-vous ;
   - « joint » ;
   - « répondu ailleurs » (`details.reponduHorsCircuitAt`, posé par l'équipe dans `src/features/admin-submissions/transitions.ts:154`) ;
   - une demande classée ;
   - une opposition (`src/server/equipe/demandes/relances.ts:105-110`).

   Une réponse par e-mail de la personne n'arrête rien tant que l'équipe ne l'a pas notée. Correction : « Tant que l'équipe n'a pas noté de suite à votre demande (rendez-vous pris, échange au téléphone, réponse notée, demande classée), nous vous écrivons au plus deux fois à son sujet ».

La base légale, les durées, les destinataires et les données transmises ne changent pas. Deux tests ajoutés à `la-notice-dit-vrai-sur-les-demandes-des-pages.spec.ts` lient le texte au code.

### Remarques, sans correction (ce ne sont pas des faits)

- Le texte dit encore « collaborateur indépendant **du réseau** Axion-IA.com » (EN « network member »), alors que le public dit « équipe » depuis #3715. C'est une question de vocabulaire : le titre EN est figé par le test.
- Le lien « politique de confidentialité » de la page « Écrire à » mène en haut de la notice, sans l'ancre `#demandes-depuis-la-page-d-un-collaborateur` (`FormulaireEcrireA.tsx:270`).

---

## 2. Affiche S03 Journée IA : **NO-GO**

- Rendu fait avec `rendreAfficheJourneeIaPdf` (`src/features/apporteurs-reseau/supports/affiche-journee-ia-pdf.tsx:1420`), sur des données de test.
- Le PDF fait 2 pages A4 ; la sortie imprimeur ajoute 3 mm de fond perdu.
- La mise en page est propre.
- Interrupteur `equipe.apporteur_affiche_journee_ia` : éteint par défaut (`src/server/equipe/interrupteurs.ts:63,379-383`). Éteint, la route répond 404.

### Concorde

- **Prix** : « 1 490 € HT (1 788 € TTC) ». Il vient de `src/content/pricing.ts:474` (CGV 47.5, France métropolitaine).
- **Remboursement** (`affiche-journee-ia.ts:160`) : il reprend la règle commune `journee-ia-commun.ts:57-69` et la CGV 47.10, versions du 15/12/2026 (`cgv-version.ts`).
- **Autres chiffres** : 15 personnes au plus, rapport sous 10 jours ouvrés.
- **QR** : lisible. Décodé à 600, 150, 110 et 72 ppp : `https://axion-ia.com/fr/equipe/<slug>` (version 4) ou `/c/<code>` (version 3). Taille 27 mm, correction de niveau M.

### Écarts bloquants (à arbitrer par Williams avant tout allumage)

1. **Outre-mer et étranger annoncés à 1 490 € HT.**
   - L'affiche dit « partout en France, outre-mer compris, et pour les entreprises françaises à l'étranger » (`affiche-journee-ia.ts:68-69`), puis « pour 1 490 € HT ».
   - Or la CGV 47.5 (`src/content/legal.ts:476`) fixe **1 690 € HT** outre-mer et hors de France (`src/content/pricing.ts:487`, `PRIX_JOURNEE_IA_OUTRE_MER_ETRANGER_HT`).
2. **« GRATUIT 1 AN » et « 12 mois inclus » pour le Bras droit IA** (`affiche-journee-ia.ts:92,159,224`).
   - Cela contredit la décision du 13/12/2026 (`src/content/bras-droit-ia.ts:1-3` : aucune date ni mot d'ouverture, jamais « gratuit » ni « offert »).
   - Cela contredit aussi la page publique (« mis à votre disposition dès que vous êtes client »).
3. **Déduction de 1 490 € présentée sans ses conditions de la CGV 47.7** (`affiche-journee-ia.ts:136,161`). Il manque notamment :
   - « recommandée dans le rapport » ;
   - « hors abonnements » ;
   - « une seule fois » ;
   - surtout le **non-cumul avec le remboursement** (`journee-ia-commun.ts:157`).
4. **« Votre kit conformité IA, offert »** (`affiche-journee-ia.ts:141-143,306`). Ni les CGV ni l'offre publique ne portent cet engagement (charte § 2 : « Toute promesse chiffrée est celle du catalogue, jamais plus »).

### Secondaires

- **QR direct vers `/fr/equipe/<slug>`** (`affiche-journee-ia-donnees.ts:58-68`) : une affiche collée mène à une 404 après un retrait d'accord. Le lien `/c/<code>` retomberait sur l'accueil.
- **Marge blanche du QR** : 2,4 mm, soit environ 3,5 modules au lieu de 4 (norme ISO).
- **« Plus de 6 fois le prix »** (`affiche-journee-ia.ts:82`) : la doctrine du pack (`pack-journee-ia.ts:118-120`) écarte tout « N fois » dans une phrase de prix.
- **« Rien qu'en prenant la journée, vous gagnez : »** est écrit en dur (`affiche-journee-ia-pdf.tsx:716-720`) : les tests de texte ne le voient pas.
- **Mentions** : le SIREN est écrit à la main au lieu d'être lu dans `IDENTITE_LEGALE`, et la ville du greffe manque.

### Mots interdits et tests

- **Mots interdits** : sur le texte extrait du PDF, il n'y a ni « collaborateur », ni « indépendant », ni « apporteur », ni « réseau », ni « freelance », ni « ! ». Il y a seulement « non garanti », admis par le test. Les termes du Bras droit IA sont hors règle (écart 2).
- **Tests** : 6 fichiers, 122 tests verts. Mais `affiche-journee-ia.spec.tsx:141-147,165-169` **exigent** « outre-mer compris » et « GRATUIT 1 AN » : ils figent les écarts 1 et 2 au lieu de les attraper.

**Conclusion : NO-GO.** Il faut laisser l'interrupteur éteint. L'affiche est imprimée et diffusée par des tiers : un prix contraire aux CGV y est durable.

---

## 3. Recette du chantier

23 fichiers vitest, 235 tests verts (gardes de vocabulaire, section Williams, carte de l'accueil, retrait, plans, llms, revalidation).

### Conforme

- **Vocabulaire public.** Aucun « apporteur/apporteuse », « réseau » ou « freelance » dans les textes exportés du hub, des types, de Williams et des catégories, ni dans `src/messages/*.json`. Les occurrences restantes sont des identifiants de code.
- **Aucun nom de famille public.**
  - La requête publique ne lit pas le nom (`src/lib/equipe/collaborateurs.ts:22-58`).
  - Le JSON-LD Person n'a que le prénom, sans `familyName` (`collaborateur-jsonld.ts:252-256`).
  - Même chose pour l'image de partage (`og/equipe/[slug]/route.tsx:85-114`), le plan des images (`images-equipe.xml/route.ts:45`) et les llms (`_llms/collaborateurs.ts:107,227`).
- **Page de Williams sans photo de collaborateur.** Sa section donne le prénom, la ville et le lien (`SectionEquipeWilliams.tsx:22-63`), sans `carteFrance` (`[slug]/page.tsx:302`).
- **Retrait d'accord.**
  - Les quatre chemins (lien personnel, console, effacement, dépublication : `src/server/equipe/retrait/retrait.ts:225-541`, `collaborateurs.ts:788-831`) appellent `revaliderFicheEquipe`.
  - La liste revalidée est complète : fiche, hub, accueil, image de partage, page Williams, hub du type, zones, photos, `pages.xml`, `equipe.xml`, `images-equipe.xml`, `sitemap-index`, llms (`src/lib/equipe/chemins-publics.ts:31-53`).
  - Elle s'accompagne de l'expiration de l'étiquette `carte-collaborateurs` (`revalider.ts:72-78`).
  - La fiche retirée répond 404 et `noindex`. Un échec de revalidation est rejoué (`retrait.ts:567-592`).
- **Publication.**
  - La même liste couvre `pages.xml`, `images-equipe.xml` et `sitemap-index` (`publier.ts:254`).
  - Le lastmod de l'index suit la fiche la plus récente (`sitemap-index.xml/route.ts:367-389`).
- **sameAs.** L'Organization n'a aucun compte personnel (`src/lib/seo.ts:1241-1254`, #3723). Les collaborateurs ne peuvent avoir que LinkedIn, avec un accord daté, et jamais pour un apporteur (`depuis-membre.ts:413-414`).
- **1 ou 200 personnes.**
  - Pas de `generateStaticParams` : fiches en ISR de 24 h (`[slug]/page.tsx:131-132`).
  - llms bornés à 30 et 300.
  - Points de l'accueil regroupés en « +N » au-delà de 6 (`PointsAccueil.tsx:13-17`).
  - Aucun JavaScript client ajouté.

### Écarts

- **E1 (corrigé, PR #3797).** `/fr/devenir-commercial-ia` affiche le prénom, la ville et le lien de chaque personne publiée (`CarteRegions.tsx:79-87` via `chargerPresenceRegions`), en ISR de 1 h (`devenir-commercial-ia/page.tsx:48`). Elle n'était ni dans `cheminsPublicsFiche` ni dans `revaliderPagesEquipeApresMiseEnLigne`. Après un retrait d'accord, le prénom et un lien mort restaient jusqu'à 1 h, plus le cache de l'edge. Correctif :
  - le chemin est ajouté en fin de liste au retrait : toujours revalidé à l'origine, et la liste reste sous le plafond de 30 purges ;
  - il est ajouté juste après Williams à la mise en ligne.
- **E2 (laissé, à décider).** Une page de département avec moins de 3 personnes montre jusqu'à 3 « plus proches » des départements voisins (`zone-departement.ts:43-75`). Le retrait ne purge que la région, le département, la ville et les grandes villes de la personne (`zone.ts:139-157`). Sur la page d'un département voisin, le prénom et le lien restent jusqu'à 1 h (ISR 3600) ; la photo, elle, tombe en 404 sous 5 min.
  - Corriger exige d'ajouter les départements limitrophes à la liste du retrait, en fin de liste, ou de passer ces pages sur l'étiquette `carte-collaborateurs`.
  - C'est plus large que « petit correctif ».
- **E3 (laissé, à décider).** `contientFamille` ne filtre rien pour les fiches en base. Les fragments viennent de `nomComplet` (`regles.ts:59-61,105`), que l'adaptateur ne remplit jamais (`depuis-membre.ts:6`).
  - Le prénom est protégé (`page-equipe.ts:216`).
  - Mais aucun contrôle codé ne compare les **textes libres** (présentation, citations, `photoAlt`) au nom du dossier apporteur. Seuls restent l'examen IA et la relecture humaine.
  - Scénario : « Je suis Camille Martin… » passe les filtres codés.
- **E4 (laissé, mineur).** Accord du compteur du hub : « 1 collaborateur » toujours au masculin (`SectionsHub.tsx:233`). Pour comparaison, l'accueil dit « collaboratrice ou collaborateur » (`EquipePartoutEnFrance.tsx:55`). L'intertitre de catégorie est toujours au pluriel (`SectionsHub.tsx:385`), et « Développeur » est fixe (`libelle-role.ts:16`).

### Remarques

- `composerPresenceRegions` lit `showOnMap` et non `membresIndexablesEquipe` (`presence-par-region.ts:50`).
- Au retrait, le lastmod des plans recule (`sitemap-index.xml/route.ts:335-343`).
- La date de mise à jour du hub est figée au 2026-12-05.
- `hub-vocabulaire.spec.ts:17` ne cherche pas « réseau ».

---

## 4. Budgets : TBT mobile et CLS de production

Données lues : 23 jobs « Lighthouse CI post-deploy gate » (passe mobile, 3 passes, médiane), du 14/12 17:49 au 16/12 08:26 (dernier : run 49750998666).

- **Le CLS n'a pas bougé avant ou après nos changements :**
  - `/fr` 0,007 ;
  - `/fr/formations` 0,033 ;
  - `/fr/audit` 0,029 ;
  - `/fr/appel` 0,009 ;
  - contact, Paris et BTP à 0.
  - Seul `/fr/equipe` passe de 0 à 0,001, dès le lot #3755/#3756/#3757, **avant** les suspects.
- **Le TBT bouge sur les 8 URL ensemble**, selon la charge du runner (`/fr` de 195 à 476 ms). Le rapport du TBT de `/fr` à la moyenne de pages non touchées est de **0,964 avant #3758 et 0,971 après** : aucun alourdissement propre à l'accueil.
- **Par suspect :**
  - **Section équipe de l'accueil (#3758, #3762) : écartée.** Composants serveur, sans `"use client"` ni hook. Hauteur réservée par `aspectRatio` (`CarteFrance.tsx:259-260`). Section placée bas dans la page (`src/app/[locale]/page.tsx:641`), hors de la fenêtre mesurée.
  - **Anti-chevauchement des étiquettes (#3761) : écarté.** Calcul fait côté serveur, sur des pages de département non mesurées.
  - **Span insécable de la marque (#3764, #3775) : écarté.** Fonction pure, même rendu côté serveur et côté client (`src/components/ui/marque-insecable.tsx:10-22`). CLS identique sur les 8 URL avant et après.
  - **Page « Écrire à » (#3760) : écartée.** Le composant client n'est importé que par une route non mesurée (`equipe/[slug]/contact/page.tsx:16`), et son écran final est chargé à part.
- **Dette ancienne, sans lien avec le chantier :**
  - CLS de `/fr/formations` et `/fr/audit` ;
  - TBT mobile de 200 à 700 ms contre 150 au contrat.
  - Pour trouver les éléments en cause : `layout-shift-elements` de l'artefact `lighthouse-rapports-d1f6a9a7…` du run 49750998666. Cet artefact n'est pas accessible depuis cette session (proxy).

**Aucun correctif** : aucune cause n'est prouvée dans nos changements.

---

## Liste finale

**Fait**

- Audit des 4 points, preuves ci-dessus.
- Affiche S03 rendue en PDF et PNG, QR décodé.
- Données lhci de 23 jobs relues.

**Écarts**

- Notice : 2 écarts.
- S03 : 4 bloquants et 5 secondaires.
- Recette : E1 à E4.
- Budgets : aucun dans le chantier.

**Corrigé**

- PR #3788 : la notice dit vrai sur le rappel et l'arrêt des relances, FR et EN, avec tests.
- PR #3797 : `/fr/devenir-commercial-ia` revalidée au retrait et à la publication (E1).

**Reste (décision de Williams)**

- S03 : prix outre-mer et étranger, « GRATUIT 1 AN », conditions de déduction et non-cumul, « kit conformité offert ». Ensuite, réaligner l'affiche et ses tests. **Interrupteur à laisser éteint.**
- E2 : départements voisins au retrait.
- E3 : contrôle du nom de famille dans les textes libres.
- E4 : accords du hub.
- Dette TBT et CLS ancienne (`/fr/formations`, `/fr/audit`).

---

## Suite (16/12/2026, 13 h 45 UTC)

- **PR #3788** (notice) : fusionnée.
- **PR #3797** : fermée par Williams, en doublon de **#3804**, qui est fusionnée. #3804 corrige E1 à E4 de la recette :
  - E1 : page Rejoindre revalidée ;
  - E2 : départements limitrophes ajoutés au retrait ;
  - E3 : nom de famille refusé dans les textes libres au dépôt (reste non couvert : une modification faite par un administrateur dans la console) ;
  - E4 : accords du compteur et des intertitres du hub.
- **Reste ouvert** :
  - affiche S03 (NO-GO, 4 arbitrages) ;
  - dette TBT et CLS ancienne (`/fr/formations`, `/fr/audit`).
