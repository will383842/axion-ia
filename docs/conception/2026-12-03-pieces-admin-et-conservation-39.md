# Pièces des apporteurs : les garder, et les déposer depuis la console (chantier 39)

> Conception du 03/12/2026, à partir de `origin/main` `a206761b`. **Aucun code produit ici** : ce document
> liste ce qui efface aujourd'hui les pièces, puis découpe le travail en PR petites et ordonnées.
>
> Demandes de Williams (03/12) :
>
> 1. **Garder les pièces** (identité, Kbis, RIB, autres) : ne plus les effacer après vérification. Les seules
>    durées sont celles qu'il a validées le 29/11 (5 ans après la fin du contrat ou le dernier virement,
>    6 mois après un refus, 24 mois pour un dossier jamais signé et inactif). La purge RGPD reste **éteinte
>    par défaut**. Aucune migration destructive.
> 2. **Dépôt et remplacement de pièces par l'admin** depuis la fiche apporteur de la console, l'ancienne
>    version gardée en historique, chaque pièce visible et zoomable.

---

## 1. Inventaire : tout ce qui efface ou vide une pièce aujourd'hui

Recherche faite sur `src/features/apporteurs-reseau`, `src/app/apporteur`, `src/server`,
`src/components/admin/apporteurs`, `src/app/[locale]/(admin)/[adminPrefix]/apporteurs`, `src/lib`
(`unlink`, `rm`, `deleteObject`, `deleteMany`, `purge`, `purgeeAt`, `nomFichier`, `pieceApporteurContenu`,
`identite`, `rib`, `immatriculation`). Les pièces vivent **en base** : métadonnées dans `pieces_apporteur`,
octets chiffrés dans `pieces_apporteur_contenus` (aucun fichier disque, aucun R2 : il n'y a donc ni `unlink`
ni `deleteObject` à chercher pour elles). « Effacer » = `pieceApporteurContenu.deleteMany` (+ `purgeeAt`,
parfois `nomFichier` réécrit).

### 1.1 Effacements « métier » : ceux que Williams veut arrêter

| # | Où | Ce qui est effacé | Quand |
| - | -- | ----------------- | ----- |
| **E1** | `src/features/apporteurs-reseau/verification.ts:116` et `:119-121` (`jugerPiece`) | Octets de la **pièce d'identité** (`pieceApporteurContenu.deleteMany`) + `purgeeAt = maintenant` | Dès que l'admin la juge **« conforme »** dans la console (`jugerPieceAction`, `actions-apporteurs.ts:72`). C'est la ligne « déjà purgée à la conformité » de la doc RGPD. |
| **E2** | `src/features/apporteurs-reseau/donnees.ts:500-506` (`deposerPiece` → `purgerContenuPieces(…, courantesSeulement: true)`) | Octets de l'**ancienne** pièce d'identité ou de l'**ancien RIB** courants + `purgeeAt` | À chaque **nouveau dépôt** d'une pièce d'identité ou d'un RIB par l'apporteur (remplacement). Les autres types (Kbis, RC pro, vigilance) gardent déjà leurs anciennes versions. |
| **E3** | `src/features/apporteurs-reseau/verification.ts:651-652` (`appliquerDecision`, branche refus) → `purgerContenuPieces(tx, { types: ["identite","rib","immatriculation"] })` | Octets de **toutes** les pièces d'identité, RIB et **Kbis** du dossier (courantes ET anciennes) + `purgeeAt` | Au **refus** du dossier par l'admin, dans la même transaction que le passage en `refuse`. |
| **E3b** | `src/features/apporteurs-reseau/verification.ts:646` | Le champ **`iban`** de la fiche (`iban: null`) | Au **refus**. Ce n'est pas une pièce, mais c'est le pendant du RIB : garder le RIB et vider l'IBAN serait incohérent (décision D2). |
| **E4** | `src/features/apporteurs-reseau/donnees.ts:575-596` (`purgerContenuPieces`) | — (la fonction elle-même) | Appelée uniquement par E2 et E3. Plus aucun appelant après la PR A. |

