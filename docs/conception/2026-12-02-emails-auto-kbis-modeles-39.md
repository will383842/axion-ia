# Espace apporteurs — Kbis automatique, garde de contresignature, e-mails tracés et modifiables (#39)

> **Conception seule, aucun code.** Routine du 2026-12-02, base `origin/main` @ `4a8e58e2`.
> Exigences de Will du 02/12, reprises à la lettre en §1.
>
> ⚠️ **La branche `feat/apporteurs-pieces-a-renvoyer-kbis-39` n'existait pas sur `origin`
> au moment de ce travail** (`git fetch` : _couldn't find remote ref_). Ce plan part donc de
> `main` et **définit l'interface de raccord** avec elle (§6, PR 6) au lieu de la lire. À
> relire dès qu'elle est poussée : la zone de recouvrement est l'e-mail MANUEL « pièces à
> renvoyer + Kbis ».

---

## 1. Exigences (02/12) et où chacune est traitée

| #   | Exigence de Will                                                                                                                                                                                                                                       | Traitée par                                     |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------- |
| 1   | SIREN non vérifiable (marqueur `CLE_REGISTRE_INDISPONIBLE`) → e-mail **automatique** à l'apporteur, lien pour déposer son Kbis ; **une seule fois** (idempotent) ; relance à proposer                                                                    | PR 1 (gabarit), PR 2 (dépôt), PR 4 (envoi auto) |
| 2   | Kbis déposé → **dans sa fiche** ; admin le juge conforme / non ; contresignature **bloquée UI + serveur** tant que Kbis non reçu ET non conforme ; Kbis conforme + case « vérifié sur le Kbis » lève _introuvable/indisponible_ seulement ; registre de nouveau OK → plus de Kbis, on rejoue `jugerAdmission` | PR 2, PR 3                                      |
| 3   | Pièces illisibles / manquantes → e-mail ; si l'admin les marque, **un seul e-mail** qui regroupe pièces + Kbis                                                                                                                                           | PR 6 (raccord avec la routine #39)              |
| 4   | **Trace de TOUS les e-mails** dans la fiche (date, objet, copie du texte) — réutiliser l'existant                                                                                                                                                       | Existe déjà ; PR 7 (compléments mineurs)        |
| 5   | **Chaque e-mail modifiable** : modèles éditables (objet + texte, variables `{prenom}` / `{lien}`), défaut dans le code ; envoi manuel = aperçu modifiable avant « Envoyer » ; ton courtois, chaleureux, un peu fun                                      | PR 1 (objet), PR 5 (modèles), PR 6              |

Contraintes transverses tenues par **toutes** les PR : lien et jeton jamais dans les logs ni
Sentry ; aucune pièce d'identité en pièce jointe (aucun des e-mails ci-dessous n'a de PJ) ;
jamais « OÜ » ni « Estonie » ; **aucun prix ni montant** dans les textes ; **aucune
migration** (cf. §3) ; tolérance de la fenêtre app ↔ worker dans les deux sens (AGENTS.md,
« DEUX conteneurs » et D8b).

---

## 2. État des lieux (ce qui existe déjà et qu'on réutilise)

### 2.1 Le marqueur « registre muet »

- `src/features/apporteurs-reseau/signature-regles.ts:142` — `CLE_REGISTRE_INDISPONIBLE = "_registre_indisponible"`, stocké **dans le JSON `declarations`** (pas de colonne).
- Posé par `enregistrerActivite` (`donnees.ts:409-417`) quand l'étape 2 du dossier n'a pas eu de
  réponse exploitable du registre (`src/app/apporteur/dossier/[id]/[jeton]/actions.ts:206-219`).
  🔴 **Le marqueur ne distingue pas « introuvable » de « indisponible »** : les deux posent la
  même date ISO.
- Relu à la signature (`signature.ts:135-155`) : si le registre répond, `jugerAdmission` est
  rejoué (refus possible) ; **mais le marqueur n'est jamais retiré**.
- Affiché dans la fiche console : `apporteurs/[id]/page.tsx:271` (« Registre indisponible :
  vérifier le SIREN, l'activité et le NAF à la main »).
- 🐞 **Défaut trouvé** : `enregistrerDeclarations` (`donnees.ts:541-560`) réécrit `declarations`
  à la signature et ne préserve **que** `_registre_indisponible`. Toute autre clé technique
  `_…` que ce plan ajouterait serait **effacée à la signature**. Corrigé en PR 2 (préserver
  toutes les clés qui commencent par `_`).

### 2.2 La garde de contresignature

- `verification.ts:180-222` — `sirenAContresigner` / `controleRegistre` : SIREN absent ou
  invalide → refus ; SIREN d'Axion → refus ; registre `!ok` → refus (« ne répond pas » /
  « introuvable ») ; entreprise cessée / établissement fermé → refus.
