# Refonte de la console des apporteurs : cartographie et plan par lots

> **Écrit le** 2026-12-04 sur `origin/main` à `353e55b7`. Il tient compte des PR ouvertes
> **#2867** (`fix/pieces-traces-suivi-39`, traces des pièces) et **#2869**
> (`fix/ecran-pieces-ui-39`, écran des pièces), dont les diffs ont été lus.
> **Aucun code n'est produit** : ce document est un plan.
> **Demande de Will** : la console des apporteurs est une « usine à gaz ». On ne comprend rien, on
> ne trouve pas les boutons et c'est mal rangé. Il veut une interface lisible, contrastée, avec des
> boutons toujours au même endroit. Rien ne doit casser, et l'interface et le serveur doivent être
> bien reliés.
> **Modèle** : la console `qualiopi/clients` (liste, fiche, onglets, couleurs).
> **Couleur Axion** : terracotta, **jamais de bleu**.

## Ce que la refonte ne change pas (contraintes)

- **Aucune migration Prisma.**
- **Aucune règle métier modifiée** : montants, commissions, contrats, pièces, relevés, avenant,
  résiliation, retrait. Les actions serveur (`src/features/apporteurs-reseau/**`) gardent leur
  signature et leur comportement. On ne touche que la façon dont l'interface les présente et les
  appelle.
- Une exception, le **câblage** : un chemin `revalidatePath` faux peut être corrigé (lot 9), parce
  que c'est un fil mal branché et non une règle.
- Tout défaut qui demande de changer une règle serveur est **signalé à Will** (§ 4). Il n'est
  corrigé dans aucun lot.
- **Point de départ** :
  - #2867 et #2869 doivent être fusionnées **avant** les lots 1 et 3 ;
  - si elles ne le sont pas, ces deux lots partent de leurs branches (fusion sans conflit,
    vérifiée par `git merge-tree`).

---

## 1. Cartographie de l'existant

Abréviations utilisées :

- `P` = `src/app/[locale]/(admin)/[adminPrefix]/apporteurs` ;
- `C` = `src/components/admin/apporteurs` ;
- `F` = `src/features/apporteurs-reseau` ;
- `AA` = `F/actions-apporteurs.ts`.

Vérifications faites sur l'ensemble :

- les **25 actions serveur** appelées par les sous-pages et toutes celles de la fiche existent,
  sont exportées et sont placées dans des fichiers `"use server"` ;
- **toutes les cibles `href` existent** ;
- **aucun bouton n'est relié à une action qui n'existe pas.**

Les défauts sont ailleurs : pages qu'aucun lien n'atteint, liens qui aboutissent à un refus 403,
messages qui se perdent, doublons, et rangement incohérent.

### 1.1 Navigation

