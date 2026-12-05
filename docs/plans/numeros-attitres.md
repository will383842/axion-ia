# Numéros attitrés — un numéro lisible pour chaque personne ou organisation

> **Statut : conception seulement.** Aucun code, aucune migration dans cette PR.
> Dépôt public : tous les exemples ci-dessous sont fictifs.
> Rédigé le 2026-12-05, à partir d'une lecture du code de `main` (commit `0381ea72`).
> Je n'ai pas eu accès à la base de production : tout chiffre de volume est une hypothèse, marquée comme telle.

## 1. Ce que l'on veut (décisions du dirigeant)

Chaque personne ou organisation reçoit **un numéro lisible, automatique, unique, jamais modifié, jamais réutilisé**.

| Rôle      | Préfixe    | Exemple fictif  | Remarque                                                 |
| --------- | ---------- | --------------- | -------------------------------------------------------- |
| Client    | `AXI-CLI-` | `AXI-CLI-005`   | **Déjà en place.** Les numéros existants ne bougent pas. |
| Apporteur | `AXI-APT-` | `AXI-APT-00001` | Surtout pas `AXI-APP-` (série des autofactures).         |
| Formateur | `AXI-FOR-` | `AXI-FOR-00001` |                                                          |
| Stagiaire | `AXI-STA-` | `AXI-STA-00001` |                                                          |
| Candidat  | `AXI-CAN-` | `AXI-CAN-00001` |                                                          |
| Prospect  | `AXI-PRO-` | `AXI-PRO-00001` |                                                          |

Règles : 5 chiffres au moins, la largeur grandit toute seule au-delà de 99 999 ; « professionnel / particulier » est une **étiquette** sur la fiche, jamais dans le numéro ; une personne à plusieurs rôles a **plusieurs fiches reliées** (un numéro par rôle, pas de fusion) ; les fiches existantes sont numérotées **par ordre d'arrivée**, rien n'est effacé ; recherche par numéro dans la console ; numéro visible sur les fiches, les e-mails et les documents ; **on commence par les apporteurs**.

## 2. Ce que le code fait déjà (vérifié)

### 2.1 Le numéro client existe, et il a sa mécanique

- `Client.numero` : `String @unique @db.VarChar(40)`, format `AXI-CLI-NNN` **sans millésime**, trois chiffres au moins (`prisma/schema.prisma`, modèle `Client`).
- Alloué **dans la transaction de création** par `creerOuRetrouverClient` (`src/server/qualiopi/crm/porte-client.ts`), avec verrous consultatifs sur le SIREN et les e-mails, puis `nextNumero` = **borne haute + 1** (`src/server/qualiopi/numbering/allocate.ts`), rejouée sur collision (`withNumberRetry`).
- Un registre en ajout seul, **`numeros_emis`** (ADR 0059), reçoit chaque numéro par déclencheur ; `nextNumero` prend le maximum « table + registre », donc supprimer une ligne ne libère pas son numéro.
- Le format est connu à plusieurs endroits : `DOCUMENT_NUMBER_REGEX` (`CLI-\d{3,}`), `instantane-dossier.ts` (`^AXI-CLI-\d{1,10}$`, champ `axi_cli` envoyé au CRM), `getClientByNumero`, la recherche de la liste clients (`numero contains`).
- `Client.type` vaut déjà `entreprise | particulier` : c'est exactement l'étiquette « professionnel / particulier » voulue. Pour les clients il n'y a **rien à inventer**.

### 2.2 Les autres types de personnes dans le schéma