- 🔴 Quand le registre répond OK, `controleRegistre` **ne rejoue pas `jugerAdmission`** (NAF
  exclu, SIREN étranger) — seul `active` est relu. Exigence 2 l'impose : PR 3.
- `preparerDecision` (`verification.ts:224`) exige déjà toutes les pièces obligatoires
  conformes (hors RC pro) ; `appliquerDecision` (`:338`) porte la case `nomVerifie` (10/10) et
  la trace dans `activityLog` — **c'est le modèle exact de la case « vérifié sur le Kbis »**.
- ⛔ `controle-registre.ts` (contrôle PÉRIODIQUE des apporteurs SOUS CONTRAT) **n'écrit jamais
  à l'apporteur**, verrouillé par `__tests__/controle-registre-sans-email-apporteur.spec.ts`.
  Ce plan **n'y touche pas** : le Kbis automatique ne concerne que l'admission (avant contrat).

### 2.3 Le Kbis comme pièce

- Le type existe déjà : `TypePieceApporteur.immatriculation` (`prisma/schema.prisma:16940`),
  libellé « Extrait d'immatriculation (Kbis ou extrait RNE) » (`regles-dossier.ts:80-86`).
  Aujourd'hui c'est une pièce de **vigilance** (après signature, seuil légal) :
  `piecesDeposables` (`signature-regles.ts:63-67`) ne l'ouvre qu'à l'état `signe`.
- 🔴 À l'état `a_verifier` (signé, en attente de contresignature) — **précisément quand le
  Kbis est exigé** — aucune pièce n'est déposable. PR 2 l'ouvre.
- Le jugement d'une pièce existe : `jugerPiece` (`verification.ts:76`) + `jugerPieceAction`
  (`actions-apporteurs.ts`), motifs `MOTIFS_A_RETRANSMETTRE` (illisible, périmé, pas au bon
  nom, incomplet, à remplacer). Un `immatriculation` conforme **sert aussi la vigilance**
  (`piecesVigilanceValides`, `commissions.ts:104`) : un seul dépôt, deux usages — voulu.

### 2.4 Les e-mails

- **Tous** partent par `envoyer()` (`envois.ts`), qui s'arrête pour une fiche retirée, ajoute le
  lien d'espace, et enfile avec un `jobId` d'idempotence. `dejaEnvoye(jobId)` (`commissions.ts:256`)
  lit `EmailLog` : c'est le garde « une fois » des autres relances (vigilance, rappels J+3/J+7).
- **Texte modifiable avant envoi : existe déjà** pour 7 gabarits
  (`GABARITS_TEXTE_MODIFIABLE`, `apporteur-demarrage.tsx:1389`) : `texteParDefaut()` + champ de
  charge `texteLibre` (validé par `texte-libre-reseau.ts`, rendu échappé, jamais un lien), et
  `ApercuEmail.tsx` (« Modifier le texte » / « Revenir au texte d'origine »).
- **L'objet n'est modifiable nulle part** : `renderEmailTemplate` (`templates/index.tsx:956`)
  prend toujours `tpl.subject(locale, payload)`.
- **Aucun stockage de modèles d'e-mail modifiables** n'existe (ni `ContentTemplate`, ni
  `EdGabarit` ne servent à ça). En revanche la table clé/valeur **`Setting`**
  (`schema.prisma:1699`, `key` / `value Json` / `updatedBy`) est déjà lue par d'autres modules
  (`interrupteur-allume.ts`, `reponse-poste-pourvu.ts`) : **elle héberge les modèles sans
  migration**.

### 2.5 La trace des e-mails dans la fiche (exigence 4)

**Elle existe et couvre déjà l'exigence** — à réutiliser, pas à refaire :

- `lireHistoriqueEmailsApporteurDetail` (`requetes-console.ts:545`) lit `EmailLog` **par
  adresse** de l'apporteur (dossier + candidature d'origine), donc capte tout e-mail qui lui
  est adressé, quel que soit l'`entityType`.
- `HistoriqueEmails.tsx` → `EmailsEnvoyesDeLaFiche` : date, objet, statut, et « **Voir la copie
  exacte** » (`EmailsEnvoyesDeLaFiche.tsx:145`) qui ouvre `EmailLogContent` (objet + HTML +
  **texte** tels que rendus par le worker, liens personnels **masqués** par
  `masquerSecretsEmail`, PJ réduites à leurs noms ; conservation 12 mois).
- Conséquence : tout nouvel e-mail de ce plan, parce qu'il passe par `envoyer()` →
  `enqueueEmail` → worker, **apparaît dans la fiche sans rien coder**. Et comme la copie est
  celle **rendue par le worker**, elle montre l'objet et le texte **réellement envoyés**
  (modèle modifié compris, ou texte par défaut si un ancien worker a ignoré un champ).