Effet de bord visible : la console masque le lien « Ouvrir » des pièces purgées
(`requetes-console.ts:213-216`, `piecesPurgeesIds` ; `PiecesVerification.tsx:36` et `:99`) et la route de
lecture rend 404 (`lireOctetsPiece`, `requetes-console.ts:262-275`). Rien à changer là : une pièce qui n'est
plus purgée redevient lisible d'elle-même.

### 1.2 Effacements de la purge RGPD (`purge-rgpd.ts`, éteinte par défaut)

| # | Où | Ce qui est effacé | Quand |
| - | -- | ----------------- | ----- |
| P1 | `purge-rgpd.ts:135-153` (`purgerUnApporteur`) | Octets des pièces **identité + RIB** (toutes versions), `nomFichier = "piece-purgee"`, `purgeeAt` ; RIB des demandes de changement de compte (`octets: null`, `:162-165`) ; IBAN chiffrés (historique, demandes, fiche) | Règles `contrat_termine_5ans`, `refuse_6mois`, `inactif_24mois`, **seulement** si `APPORTEURS_PURGE_RGPD=appliquer` sur le worker. **Conforme aux durées validées : on garde.** |
| P2 | `purge-rgpd.ts:253` → `:259-335` (`purgerPiecesRetransmises`) | Octets + `nomFichier` des pièces identité/RIB **à retransmettre, jamais remplacées**, 6 mois après dépôt (jamais la dernière de son type) | Règle `piece_6mois`, même interrupteur. **À retirer** (demande de Williams : garder aussi les anciennes versions). |