| Type                                               | Modèle                                                                     | Clé naturelle                             | Numéro aujourd'hui    | Décision proposée                                                                                |
| -------------------------------------------------- | -------------------------------------------------------------------------- | ----------------------------------------- | --------------------- | ------------------------------------------------------------------------------------------------ |
| Client (entreprise ou particulier)                 | `Client`                                                                   | SIREN, e-mails (verrous)                  | `AXI-CLI-NNN`         | Inchangé.                                                                                        |
| Apporteur                                          | `ApporteurReseau`                                                          | `emailHash` unique, `submissionId` unique | **Aucun** (UUID seul) | `AXI-APT-`. **Premier lot.**                                                                     |
| Formateur                                          | `Trainer`                                                                  | `email` unique (citext)                   | **Aucun**             | `AXI-FOR-`. Étiquette = `statut` (salarié, sous-traitant, dirigeant).                            |
| Stagiaire                                          | `Trainee`                                                                  | `email` unique (citext)                   | **Aucun**             | `AXI-STA-`. Étiquette professionnel/particulier à définir (cf. Q4).                              |
| Candidat                                           | `JobApplication` (une ligne par candidature, e-mail chiffré + `emailHash`) | `emailHash`                               | **Aucun**             | `AXI-CAN-` (cf. Q2).                                                                             |
| Prospect                                           | `ProspectionCompany` (par SIREN), `ProspectionPerson`                      | SIREN                                     | **Aucun**             | `AXI-PRO-`, **à la qualification seulement** (cf. Q3).                                           |
| Interlocuteur d'un client                          | `ClientContact`                                                            | rattaché à un `Client`                    | **Aucun**             | **Pas de numéro** : il se désigne par le numéro client.                                          |
| Contact de formulaire                              | `Submission`                                                               | `contactEmailHash`                        | **Aucun**             | **Pas de numéro** : c'est un événement, qui débouche sur un client, un apporteur ou un prospect. |
| Collaborateur / partenaire (pages équipe)          | `TeamMember` (catégories direction, apporteur, développeur, partenaire…)   | slug                                      | **Aucun**             | **Pas de numéro** : profil éditorial public, pas une relation commerciale.                       |
| Compte de la console                               | `AdminUser`                                                                | e-mail                                    | **Aucun**             | **Pas de numéro** : accès techniques.                                                            |
| Abonné newsletter                                  | `NewsletterSubscriber`                                                     | e-mail                                    | **Aucun**             | **Pas de numéro** : une adresse et un consentement.                                              |
| Salariés (écran « Salariés »)                      | vue employeur sur les mêmes personnes                                      | —                                         | —                     | Pas de série propre ; s'ils interviennent comme formateurs, ils ont `AXI-FOR-`.                  |
| Organismes financeurs (OPCO), partenaires externes | `OpcoSuiviEntreprise`, app « Partners » (hors dépôt)                       | —                                         | **Aucun**             | Hors lot (cf. Q8).                                                                               |

### 2.3 Les préfixes proposés sont-ils libres ? (grep sur tout le dépôt, hors `node_modules`)

- **`AXI-APT-`, `AXI-STA-`, `AXI-CAN-`, `AXI-PRO-`** : aucune occurrence dans le code, le schéma, les migrations ni les scripts. Libres.
- **`AXI-FOR-`** : le préfixe n'est pas pris par une série, mais **trois endroits utilisent déjà des numéros commençant par `AXI-FOR-`** :
  - `prisma/seeds/qualiopi/demo.ts` et `prisma/scripts/purge-demo-qualiopi.ts` : la formation de démonstration s'appelle `AXI-FOR-DEMO-001` (c'est un numéro de **formation**, pas de formateur) ;
  - la fixture de test `SessionForm.prerequis.spec.tsx` (`AXI-FOR-001`) ;
  - le test `formats.spec.ts` (`AXI-FOR-DEMO-001` face à `AXI-FORM-2026-`).
    Aucune collision technique (le futur format `AXI-FOR-\d{5,}` ne reconnaît pas `DEMO`), mais **une confusion de lecture** : `AXI-FOR-00001` (un formateur) à côté de `AXI-FORM-2026-001` (une formation). À traiter en fiche 0.