---

## 3. Données : aucune migration

| Besoin                                    | Où                                                                                                    | Pourquoi pas de colonne                                                      |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Raison du registre muet                   | `declarations._registre_raison` = `"indisponible"` \| `"introuvable"` (à côté du marqueur existant)     | même convention que le marqueur (D10) ; lu seulement pour le libellé          |
| Kbis reçu / jugé                          | `PieceApporteur` type `immatriculation` (statut `deposee` / `conforme` / `a_retransmettre`)            | le type existe déjà                                                          |
| Kbis demandé / relancé (une fois)         | `EmailLog.jobId` = `apporteur-kbis-<id>` et `apporteur-kbis-relance-<id>` (+ `dejaEnvoye`)              | même garde que vigilance / rappels ; BullMQ déduplique aussi sur le `jobId`  |
| Case « vérifié sur le Kbis »              | `activityLog` à la contresignature (comme `nomVerifie`)                                               | c'est un acte daté de Williams, pas un état du dossier                       |
| Modèles d'e-mail modifiés                 | `Setting` clé `apporteurs.modele-email.<gabarit>` → `{ objet, texte, majAt }`, `updatedBy` = admin      | table existante ; absent = défaut du code                                    |

Si une migration paraissait un jour indispensable (ex. historiser chaque version d'un
modèle), elle serait **additive, posée seule en premier**, colonnes nullables (AGENTS.md).
Rien dans ce plan ne l'exige : l'historique des modifications d'un modèle va dans
`activityLog`.

---

## 4. Décisions de conception

### 4.1 Déclenchement automatique (exigence 1)

**Recommandé : une étape du passage HORAIRE du worker** (`apporteur-crons`, job
`reseau-facturation` déjà lancé toutes les heures, `apporteur-crons-worker.ts:70`), module
neuf `kbis-auto.ts`, qui :

1. liste les dossiers en `dossier_en_cours` / `a_completer` / `a_verifier` portant le marqueur,
   non retirés, sans `immatriculation` déposée ou conforme ;