Remarque : P1 ne couvre **que** l'identité et le RIB. Kbis, RC pro, vigilance (et demain « autre ») ne sont
purgés par **aucune** règle. Une fois E3 retiré, le Kbis d'un dossier refusé serait gardé sans limite :
voir PR A2 (alignement du périmètre de la purge, non urgent puisqu'elle est éteinte).

### 1.3 Effacements à garder tels quels (demande explicite d'une personne)

| # | Où | Ce qui est effacé | Pourquoi on n'y touche pas |
| - | -- | ----------------- | -------------------------- |
| K1 | `src/lib/rgpd-erase.ts:3147-3151` | Octets de toutes les pièces de l'apporteur, `nomFichier` = marqueur | **Droit à l'effacement** exercé par la personne (art. 17). Ce n'est pas un effacement après vérification. |
| K2 | `src/features/apporteurs-reseau/retrait.ts:315` (`supprimerLeDossier`) | **Lignes** `pieces_apporteur` (octets en cascade) | Suppression **définitive** d'un dossier jamais signé, déclenchée par l'admin en tapant le nom. Action volontaire, bornée aux dossiers sans signature. Décision D4 si Williams veut la bloquer quand des pièces existent. |

### 1.4 Ce qui ne touche PAS aux pièces (vérifié)

- `changement-iban.ts:575-578` : l'ancien RIB est **marqué remplacé, octets gardés** (« preuve du compte payé »). Bon modèle.
- `donnees.ts:121-124` (réouverture d'un dossier refusé) : marque identité/RIB `remplaceeAt`, n'efface rien.
- `pieces-chiffrement.ts:102` : rechiffrement au repos, pas d'effacement.
- `page-equipe-retrait.ts:79` (`unlink`) : photo publique de la page Équipe, pas une pièce.
- `src/server/pieces/depot-controle.ts` : contrôle seulement, « n'écrit rien ».

### 1.5 Textes qui promettent l'effacement (à corriger avec le code)

- `regles-dossier.ts:89` (`AIDE_PIECE.identite`), **montré à l'apporteur** au dépôt : « Carte d'identité ou passeport. **Supprimée dès qu'elle est vérifiée.** »
- Commentaires : `verification.ts:6` et `:115` (« REQ-JUR-029 de Partners »), `donnees.ts:476-481` et `:500`, `donnees.ts:573`, `purge-rgpd-regles.ts:7`, `prisma/schema.prisma` (doc de `PieceApporteur` : « ceux de la pièce d'identité sont SUPPRIMÉS dès qu'elle est jugée conforme » — commentaire `///` seul, aucune migration).
- `docs/rgpd/apporteurs-durees-conservation.md` : lignes « Pièce d'identité jugée conforme : déjà purgée » et « à retransmettre 6 mois ».
- `src/content/legal.ts:651` (politique de confidentialité, section apporteurs) ne dit **rien** des pièces ; or le contrat (art. 7.8, `contrat-v2.ts:531-534`) renvoie à la politique pour leur durée. Trou d'information (art. 13) à boucher : PR A2.

---

## 2. Décisions à faire valider par Williams (le plan prend la recommandation par défaut)

| | Question | Recommandation |
| - | -------- | -------------- |
| **D1** | La pièce d'identité était **annoncée** « supprimée dès qu'elle est vérifiée ». Les pièces déjà déposées l'ont été sous cette promesse ; la CNIL recommande de ne garder une copie d'identité que le temps nécessaire. | Appliquer la nouvelle règle à toutes les pièces **encore présentes**, et corriger le texte de dépôt + la politique de confidentialité **dans la même mise en ligne** (PR A + A2). Garder la trace de la décision dans `docs/rgpd/`. Si Williams préfère honorer l'ancienne promesse, variante : garder seulement les pièces d'identité déposées après la date de mise en ligne du nouveau texte. |
| **D2** | Au refus, vider aussi l'IBAN de la fiche (E3b) ? | **Non** : retirer `iban: null` du refus. La règle `refuse_6mois` de la purge l'efface déjà à 6 mois, avec la pièce RIB. |
| **D3** | Supprimer la règle « pièce à retransmettre 6 mois » (P2) ? | **Oui**, comme demandé. Aucune contre-indication trouvée : les pièces restent couvertes par les trois durées d'ensemble (5 ans, 6 mois après refus, 24 mois d'inactivité). On garde la constante et la valeur `piece_6mois` dans le type (lignes de journal déjà écrites : colonne `regle VarChar(40)`, pas d'énumération) ; seul l'appel disparaît. |
| **D4** | La suppression définitive d'un dossier non signé (K2) efface ses pièces. | La garder (action volontaire, nom tapé). Si Williams veut aussi la bloquer : refus quand une pièce existe, PR séparée. |
| **D5** | Une pièce « autre » déposée par l'admin est-elle visible par l'apporteur dans son espace ? | **Non** (console seule) ; elle figure dans l'export RGPD (`rgpd-dossier-client.ts`). |
| **D6** | Le dépôt d'un RIB par l'admin change-t-il l'IBAN de paiement ? | **Non** : la pièce seule. L'IBAN ne change que par le circuit « changement de compte » existant (contrôles, empreinte, historique). Refus du dépôt admin d'un RIB tant qu'une demande de changement de compte est en cours. |

**Ce qui est déjà perdu ne revient pas** : les octets effacés par E1/E2/E3 ne sont pas récupérables. Pour le
chiffrer (lecture seule, sur la prod) :

```sql
SELECT type, count(*) FROM pieces_apporteur WHERE purgee_at IS NOT NULL GROUP BY type;
```

---

## 3. Ce qui existe déjà pour la demande 2, et ce qui manque

| Besoin | Existe | Manque |
| ------ | ------ | ------ |
| Voir une pièce, zoomer | ✅ `VisionneusePiece.tsx` (plein écran, molette, pincement, boutons +/−, glisser), chargée à la demande depuis `PiecesVerification.tsx` ; route `apporteurs/[id]/pieces/[pieceId]/route.ts` (admin/super_admin, antivirus à l'ouverture, CSP sans script) | Rien pour les pièces courantes. |
| Voir les **anciennes versions** | ❌ `lireDossier` ne lit que `remplaceeAt: null` (`donnees.ts:265-266`) | Un bloc « Historique des pièces » (toutes versions, date, déposée par, statut, purgée ou non) avec « Ouvrir » sur chaque version lisible. La route de lecture sert déjà toute pièce du couple (pièce, apporteur), remplacée ou non. |
| Juger une pièce | ✅ `jugerPieceAction` | — |
| **Déposer** une pièce depuis la console | ❌ seul l'apporteur dépose (`deposerPieceAction`, lien à jeton) | Une Server Action admin + le composant de dépôt branché dessus. |
| Pipeline de dépôt | ✅ `controlerPiece` (`src/server/pieces/depot-controle.ts` : format par octets, HEIC/WebP → JPEG, EXIF/GPS retirés avec `photosMobile: true`, antivirus obligatoire, SHA-256), `TAILLE_MAX_PIECE_MOBILE` 25 Mo, chiffrement au repos (`chiffrerContenuPiece`), stockage en base hors web ; composant commun `components/dossier-en-ligne/DepotPiece.tsx` qui prend `action` en prop ; `bodySizeLimit` et `proxyClientMaxBodySize` à 28 Mo (`next.config.ts:279-286`) | Réutiliser tel quel : `deposerPiece` devient le cœur commun (apporteur ET admin). |
| Type « autre » + libellé libre, plusieurs | ❌ `TypePieceApporteur` = `identite, rib, rc_pro, vigilance, immatriculation` | Migration **additive** : valeur d'énumération `autre` + colonne `libelle` nullable. |
| « Qui a déposé » | ❌ aucune colonne ; pas de journal des pièces sur la fiche | Colonne additive `deposee_par_admin_id` (nullable) + ligne `activityLog`. |
| Contrôle d'accès | ✅ `exigerAdmin()` (`actions-apporteurs.ts:56`, règle `peutEngager(role, "contresigner")`) | L'appliquer à la nouvelle action. |

---

## 4. Plan d'exécution (PR petites, ordonnées)

Ordre : **A (urgente) → A2 → B1 → B2 → B3 (créneau suivant) → B4**. A et A2 sont indépendantes de B.
Chaque PR ouverte **en brouillon**, passée « prête » à la fin (règle CI-LOT1 d'AGENTS.md).

### PR A — Garder les pièces (urgente, aucune migration)

**Code**

1. `verification.ts` `jugerPiece` : retirer le `purgeeAt` conditionnel (l. 116) et le `deleteMany` (l. 119-121). Le verdict « conforme » ne fait plus que poser `statut`, `motif`, `verifieeAt`.
2. `donnees.ts` `deposerPiece` : retirer l'appel `purgerContenuPieces` (l. 500-506). Le remplacement reste `remplaceeAt = maintenant` (l. 508-511), comme pour les autres types et comme `changement-iban.ts`.
3. `verification.ts` branche refus : retirer `purgerContenuPieces(...)` (l. 652) et, selon D2, `iban: null` (l. 646). La transaction ne fait plus que le statut.
4. `donnees.ts` : supprimer `purgerContenuPieces` (plus aucun appelant) et son import dans `verification.ts:31`. Une garde empêche son retour (test 5).
5. `purge-rgpd.ts` : retirer l'appel `purgerPiecesRetransmises` (l. 253) et la fonction ; `bilan.parRegle.piece_6mois` reste à 0 ; le message d'essai (l. 350) ne cite plus la règle. `purge-rgpd-regles.ts` : `echeancePiece` et `DUREE_PIECE_RETRANSMISE_MOIS` retirés (ou marqués « retirée le 03/12, décision Williams » si une ligne de journal ancienne les cite ; la valeur `piece_6mois` reste lisible dans le type).
6. Textes : `AIDE_PIECE.identite` → « Carte d'identité ou passeport. » (sans promesse d'effacement ; formulation à valider, D1). Commentaires listés au § 1.5, doc `///` du schéma (sans migration), `docs/rgpd/apporteurs-durees-conservation.md` (supprimer les deux lignes, ajouter « Pièces conservées après vérification et remplacement : décision Williams du 03/12/2026 »).

**Tests rouges à écrire d'abord** (`src/features/apporteurs-reseau/__tests__/`)

1. `les-pieces-sont-gardees-a-la-conformite.spec.ts` : `jugerPiece(id, "conforme")` sur une pièce d'identité → aucun `pieceApporteurContenu.deleteMany`, `purgeeAt` absent des données écrites ; la route console lit encore ses octets (`lireOctetsPiece` non nul).
2. `le-remplacement-garde-l-ancienne-piece.spec.ts` : deux dépôts successifs d'identité puis de RIB → l'ancienne a `remplaceeAt`, garde son contenu, `purgeeAt` nul.
3. `le-refus-garde-les-pieces.spec.ts` : décision `refuser` → aucun effacement de contenu, `iban` non écrit (D2).
4. `purge-rgpd-sans-regle-piece-6mois.spec.ts` : une pièce `a_retransmettre`, remplacée, déposée il y a 7 mois, mode `appliquer` → intacte ; les trois règles d'ensemble inchangées (les specs `purge-rgpd-*` existantes restent vertes).
5. Garde de source `aucun-effacement-de-piece-hors-purge.spec.ts` : `pieceApporteurContenu.delete` / `deleteMany` et `octets: null` n'apparaissent dans `src/` **que** dans `purge-rgpd.ts`, `src/lib/rgpd-erase.ts` et (cascade) `retrait.ts` ; `AIDE_PIECE.identite` ne contient ni « supprim » ni « effac ».

**Tests existants à réécrire** (ils verrouillent l'ancien comportement) : `verification-corrections.spec.ts` (bloc « refus définitif : identité, RIB ET Kbis purgés », l. 154-175), `donnees-corrections.spec.ts` (« pièces purgées »), et vérifier `lot-de-suite-console.spec.ts`, `contresigner-*.spec.ts`, `demande-pieces-un-seul-email.spec.ts` qui simulent `purgerContenuPieces` / `purgeeAt`.

**Risques** : aucun contrat app↔worker (la purge est dans le worker mais éteinte, et on ne fait qu'y retirer une règle) ; aucune migration. Volume en base : quelques Mo par apporteur, octets déjà en base — négligeable à l'échelle actuelle ; à surveiller si le réseau dépasse quelques milliers de dossiers.

### PR A2 — Information et périmètre de la purge (non urgente, sans migration)

1. `src/content/legal.ts` (section FR l. 651 + miroir EN l. 784) : une phrase sur les pièces justificatives et leurs durées (5 ans après la fin du contrat ou le dernier virement ; 6 mois après un refus ; 24 mois d'inactivité sans signature). Texte juridique : **à valider par Williams avant fusion**. Mettre à jour `la-notice-dit-vrai-sur-les-apporteurs.spec.ts` pour coupler texte et constantes de `purge-rgpd-regles.ts`.
2. `purge-rgpd.ts` `purgerUnApporteur` (l. 135-137) : étendre `type: { in: ["identite","rib"] }` à **tous** les types (Kbis, RC pro, vigilance, `autre` une fois B1 en ligne), pour que les trois durées validées s'appliquent à « toutes les pièces du dossier ». Test : `purge-rgpd-couvre-toutes-les-pieces.spec.ts` (mode `essai` n'écrit rien ; mode `appliquer` vide aussi le Kbis d'un dossier refusé depuis 7 mois). La purge reste éteinte par défaut.

### PR B1 — Migration additive (seule dans sa PR, ne crée aucune ligne)

```sql
ALTER TYPE type_piece_apporteur ADD VALUE IF NOT EXISTS 'autre';
ALTER TABLE pieces_apporteur ADD COLUMN libelle VARCHAR(120);                 -- obligatoire pour « autre », validé côté serveur
ALTER TABLE pieces_apporteur ADD COLUMN deposee_par_admin_id UUID;             -- null = déposée par l'apporteur
```

(Type aligné sur `AdminUser.id` (UUID). Clé étrangère facultative : si on la pose, `ON DELETE SET NULL` comme
`activityLog.adminUserId`, pour ne jamais bloquer la suppression d'un compte admin.) Schéma Prisma : `autre` dans `TypePieceApporteur`, `libelle String? @db.VarChar(120)`,
`deposeeParAdminId String? @map("deposee_par_admin_id") @db.Uuid`.

⚠️ **Deux conteneurs (AGENTS.md, « DEUX conteneurs » et D8b).** Prisma 5 **lève** quand il lit une valeur d'énumération
inconnue de son client généré. Le worker lit des pièces sans filtre de type (`lireDossier`, `rgpd-erase.ts`,
`rgpd-dossier-client.ts`, contresignature…). Donc **aucune ligne `autre` ne doit exister tant que l'app ET le worker ne
tournent pas tous deux avec le client de B1**. D'où : B1 fusionnée seule, **un créneau complet** de mise en ligne (app
puis worker, vérifiés : `x-axion-build-sha` + contenu du worker), et seulement ensuite B3, qui est le premier émetteur.
Colonnes nullables : un ancien client les ignore. Aucune autre règle de la PR B1 ne lit les colonnes.

Code de B1 (compile avec la nouvelle valeur) : `TypePiece` et les `Record<TypePiece, …>` (`LIBELLE_PIECE`, `AIDE_PIECE`)
reçoivent `autre` ; `TYPES_A_RENVOYER`, `piecesDeposables`, `PIECES_VIGILANCE` **ne** l'incluent **pas** (l'apporteur ne
dépose jamais d'« autre ») ; `lireDossierParLien` / l'espace apporteur filtrent `type: { not: "autre" }` (D5) ;
`LIBELLE_PIECE` + `libelle` pour l'affichage console. Tests : `la-piece-autre-n-apparait-pas-cote-apporteur.spec.ts`,
`l-apporteur-ne-peut-pas-deposer-autre.spec.ts` (`deposerPieceAction` avec `type=autre` → réponse neutre), test SQL
de la migration (additive : pas de `DROP`, pas de `NOT NULL` sans défaut — le garde existant des migrations s'applique).

### PR B2 — Historique des pièces dans la fiche (lecture seule, sans migration au-delà de B1)

1. `requetes-console.ts` : `lirePiecesHistorique(apporteurId)` → toutes les pièces (y compris `remplaceeAt` non nul),
   triées par type puis `deposeeAt` desc, avec `deposeeParAdminId` résolu en nom d'admin, `purgee` (vrai seulement après
   une purge RGPD ou un effacement à la demande).
2. `components/admin/apporteurs/fiche/HistoriquePieces.tsx` (serveur) dans la page `apporteurs/[id]/page.tsx`, à côté de
   `PiecesVerification` : « Pièce d'identité — déposée le … par l'apporteur | par <admin> — remplacée le … — Ouvrir ».
   « Ouvrir » réutilise `VisionneusePiece` (chargée à la demande, budget admin) et la route existante.
3. Tests : `historique-des-pieces.spec.tsx` (une version remplacée s'affiche avec « Ouvrir » ; une version purgée sans
   lien ; aucun nom de fichier dans le HTML hors de l'attribut prévu, comme aujourd'hui) ; la route
   `pieces/[pieceId]` sert une pièce `remplaceeAt` non nulle (test de route).

### PR B3 — Dépôt et remplacement par l'admin (premier émetteur d'`autre` : **après** le créneau qui a livré B1)

1. `donnees.ts` : `deposerPiece(apporteurId, type, nomFichier, octets, expireAt, origine?)` où
   `origine = { adminId: string; libelle?: string }`. Même `controlerPiece` (`photosMobile: true`, 25 Mo), même chiffrement,
   même transaction. Différences quand `origine` est présente :
   - `deposeeParAdminId`, `libelle` écrits ; statut **`deposee`** (la conformité reste un clic explicite, `jugerPiece`) ;
   - type `autre` : **jamais** de `remplaceeAt` posé sur les autres (plusieurs autorisées) ; « remplacer » une pièce
     `autre` = cibler son id (`remplaceId`) ;
   - pas d'alerte « pièce redéposée » ni `alerterPieceVigilance` (l'admin s'alerterait lui-même) — le Kbis déposé par
     l'admin coupe quand même la demande automatique (`kbis-auto.ts:143` lit toute pièce `immatriculation` courante).
2. `actions-apporteurs.ts` : `deposerPieceAdminAction(fd)` — `exigerAdmin()` en premier ; UUID ; type dans la liste
   (`identite, rib, rc_pro, vigilance, immatriculation, autre`) ; `libelle` 2-120 caractères obligatoire pour `autre`,
   nettoyé ; date de délivrance pour `vigilance` (même règle que `actions.ts:294-307`) ; refus du RIB si une demande de
   changement de compte est en cours (D6) ; fiche introuvable ou supprimée → refus. Puis `activityLog.create` :
   `action: "apporteur_reseau.piece_deposee_admin"`, `targetType: "apporteur_reseau"`, `targetId`, `adminUserId`,
   `changes: { type, pieceId, remplace: boolean }` — **ni nom de fichier, ni libellé, ni contenu**. Erreur : même règle
   que `actions.ts:316-324` (seul `err.name` part à Sentry, tags `apporteurs-piece-admin`). `rafraichir(apporteurId)`.
3. `components/admin/apporteurs/fiche/DeposerPieceAdmin.tsx` (client, chargé à la demande) : choix du type, libellé si
   « autre », fichier ; réutilise `components/dossier-en-ligne/DepotPiece.tsx` avec `action={deposerPieceAdminAction}`
   et des textes console (le composant commun prend déjà `action` et `textes`). Bouton « Remplacer » sur chaque ligne de
   `PiecesVerification` (pré-sélectionne le type, ou `remplaceId` pour « autre »).
4. Effets métier vérifiés par test (aucune transition de statut nouvelle : les règles existantes lisent la table) :
   - Kbis déposé par l'admin sur un dossier au registre muet → `piecesDemandees` / `piecesARenvoyer` ne le redemandent
     plus, la signature de l'apporteur n'est plus bloquée, le dossier peut passer « à vérifier » ; la contresignature
     exige toujours un Kbis **conforme** (case « vérifié sur le Kbis ») ;
   - pièce demandée à l'état `a_verifier` et déposée par l'admin → elle sort des pièces à redéposer par l'apporteur ;
   - pièce de vigilance déposée par l'admin puis jugée conforme → `libererSiPiecesValides` comme aujourd'hui.

**Tests rouges**

- `depot-piece-admin-acces.spec.ts` : sans session → refus ; rôle non habilité → refus ; aucune écriture.
- `depot-piece-admin-remplace-sans-effacer.spec.ts` : remplacement d'une identité → l'ancienne `remplaceeAt` posée, contenu
  intact ; nouvelle `deposeeParAdminId` = l'admin, statut `deposee`.
- `depot-piece-admin-autre.spec.ts` : deux « autre » coexistent ; libellé absent → refus ; `remplaceId` remplace la bonne.
- `depot-piece-admin-trace.spec.ts` : une ligne `activityLog` avec `{type, pieceId, remplace}` ; le nom du fichier et le
  libellé n'apparaissent ni dans `changes`, ni dans les appels Sentry/console (espion sur `Sentry.captureException` et
  `console.*`, fichier nommé `carte-identite-dupont.jpg`).
- `depot-piece-admin-kbis-debloque.spec.ts` : registre muet + Kbis admin → `piecesDemandees` ne contient plus
  `immatriculation`, aucun e-mail d'alerte Kbis.
- `depot-piece-admin-pipeline.spec.ts` : HEIC converti en JPEG, GPS retiré, 26 Mo refusé, antivirus muet → refusé
  (réutilise les fixtures de `kbis-depot-action.spec.ts` / `depot-a-l-etat-a-verifier.spec.ts`).

### PR B4 — Finitions (facultative)

Filtre « déposées par l'admin » dans `HistoriquePieces`, `LIBELLE_PIECE`/libellé dans l'export RGPD
(`rgpd-dossier-client.ts`), compteur de la navigation (`apporteurs-nav-counts.ts:50`) qui compte les pièces
`deposee` : vérifier qu'une pièce admin y entre bien (« à vérifier »).

---

## 5. Risques et garde-fous

| Risque | Parade |
| ------ | ------ |
| Ancien client Prisma lisant une ligne `autre` (app ou worker en retard d'une version) | B1 seule + un créneau complet vérifié avant B3 (§ PR B1). Règle « ajouter avant de lire, émettre après ». |
| Fuite de nom de fichier ou de libellé (souvent un nom de personne) dans les journaux | `changes` limité à `{type, pieceId, remplace}` ; Sentry : `err.name` seul ; test d'espion (B3). |
| Le dépôt admin d'un RIB pris pour un changement d'IBAN | D6 : pièce seule, IBAN inchangé ; refus si changement de compte en cours. |
| Une pièce déposée par l'admin tenue pour « vérifiée » | Statut `deposee` imposé ; conformité par `jugerPiece` seulement (test). |
| Promesse d'effacement faite aux apporteurs déjà inscrits | D1 : texte de dépôt et politique corrigés dans la même mise en ligne (A + A2). |
| Volume de la base (octets en `bytea`) | Négligeable aujourd'hui ; la purge à durées validées reste le seul effacement, éteinte par défaut. |
| Une session future réintroduit un effacement « à la conformité » | Garde de source (PR A, test 5) + doc RGPD à jour. |

Migrations : **une seule**, B1, strictement additive (valeur d'énumération, deux colonnes nullables). Aucune
suppression de colonne, de valeur ni de ligne. PR A, A2, B2, B3, B4 : aucune migration.