- **Menu latéral** (`src/lib/admin-nav.ts:788-823`, groupe « Apporteurs d'affaires ») : Apporteurs,
  Entreprises présentées, Commissions apporteurs, Relevés mensuels, Challenges apporteurs.
  « Candidats apporteurs » (`/contacts/commercial`) se trouve dans le même groupe.
- **Aucune sous-navigation commune** : il n'y a pas de `layout.tsx` sous `P`, et chaque page
  fabrique ses propres liens.
- **Pages qu'aucun lien n'atteint** (vérifié par `grep` : seuls des `revalidatePath` ou des
  redirections internes y mènent) :

| Route                                        | Conséquence                                                                                                               |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `/apporteurs/entreprises/file-attente`       | prise en charge par la Société invisible                                                                                  |
| `/apporteurs/entreprises/annulations`        | qualifier une annulation : invisible                                                                                      |
| `/apporteurs/commissions/journal`            | journal des autofactures, exports CSV et FEC introuvables                                                                 |
| `/apporteurs/registre`                       | contrôle du registre introuvable, alors qu'un message Telegram en parle (`F/controle-registre.ts:62`)                     |
| `/apporteurs/modeles-emails`                 | modèles d'e-mails introuvables                                                                                            |
| `/apporteurs/challenges/[id]/primes`         | la fiche d'un challenge n'a aucun lien vers ses primes                                                                    |
| `/apporteurs/changements-de-compte/nouvelle` | la page dit « ouvrez-la depuis la fiche de l'apporteur », mais la fiche n'a **aucun** lien vers elle : **parcours cassé** |

- `changements-de-compte` n'est atteint que par un lien souligné isolé (`P/page.tsx:88`), et
  `reprise-empreintes-iban` seulement depuis cette page.

### 1.2 Liste `/apporteurs` (`P/page.tsx`, 222 lignes)

Ordre d'affichage :

1. en-tête, avec « Nouvel apporteur » (formulaire en ligne `NouvelApporteurForm`, dans
   `C/fiche/BlocsFiche.tsx:441`) ;
2. lien isolé « Changements de compte bancaire » ;
3. bandeau de retour ;
4. 4 cartes de chiffres ;
5. onglets faits à la main avec `Link`, suivis du lien « Entreprises présentées » mélangé aux
   filtres ;
6. encart « Avenant 2.8 » (`ProposerAvenantATous`) ;
7. tableau ;
8. pagination.

| Bouton ou lien                                                                         | Appelle                                                                                    |
| -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Nouvel apporteur → recherche de candidat → Envoyer ou « Ouvrir sa fiche sans envoyer » | `rechercherCandidatsApporteursAction`, `ouvrirDossierManuelAction` (AA)                    |
| Aperçu des éligibles / Proposer l'avenant à tous                                       | `apercuTousEligiblesAction`, `proposerAvenantATousAction` (`F/avenant/console-actions.ts`) |
| Cartes, onglets, nom, Précédent / Suivant                                              | `?onglet=`, `/apporteurs/{id}`, `/commissions`                                             |

Défauts :

- la carte « À vérifier » mène au même filtre que « Dossier en cours » (#2867 corrige ce point en
  ajoutant l'onglet `a_verifier`) ;
- les onglets ne sont pas `AdminFilterTabs`, alors que les autres pages l'utilisent ;
- un lien de navigation est mélangé aux filtres ;
- il n'y a pas de recherche.

**Ce que #2867 change déjà** : l'onglet « À vérifier », la carte qui y pointe, et une colonne
« Pièces à juger ».

### 1.3 Fiche `/apporteurs/[id]` (`P/[id]/page.tsx`, 714 lignes, 15 blocs empilés)

Les blocs s'empilent dans cet ordre :

1. photo ;
2. en-tête avec un seul bouton, « Tous les apporteurs » ;
3. décision « Dossier signé : à vérifier » ;
4. « Le nom correspond-il à l'entreprise ? » ;
5. complément demandé ;
6. une grille de 4 cartes :
   - **Identité et activité** : 15 lignes, plus deux volets `<details>` (« Corriger le nom »,
     « Changer le régime de TVA ») ;
   - **Pièces** ;
   - **Contrat** : PDF, envoi du lien, archive, avenant ;
   - **Parrainage et note** ;
7. Rendez-vous Calendly ;
8. Messages reçus ;
9. Entreprises présentées ;
10. Relevés mensuels ;
11. Page équipe ;
12. Historique des e-mails ;
13. Cumul, solde négatif, fin de contrat ;
14. Place dans le réseau (classer, effacer, remettre) ;
15. **Commissions, tout en bas**.

**Tous les boutons de la fiche, et ce qu'ils appellent :**

| Bouton                                                                                                                          | Composant                                                    | Action ou route                                                                                                           |
| ------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| Ajouter / Remplacer la photo                                                                                                    | `PhotoApporteur` → `DeposerPieceAdmin`                       | `deposerPieceAdminAction` (AA:104)                                                                                        |
| Oui, contresigner / À compléter / Non, définitif → aperçu → Envoyer                                                             | `DecisionDossier` → `ApercuEmail`                            | `apercuDecisionAction` (AA:307), `appliquerDecisionAction` (AA:335)                                                       |
| Corriger le nom → Enregistrer                                                                                                   | `CorrigerNom`                                                | `corrigerNomAction` (`actions-identite.ts:20`)                                                                            |
| Changer le régime de TVA → Enregistrer / Annuler ce changement                                                                  | `ChangerRegimeTva`                                           | `changerRegimeTvaAction`, `piecesEmisesDepuisAction`, `annulerChangementRegimeTvaAction`                                  |
| Ouvrir / Agrandir / Nouvel onglet (pièce)                                                                                       | `PiecesVerification`, `VisionneusePiece`, `HistoriquePieces` | route `[id]/pieces/[pieceId]`                                                                                             |
| Conforme / Motif / À retransmettre                                                                                              | `PiecesVerification`                                         | `jugerPieceAction` (AA:207)                                                                                               |
| Remplacer, déposer une pièce                                                                                                    | `DeposerPieceAdmin`                                          | `deposerPieceAdminAction`                                                                                                 |
| Demander les pièces → aperçu → Envoyer                                                                                          | `PiecesVerification` (`DemandePieces`)                       | `apercuDemandePiecesAction`, `envoyerDemandePiecesAction`                                                                 |
| Contrat signé par l'apporteur / par les deux parties                                                                            | page:455,465                                                 | route `[id]/contrat?quel=…`                                                                                               |
| Envoyer le contrat et les documents / le lien de l'espace → aperçu → Envoyer ; Renvoyer le contrat signé ; Révoquer et renvoyer | `BlocsFiche` (`EnvoiLienDossier`)                            | `apercuLienAction`, `envoyerLienAction`, `renvoyerContratSigneAction`, `revoquerEtRenvoyerLienAction`                     |
| Copier le lien d'accès aux pièces                                                                                               | `LienArchive`                                                | `lienArchiveAction`                                                                                                       |
| Proposer / Relancer / Retirer / Enregistrer l'acceptation de l'avenant ; PDF                                                    | `BlocAvenant`                                                | `avenant/console-actions.ts`, route `[id]/avenant/pdf`                                                                    |
| Parrain → Enregistrer ; Note → Enregistrer                                                                                      | `BlocsFiche` (`ParrainEtNote`)                               | `rattacherParrainAction`, `enregistrerNoteAction`                                                                         |
| Voir le rendez-vous                                                                                                             | `BlocRendezVousCalendly`                                     | `/contacts/appels/[id]`                                                                                                   |
| Ajouter une entreprise présentée                                                                                                | page:566                                                     | `/apporteurs/entreprises` (l'apporteur n'est **pas** pré-rempli)                                                          |
| Mois / PDF ; Établir un relevé rectificatif                                                                                     | `RelevesMensuels`, `BoutonRectificatif`                      | `/releves/[periode]`, `etablirRectificatifAction`                                                                         |
| Fiche collaborateur / « À valider »                                                                                             | `BlocPageEquipe`                                             | `/collaborateurs/…`                                                                                                       |
| Enregistrer une reprise ; Résilier le contrat → Notifier                                                                        | `FinDeVieEtVigilance`                                        | `enregistrerRepriseAction`, `resilierApporteurAction` (`actions-commissions.ts`)                                          |
| Classer / Effacer / Remettre dans le réseau                                                                                     | `RetraitDuReseau`                                            | `retirerDuReseauFormAction`, `supprimerDefinitivementFormAction`, `remettreDansLeReseauFormAction` (`actions-retrait.ts`) |
| Toutes les commissions                                                                                                          | page:681                                                     | `/apporteurs/commissions`                                                                                                 |

**Défauts relevés sur la fiche.** Les numéros D1 à D6 sont repris dans les lots.

- **D1 — Le message de réussite de « Demander les pièces » est perdu.**
  - `DemandePieces` appelle `useSignalerReussite()` (`C/fiche/PiecesVerification.tsx:213`).
  - Or `PiecesVerification` est rendu **hors** du fournisseur `<BlocDecision>` (page:314-326).
  - Le contexte retombe donc sur sa valeur par défaut, `() => {}`. L'aperçu se ferme et aucun
    message ne s'affiche. Vérifié dans le code.
- **D2 — Ancre cassée.**
  - `RetraitDuReseau` affiche « utilisez « Résilier le contrat » » (lien `#resiliation`) dès que
    `sousContrat` est vrai, c'est-à-dire pour `signe` **ou** `a_verifier` (page:663).
  - Mais `id="resiliation"` n'est posé que si le dossier est `signe` (`FinDeVieEtVigilance.tsx:146-152`).
  - Sur un dossier à vérifier, le lien ne mène nulle part. Vérifié dans le code.
- **D3 — Mauvais libellé.** `BlocsFiche.tsx:240` écrit « Contrat et documents déjà envoyés le … »,
  même quand c'est le lien de l'espace qui est parti.
- **D4 — Liens et boutons qui aboutissent à un refus 403.**
  - La fiche affiche ses données personnelles (`voitPii`) aux rôles `responsable_qualite` et
    `secretaire`.
  - Mais les routes `contrat` et `pieces` n'acceptent que `admin` et `super_admin`.
  - Le PDF de l'avenant exige le droit `contresigner`.
  - La décision, le jugement et le dépôt des pièces, « Corriger le nom », le parrain, la note et le
    régime de TVA s'affichent sans contrôle de rôle, puis sont refusés par le serveur.
- **D5 — Dépôt toujours proposé.** « Déposer » et « Remplacer » s'affichent même quand le dossier
  n'est plus modifiable (refusé, résilié) et sur une pièce effacée. #2869 masque le jugement, pas le
  dépôt.
- **D6 — Copie impossible.** `LienArchive.tsx:29` dit « copiez le lien à la main » alors que le
  lien n'est jamais affiché.
- **Doublons** :
  - la pièce s'ouvre de 3 façons (Ouvrir, Agrandir, Nouvel onglet) ;
  - les pièces courantes reviennent dans « Historique des pièces » ;
  - le registre est lu deux fois (bloc 4 et ligne « Nom enregistré au registre ») ;
  - la dénomination apparaît dans l'en-tête et dans la ligne « Entreprise » ;
  - les changements de TVA sont listés deux fois ;
  - l'état de l'avenant est affiché deux fois ;
  - les montants de commission sont affichés trois fois ;
  - la fin de vie est éclatée entre les blocs 13 et 14.
- **Placement** :
  - l'envoi d'e-mails est rangé dans la carte « Contrat » ;
  - les commissions sont sous le retrait du réseau ;
  - les champs du formulaire de résiliation n'ont aucune classe `admin-*`
    (`FinDeVieEtVigilance.tsx:171-200`).
- **Code mort** : `C/fiche/DocumentsRemis.tsx` n'est importé nulle part.
- **Couleurs** :
  - « Préparé » a le ton `info`, donc du bleu `#1a4dd9` (`RelevesMensuels.tsx:22`) ;
  - jeton public `text-fg-muted` au lieu du jeton admin (`RetraitDuReseau.tsx:102`) ;
  - jeton inexistant `--color-admin-surface-muted` (`PhotoApporteur.tsx:60`) ;
  - `opacity-50` (`DeposerPieceAdmin.tsx:90`).

**Ce que les PR en cours changent sur la fiche** (le plan part de cet état) :

- **#2867** :
  - la page passe `suivi.emailLogId` et `baseEmailsEnvoyes` à `PiecesVerification` ;
  - nouveaux états de la demande (rejetée, annulée, en attente) et lien « Voir l'e-mail envoyé » ;
  - la route des pièces écrit `apporteur_reseau.piece_ouverte` ;
  - `jugerPieceAction` écrit `apporteur_reseau.piece_jugee` ;
  - nouveau message « Demande enregistrée : en attente de validation… ».
- **#2869** (`LignePiece` seulement) :
  - `nomPiece` ;
  - « Fichier effacé après vérification » ;
  - `aria-label` sur chaque commande ;
  - jugement masqué sur une pièce effacée ;
  - « Conforme » masqué si la pièce l'est déjà ;
  - `<label>` « Motif du renvoi » ;
  - nouveau texte d'`EtatKbis:46`.
- **Aucune des deux ne corrige D1 à D6.**

### 1.4 Entreprises présentées

**`/entreprises`** (`P/entreprises/page.tsx`, 498 lignes)

Ordre d'affichage :

1. en-tête **sans action** ;
2. `<details>` « ➕ Rattrapage d'une déclaration » ;
3. rendez-vous proposés ;
4. onglets `AdminFilterTabs` (À traiter, Protégées, Toutes) ;
5. cartes.

Boutons et actions :

- `NouvellePresentationForm` : `verifierSirenAction`, `creerPresentationAction` ;
- `ValidationRendezVous` : `validerPropositionAction`, `ecarterPropositionAction`,
  `saisirRendezVousAction` ;
- `ReponsePresentation` : `apercuReponseAction`, `repondreAction` ;
- `PrestationFiche` : `marquerRealiseeFicheAction`, `annulerRealisationFicheAction` ;
- `ConfirmerAttribution` : `confirmerAttributionMaintenantAction` ;
- `EtendreALEntreprise` : `apercuExtensionAction`, `etendreALEntrepriseAction` ;
- `ActionsPresentation` : `confirmerPresentationAction`, `dementirPresentationAction`,
  `constaterManquementAction`, `noterPresentationAction`.

**Doublon** : sur une présentation `reservee` sans règle de rendez-vous, deux boutons
« Confirmer » apparaissent dans le même volet (`ConfirmerAttribution`, page:368, et
`ActionsPresentation`, page:383). Ils appellent **deux actions différentes**.

**`/entreprises/file-attente`** (orpheline)

- Actions : `prendreEnChargeAction`, `rendezVousPrisPriseEnChargeAction`,
  `rendezVousTenuPriseEnChargeAction`, `rendezVousAnnulePriseEnChargeAction`.
- Le commentaire de tête dit « Lecture seule », ce qui est faux.
- Les `<h2>` n'ont aucun style.

**`/entreprises/annulations`** (orpheline)

- Actions : `qualifierAnnulationAction`, `lierReportAction`.

**Bleu** : le badge `info` « En attente de l'entreprise » (`entreprises/page.tsx:77`).

### 1.5 Commissions

**`/commissions`** (`P/commissions/page.tsx`, 741 lignes)

Ordre d'affichage :

1. en-tête avec 2 exports DAS2 ;
2. 4 cartes, qui doublent 4 des 7 onglets ;
3. « Commandes à attribuer » (`CommandeAAttribuer` → `deciderAttributionAction`) ;
4. « Virements à faire » (`ouvrirRibAVirerAction`, `marquerVerseAction`) ;
5. 7 onglets ;
6. cartes avec les formulaires de `FormulairesCommission.tsx` : qualifier, réaliser ou annuler la
   réalisation, suspendre ou lever, ajuster, non commissionné, hors grille, classer.

Toutes ces actions sont dans `F/actions-commissions.ts`.

Défauts :

- **Liens qui aboutissent à un 403** : les exports DAS2 (page:192) et les PDF d'autofacture
  (page:283, 377, 388) sont montrés à tous les rôles. Les routes exigent `peutEngager(role, "facturer")`.
  La page journal, elle, cache bien ses exports.
- **Contraste** : une ligne gelée a `opacity: .6` (page:272), ce qui fait tomber le texte
  secondaire à environ 2,9:1.
- **Bleu** : le badge `info` « Parrainage » (page:368).
- **Doublons** :
  - réaliser ou annuler une réalisation existe ici **et** dans `PrestationFiche`, avec deux paires
    d'actions ;
  - la date par défaut est en UTC ici (`toISOString`, page:485) et au jour de Paris dans
    `PrestationFiche`.
- **Pas de lien vers le journal.**

**`/commissions/journal`** (orpheline)

- Exports CSV et FEC, filtre par dates.
- Les cellules du tableau n'ont aucun espacement.

### 1.6 Relevés, challenges, comptes bancaires, registre, modèles

**`/releves`** : cartes, série sur 12 mois (barres en `--color-admin-info`, donc **bleues**,
`SerieDouzeMois.tsx:25`), liste des périodes.

**`/releves/[periode]`** :

- actions : `preparerRelevesAction`, `envoyerATousAction`, `renvoyerEchecsAction`,
  `retablirReleveAction`, `recalculerReleveAction`, `envoyerRectificatifAction`,
  `ecarterReleveAction` ;
- un bouton **désactivé en permanence** sert de message d'état (`BoutonEnvoyerATous.tsx:59`) ;
- le commentaire de tête est périmé.

**`/challenges`, `/nouveau`, `/[id]`** :

- actions `enregistrerBrouillonAction`, `publierChallengeAction`, `archiverChallengeAction` ;
- `/[id]/primes` (`validerPrimeAction`, `refuserPrimeAction`) est orpheline et interroge `prisma`
  directement.

**`/changements-de-compte`, `/[demandeId]`, `/nouvelle`, `/reprise-empreintes-iban`** :

| Page                      | Défaut                                                            |
| ------------------------- | ----------------------------------------------------------------- |
| `[demandeId]`             | statut brut affiché (`confirmee`, page:87)                        |
| `[demandeId]`             | une demande introuvable donne un `<p>` nu au lieu de `notFound()` |
| `[demandeId]`             | aucun retour vers la liste                                        |
| `[demandeId]`             | « Refuser » a le même style plein que « Valider »                 |
| `reprise-empreintes-iban` | « Essai à blanc » et « Appliquer » sont tous les deux pleins      |

**`/registre`** (orpheline) : l'apporteur est désigné par un identifiant tronqué, sans son nom.

**`/modeles-emails`** (orpheline) : `apercuModeleAction`, `enregistrerModeleAction`,
`reinitialiserModeleAction`.

**Câblage douteux** : `revalidatePath("/[locale]/[adminPrefix]/apporteurs/…")`, écrit **sans** le
groupe `(admin)`, dans :

- `F/actions-changement-iban.ts:56,66,102` ;
- `F/actions-reprise-empreintes-iban.ts:55` ;
- `F/actions-modeles-emails.ts:39` ;
- `AA:71-74`.

Le motif ne correspond probablement à aucune page. L'effet est faible, car toutes les pages sont
`force-dynamic`. **À vérifier dans `node_modules/next/dist/docs/`** avant de corriger (lot 9).

### 1.7 Incohérences transversales

| Élément           | Variantes rencontrées                                                                        |
| ----------------- | -------------------------------------------------------------------------------------------- |
| Lien de retour    | bouton secondaire, lien souligné dans l'en-tête, lien nu sous l'en-tête, ou absent (6 pages) |
| Action principale | dans l'en-tête, sous l'en-tête, dans un `<details>`, ou absente                              |
| Message de retour | `admin-alert`, `<p>` coloré, `<p>` sans style                                                |
| Onglets           | `Link` faits à la main, ou `AdminFilterTabs`                                                 |
| Espacement        | `gap-4` ou `gap-5`                                                                           |
| Peau visuelle     | aucune page apporteurs ne porte la « peau dossier » (`.admin-ton-dossier`) du modèle         |

---

## 2. Le modèle à reprendre (`qualiopi/clients`)

| Élément            | Ce que fait le modèle                                                                                                                                                                              | Fichier                                                                                            |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Peau               | `layout.tsx` de 3 lignes, `<div className="admin-ton-dossier">` : bordures lisibles, textes plus foncés, contrôles de 44 px, titres de 30 px                                                       | `qualiopi/clients/layout.tsx`, `src/app/admin.css:3032-3290`                                       |
| Chargement         | `loading.tsx` → `AdminLoadingState variant="table"` (CLS 0)                                                                                                                                        | `qualiopi/clients/loading.tsx`                                                                     |
| Cadre              | `AdminPageShell width="wide"`                                                                                                                                                                      | `src/components/admin/ui/AdminPageShell.tsx`                                                       |
| En-tête            | `AdminPageHeader {title, description, meta, actions}` ; actions à droite ; **un seul bouton plein par écran**                                                                                      | `AdminPageHeader.tsx`, `AdminButton.tsx`                                                           |
| Recherche          | `AdminBloc` + `<form method="get">`, sans JS client                                                                                                                                                | `AdminBloc.tsx`                                                                                    |
| Filtres et onglets | liens pilotés par `searchParams` (`AdminFilterTabs {options, current}`) ; **seul l'onglet actif est lu**                                                                                           | `AdminFilterTabs.tsx`                                                                              |
| Chiffres           | `AdminStatCard {label, value, tone, href}`                                                                                                                                                         | `AdminStatCard.tsx`                                                                                |
| Tableau            | enveloppe `overflow-x-auto rounded border bg-paper`, en-têtes `text-xs font-semibold fg-muted`, nom en lien accent                                                                                 | `qualiopi/clients/page.tsx:444-565`                                                                |
| Fiche              | lien « ← Clients » au-dessus ; en-tête (titre, badges `meta`, actions) ; onglets `?onglet=` avec anciens noms redirigés ; cartes `admin-carte` ; bloc « Lecture impossible » si une lecture échoue | `qualiopi/clients/[id]/page.tsx:203-245, 637-751`                                                  |
| Vides              | `AdminEmptyState {title, description, primaryAction}`                                                                                                                                              | `AdminEmptyState.tsx`                                                                              |
| Statuts            | `AdminBadge {tone, plein, dot}`                                                                                                                                                                    | `AdminBadge.tsx`                                                                                   |
| Tests              | `renderToStaticMarkup(await Page({params, searchParams}))` avec `vi.mock` de `gardePage` et des chargeurs                                                                                          | `qualiopi/clients/__tests__/page-filtre-statut.spec.tsx`, `[id]/__tests__/_fiche-client-rendu.tsx` |

**⚠️ Le modèle contient du bleu**, et il faut l'éteindre chez les apporteurs :

- `.admin-ton-dossier` pose `--color-admin-ring: #1a4dd9` (anneau de focus) ;
- il peint `.admin-stat-card` en « bloc bleu » (`admin.css:3166-3170`) ;
- `--color-admin-info` vaut `#1a4dd9` (badges `info`, barres du graphique des relevés).

Le lot 0 ajoute une surcouche `.admin-ton-apporteurs` qui remet tout cela en terracotta ou en
neutre, **sans toucher** à la peau des clients.

## 3. Règles d'organisation, communes à toutes les pages

Chaque lot les applique : c'est ce qui donne « les boutons toujours au même endroit ».

**1. Ordre fixe de toute page :**

1. lien de retour « ← … » (sauf sur les pages racines de section) ;
2. `AdminPageHeader` (titre, badges en `meta`, **actions à droite**) ;
3. sous-navigation de la section (posée une fois par le layout) ;
4. message de retour (`role="status"`, classe `admin-alert admin-alert-success|error`) ;
5. cartes de chiffres ;
6. recherche et filtres (`AdminFilterTabs`) ;
7. contenu ;
8. pagination (`AdminPagination`).

**2. Une seule action pleine par écran.** C'est l'action principale de l'état courant. Les autres
boutons sont en `secondary`, et ce qui détruit est en `danger` ou `ghost-danger`.

**3. Les actions qui détruisent ou qui sont définitives sont toujours dans une « Zone sensible »**,
en bas de l'onglet concerné, encadrée en terracotta : effacer, classer, résilier, refus définitif.
Jamais au milieu des informations.

**4. Dans une carte**, les boutons sont en bas, alignés à gauche, dans le même ordre : action,
puis secondaire, puis annuler.

**5. On ne montre pas un bouton que le serveur refusera.** La condition d'affichage reprend
exactement la garde de la route ou de l'action. Exemples : `peutEngager(role, "facturer")` pour les
PDF d'autofacture et le DAS2, `admin` ou `super_admin` pour les routes `contrat` et `pieces`.

**6. Couleurs** :

- aucune classe `blue-`, `sky-` ou `indigo-` ;
- aucun ton `info` ;
- aucune `teinte="bleu"` ;
- aucun `#1a4dd9` dans le périmètre ;
- aucune `opacity` sur du texte ;
- seulement des jetons `--color-admin-*` qui existent.

**7. Vocabulaire** : des libellés en toutes lettres, sans émoji dans les boutons. Le même mot pour
la même chose sur toutes les pages : « Fiche de l'apporteur », « Contrat », « Pièces ».

## 4. Points à faire trancher par Will (hors lots, aucune règle ne change sans lui)

1. **Dépôt d'une pièce sur un dossier fermé.**
   - Le lot 3 **masque** le bouton dans l'interface.
   - En revanche, `deposerPieceAdminAction` (AA:104) ne vérifie pas le statut du dossier.
   - Ajouter ce contrôle côté serveur est une règle : décision de Will, puis PR séparée.
2. **Deux « Confirmer » sur une présentation réservée** (`confirmerAttributionMaintenantAction`
   et `confirmerPresentationAction`).
   - Le lot 7 garde les deux, avec des libellés distincts qui disent ce que chacun fait.
   - Les fusionner change le métier.
3. **Deux façons de réaliser ou d'annuler une réalisation** (commissions et fiche de présentation),
   avec une date par défaut UTC d'un côté et Paris de l'autre.
   - Le lot 6 aligne **la valeur par défaut affichée** sur le jour de Paris. C'est de l'interface :
     le champ reste modifiable et le serveur revalide.
   - La fusion des deux actions est hors périmètre.
4. **Rôles `responsable_qualite` et `secretaire`** : ils voient les données personnelles mais ne
   peuvent ouvrir ni le contrat ni les pièces.
   - Le lot 2 **masque** les liens refusés et affiche « Réservé à l'administration ».
   - Ouvrir ces routes à ces rôles est une décision de Will.

---

## 5. Plan par lots

**Règles générales des lots :**

- un lot = une PR Sonnet, ouverte en brouillon ;
- **aucun fichier n'appartient à deux lots** (table de propriété au § 6) ;
- les tests existants restent verts : quand un test vérifie un **texte ou un emplacement** déplacé,
  on met à jour son attente, jamais son intention ;
- chaque lot passe `pnpm typecheck`, `pnpm lint` et `pnpm test`, ainsi que `pnpm bundle:check`.

**Budget de poids, commun à tous les lots :**

- le cliquet « SOMME console admin » est à **639 KB** ;
- **aucun lot ne le relève** ; s'il faut le relever, c'est STOP & ASK Will ;
- chaque lot mesure, **avant et après**, le poids des `page-*.js` de ses routes :
  `next build --experimental-build-mode compile` puis lecture de
  `.next/static/chunks/app/[locale]/(admin)/[adminPrefix]/apporteurs/**` ;
- les deux mesures sont notées dans la PR ;
- la cible est **≤ +1 KB gz par route**, et une baisse pour les lots 2 et 6. Les onglets sont
  servis par le serveur, et les composants client des onglets fermés ne sont plus chargés ;
- **aucun nouveau composant client** sauf s'il est nommé dans le lot.

**Test e2e de chaque lot :**

- il se place dans `tests/e2e/apporteurs-ui/` (bac à sable `APPORTEUR_BAC_A_SABLE=1`, outillage
  `outillage/aides.ts` : `semer`, `capture`, `loginAsAdmin`) ;
- il clique **chaque bouton non destructif** et vérifie l'effet : appel réseau de l'action serveur
  (`page.waitForRequest` sur le POST d'action) ou changement d'écran ;
- les boutons destructifs (effacer, résilier, virement fait, publier, envoyer à tous) sont testés en
  **composant** (Vitest + Testing Library) : on clique, puis on vérifie que l'action mockée
  (`vi.mock` du module `"use server"`) est appelée avec les bons arguments. On ne les déclenche
  jamais en e2e.

### Lot 0 — Socle : peau terracotta, sous-navigation, chargement

**But** : donner à toutes les pages apporteurs la même peau, la même barre de sections et le même
squelette de chargement. Ce lot ne touche aucune page.

**Fichiers :**

- `P/layout.tsx` (nouveau) : `<div className="admin-ton-dossier admin-ton-apporteurs">`, puis
  `<SousNavApporteurs />`, puis `{children}` ;
- `P/loading.tsx` (nouveau) : `AdminLoadingState variant="table"` ;
- `C/SousNavApporteurs.tsx` (nouveau, **composant serveur** si le layout peut connaître la page
  active ; sinon voir l'alternative plus bas). Il contient 8 liens :
  - Apporteurs ;
  - Entreprises présentées, avec en sous-liens File d'attente et Annulations ;
  - Commissions, avec en sous-lien Journal des autofactures ;
  - Relevés ;
  - Challenges ;
  - Comptes bancaires ;
  - Modèles d'e-mails ;
  - Registre ;
- `src/app/admin.css` : bloc `.admin-ton-apporteurs`, **en fin de fichier seulement**, qui
  - remet l'anneau de focus en terracotta (`--color-admin-ring: var(--color-admin-accent)`) ;
  - fait passer `.admin-stat-card` en « bloc terracotta » ;
  - redéfinit `--color-admin-info` (et `-soft`) sur la teinte neutre `--color-admin-solid-neutral` ;
- `C/__tests__/sous-nav-apporteurs.spec.tsx`, `P/__tests__/layout.spec.tsx` (nouveaux).

**Alternative**, si le layout ne peut pas connaître la page active (Next 16 : lire
`node_modules/next/dist/docs/` sur les layouts et `useSelectedLayoutSegment`) :

- `SousNavApporteurs` devient une petite île client qui n'utilise que
  `useSelectedLayoutSegments`, sans autre dépendance ;
- son poids est mesuré et doit rester **< 1 KB gz**.

**Réutilise** : la peau `admin-ton-dossier`, et `AdminFilterTabs` pour l'apparence des liens (ou la
même classe `.admin-filter-tabs`).

**Critères d'acceptation :**

- les 7 pages orphelines du § 1.1 sont atteignables en un clic depuis n'importe quelle page
  apporteurs ;
- l'onglet actif porte `aria-current="page"` ;
- le contraste des textes est ≥ 4,5:1 (jetons de la peau) ;
- l'anneau de focus n'est plus bleu ;
- le menu latéral (`admin-nav.ts`) est **inchangé** : la sous-navigation complète le menu, elle ne
  le remplace pas.

**Tests :**

- un test qui, **pour chaque lien de la sous-navigation**, vérifie qu'un `page.tsx` existe au
  chemin visé (lecture du système de fichiers, sur le modèle de
  `tests/unit/ci/size-limit-buckets.spec.ts`) ;
- un test du layout qui vérifie les deux classes ;
- un test CSS qui vérifie que `.admin-ton-apporteurs` ne contient pas `#1a4dd9` et redéfinit
  `--color-admin-ring` ;
- un e2e `12-console-navigation.spec.ts` qui clique chaque lien de la sous-navigation et vérifie le
  titre `h1` de la page d'arrivée.

**Budget** : 0 KB si le composant est serveur, < 1 KB avec l'alternative.

### Lot 1 — Liste des apporteurs

Dépend de : lot 0 et #2867 fusionnée.

**Fichiers :**

- `P/page.tsx` ;
- `C/fiche/ProposerAvenantATous.tsx` ;
- `P/__tests__/liste-apporteurs.spec.tsx` (nouveau).

**Changements :**

- `AdminPageShell` et `AdminPageHeader`, avec **une seule** action pleine, « + Nouvel apporteur ».
  Le formulaire `NouvelApporteurForm` est réutilisé tel quel, son fichier n'est pas modifié ;
- le lien isolé « Changements de compte bancaire » et le lien « Entreprises présentées » mêlé aux
  filtres sont retirés : la sous-navigation les porte ;
- les onglets passent en `AdminFilterTabs`, en gardant l'onglet « À vérifier » et la colonne
  « Pièces à juger » de #2867 ;
- les cartes de chiffres pointent chacune vers **son** onglet (plus de doublon) ;
- le tableau prend le style du modèle :
  - colonne Apporteur (nom en lien accent, plus dénomination) ;
  - colonne État en `AdminBadge plein` (ton par statut : à vérifier `warning`, actif `success`,
    retiré ou terminé `neutral`, jamais `info`) ;
  - montants alignés à droite ;
- l'encart « Avenant 2.8 » passe dans un `AdminBlocRepliable`, sous le tableau, fermé par défaut ;
- état vide en `AdminEmptyState` ;
- pagination en `AdminPagination`.

**Hors lot** : la recherche par nom demanderait de modifier `listerApporteurs`
(`requetes-console.ts`, touché par #2867). Elle viendra plus tard, dans un lot à part si Will la
veut.

**Critères d'acceptation :**

- aucune action serveur n'est modifiée ;
- les mêmes données sont affichées ;
- tous les liens de la page mènent à une page existante ;
- aucun ton `info`.

**Tests :**

- rendu serveur (modèle `page-filtre-statut.spec.tsx`) : chaque onglet, chaque carte, la
  pagination ;
- un test de composant `ProposerAvenantATous` : clic sur « Aperçu » puis sur « Proposer », et
  vérification des appels à `apercuTousEligiblesAction` et `proposerAvenantATousAction` ;
- e2e `13-console-liste.spec.ts` : onglets, cartes, ouverture d'une fiche, ouverture du formulaire
  « Nouvel apporteur » et recherche d'un candidat (appel de `rechercherCandidatsApporteursAction`).

**Budget** : ≤ +0,5 KB.

### Lot 2 — Fiche : squelette à onglets, barre d'actions fixe

Dépend de : lots 0, 3, 4 et 5 fusionnés. Ces lots ajoutent seulement des props optionnelles, et ce
lot-ci les branche.

**Fichiers :**

- `P/[id]/page.tsx` ;
- `P/[id]/__tests__/*.spec.tsx` (les 3 existants, attentes d'emplacement seulement) ;
- `P/[id]/__tests__/onglets-fiche.spec.tsx` (nouveau) ;
- `P/[id]/loading.tsx` (nouveau, `variant="detail-header"`).

**Changements :**

En-tête fixe :

- lien « ← Apporteurs » ;
- `AdminPageHeader` :
  - `title` = prénom et nom ;
  - `meta` = badge de statut (`AdminBadge plein`), dénomination et SIREN ;
  - `actions` = **une** action principale qui dépend de l'état, toujours au même endroit, à
    droite. Elle mène à l'onglet qui porte le geste :
    - `a_verifier` : « Vérifier le dossier » ;
    - `dossier_en_cours` : « Envoyer le lien du dossier » ;
    - `signe` : « Voir les commissions » ;
- la photo passe dans l'en-tête, en vignette.

Six onglets pilotés par `?onglet=`, sur le modèle `ONGLETS_DOSSIER` et `AdminFilterTabs`. Seul
l'onglet actif est lu.

| Onglet                               | Ce qu'il contient                                                                                                                                                                                                              |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `dossier` (par défaut sauf si signé) | décision (si `a_verifier`), « Le nom correspond-il à l'entreprise ? », complément demandé, identité, pièces, historique des pièces                                                                                             |
| `contrat`                            | contrat (PDF), envoi du lien et des documents, avenant, régime de TVA, lien d'archive                                                                                                                                          |
| `activite` (par défaut si signé)     | entreprises présentées (bouton « Ajouter une entreprise présentée » qui **pré-remplit** l'apporteur si le formulaire de rattrapage le permet, sinon lien simple), commissions (déplacées du bas de page), relevés, page équipe |
| `echanges`                           | messages reçus, rendez-vous Calendly, historique des e-mails                                                                                                                                                                   |
| `reseau`                             | parrainage et note, cumul et solde négatif                                                                                                                                                                                     |
| `fin`                                | « Zone sensible » : fin de contrat et reprise, résiliation, classer, effacer, remettre dans le réseau                                                                                                                          |

Défauts corrigés dans ce lot :

- **D1** : le fournisseur `<BlocDecision>` enveloppe **tout** l'onglet `dossier`, et non plus la
  seule carte de décision. Le message de « Demander les pièces » s'affiche alors.
- **D2** : `RetraitDuReseau` reçoit `resiliationHref` (prop du lot 5), qui vaut
  `?onglet=fin#resiliation` si `signe` et `null` sinon.
- **D4** : la page ne rend les liens `contrat` et `pieces` que pour `admin` ou `super_admin`. Elle
  passe aux composants des lots 3 et 4 les props `peutJuger`, `peutDeposer`, `peutModifier` et
  `peutVoirPdfAvenant`, calculées avec **les mêmes fonctions** que les gardes serveur
  (`peutEngager`, `gardePage`). Quand un lien est masqué, la page affiche « Réservé à
  l'administration ».
- **Parcours cassé du § 1.1** : dans l'onglet `contrat`, sous l'IBAN, un lien « Changer le compte
  bancaire » vers `changements-de-compte/nouvelle?apporteur={id}`. Le paramètre exact attendu par
  `nouvelle/page.tsx` est à lire dans ce fichier avant d'écrire le lien.
- **Doublons** : la dénomination n'est plus dans la liste d'identité (elle est dans l'en-tête), les
  montants de commission ne sont plus dans le titre de bloc, et la fin de vie est regroupée dans
  `fin`.

**Anciennes adresses** : `#resiliation` sans onglet ouvre `fin`, par une redirection serveur comme
`ANCIENS_ONGLETS` dans le modèle.

**Critères d'acceptation :**

- aucun bouton de la fiche actuelle (table du § 1.3) ne disparaît : chacun est trouvé dans **un**
  onglet, et un seul ;
- aucune action serveur n'est modifiée ;
- D1, D2 et D4 sont corrigés ;
- le rôle `secretaire` ne voit plus aucun lien qui aboutit à un 403.

**Tests :**

- `onglets-fiche.spec.tsx` : pour chaque onglet et chaque statut (`dossier_en_cours`,
  `a_verifier`, `signe`, `resilie`, retiré), la liste des boutons rendus est égale à la liste
  attendue, tirée de la table du § 1.3 ;
- test de rôle : en `secretaire`, aucun `href` vers `/contrat` ni `/pieces/` ;
- test de D1 : après « Envoyer » dans `DemandePieces`, le message de réussite est présent ;
- e2e `14-console-fiche.spec.ts` : ouvre une fiche `a_verifier` semée, parcourt les 6 onglets,
  clique « Ouvrir » sur une pièce (réponse 200), « Demander les pièces » jusqu'à l'aperçu,
  « Voir l'e-mail envoyé », le PDF du contrat (200), et vérifie que le lien de résiliation ouvre
  l'onglet `fin`.

**Budget** : en baisse attendue. Mesure avant et après obligatoire.

### Lot 3 — Fiche, composants de l'onglet « Dossier et pièces »

Dépend de : lot 0, #2867 et #2869 fusionnées.

**Fichiers :**

- `C/fiche/PiecesVerification.tsx`, `HistoriquePieces.tsx`, `DeposerPieceAdmin.tsx`,
  `VisionneusePiece.tsx`, `EtatKbis.tsx`, `NomEtEntreprise.tsx`, `NomRegistre.tsx`,
  `CorrigerNom.tsx`, `DecisionDossier.tsx`, `BlocDecision.tsx`, `ApercuEmail.tsx`,
  `PhotoApporteur.tsx`, `PhotoAgrandissable.tsx` ;
- leurs tests dans `C/fiche/__tests__/`.

**Changements :**

- **une seule façon d'ouvrir une pièce** : la vignette et « Agrandir » ouvrent la visionneuse, qui
  garde « Ouvrir dans un nouvel onglet ». Le bouton « Ouvrir » redondant de la ligne est retiré ;
- l'historique ne répète plus les versions courantes (filtrage **à l'affichage** de ce que
  `lirePiecesHistorique` renvoie déjà) ;
- les commandes de chaque pièce sont alignées, avec les libellés de #2869 :
  - Conforme (plein) ;
  - Demander de renvoyer (secondaire, avec motif) ;
  - Remplacer (lien discret) ;
- **D5** : nouvelle prop optionnelle `peutDeposer` (par défaut, le comportement actuel). Si elle
  vaut faux, ou si la pièce est effacée, ni « Déposer » ni « Remplacer » ne s'affichent ;
- props optionnelles `peutJuger` et `peutModifier`, qui masquent le jugement, la décision et
  « Corriger le nom ». Leurs valeurs par défaut gardent l'affichage actuel tant que le lot 2 n'est
  pas fusionné ;
- `NomEtEntreprise` passe en `admin-carte`, avec un titre `h3` cohérent ;
- jetons : `--color-admin-surface-muted` (inexistant) est remplacé par `--color-admin-surface-sunken`,
  et `opacity-50` par l'état `disabled` des boutons ;
- les deux demandes d'e-mail (« À compléter » de la décision et « Demander les pièces ») portent un
  sous-titre qui dit la différence. Le texte des e-mails n'est **pas** modifié.

**Critères d'acceptation :**

- toutes les actions déjà appelées le sont encore, avec les mêmes arguments ;
- les `aria-label` de #2869 sont conservés ;
- aucun bleu.

**Tests :**

- composant `PiecesVerification` : clic Conforme, puis motif et « Demander de renvoyer », puis
  « Demander les pièces », aperçu et Envoyer. On vérifie les appels à `jugerPieceAction`,
  `apercuDemandePiecesAction` et `envoyerDemandePiecesAction` ;
- `peutDeposer=false` : aucun bouton de dépôt ;
- `DecisionDossier` : les 3 décisions, puis aperçu et envoi (`apercuDecisionAction`,
  `appliquerDecisionAction`) ;
- `CorrigerNom` : `corrigerNomAction` ;
- `DeposerPieceAdmin` : `deposerPieceAdminAction`.

**Budget** : ≤ 0 KB (on retire un bouton et du code).

### Lot 4 — Fiche, composants de l'onglet « Contrat »

Dépend de : lot 0.

**Fichiers :**

- `C/fiche/BlocsFiche.tsx` (`EnvoiLienDossier`, `ParrainEtNote`, `NouvelApporteurForm`) ;
- `C/fiche/BlocAvenant.tsx`, `ChangerRegimeTva.tsx`, `LienArchive.tsx` ;
- `C/fiche/__tests__/suivi-envoi-contrat.spec.tsx` et de nouveaux tests.

**Changements :**

- **D3** : le libellé dépend de ce qui est parti (« Lien de l'espace envoyé le … » ou « Contrat et
  documents envoyés le … ») ;
- **D6** : le lien d'archive est affiché en lecture seule (`<input readonly>` sélectionnable) à côté
  de « Copier » ;
- `BlocAvenant` reçoit la prop optionnelle `peutVoirPdf`, qui masque le lien PDF refusé (D4) ;
- l'état de l'avenant est affiché **une seule fois** : le bloc avenant le porte, et la ligne
  « Version signée » renvoie au bloc ;
- `ChangerRegimeTva` : la liste des changements prévus n'est plus dupliquée ;
- envoi du lien : « Révoquer et renvoyer » quitte le `confirm()` du navigateur pour un
  `AdminConfirmDialog` (texte identique), et passe en `danger` ;
- `NouvelApporteurForm` reste fonctionnellement identique : boutons alignés, un seul bouton plein.

**Critères d'acceptation :**

- les mêmes actions sont appelées : `apercuLienAction`, `envoyerLienAction`,
  `renvoyerContratSigneAction`, `revoquerEtRenvoyerLienAction`, `lienArchiveAction`, les 4 actions
  de l'avenant, `changerRegimeTvaAction`, `annulerChangementRegimeTvaAction`,
  `rattacherParrainAction`, `enregistrerNoteAction`, `ouvrirDossierManuelAction`.

**Tests :** un test de composant par bouton de la liste ci-dessus. On clique, puis on vérifie
l'appel mocké. Pour la révocation, on vérifie aussi que l'action n'est **pas** appelée si le
dialogue est annulé.

**Budget** : ≤ +0,5 KB (`AdminConfirmDialog` est déjà dans le bundle de la console).

### Lot 5 — Fiche, composants des onglets « Activité », « Échanges » et « Fin »

Dépend de : lot 0.

**Fichiers :**

- `C/fiche/RelevesMensuels.tsx`, `BoutonRectificatif.tsx`, `BlocPageEquipe.tsx`,
  `HistoriqueEmails.tsx`, `MessagesRecus.tsx`, `BlocRendezVousCalendly.tsx`,
  `FinDeVieEtVigilance.tsx`, `RetraitDuReseau.tsx` ;
- **suppression** de `C/fiche/DocumentsRemis.tsx` (code mort, vérifier une dernière fois par
  `grep`) ;
- tests associés.

**Changements :**

- « Préparé » ne passe plus par le ton `info` : on utilise `neutral` ;
- `FinDeVieEtVigilance` :
  - classes `admin-input`, `admin-select` et `admin-textarea` sur tous les champs de la
    résiliation ;
  - `Résilier le contrat` et `Enregistrer une reprise` sont présentés comme des cartes de la
    « Zone sensible » ;
- `RetraitDuReseau` :
  - nouvelle prop optionnelle `resiliationHref?: string | null`. Sans elle, le texte s'affiche sans
    lien et dit « Le dossier doit d'abord être tranché dans l'onglet Dossier » (corrige **D2**) ;
  - le jeton `text-fg-muted` devient le jeton admin ;
  - « Effacer le dossier » passe en `danger`.

**Tests :**

- composants : `etablirRectificatifAction`, `enregistrerRepriseAction`, `resilierApporteurAction`,
  `retirerDuReseauFormAction`, `supprimerDefinitivementFormAction`,
  `remettreDansLeReseauFormAction` (clic puis appel mocké) ;
- `resiliationHref=null` : aucun `href="#resiliation"`.

**Budget** : ≤ 0 KB.

### Lot 6 — Commissions et journal

Dépend de : lot 0.

**Fichiers :**

- `P/commissions/page.tsx`, `P/commissions/journal/page.tsx` ;
- `C/commissions/FormulairesCommission.tsx`, `C/CommandeAAttribuer.tsx` ;
- tests associés (nouveau `P/commissions/__tests__/page-commissions.spec.tsx`).

**Changements :**

- l'en-tête du modèle porte les exports DAS2 **seulement si** `peutEngager(role, "facturer")`. Les
  PDF d'autofacture sont rendus en lien sous la même condition, sinon en numéro seul. Cela corrige
  les 403 ;
- 4 cartes, qui ne doublent plus les onglets : chaque carte = un onglet, et les 3 autres onglets
  restent dans `AdminFilterTabs` ;
- les sections « Commandes à attribuer » et « Virements à faire » passent en `AdminBloc
teinte="terracotta"`, avec un compteur dans le titre ;
- chaque carte de commission a ses boutons en pied de carte, dans un ordre fixe :
  1. action principale de l'état (Qualifier, Marquer réalisée, Virement fait) ;
  2. secondaires (Suspendre / Lever, Ajuster) ;
  3. un volet « Autres décisions » repliable (non commissionné, hors grille, classer) ;
- la ligne gelée garde son texte en pleine couleur, et le gel est signalé par un badge
  « Gelée », sans `opacity` ;
- le badge « Parrainage » n'est plus en `info` ;
- la date par défaut de « Marquer réalisée » est le jour de Paris (même fonction que
  `PrestationFiche`), et le champ prend `max` = aujourd'hui. Seule la valeur proposée change ; le
  serveur reste juge ;
- journal : espacement des cellules et lien « ← Commissions ». Le libellé « Total net des avoirs »
  devient « Total net (autofactures moins avoirs) ». Le libellé seul change, pas le calcul.

**Tests :**

- rendu en rôle `secretaire` : aucun `href` vers `/export` ni `/autofacture` ;
- composants : chaque formulaire de `FormulairesCommission` (11 actions du § 1.5) et
  `deciderAttributionAction` ;
- e2e `15-console-commissions.spec.ts`, qui étend `05-commissions.spec.ts` : onglets, cartes,
  « Ouvrir le RIB » (appel d'action), Qualifier, lien vers le journal, export CSV du journal (200).

**Budget** : baisse attendue (le volet repliable est natif, `<details>`).

### Lot 7 — Entreprises présentées, file d'attente, annulations

Dépend de : lot 0.

**Fichiers :**

- `P/entreprises/page.tsx`, `P/entreprises/file-attente/page.tsx`,
  `P/entreprises/annulations/page.tsx` ;
- `C/entreprises/*.tsx` (12 fichiers) ;
- tests associés.

**Changements :**

- en-tête : l'action pleine est « Rattraper une déclaration », qui ouvre le formulaire (il était
  caché dans un `<details>` à émoji) ;
- les onglets restent ;
- les rendez-vous proposés sont dans un bloc terracotta en tête quand il y en a ;
- carte de présentation : boutons en pied de carte. Les deux « Confirmer » portent des libellés
  distincts tirés du code (« Confirmer l'attribution maintenant » et « Confirmer la présentation
  (date) »), en attendant la décision du § 4 ;
- file d'attente et annulations : lien de retour, `<h2>` stylés, `gap` harmonisé, commentaire
  « Lecture seule » corrigé ;
- les émojis disparaissent des libellés de `ReponsePresentation`. Les choix restent les mêmes
  valeurs ;
- le badge « En attente de l'entreprise » n'est plus en `info`.

**Tests :**

- composants : les 17 actions du § 1.4 (clic puis appel mocké) ;
- les specs existantes (`NouvellePresentationForm.spec.tsx`, `ValidationRendezVous.spec.tsx`,
  `emails-des-entreprises-presentees.spec.tsx`) restent vertes ;
- e2e : `02-declaration` et `03-rdv-validation` restent verts, et un nouveau
  `16-console-entreprises.spec.ts` couvre les onglets, la file d'attente, les annulations et le
  rattrapage avec vérification de SIREN (appel de `verifierSirenAction`).

**Budget** : ≤ +0,5 KB.

### Lot 8 — Relevés et challenges

Dépend de : lot 0.

**Fichiers :**

- `P/releves/**` (pages seulement, pas la route PDF) ;
- `C/releves/*` ;
- `P/challenges/**` ;
- `C/challenges/*` ;
- tests associés.

**Changements :**

- les barres de `SerieDouzeMois` passent en terracotta (`--color-admin-accent`) ;
- le bouton désactivé qui sert de message (`BoutonEnvoyerATous:59`) devient un vrai message
  `role="status"` ;
- les commentaires périmés sont corrigés ;
- les liens « ← » sont uniformes ;
- la fiche d'un challenge reçoit un lien « Primes à valider (n) » vers `/[id]/primes` (corrige
  l'orpheline). La requête `prisma` directe de la page des primes **reste telle quelle**, car la
  déplacer serait du serveur ;
- « Publier » est l'action pleine et « Archiver » passe en `danger` dans une zone sensible.

**Tests :**

- composants : `preparerRelevesAction`, `envoyerATousAction`, `renvoyerEchecsAction`, les 4
  actions de `ActionsPreparation`, `enregistrerBrouillonAction`, `publierChallengeAction`,
  `archiverChallengeAction`, `validerPrimeAction`, `refuserPrimeAction` ;
- les specs existantes `pages-releves.spec.tsx` et `ecrans-releves.spec.tsx` restent vertes ;
- e2e : `08-challenges` et `09-releve-mensuel` restent verts, et un lien fiche challenge → primes
  est vérifié.

**Budget** : ≤ 0 KB.

### Lot 9 — Comptes bancaires, reprise des empreintes, registre, modèles d'e-mails, câblage

Dépend de : lot 0.

**Fichiers :**

- `P/changements-de-compte/**` (pages, pas la route `rib`) ;
- `P/reprise-empreintes-iban/page.tsx`, `P/registre/page.tsx`, `P/modeles-emails/page.tsx` ;
- `C/modeles/ModelesEmails.tsx` ;
- pour les **chemins `revalidatePath` seulement** : `F/actions-changement-iban.ts`,
  `F/actions-reprise-empreintes-iban.ts`, `F/actions-modeles-emails.ts` ;
- tests associés.

**Changements :**

- `[demandeId]` :
  - libellé de statut identique à la liste (`LIBELLE`) ;
  - `notFound()` si la demande est introuvable ;
  - lien « ← Comptes bancaires » ;
  - « Valider » plein et « Refuser » en `danger` ;
- reprise des empreintes : « Essai à blanc » en secondaire et « Appliquer » plein ;
- registre : le nom de l'apporteur à la place de l'identifiant tronqué. Le nom est **déjà** lu si
  le chargeur le fournit ; sinon, l'identifiant reste et le point est noté (pas de nouvelle
  requête) ;
- modèles : en-tête du modèle et boutons alignés ;
- **câblage** : lire `node_modules/next/dist/docs/` sur `revalidatePath` (motif avec groupe de
  routes) :
  - si le motif sans `(admin)` est sans effet, l'écrire avec le groupe, comme dans la console
    éditoriale ;
  - le même défaut dans `AA:71-74` est **laissé** à un lot postérieur à #2867, qui touche ce
    fichier, et noté dans la PR.

**Tests :**

- composants et pages : `validerChangementCompteAction`, `refuserChangementCompteAction`,
  `ouvrirDemandeConsoleAction`, `repriseEmpreintesIbanAction` (essai et appliquer), et les 3
  actions des modèles ;
- `notFound` sur un identifiant inconnu ;
- test unitaire : chaque `revalidatePath` du dossier `F/` qui vise `apporteurs` contient
  `(admin)` ;
- e2e : `apporteur-changement-rib.spec.ts` reste vert, et un parcours fiche → « Changer le compte
  bancaire » → page `nouvelle` pré-remplie est ajouté **après** le lot 2.

**Budget** : ≤ 0 KB.

### Lot 10 — Garde-fous transversaux et parcours complet (en dernier)

Dépend de : tous les lots.

**Fichiers (nouveaux seulement) :**

- `tests/unit/ci/console-apporteurs-sans-bleu.spec.ts` ;
- `tests/unit/ci/console-apporteurs-liens-existent.spec.ts` ;
- `tests/e2e/apporteurs-ui/17-console-toutes-les-pages.spec.ts` ;
- l'ajout des routes apporteurs à la liste axe de `tests/e2e/a11y-admin.spec.ts` ;
- `AGENTS.md` : **non**. Les règles du § 3 sont écrites dans un `LISEZ-MOI` de
  `C/` (nouveau fichier `C/LISEZ-MOI.md`).

**Contenu :**

- **sans bleu** : sous `P/**` et `C/**`, refuse `blue-`, `sky-`, `indigo-`, `#1a4dd9`,
  `tone="info"`, `teinte="bleu"`, `ton: "info"` et `opacity-` sur du texte ;
- **liens qui existent** : pour chaque `href` littéral construit sur `apporteurs/…` dans `P/**` et
  `C/**`, une route `page.tsx` ou `route.ts` existe ;
- **e2e** : ouvre **chaque** page de la console (12 routes, plus une fiche dans chacun des 5
  statuts), vérifie le `h1`, l'absence d'erreur console, la présence de la sous-navigation, puis
  lance axe (0 violation sérieuse ou critique) ;
- **capture** : une capture par page dans `captures-campagne/`, pour que Will relise.

**Critère d'acceptation** : la suite passe sur `main` après les lots 0 à 9.

## 6. Table de propriété des fichiers (aucun chevauchement)

| Lot | Possède                                                                                                                                                                                                                        |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 0   | `P/layout.tsx`, `P/loading.tsx`, `C/SousNavApporteurs.tsx`, fin de `src/app/admin.css` (bloc `.admin-ton-apporteurs`)                                                                                                          |
| 1   | `P/page.tsx`, `C/fiche/ProposerAvenantATous.tsx`                                                                                                                                                                               |
| 2   | `P/[id]/page.tsx`, `P/[id]/loading.tsx`, `P/[id]/__tests__/**`                                                                                                                                                                 |
| 3   | `C/fiche/{PiecesVerification, HistoriquePieces, DeposerPieceAdmin, VisionneusePiece, EtatKbis, NomEtEntreprise, NomRegistre, CorrigerNom, DecisionDossier, BlocDecision, ApercuEmail, PhotoApporteur, PhotoAgrandissable}.tsx` |
| 4   | `C/fiche/{BlocsFiche, BlocAvenant, ChangerRegimeTva, LienArchive}.tsx`                                                                                                                                                         |
| 5   | `C/fiche/{RelevesMensuels, BoutonRectificatif, BlocPageEquipe, HistoriqueEmails, MessagesRecus, BlocRendezVousCalendly, FinDeVieEtVigilance, RetraitDuReseau, DocumentsRemis}.tsx`                                             |
| 6   | `P/commissions/{page, journal/page}.tsx`, `C/commissions/*`, `C/CommandeAAttribuer.tsx`                                                                                                                                        |
| 7   | `P/entreprises/**/page.tsx`, `C/entreprises/*`                                                                                                                                                                                 |
| 8   | `P/releves/**/page.tsx`, `C/releves/*`, `P/challenges/**`, `C/challenges/*`                                                                                                                                                    |
| 9   | `P/changements-de-compte/**/page.tsx`, `P/reprise-empreintes-iban/page.tsx`, `P/registre/page.tsx`, `P/modeles-emails/page.tsx`, `C/modeles/*`, `revalidatePath` de 3 fichiers `F/actions-*`                                   |
| 10  | nouveaux tests, `C/LISEZ-MOI.md`, ajout dans `tests/e2e/a11y-admin.spec.ts`                                                                                                                                                    |

**Fichiers qu'aucun lot ne touche :**

- les routes (`route.ts`) ;
- `F/**`, hormis les 3 chemins du lot 9 ;
- `prisma/**` ;
- `src/lib/admin-nav.ts` ;
- `AA` (touché par #2867).

**Ordre conseillé :**

1. lot 0 ;
2. en parallèle : lots 1 et 3 (après #2867 et #2869), puis lots 4, 5, 6, 7, 8 et 9 ;
3. lot 2 ;
4. lot 10.

## 7. Ce qui n'a pas été vérifié

- **`node_modules` est absent de la session de conception.** Il n'a donc pas été possible de :
  - lire la documentation Next 16 (`revalidatePath` avec groupes de routes, lecture du segment actif
    dans un layout serveur) ;
  - mesurer le poids actuel des `page-*.js` apporteurs.

  Les lots 0, 2 et 9 commencent par ces lectures et ces mesures.

- **Paramètre d'URL de `changements-de-compte/nouvelle`** : le nom exact du paramètre qui
  pré-remplit l'apporteur n'a pas été lu ligne à ligne (lot 2).
- **Rendu réel** : aucune capture n'a été faite de l'état actuel. Le lot 10 produit les captures
  après refonte ; une capture « avant » peut être prise par le lot 0 avec la même suite.