2. **relit le registre** (même appel que l'étape 2) : s'il répond OK → retire le marqueur et
   `_registre_raison`, rejoue `jugerAdmission` (un refus n'envoie rien et laisse la décision
   à Williams via la fiche) et **n'envoie rien** ;
3. sinon, si `!dejaEnvoye("apporteur-kbis-<id>")` → `envoyer({ gabarit: "apporteur-kbis-a-deposer", jobId: "apporteur-kbis-<id>", … })`.

Pourquoi pas un envoi immédiat depuis l'action de l'étape 2 : (a) un registre qui renvoie
un 429 ou une panne de 5 minutes ferait partir une demande de Kbis à tort — et elle ne part
**qu'une fois** ; (b) le passage horaire rattrape aussi un enfilage raté côté app ; (c) le
worker est le seul à lire l'état réel. Délai maximal : 1 h — « dès que » en pratique.

**Interrupteur** `APPORTEURS_KBIS_AUTO` (absent = éteint, même patron que
`interrupteur-rendez-vous.ts`), lu dans le worker. Allumé par Will une fois PR 1 et PR 4 en
ligne ; c'est ensuite sans intervention humaine.

### 4.2 Relance

Une relance **unique** à **J+7** de la demande (`apporteur-kbis-relance-<id>`, même gabarit,
`relance: 1` dans la charge — patron de `dossierRappel`), seulement si toujours rien de
déposé ni de conforme et si le registre est toujours muet. Pas de seconde relance :
au-delà, la fiche affiche « Kbis demandé le …, relancé le … » et Williams décide.

### 4.3 Garde de contresignature (exigence 2) — table de vérité

`controleRegistre` devient (fonction PURE `verdictRegistreKbis` dans un nouveau
`regles-kbis.ts`, l'appel réseau reste dans `verification.ts`) :

| Situation                                                       | Kbis                                     | Résultat                                                                                          |
| --------------------------------------------------------------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------- |
| SIREN absent / invalide                                         | indifférent                              | ⛔ refus (inchangé)                                                                                |
| SIREN = celui d'Axion                                           | indifférent                              | ⛔ refus (inchangé)                                                                                |
| Registre OK, entreprise cessée / établissement fermé            | indifférent                              | ⛔ refus (inchangé — **le Kbis ne lève jamais ça**)                                                |
| Registre OK, `jugerAdmission` refuse (étranger, NAF exclu…)     | indifférent                              | ⛔ refus avec le libellé `LIBELLE_REFUS_ADMISSION` (**nouveau**)                                    |
| Registre OK et admis                                            | indifférent                              | ✅ autorisé ; marqueur + raison **retirés** ; plus de Kbis exigé                                    |
| Registre introuvable / indisponible                             | aucun dépôt                              | ⛔ « Kbis non reçu : la demande est partie le … » (ou « pas encore partie »)                        |
| idem                                                            | déposé, non jugé / à retransmettre       | ⛔ « Kbis reçu : jugez-le dans Pièces » / « Kbis à retransmettre »                                  |
| idem                                                            | **conforme**, case non cochée            | ⛔ « Cochez “J'ai vérifié sur le Kbis : SIREN, dénomination, entreprise en activité, extrait de moins de 3 mois” » |
| idem                                                            | **conforme** + case cochée               | ✅ autorisé ; `activityLog` « contresignature sur Kbis (registre introuvable / indisponible) »      |

**Serveur** : `preparerDecision` (aperçu) et `appliquerDecision` (écriture) appellent tous deux
la garde ; `appliquerDecision` reçoit `confirmation.kbisVerifie`, revérifié côté serveur
(comme `nomVerifie`). **UI** : `DecisionDossier.tsx` affiche le motif et désactive
« Contresigner et envoyer le contrat » (`envoiBloque`) ; la case n'apparaît que si le Kbis
est conforme et le registre muet. La fiche affiche un encart « Kbis » (non demandé / demandé
le … / relancé le … / reçu le …, à juger / conforme / à retransmettre).

### 4.4 Modèles d'e-mail modifiables (exigence 5)

- **Défaut dans le code** : `COPY_DEMARRAGE` + `texteParDefaut()` restent la source ; un
  modèle stocké n'est qu'une surcharge (`objet`, `texte`). « Revenir au modèle d'origine » =
  supprimer la ligne `Setting`.
- **Variables** : `{prenom}` et `{lien}` (et rien d'autre ; une variable inconnue, ex.
  `{prénom}`, est **refusée à l'enregistrement** avec un message clair).
  - `{prenom}` est remplacé **à l'enfilage** par une fonction pure `remplirModele()`.
  - 🔒 `{lien}` **n'insère jamais d'URL dans le texte** : le texte libre est rendu en texte et
    « aucun lien n'est fabriqué à partir de lui » (`texte-libre-reseau.ts`). Un paragraphe qui
    ne contient que `{lien}` **place le bouton** à cet endroit ; `{lien}` au milieu d'une phrase
    devient « le bouton ci-dessous ». L'URL (avec jeton) ne vit que dans le `href` du bouton
    (`ctaSecret`), jamais dans `Setting`, jamais dans un log.
- **Résolution** : dans `envoyer()` (`envois.ts`, chargé par l'app ET le worker) : si la charge
  n'a pas de `texteLibre`/`objetLibre` posés à la main, le modèle stocké s'applique. Ainsi les
  envois **automatiques** suivent le modèle, et un envoi **manuel** part de ce modèle dans
  l'aperçu, modifiable avant « Envoyer ».
- **Objet** : nouveau champ de charge `objetLibre`, lu par `renderEmailTemplate` pour les
  gabarits `apporteur-*` modifiables. Un worker ancien l'ignore → l'objet par défaut part, et
  la copie de la fiche le montre tel quel (trace fidèle).
- **Console** : page « Modèles d'e-mails » sous `/[adminPrefix]/apporteurs/modeles-emails` :
  liste des gabarits modifiables, objet + texte, aperçu exact (`apercuMasque` sur une charge
  d'exemple, celle du catalogue), « Enregistrer », « Revenir au modèle d'origine ». Droit :
  `exigerAdmin`. Chaque enregistrement → `activityLog` (gabarit, auteur, date ; le texte du
  modèle n'est pas une donnée personnelle).
- **Périmètre** : les 7 gabarits déjà modifiables + les nouveaux de ce plan. Les e-mails de
  sécurité du compte bancaire (`GABARITS_COMPTE_BANCAIRE_LISTE`) **restent non modifiables**
  (plan §6.1 du changement d'IBAN) ; les autres gabarits apporteurs entrent dans la liste au fil
  de PR ultérieures, un par un (chacun demande son `texteParDefaut`) — point à trancher P6.

### 4.5 Textes proposés (dans la continuité de `COPY_DEMARRAGE`)

Le gabarit ajoute « Bonjour {prenom}, », le bouton, la signature « fondateur-court » et le pied
RGPD, comme les autres. Aucun montant, aucune mention de pays.

**`apporteur-kbis-a-deposer` — demande (automatique)**

- Objet : **« Votre dossier d'apporteur : un Kbis et on repart »**
- Aperçu : « Le registre public ne nous a pas encore confirmé votre entreprise : un extrait Kbis suffit. »
- Texte :

  > Merci pour votre dossier ! En vérifiant votre entreprise, nous sommes tombés sur un
  > registre public un peu taiseux : il ne nous a pas (encore) confirmé votre numéro SIRET.
  > Rien d'inquiétant : c'est fréquent pour une activité toute neuve, ou quand le registre
  > fait une pause.
  >
  > Pour avancer sans attendre, il nous suffit d'un extrait Kbis ou d'un extrait RNE de moins
  > de 3 mois (gratuit sur data.inpi.fr), en PDF ou en photo bien lisible.
  >
  > {lien}
  >
  > Il arrive directement dans votre dossier, et nous reprenons la vérification dès
  > réception. Merci !

- Bouton : « Déposer mon Kbis »

**Relance (J+7, même gabarit, `relance: 1`)**

- Objet : **« Petit rappel : votre Kbis »**
- Texte :

  > Petit rappel amical : votre dossier d'apporteur attend toujours un extrait Kbis ou RNE de
  > moins de 3 mois. Le registre public ne nous a toujours pas confirmé votre entreprise, et ce
  > document est la seule pièce qui nous manque pour avancer de notre côté.
  >
  > {lien}
  >
  > Si vous avez une question, répondez simplement à ce message.

**Groupé pièces + Kbis (manuel, PR 6 — formulation à aligner sur le gabarit de la routine #39)**

- Objet : **« Votre dossier d'apporteur : quelques documents à reprendre »**
- Texte :

  > Merci pour votre dossier ! Avant de contresigner votre contrat, quelques documents sont à
  > reprendre :
  >
  > • RIB : illisible
  > • Extrait Kbis ou RNE de moins de 3 mois : le registre public n'a pas pu confirmer votre entreprise
  >
  > {lien}
  >
  > Deux minutes suffisent, et nous reprenons la vérification dès réception.

  (Les puces sont générées par le gabarit à partir des pièces marquées, comme
  `piecesARetransmettre` aujourd'hui ; elles restent sous le texte réécrit.)

---

## 5. Fenêtre app ↔ worker (obligatoire, AGENTS.md)

- **Nouveau nom de gabarit** `apporteur-kbis-a-deposer` : livré **au worker d'abord** (PR 1, sans
  émetteur), et son émetteur (PR 4) est **dans le worker lui-même** — l'app ne l'émet jamais.
  Il porte quand même `gabaritRepli: "apporteur-dossier-a-completer"` et une charge
  compatible avec ce repli (`contactName`, `dossierUrl`, `piecesARetransmettre: ["Extrait
  Kbis ou RNE de moins de 3 mois"]`), pour un rerun tardif sur un worker antérieur.
- **`objetLibre`** : ajouté au rendu en PR 1 ; un worker antérieur l'ignore (objet par défaut).
  Aucune perte, aucune erreur.
- **Garde de contresignature (PR 3)** : app seulement. Aucun contrat de charge.
- **Clés `_…` de `declarations`** : la préservation à la signature (PR 2) doit être en ligne
  **avant** toute écriture d'une nouvelle clé (`_registre_raison`, PR 2 dans le même commit,
  écrite par l'app ; lue seulement pour un libellé, absente = « indisponible ou introuvable »).

---

## 6. Plan en PR courtes

Chaque PR : brouillon pendant le travail, « prête » une fois (AGENTS.md, CI-LOT1). Aucune ne
touche au build SSG, au bundle public, ni aux budgets Web Vitals (console admin et e-mails).

### PR 1 — Gabarit Kbis + objet modifiable (worker d'abord, sans émetteur)

Fichiers :

- `src/lib/email/templates/apporteur-demarrage.tsx` — `COPY_DEMARRAGE.kbisADeposer` (+ variante
  relance), `apporteurKbisADeposerSubject`, `ApporteurKbisADeposerEmail` (bouton positionnable
  par `{lien}`), cas dans `texteParDefaut`, ajout à `GABARITS_TEXTE_MODIFIABLE`.
- `src/lib/email/templates/objet-libre-reseau.ts` (neuf, pur) — `validerObjetLibre` (≤ 150
  caractères, une ligne, caractères de contrôle retirés), `remplirModele(texte, { prenom })`,
  `variablesInconnues(texte)`.
- `src/lib/email/templates/index.tsx` — entrée `TEMPLATES`, et `objetLibre` honoré pour les
  gabarits `apporteur-*` modifiables (`:956`).
- `src/server/queue/types.ts` — `EmailJobName`.
- `src/server/email/outbox-policy.ts` — libellé « Apporteur : Kbis à déposer ».
- `src/server/email/apercu/catalogue.ts` — charge d'exemple.
- `src/features/apporteurs-reseau/envois.ts` — `GabaritApporteur`, `GABARITS_APPORTEUR`,
  `GABARITS_VERS_L_APPORTEUR` (pour l'arrêt « fiche retirée » et le lien d'espace).

Tests :

- `src/lib/email/templates/__tests__/apporteur-kbis-a-deposer.spec.tsx` — rendu par défaut et
  relance ; bouton présent avec `ctaSecret` ; aucun montant (`/\d[\d\s]*\s?€/`), aucun « OÜ »
  ni « Estonie » ; aucune pièce jointe ; `{lien}` seul → bouton à cet endroit ; `{lien}` en
  phrase → « le bouton ci-dessous », jamais d'URL dans le texte.
- `src/lib/email/templates/__tests__/objet-libre-reseau.spec.ts` — validation, `{prenom}`
  remplacé, `{prénom}` / `{nom}` refusés, `objetLibre` ignoré pour un gabarit non modifiable.
- Le catalogue existant (`server/email/apercu/catalogue.spec.ts`) et
  `email-worker-gabarit-inconnu.spec.ts` doivent rester verts (nom littéral, gabarit connu).

### PR 2 — Le Kbis se dépose, et les clés techniques survivent à la signature

Fichiers :

- `src/features/apporteurs-reseau/donnees.ts` — `enregistrerDeclarations` (`:541`) préserve
  **toutes** les clés `_…` ; `enregistrerActivite` (`:409`) écrit aussi `_registre_raison`
  et la retire avec le marqueur.
- `src/app/apporteur/dossier/[id]/[jeton]/actions.ts` — passe la raison (`introuvable` /
  `indisponible`) ; `deposerPieceAction` (`:267`) admet `immatriculation` quand le Kbis est
  exigé.
- `src/features/apporteurs-reseau/signature-regles.ts` — `piecesDeposables(etat, { kbisExige })` :
  `modifiable` → + `immatriculation` ; `a_verifier` → `["immatriculation"]` seulement ;
  `kbisExige(declarations)` (pur).
- `src/features/apporteurs-reseau/signature.ts` (`:135-155`) — registre OK à la signature →
  retirer marqueur + raison (exigence « plus de Kbis exigé »).
- `src/app/apporteur/dossier/[id]/[jeton]/DepotPiece.tsx`, `DossierEnLigne.tsx`, `textes.ts` —
  encart « Ajoutez votre extrait Kbis » à l'étape 3 et sur la page « en vérification ».

Tests :

- `src/features/apporteurs-reseau/__tests__/declarations-cles-techniques-survivent.spec.ts` —
  signature après `_registre_raison` : la clé reste.
- `src/features/apporteurs-reseau/__tests__/kbis-deposable.spec.ts` — table `piecesDeposables`
  (modifiable/a_verifier/signe × marqueur oui/non) ; `a_verifier` sans marqueur → rien.
- `src/app/apporteur/dossier/[id]/[jeton]/kbis-depot-action.spec.ts` — dépôt refusé sans
  marqueur, accepté avec ; Sentry ne reçoit ni jeton ni nom de fichier.
- Compléter `donnees-corrections.spec.ts` (raison posée / retirée).

### PR 3 — Garde de contresignature Kbis (serveur + UI)

Fichiers :

- `src/features/apporteurs-reseau/regles-kbis.ts` (neuf, pur) — `verdictRegistreKbis({ siren,
  registre, kbis, kbisVerifie })` → `{ blocage | null, leverMarqueur, motifKbis }` ; libellés.
- `src/features/apporteurs-reseau/verification.ts` — `controleRegistre` (`:188`) utilise le
  verdict, lit la pièce `immatriculation` courante, rejoue `jugerAdmission` sur registre OK et
  retire le marqueur ; `preparerDecision` / `appliquerDecision` portent `kbisVerifie` ; trace
  `activityLog` comme `nomVerifie`.
- `src/features/apporteurs-reseau/actions-apporteurs.ts` — `appliquerDecisionAction` reçoit
  `kbisVerifie` ; `apercuDecisionAction` rend `etatKbis` pour l'UI.
- `src/components/admin/apporteurs/fiche/DecisionDossier.tsx` — case « J'ai vérifié sur le Kbis… »,
  bouton bloqué avec le motif.
- `src/components/admin/apporteurs/fiche/EtatKbis.tsx` (neuf) + `apporteurs/[id]/page.tsx`
  (`:271`) — encart d'état remplaçant le bandeau actuel quand le Kbis est en jeu.

Tests :

- `src/features/apporteurs-reseau/__tests__/regles-kbis.spec.ts` — **toute la table §4.3**,
  ligne par ligne (dont : Kbis conforme + case ne lève **jamais** cessée / fermée / SIREN
  invalide / SIREN Axion / NAF exclu).
- `src/features/apporteurs-reseau/__tests__/contresigner-kbis.spec.ts` — `appliquerDecision`
  refuse sans case même si l'UI l'envoie ; refuse un Kbis `deposee` ; accepte conforme + case ;
  `activityLog` écrit ; registre redevenu OK → marqueur retiré, pas de Kbis exigé ; registre OK
  mais NAF exclu → refus.
- `src/components/admin/apporteurs/fiche/__tests__/decision-dossier-kbis.spec.tsx` — bouton
  désactivé et motif visible.
- Garder verts `contresigner-nom-registre.spec.ts`, `contresignature-cle-sous-prefixe-verrouillable.spec.ts`.

### PR 4 — Envoi automatique + relance (worker)

Fichiers :

- `src/features/apporteurs-reseau/kbis-auto.ts` (neuf, **sans `server-only`**) —
  `passerKbisAuto(maintenant)` : sélection, relecture registre, envoi idempotent, relance J+7
  unique ; plafond par passage (ex. 50) ; journaux : **identifiants et compteurs seulement**.
- `src/features/apporteurs-reseau/interrupteur-kbis-auto.ts` (neuf) — `APPORTEURS_KBIS_AUTO`.
- `src/server/queue/workers/apporteur-crons-worker.ts` — appel dans la branche
  `reseau-facturation` (horaire), isolé par `try/catch` + `captureWorkerError` (sans charge).
- `docs/guides-reseau-interrupteurs.md` — l'interrupteur, sa mise en route.

Tests :

- `src/features/apporteurs-reseau/__tests__/kbis-auto.spec.ts` — un seul envoi sur deux
  passages ; registre revenu → rien et marqueur retiré ; Kbis déjà déposé → rien ; fiche
  retirée / refusée / signée → rien ; relance à J+7 une fois, jamais à J+14 ; interrupteur
  éteint → rien.
- `src/features/apporteurs-reseau/__tests__/kbis-auto-sans-secret-dans-les-logs.spec.ts` —
  espionne `console.*` et Sentry : aucune URL, aucun jeton, aucune adresse.
- Le verrou `le-worker-n-importe-pas-server-only.spec.ts` doit couvrir `kbis-auto.ts`.

### PR 5 — Modèles d'e-mails modifiables dans la console

Fichiers :

- `src/features/apporteurs-reseau/modeles-emails.ts` (neuf, worker-safe) — lire / écrire /
  réinitialiser un modèle dans `Setting` ; `appliquerModele(envoi)`.
- `src/features/apporteurs-reseau/envois.ts` — `envoyer()` applique le modèle si la charge n'a
  ni `texteLibre` ni `objetLibre`.
- `src/features/apporteurs-reseau/apercu-envoi.ts` — l'aperçu part du modèle ; rend aussi
  `objetDefaut`.
- `src/features/apporteurs-reseau/actions-modeles-emails.ts` (neuf) — actions `exigerAdmin`.
- `src/app/[locale]/(admin)/[adminPrefix]/apporteurs/modeles-emails/page.tsx` (neuf) +
  `src/components/admin/apporteurs/modeles/ModelesEmails.tsx` (neuf).
- `src/components/admin/apporteurs/fiche/ApercuEmail.tsx` — champ « Objet » modifiable à côté
  de « Modifier le texte » (envois manuels) ; `DecisionDossier.tsx` transmet `objet`.

Tests :

- `src/features/apporteurs-reseau/__tests__/modeles-emails.spec.ts` — absent = défaut ;
  enregistré = appliqué aux envois auto ; un `texteLibre` manuel l'emporte ; variable inconnue
  refusée ; réinitialiser supprime la ligne ; `activityLog` écrit.
- `src/features/apporteurs-reseau/__tests__/modeles-emails-jamais-de-lien.spec.ts` — aucune
  URL ni jeton n'entre dans `Setting` ; `{lien}` ne devient jamais une URL dans le texte.
- `src/components/admin/apporteurs/modeles/__tests__/modeles-emails.spec.tsx` — édition,
  aperçu, retour au modèle d'origine.
- Garder verts `apporteur-texte-libre.spec.tsx` et les gardes d'admin.

### PR 6 — Raccord avec la routine #39 : un seul e-mail pièces + Kbis

À écrire **après** fusion de `feat/apporteurs-pieces-a-renvoyer-kbis-39`. Règle :

- quand l'admin marque des pièces « à retransmettre » et que le Kbis est exigé (marqueur) et
  ni déposé ni conforme, l'e-mail manuel de la routine #39 porte **aussi** la ligne Kbis : un
  seul e-mail, aperçu modifiable (objet + texte), « Envoyer » ;
- cet envoi manuel **vaut demande de Kbis** : `kbis-auto.ts` saute un dossier dont la demande
  est déjà partie par l'e-mail groupé (garde : `dejaEnvoye` sur le `jobId` de l'e-mail groupé,
  ou une clé `_kbis_demande_at` posée à l'envoi — à aligner sur ce que la routine #39 a écrit) ;
- si la routine #39 a déjà sa propre ligne Kbis : ne rien dupliquer, seulement brancher la
  garde d'idempotence et le modèle modifiable.

Tests : `__tests__/email-groupe-pieces-et-kbis.spec.ts` — pièces seules → pas de ligne Kbis ;
pièces + Kbis → une ligne Kbis, un seul `enqueueEmail` ; passage auto suivant → aucun envoi.

### PR 7 — Trace : compléments mineurs (facultative)

L'historique existe (§2.5). Compléments sans migration :

- libellés lisibles accentués pour les nouveaux gabarits dans `libelle-gabarit.ts` (« Kbis à
  déposer » au lieu de « Kbis a deposer », utilisé quand la copie est absente) ;
- badge « automatique » dérivé du préfixe de `jobId` (`apporteur-kbis-`) dans
  `EmailsEnvoyesDeLaFiche` ;
- test `__tests__/historique-emails-kbis.spec.ts` : un e-mail Kbis envoyé apparaît dans la fiche
  avec date, objet réel et lien « Voir la copie exacte ».

**Ordre de fusion** : PR 1 → PR 2 → PR 3 → PR 4 (interrupteur éteint) → allumage par Will →
PR 5 → PR 6 (après la routine #39) → PR 7. PR 3 et PR 5 sont indépendantes entre elles.

---

## 7. Points à trancher (avec recommandation)

| #   | Question                                                                                     | Recommandation                                                                                                                                                                                               |
| --- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| P1  | Envoi immédiat (à l'étape 2) ou passage horaire avec relecture du registre ?                   | **Passage horaire** (≤ 1 h) : évite une demande unique gâchée par une panne de 5 min, rattrape les ratés. Si Will veut l'immédiat strict : enfilage à l'étape 2 **en plus**, même `jobId`, le passage horaire restant le filet. |
| P2  | Relance : combien, quand ?                                                                   | **Une seule, à J+7**, si rien déposé et registre toujours muet. Ensuite la fiche le montre, Williams décide.                                                                                                     |
| P3  | Dossiers DÉJÀ marqués avant la mise en route (rattrapage) ?                                   | Les dossiers `a_verifier` **oui** (ils sont bloqués de toute façon) ; `dossier_en_cours` / `a_completer` marqués depuis plus de 60 jours **non**. Avant l'allumage, compter ces dossiers (requête lecture seule) et les donner à Will. |
| P4  | Âge maximal du Kbis ?                                                                        | **Moins de 3 mois**, vérifié par Williams (dans la case), pas de date saisie par l'apporteur (évite une saisie de plus ; le Kbis porte sa date).                                                                 |
| P5  | Prévenir Williams quand un Kbis arrive ?                                                     | Oui, par l'alerte interne existante (`alerte-interne.ts`, une fois par dépôt), sans lien ni nom de fichier ; le Kbis est de toute façon visible dans « Pièces » de la fiche.                                    |
| P6  | Quels e-mails deviennent modifiables par modèle ?                                            | PR 5 : les 7 déjà modifiables + Kbis. Puis, gabarit par gabarit, ceux qui s'adressent à l'apporteur et ne portent ni montant ni donnée de sécurité ; **jamais** les e-mails du compte bancaire.                  |
| P7  | `{lien}` dans le texte : URL visible ou bouton ?                                              | **Bouton seulement** (l'URL porte un jeton : elle ne doit être ni dans le texte, ni dans `Setting`, ni dans la copie non masquée).                                                                               |
| P8  | Le Kbis conforme lève-t-il aussi l'alerte « nom absent du registre » (`alerteNom`) ?          | Non : registre muet → pas d'alerte nom (aucune donnée à comparer) ; la case Kbis inclut « la personne qui signe figure sur le Kbis ». Rien de plus à cocher.                                                      |
| P9  | Contrôle périodique (`controle-registre.ts`) : envoyer aussi un Kbis aux apporteurs sous contrat ? | **Non** dans ce chantier : son verrou « aucun e-mail à l'apporteur » est une décision antérieure de Will ; à rediscuter séparément.                                                                              |

---

## 8. Vérifications de fin de chantier

- `pnpm typecheck`, `pnpm lint`, `pnpm test` (unitaires ci-dessus) ; aucun changement de
  bundle public (`pnpm bundle:check` inchangé hors bucket admin).
- Recette sur une fiche de test : registre forcé muet → e-mail Kbis dans l'heure, visible dans
  « Historique des e-mails » avec la copie exacte ; second passage → rien ; dépôt du Kbis →
  pièce visible, contresignature bloquée ; jugé conforme → case → contresignature OK et trace
  `activityLog` ; modèle modifié dans la console → le prochain e-mail auto porte l'objet et le
  texte modifiés.
- Grep de garde sur les diffs : aucun `€`, aucun « OÜ » / « Estonie », aucun `console.*` /
  `Sentry` avec une URL, un jeton ou une adresse.