- **`AXI-FORM-`** (formations) est pris et le restera : `AXI-FOR-` en est le début. **Piège** : toute recherche écrite `startsWith("AXI-FOR")` ou regex non ancrée sans tiret final avalerait les formations. Vérifié : aucun code actuel ne fait cela (toutes les comparaisons du dépôt utilisent le préfixe complet avec le tiret, ou une regex ancrée `^…$`). Un test devra l'interdire pour l'avenir.
- **`AXI-PRJ-`** (projets, `formats.ts`) : pris, distinct de `AXI-PRO-` mais à **une lettre**. Même mesure : jamais de comparaison sans le tiret.
- **`AXI-APP-`** (autofactures d'apporteurs, `^AXI-APP-\d{4}-\d{4,}$`, trois fichiers) est à **une lettre** d'`AXI-APT-`. Les deux formats sont structurellement disjoints (`APP-AAAA-NNNN` contre `APT-NNNNN`), donc aucun risque de collision technique ; le risque est **humain** (lire un numéro de pièce comme un numéro d'apporteur). Choix déjà fait par le dirigeant : on le garde, et on le **compense** (cf. §4.5).
- Autres préfixes déjà pris, à ne pas toucher : `FORM, SESS, ATT, CERT, FACT, AUTOF, REC, DEV, OFF, AUD, AVO, DOC, COACH, AMC, CLI, PRJ, APP`. Une seule table de vérité sera créée (§4.1).
- Hors périmètre : les `AXI-CAND-01` du dossier `_KIT/ia-pour-les-rh/pieces.html` sont des références **pédagogiques fictives**, sans lien avec la base.

## 3. Principes

1. **Le numéro est donné par la base, pas par l'application.** Une séquence Postgres par rôle, branchée en `DEFAULT` sur la colonne. Ainsi, quelle que soit la version qui écrit (ancienne app, nouveau worker, script, `psql`), la ligne reçoit son numéro (cf. §6).
2. **Ce n'est pas une série légale.** Les factures exigent une suite continue sans trou (CGI art. 242 nonies A ann. II) ; un numéro de personne exige seulement **unicité et non-réemploi**. Un trou (insertion annulée) est donc acceptable, et c'est ce qui permet d'utiliser une séquence (cf. Q1).
3. **Jamais modifié, jamais réutilisé** : index unique, déclencheur qui refuse de changer un numéro posé, et inscription au registre append-only `numeros_emis` (déjà en place, ADR 0059). Supprimer ou neutraliser une fiche ne libère pas son numéro.
4. **Le numéro n'est pas un identifiant technique.** La clé reste l'UUID ; le numéro sert aux humains (recherche, e-mails, documents). Il ne figure dans aucune URL publique.
5. **Les numéros attitrés ne sont pas des « pièces officielles »** : on ne touche ni `DOCUMENT_NUMBER_REGEX` ni `isValidDocumentNumber` (même logique que `AXI-PRJ`, cf. `formats.ts`). Un module séparé porte les formats.

## 4. Conception

### 4.1 Format et table de vérité

Nouveau module pur `src/server/numeros-attitres/formats.ts` (aucune base) :

```
ROLES = { apporteur: "AXI-APT", formateur: "AXI-FOR", stagiaire: "AXI-STA",
          candidat: "AXI-CAN", prospect: "AXI-PRO" }          // client reste dans numbering/
REGEX = /^AXI-(APT|FOR|STA|CAN|PRO)-\d{5,}$/
```

- Largeur : `padStart(5, "0")` ; au-delà de 99 999 le nombre prend simplement un chiffre de plus (« extensible » sans changer de format ni de regex).
- **Tri** : le tri alphabétique d'un texte de largeur variable se trompe (`…100000` avant `…99999`). On trie sur la partie numérique ; pour les listes, une colonne générée `numero_rang` (entier) évite de parser du texte à chaque requête.
- Série client : `CLI-\d{3,}` reste telle quelle. Les clients nouveaux continuent la série (`AXI-CLI-005`…), sans repasser à 5 chiffres (cf. Q5).
- **Test de disjonction** (CI) : aucune chaîne valide pour un préfixe attitré n'est valide pour une autre série (`DOCUMENT_NUMBER_REGEX`, `NUMERO_PROJET_REGEX`, `NUMERO_AMC_REGEX`, `NUMERO_PIECE` apporteur) ; aucune comparaison `startsWith("AXI-FOR")` / `("AXI-PRO")` sans tiret dans `src/` ; test de miroir « les 5 préfixes sont exactement ceux de la section 2.3 ».

### 4.2 Où vit le numéro

Une colonne `numero` sur chaque table de rôle (`apporteurs_reseau`, `trainers`, `trainees`, candidats, prospects), plus :

- **séquence** `seq_numero_apt`, `seq_numero_for`, … (une par rôle) ;
- **`DEFAULT`** de la colonne = `'AXI-APT-' || lpad(nextval('seq_numero_apt')::text, 5, '0')` ;
- **index unique** sur `numero` ; **CHECK** sur le format ;
- **déclencheur d'immuabilité** : `UPDATE` d'un `numero` déjà posé → erreur (seul `NULL → valeur` passe, pour le rattrapage) ;
- **déclencheur de registre** : insertion dans `numeros_emis` (même mécanique que l'ADR 0059), pour que l'unicité inter-tables et le non-réemploi après suppression tiennent aussi pour ces séries.

Pourquoi une colonne par table plutôt qu'une table centrale unique : les tables de rôle existent, ont leur cycle de vie, leur export RGPD et leur neutralisation ; une table centrale imposerait une jointure partout. Le registre `numeros_emis` joue déjà le rôle de table centrale « tout numéro jamais émis », sans donnée personnelle.

### 4.3 Concurrence

- `nextval()` est **atomique, non transactionnel et sans verrou** : deux créations simultanées obtiennent deux numéros différents, sans reprise sur collision. C'est plus simple et plus sûr que le « borne haute + 1 » du client, qui exige verrous et rejeu.
- Conséquence assumée : une transaction annulée « consomme » un numéro (trou). Voir Q1.
- Une séquence peut **reculer** après une restauration de sauvegarde ancienne. Parade : une étape du runbook de restauration (`setval` au maximum du registre `numeros_emis` pour le préfixe), et un test SQL de Gate D qui vérifie que `nextval` > maximum du registre.
- L'unicité reste garantie en dernier ressort par l'index unique : une anomalie ferait échouer l'insertion, jamais produire un doublon silencieux.

### 4.4 Plusieurs rôles : fiches reliées

Une personne qui est à la fois stagiaire et apporteur a **deux fiches, deux numéros**, reliées entre elles.

- Colonne `personne_id uuid` (sans clé étrangère, comme les autres liens app/worker du dépôt) sur chaque table de rôle : deux fiches avec le même `personne_id` sont reliées. Pas de table « personnes » au départ ; elle viendrait si un besoin de données communes apparaît.
- **Proposition automatique, validation humaine** : quand deux fiches partagent le même e-mail (`emailHash` côté apporteur, candidat, submission ; `email` côté formateur et stagiaire, comparé via le même HMAC), la console propose « Même personne ? ». Jamais de fusion silencieuse (deux personnes peuvent partager une adresse de service).
- Affichage : sur chaque fiche, un bandeau « Autres fiches de cette personne : AXI-STA-00012 · AXI-APT-00003 ».
- Un prospect qui devient client **garde son `AXI-PRO-`** et reçoit un `AXI-CLI-` : fiches reliées, pas de renumérotation.
- Le rôle `Client` est une organisation ou un particulier : le lien vers une fiche personne passe par le même `personne_id` quand c'est un particulier.

### 4.5 Étiquette professionnel / particulier

- Client : existe déjà (`Client.type`).
- Apporteur : se déduit de `statutJuridique` / `siren` (déjà saisis) ; affichage seulement, pas de nouvelle colonne.
- Stagiaire, candidat, prospect : étiquette **dérivée** d'abord (stagiaire rattaché à un client « entreprise » = professionnel ; inscription individuelle = particulier ; prospect issu de la base entreprises = professionnel) ; colonne explicite seulement si une règle dérivée s'avère fausse. Jamais dans le numéro.

### 4.6 Garde contre la confusion `APT` / `APP`

- Le champ de recherche reconnaît les deux formes et répond clairement : « `AXI-APP-2026-0001` est une **autofacture** (apporteur AXI-APT-00012) ».
- Sur toute fiche, le numéro s'affiche avec son rôle en toutes lettres (« Apporteur AXI-APT-00012 »), jamais seul.
- Sur une autofacture, la mention « Apporteur : AXI-APT-… » s'ajoute au modèle **en nouvelle version** (cf. §5.3) pour que la correspondance soit lisible des deux côtés.

### 4.7 Recherche par numéro (console)

- `src/server/actions/admin-recherche.ts` (palette ⌘K) interroge aujourd'hui 8 modèles ; on y ajoute les cinq rôles. Saisie tolérante : `apt 12`, `AXI-APT-12`, `00012` → le rôle est déduit du préfixe, sinon on cherche dans tous.
- Les listes console (apporteurs, formateurs, stagiaires, candidatures, prospection) reçoivent une colonne et un filtre « numéro ».
- Accès : mêmes gardes que les pages existantes (`requireAdminPublish`), aucune route publique ne résout un numéro.

### 4.8 Où le numéro est affiché

- **Fiches console** : toujours.
- **E-mails** : seulement dans les gabarits où il aide la personne à se référer à son dossier (apporteur : invitation, signature, relevé ; stagiaire : convocation, attestation ; candidat : accusé de réception). Pas dans les messages de prospection.
- **Documents** : nouveaux et régénérés seulement ; **jamais de réécriture d'une pièce déjà émise ou signée** (contrats signés, autofactures, attestations). Les modèles ont déjà un système de versions (`templates/archives/…v1`) ; on l'utilise.

### 4.9 RGPD

- Le numéro rattaché à une personne est une **donnée personnelle** (identifiant pseudonyme) : il est dans l'**export art. 15** (`exporterDonneesStagiaire` et équivalents à créer/compléter pour apporteur, formateur, candidat) avec la liste des fiches reliées.
- Chaque nouvelle colonne porte l'étiquette de schéma `rgpd:` de sa table (`dossier-client` pour les tables de rôle) ; le registre `numeros_emis` reste `technique` (numéro + table source, aucune identité). Le test `rgpd-les-suppressions-ne-font-que-baisser` n'est pas touché (on n'ajoute pas de suppression).
- **Effacement (art. 17)** :
  - fiche conservée et neutralisée (cas apporteur : `ApporteurPurgeRgpd`, ligne gardée) → le numéro reste sur la ligne, c'est l'identité qui part ;
  - fiche supprimée (candidat, prospect purgés) → la ligne disparaît, le numéro reste au registre sans lien vers qui que ce soit, et **n'est jamais réattribué**.
- Candidats et prospects : les purges de rétention existantes (`retention-purge-worker`, `retentionUntil`) ne changent pas ; la séquence ne revient pas en arrière.
- `personne_id` : à l'effacement d'une fiche, le lien disparaît avec elle ; les autres fiches de la personne sont traitées par leur propre demande (une demande d'effacement doit lister **toutes** les fiches reliées pour que rien ne reste par oubli).

## 5. Compatibilité app / worker et migration

### 5.1 La contrainte (AGENTS.md)

Pendant ~50 min après une mise en ligne, **l'app et le worker n'exécutent pas la même version**, et selon le chemin (auto-déploiement Coolify ou workflow), c'est tantôt l'un, tantôt l'autre qui est en avance ; l'entrypoint qui migre est celui de l'app, en best-effort. Toute PR doit donc tolérer les deux versions, dans les deux sens.

### 5.2 Ce qui rend ce chantier compatible

- La colonne est ajoutée **nullable**, avec `DEFAULT` en base : un ancien worker ou une ancienne app qui insère sans connaître `numero` **reçoit quand même un numéro**.
- Un code qui lit `numero` doit accepter `null` pendant toute la fenêtre. Interdit : afficher « undefined », bloquer un envoi d'e-mail ou lever une erreur sur `numero === null`.
- **Aucune forme de tâche BullMQ ne change.** Si un gabarit d'e-mail veut le numéro, on **ajoute une variable optionnelle à un gabarit existant** (le numéro apparaît ou non) plutôt que de créer un nouveau nom de gabarit ; sinon la règle `gabaritRepli` s'applique.
- Contrat CRM/Partners (`axi_cli`, `subjectRef`) : **inchangé**. Un champ `numero_*` ne sera ajouté qu'en additif, après accord du récepteur.
- Jamais `NOT NULL` dans la même PR que le premier usage : phase **« contracter »** séparée (fiche 11).

### 5.3 Migration en trois temps, par rôle

1. **Étendre** (une migration additive, avec `rollback.sql` comme les migrations récentes) : séquence, colonne nullable, index unique partiel, déclencheurs. Rien ne lit encore.
2. **Rattraper** (même migration ou migration suivante) : numérotation des lignes existantes **par ordre d'arrivée** — `row_number() OVER (ORDER BY <date de création>, id)` — puis `setval` de la séquence au dernier numéro attribué. Aucune ligne supprimée, aucune ligne neutralisée sautée (les fiches déjà neutralisées reçoivent aussi un numéro : la ligne existe). Requête de contrôle jointe : « 0 ligne sans numéro, 0 doublon, numéros contigus de 1 à N ». Le rattrapage est une opération unique et ordonnée, donc idempotente (relancée, elle ne touche que les `NULL`).
3. **Contracter** (PR ultérieure, après au moins un créneau de mise en ligne complet des deux conteneurs et vérification en base) : `NOT NULL`.

Vérifications après atterrissage, comme l'exige AGENTS.md (« un déploiement vert ne prouve pas que le schéma a bougé ») : logs de l'entrypoint, `prisma migrate status`, et **preuve par la colonne** (`SELECT count(*) … WHERE numero IS NULL`).

Les **clients** : aucune migration de numéros. On ajoute seulement, si utile, l'index de recherche et l'affichage uniforme.

### 5.4 Attention aux CI du dépôt

- `tout-allocateur-alimente-le-registre-des-numeros.spec.ts` dérive ses tables des appels à `nextNumero` : nos séries n'en utilisent pas, donc il ne se déclenche pas ; un **test jumeau** (« toute colonne de numéro attitré a séquence, index unique, immuabilité et déclencheur de registre ») doit exister.
- Un test SQL de comportement (Gate D, comme `numeros-emis-comportement.sql`) : concurrence (N insertions parallèles → N numéros distincts), immuabilité, non-réemploi après `DELETE`.

## 6. Découpage en fiches exécutables et ordre de mise en ligne

Chaque fiche = une PR (brouillon pendant le travail), une seule personne qui tient la file de fusion.

| #      | Fiche                                             | Contenu                                                                                                                                                                                                                                               | Dépend de                   | Risque                                                               |
| ------ | ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- | -------------------------------------------------------------------- |
| **0**  | Fondations sans effet                             | Module `numeros-attitres/formats.ts` + tests de disjonction ; ADR (0080, à confirmer) ; renommer la formation de démonstration `AXI-FOR-DEMO-001` **dans le seed seulement** (le script de purge continue de reconnaître l'ancien) ; fixtures de test | —                           | Nul : aucune base                                                    |
| **1**  | Apporteurs — base                                 | Migration §5.3 temps 1 et 2 pour `apporteurs_reseau` : séquence, colonne, défaut, unicité, immuabilité, registre, rattrapage par ordre d'arrivée, `rollback.sql`. Tests SQL                                                                           | 0                           | Moyen : migration de production, tolérée app/worker par construction |
| **2**  | Apporteurs — console                              | Numéro sur la fiche et la liste, rôle en toutes lettres, **recherche** (⌘K + liste), garde `APT`/`APP`. Tolère `null`                                                                                                                                 | 1 atterrie et vérifiée      | Faible                                                               |
| **3**  | Apporteurs — e-mails, espace apporteur, documents | Variable optionnelle dans les gabarits existants ; numéro dans l'espace apporteur ; **nouvelle version** du modèle d'autofacture et du relevé mensuel (anciennes pièces intactes)                                                                     | 2                           | Moyen : mentions des pièces à faire valider                          |
| **4**  | Apporteurs — RGPD                                 | Export art. 15 et neutralisation (`ApporteurPurgeRgpd`) : le numéro reste sur la ligne neutralisée ; tests                                                                                                                                            | 1                           | Faible                                                               |
| **5**  | Fiches reliées                                    | `personne_id`, proposition automatique par e-mail, bandeau « autres fiches », prise en compte dans export et effacement                                                                                                                               | 4                           | Moyen : règle de rapprochement                                       |
| **6**  | Formateurs                                        | Séquence/colonne/rattrapage (`trainers`), console, recherche, e-mails (lettre de mission), export                                                                                                                                                     | 5                           | Moyen                                                                |
| **7**  | Stagiaires                                        | Idem (`trainees`), portail stagiaire, convocations/attestations en nouvelles versions, export (`exporterDonneesStagiaire`)                                                                                                                            | 5                           | Moyen : pièces Qualiopi                                              |
| **8**  | Candidats                                         | Idem pour les candidatures ; accusé de réception ; purges de rétention                                                                                                                                                                                | 5, Q2 tranchée              | Moyen                                                                |
| **9**  | Prospects                                         | Numérotation **à la qualification**, jamais en collecte de masse ; console prospection                                                                                                                                                                | 5, Q3 tranchée              | Moyen : volumes                                                      |
| **10** | Clients — uniformisation                          | Aucune renumérotation ; recherche tolérante, étiquette, liens `personne_id` pour les particuliers                                                                                                                                                     | 5                           | Faible                                                               |
| **11** | Contracter                                        | `NOT NULL` par table, retrait des tolérances `null` devenues inutiles, vérification en base                                                                                                                                                           | 1 à 9 atterries ≥ 1 créneau | Faible si 5.3 respecté                                               |

**Ordre de mise en ligne** : 0 → 1 → (vérifier en base) → 2 → 3 et 4 (indépendantes) → 5 → 6, 7 (indépendantes) → 8, 9 → 10 → 11. Les fiches 6 à 9 peuvent aussi passer **avant** la 5 si le dirigeant préfère ; seule la fiche 11 doit rester **après** tout le reste. Aucune fusion n'est réservée à un créneau : les fusions ne déclenchent plus de build (créneaux fixes), mais on laisse un créneau complet entre « étendre » et « contracter ».

## 7. Risques et parades

| Risque                                            | Parade                                                                     |
| ------------------------------------------------- | -------------------------------------------------------------------------- |
| Confusion `APT` / `APP` (humaine)                 | §4.6 : rôle toujours écrit, recherche explicite, mention sur l'autofacture |
| Confusion `FOR` / `FORM`, `PRO` / `PRJ`           | Tests d'ancrage ; aucune comparaison sans tiret ; renommage du seed        |
| Séquence qui recule après restauration            | Étape de runbook + test Gate D sur le registre                             |
| Ancien worker qui insère sans numéro              | `DEFAULT` en base : il reçoit son numéro                                   |
| Rattrapage mal ordonné                            | Contrôle « contigu de 1 à N » + ordre déterministe (`date, id`)            |
| Pièce déjà signée modifiée par erreur             | Nouvelle version de modèle seulement ; aucune régénération rétroactive     |
| Numéro lu comme donnée anonyme                    | Traité comme donnée personnelle (export, effacement, `rgpd:`)              |
| Prospection : 20 M de lignes numérotées d'un coup | Numérotation paresseuse (Q3) ; la séquence reste extensible                |

## 8. Questions restantes (avec ma recommandation)

1. **Trous dans les numéros** : une création annulée peut laisser un numéro non utilisé (`…00004`, puis `…00006`). **Recommandation : accepter.** Ce ne sont pas des factures ; c'est le prix d'une séquence sans conflit.
2. **Un candidat qui postule deux fois** : un numéro par personne ou par candidature ? **Recommandation : un numéro par dossier de candidature**, les dossiers d'une même adresse étant reliés (fiche 5). Évite de réattacher un ancien dossier purgé à une nouvelle candidature.
3. **Quels prospects sont numérotés ?** La base de prospection vise toutes les entreprises françaises (des millions de lignes, hypothèse). **Recommandation : numéroter seulement quand un humain agit** (fiche mise en liste, contactée, exportée, ou convertie), jamais à la collecte. Le dirigeant précise ce qui compte comme « qualifié ».
4. **Étiquette professionnel/particulier d'un stagiaire** : dérivée de son rattachement, ou saisie ? **Recommandation : dérivée**, colonne seulement si l'usage montre des erreurs.
5. **Largeur des nouveaux numéros client** : continuer à 3 chiffres (`AXI-CLI-005`) ou passer à 5 ? **Recommandation : continuer à 3** (même série, pas de mélange `004` / `00005`) ; la largeur grandit seule après 999.
6. **Interlocuteurs de clients, pages « équipe », partenaires externes** : aucun numéro dans ce chantier. **Recommandation : confirmer.** Un interlocuteur qui devient stagiaire reçoit un `AXI-STA-` relié.
7. **Documents déjà émis** : conserver tels quels. **Recommandation : oui**, le numéro n'apparaît que sur les pièces nouvelles ou régénérées.
8. **Autres organisations** (financeurs OPCO, partenaires, cabinets) : pas de série maintenant. **Recommandation : ne pas réserver de préfixe tant qu'un besoin n'existe pas.**
9. **Rapprochement automatique de fiches** : proposition par e-mail identique, **validée par un humain**. **Recommandation : oui**, jamais de fusion automatique.
10. **Numéro vers le CRM / Partners** : ajouter plus tard un champ additif ? **Recommandation : pas dans ce lot** ; le contrat actuel (`axi_cli`) reste tel quel.
11. **Numéro dans les e-mails de prospection** : **Recommandation : jamais** (aucun envoi de ce type n'existe en V1 de toute façon).

## 9. Ce que je n'ai pas pu vérifier

- Les **volumes réels** (nombre d'apporteurs, de formateurs, de stagiaires, de candidatures en base) : accès base indisponible ici.
- Le **dernier numéro d'ADR** libre : le dernier listé est `0079` ; je propose `0080`, à confirmer au moment de la fiche 0.
- Les gabarits d'e-mails précis à enrichir (fiche 3, 7, 8) : repérage à faire dans `src/lib/email/gabarits-a-code.ts` et le dossier `src/features/apporteurs-reseau/`.
- `node_modules` n'est pas installé dans cette session : la lecture de `node_modules/next/dist/docs/` demandée par AGENTS.md n'a pas eu lieu. Sans objet pour un document de conception, mais **à faire avant toute fiche qui touche une page ou une action serveur**.
