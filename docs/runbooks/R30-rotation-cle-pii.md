# R30 — Rotation de la clé de chiffrement PII (`PII_ENCRYPTION_KEY`)

> Chantier #2464, point 27. Script : `scripts/securite/rotation-cle-pii.ts`. Registre : `src/lib/pii-colonnes-chiffrees.ts`.
> Dépôt public : aucune clé, aucune valeur dans ce fichier. Les clés vivent dans Coolify et dans le coffre du fondateur.

## ⛔ À lire en premier : l'ancienne clé ne peut PAS être retirée tant que tout n'est pas réécrit

`PII_ENCRYPTION_KEY` chiffre **toute** l'application, pas seulement les apporteurs.

**État du registre (relevé du 29/12) : 102 colonnes dans 55 tables**, contre 36 colonnes et 18 tables avant.
Il reste **deux obstacles**, et tant qu'ils existent **la phase D est INTERDITE** (retirer l'ancienne clé rendrait ces
données illisibles pour toujours).

**1. Dix colonnes au registre mais NON RÉÉCRITES** (un déclencheur en base refuse la modification, sans dérogation pour
la rotation) : `faits` (6 colonnes de texte), `enregistrement_consentements` (`texte_annonce`, `texte_reponse`),
`audit_terrain_evenements.donnees_chiffrees`, `audit_terrain_rapports.contenu_chiffre`. Il faudra une migration (fiche 3).
Ne jamais détourner `axion.effacement_rgpd` pour les réécrire.

**2. Trois cas spéciaux déclarés, non traités par le script de base** (`CAS_SPECIAUX`, affichés « NON COUVERT » ; les
fichiers R2 ont leur propre script, voir « Fichiers R2 ») :

| Genre       | Où                                                          |
| ----------- | ----------------------------------------------------------- |
| Clé double  | `transcriptionSegment.texte`                                |
| Fichiers R2 | morceaux de son des visios ; factures reçues des apporteurs |

**Les chiffrés rangés dans un JSON sont réécrits** (`COLONNES_JSON`, `scripts/securite/rotation-cle-json.ts`, lancé par
le même script) : `setting.value`, `questionnaire.reponses`, `rapportAvantAudit.propositionsFiche`,
`submission.details`, `activityLog.changes`, `teamMemberEvent.details`. Le document entier est parcouru ; seule la
chaîne chiffrée est écrite, et seulement si la valeur lue est encore là. Compteurs propres au JSON :

- `horsChemin` : chiffré trouvé ailleurs qu'aux chemins déclarés (réécrit quand même ; ajouter le chemin au registre) ;
- `suspectes` : texte qui contient `enc:v1:` ou `enc:v2:` sans en avoir la forme (peut être tapé dans un formulaire) ;
  jamais touché, à instruire ;
- `nonTraitables` : chiffré à la racine du JSON ou chiffré imbriqué ; le script ne sait pas l'écrire.

Restent aussi, sans bloquer la phase D parce qu'ils expirent d'eux-mêmes : les codes à usage unique dans la file d'envoi
(Redis) et deux cookies du carnet apporteur.

**Deux garde-fous** : `scripts/securite/__tests__/garde-colonnes-chiffrees.spec.ts` rougit si le code chiffre une colonne
absente du registre, des colonnes JSON et des cas spéciaux. Elle lit le code : une recopie d'un chiffré vers une colonne au nom anodin,
ou vers un JSON, lui échappe. L'inventaire sur la vraie base reste donc obligatoire ; il ne vérifie pas le chemin à
l'intérieur d'un JSON déjà déclaré (la rotation, elle, parcourt tout le document).

**Jouable en production** dans le conteneur du worker, une fois l'image qui porte le script mise en ligne (voir
ci-dessous). L'inventaire, lui, n'est **pas** dans l'image : il se lance depuis un clone du dépôt.

## Contrôle en lecture seule dans le conteneur du worker (production)

N'écrit rien, ne demande aucune clé à saisir (le conteneur a déjà les siennes). Sur le serveur :

```bash
# 1. Nom du conteneur du worker (préfixe = identifiant de l'application worker dans Coolify).
docker ps --format '{{.Names}}' | grep '^<UUID_APPLICATION_WORKER>'

# 2. Les trois scripts sont-ils dans l'image en service ?
docker exec <CONTENEUR_WORKER> sh -c 'test -f /app/scripts/securite/rotation-cle-pii.ts && test -f /app/scripts/securite/rotation-cle-json.ts && test -f /app/scripts/securite/rotation-cle-r2.ts' && echo présents

# 3. Contrôle.
docker exec <CONTENEUR_WORKER> sh -c 'cd /app && node_modules/.bin/tsx scripts/securite/rotation-cle-pii.ts --controle'; echo "code=$?"
```

Avec un sel (facultatif, voir « Mode contrôle ») : `read -rs PII_CONTROLE_SEL && export PII_CONTROLE_SEL`, puis
ajouter `-e PII_CONTROLE_SEL` à `docker exec` (la valeur ne passe pas sur la ligne de commande).

**Ce qu'on doit lire** :

- `MODE : CONTRÔLE (lecture seule …)` en première ligne ;
- une ligne par colonne : `modele.champ : lues=… valeurs=… illisibles=… vides=… empreinte=…` (ou `IGNORÉE`), puis une
  par colonne JSON : `modele.champ [json] : lues=… valeurs=… illisibles=… empreinte=…` ;
- `EMPREINTE GLOBALE : …` : à noter, avec les lignes, pour comparer après la phase C ;
- `Colonnes : … ; illisibles : 0 ; non parcourues : …` ;
- les lignes `NON COUVERT par l'empreinte …` : attendues tant que les cas spéciaux existent ;
- `code=0`. **`code=1`** : au moins une valeur illisible, ou le script a échoué (`rotation-cle-pii : échec : <code>`).
  **`code=2`** : refus (argument ou clé), rien n'a été lu. `--verdict` est refusé avec `--controle`.

L'essai (même commande sans `--controle`) n'écrit rien non plus et donne les **identifiants** des lignes illisibles.

Le script tourne dans le conteneur du worker et partage sa limite mémoire : le lancer hors d'une grosse tâche
(transcription en cours), et jamais pendant une mise en ligne (le conteneur est remplacé : relancer).

⛔ **Un contrôle réussi n'autorise PAS à retirer l'ancienne clé** : interdit tant que les cas spéciaux et les fichiers
chiffrés hors base (R2 : son des visios, factures des apporteurs) ne sont pas traités (voir phase D).

### Inventaire (lecture seule) : à lancer avant la phase C et avant la phase D

`pnpm tsx scripts/securite/inventaire-colonnes-chiffrees.ts` (avec `DATABASE_URL`, sans clé). Il compte, par
`table.colonne`, les valeurs qui commencent par `enc:v1:` ou `enc:v2:`, celles qui les contiennent, et les binaires
`AXB1`. Il n'affiche que des noms et des comptes. Il sort en **code 1** si une colonne porte du chiffré sans figurer
au registre, ou si une entrée du registre ne correspond à aucun champ du schéma. Dans ce cas : ajouter la colonne au
registre (après avoir vérifié son AAD dans le code qui écrit), jamais l'ignorer.

### Mode contrôle : prouver que la rotation ne change aucun clair

`node_modules/.bin/tsx scripts/securite/rotation-cle-pii.ts --controle` (incompatible avec `--appliquer`, n'écrit rien). Pour
chaque colonne : nombre de valeurs lisibles et empreinte SHA-256 de tous les clairs, triés par identifiant, calculée en
mémoire ; plus une « EMPREINTE GLOBALE ». Rien de clair n'est affiché. Les valeurs illisibles sont comptées, jamais
hachées. **Lancer le contrôle juste avant la phase C et juste après.** Une réécriture ne change aucune empreinte, même
si tous les chiffrés ont changé. Mais **les empreintes ne sont comparables que si rien n'a été écrit entre les deux
contrôles** (site, worker, console) : une ligne ajoutée, modifiée ou effacée change l'empreinte globale sans rien
d'anormal. Comparer donc **colonne par colonne**, avec `lues` et `valeurs` : mêmes `lues` et `valeurs` mais empreinte
différente = une valeur a changé, à expliquer (écriture de l'application) avant de continuer.
L'empreinte « avant » se prend **avec ce code** (celui qui lit aussi les JSON) : une empreinte relevée avec une version
antérieure du script n'est pas comparable. `PII_CONTROLE_SEL` (facultatif, valeur secrète jetable) transforme l'empreinte en
HMAC pour qu'elle ne permette pas de tester des clairs devinés ; la poser identique avant et après, ne pas la conserver.

## Blocage 2 LEVÉ (PR-1) : les quatre empreintes HMAC lisent `PII_EMPREINTE_SECRET`

Les quatre modules qui utilisaient `PII_ENCRYPTION_KEY` comme clé HMAC (`src/lib/security/email-hash.ts`,
`src/features/tour-de-france/chiffrement.ts`, `src/server/guides-reseau/origines.ts`, `src/server/audit-terrain/reception.ts`)
passent désormais par `src/lib/security/empreinte-secret.ts` : ils lisent `PII_EMPREINTE_SECRET` et, s'il est absent,
retombent sur `PII_ENCRYPTION_KEY` (mêmes empreintes qu'avant, aucun changement de comportement).

**À faire AVANT la phase B** : poser `PII_EMPREINTE_SECRET` sur l'app ET le worker, avec la **valeur actuelle** de
`PII_ENCRYPTION_KEY` (64 hexadécimaux), puis ne plus jamais la tourner. Vérifier que les empreintes ne bougent pas, puis seulement
remplir `PII_ENCRYPTION_KEYS_LECTURE`.

Garde-fou : si `PII_ENCRYPTION_KEYS_LECTURE` est remplie et `PII_EMPREINTE_SECRET` absent, le démarrage échoue (`src/env.ts`)
et chaque calcul d'empreinte lève `EmpreinteSecretManquantError`, au lieu de recalculer en silence. Le test
`src/lib/__tests__/hmac-sur-cle-pii.spec.ts` (liste de dette vide) échoue dès qu'un fichier de `src/` refait un HMAC sur `PII_ENCRYPTION_KEY`.

## Ce que le trousseau fait

- `PII_ENCRYPTION_KEY` : la clé qui **chiffre** (écriture) et qui est essayée en premier à la lecture.
- `PII_ENCRYPTION_KEYS_LECTURE` : clés hexadécimales de 64 caractères, séparées par des virgules, **déchiffrement seul**.
- Le format des chiffrés (`enc:v1`, `enc:v2`, `AXB1`) ne porte pas d'identifiant de clé : on essaie chaque clé, l'étiquette
  GCM dit laquelle est la bonne.
- Les deux variables sont à poser **identiques sur l'app ET sur le worker**.

## Phase A — Préparer (rien n'est encore écrit avec la nouvelle clé)

1. Sauvegarde de la base, et vérifier qu'elle se restaure (R22).
2. Générer la nouvelle clé, hors du dépôt : `openssl rand -hex 32`. La mettre au coffre.
3. Coolify, **app et worker** : d'abord `PII_EMPREINTE_SECRET` = valeur actuelle de `PII_ENCRYPTION_KEY` (obligatoire, sinon le démarrage échoue), puis `PII_ENCRYPTION_KEYS_LECTURE` = nouvelle clé (on ajoute ; `PII_ENCRYPTION_KEY` ne change pas).
4. Redémarrer les deux. Chaque conteneur sait maintenant **lire** la nouvelle clé.

## Phase B — Basculer l'écriture, sur les deux à la fois (les quatre HMAC sont découplés : voir « Blocage 2 LEVÉ »)

1. Coolify, app et worker : `PII_ENCRYPTION_KEY` = **nouvelle** clé ; `PII_ENCRYPTION_KEYS_LECTURE` = **ancienne** clé.
2. Redémarrer les deux. Pour les chiffrés (AES-GCM), chaque conteneur lit les deux clés : l'ordre de redémarrage n'importe plus. Ce n'est PAS vrai des empreintes HMAC, d'où l'interdit ci-dessus.
3. Les nouvelles écritures utilisent la nouvelle clé. Les chiffrés existants restent sous l'ancienne, lisibles.

## Phase C — Réécrire l'existant

Dans le conteneur du worker (`docker exec <CONTENEUR_WORKER> sh -c 'cd /app && …'`, ses clés sont celles de la
phase B), ou depuis un clone du dépôt avec `DATABASE_URL` de production, `PII_ENCRYPTION_KEY` = nouvelle et
`PII_ENCRYPTION_KEYS_LECTURE` = ancienne :

**Garde de `--appliquer`** : le script fait d'abord un essai complet (même avec `--table`) et refuse d'écrire (code 2)
si l'ancienne clé n'est pas en lecture, ou si **aucune** valeur n'est déjà sous la clé courante (rien ne prouve alors
que le site écrit avec elle). Après la phase B, attendre une écriture du site (un formulaire suffit) si besoin.
Après la première écriture du script, cette preuve est vraie d'office : elle ne remplace pas le canari.

**Ordre** : d'abord, OBLIGATOIREMENT, `--appliquer --accepter-non-couverts --table setting` (canari : `temoin_cle_ok_le` de `battements_circuit` doit avancer
ensuite côté worker), puis les colonnes ordinaires et à déclencheur, puis les JSON (le journal d'activité recopie des
chiffrés de colonnes : les colonnes d'abord). **Le lendemain, un second passage complet** : un JSON relu puis réécrit
en entier par l'application peut remettre un ancien chiffré. Sans `--table`, un passage traite les colonnes puis les JSON.

1. Essai (par défaut, n'écrit rien) : `node_modules/.bin/tsx scripts/securite/rotation-cle-pii.ts`
2. Lire le rapport : `lecture` = lignes à réécrire ; `illisibles` = chiffrées par une clé inconnue (listées par
   **identifiant**, jamais modifiées : à instruire une par une, ne jamais forcer) ; `claires` = pas chiffrées (hors rotation).
3. Appliquer table par table : `node_modules/.bin/tsx scripts/securite/rotation-cle-pii.ts --appliquer --accepter-non-couverts --table apporteurReseau`, etc.
   `--appliquer` est refusé sans ancienne clé de lecture, si elle est identique à la nouvelle, ou sans
   `--accepter-non-couverts` (ce drapeau dit « je sais que l'ancienne clé doit rester »).
   En cas d'arrêt (coupure, mise en ligne, erreur `ÉCHEC … (id)`) : relancer la même commande, les lignes déjà
   réécrites sont passées.
   Lots de 200 (5 pour les colonnes de fichiers), reprise par curseur. Chaque écriture est conditionnelle sur l'ancienne valeur : une écriture concurrente
   fait échouer la mise à jour, la ligne est relue et reprise. Relançable sans risque (idempotent).
4. Les tables à déclencheur (`apporteur_changements_iban`, `apporteur_changements_iban_rib`, `apporteur_iban_historique`)
   passent par `SET LOCAL axion.reecriture_pii = 'rotation'` posé par le script dans la transaction ; la migration
   `20261128201000_apporteurs_rotation_rib` doit être en ligne (sortie du garde des RIB joints).
   Le script remet `majAt` (`@updatedAt`) tel quel sur `apporteur_reseau` et `presentation_entreprise` : la rotation
   n'est pas une activité de la personne et ne doit pas remettre à zéro le compteur d'inactivité de la purge RGPD.
   Quand une table a un champ `@updatedAt` ou équivalent (`majAt` du registre), il est remis tel quel. Si une ligne
   a été mise à jour en SQL brut (`now()`), la comparaison à la milliseconde peut produire un « conflit » : sans
   danger (rien n'est écrasé, la ligne est listée par identifiant) ; relancer.
5. Rejouer l'essai : il doit afficher **0 `lecture` et 0 `illisibles`** pour chaque table du registre réécrivable et
   pour chaque colonne JSON, avec 0 `suspectes`, 0 `conflits`, 0 `nonTraitables`. `--verdict` sort en **code 3** tant
   que l'on ne peut pas conclure (reste à traiter, colonne non réécrite, cas spécial, ou filtre `--table`).
6. Relancer `--controle` et comparer à celui d'avant, colonne par colonne (voir « Mode contrôle »).

**Codes de sortie** (priorité 2 > 1 > 3 > 0) : **2** = refus d'usage, rien n'est écrit ; **1** = anomalie (illisible,
conflit, suspecte, non traitable, échec en cours de route) ; **3** = `--verdict` non concluant, sans anomalie ; **0** sinon.

## Fichiers R2 (fiche 4) : `scripts/securite/rotation-cle-r2.ts`

Après la phase B **et après** `rotation-cle-pii.ts --appliquer --table setting` (phase C). Mêmes clés que la phase C,
plus les variables `R2_*`. Se lance dans le conteneur du worker (`node_modules/.bin/tsx …`) ou depuis un clone du
dépôt. Le script ne supprime rien et n'affiche que des nombres et des noms d'objets.

**Gardes** (`--appliquer` refusé avant toute écriture, code 2) : les deux clés présentes, bien formées et différentes ;
`PII_EMPREINTE_SECRET` **posé** (sinon refus : l'inversion des clés ne serait pas vérifiable) et différent de
`PII_ENCRYPTION_KEY` ; témoin de clé (`settings`, clé
`visio.temoin-cle`) déchiffrable avec la clé **courante**. Le site n'écrit ce témoin qu'une fois : c'est la rotation de
`setting`, elle-même gardée par la preuve de phase B, qui le fait passer sous la nouvelle clé. En essai, les mêmes
manques n'arrêtent pas le comptage mais le verdict est refusé. Témoin absent (enregistreur jamais utilisé) : refus.

- **Factures reçues des apporteurs** : réécrites sur place, seulement si l'objet n'a pas changé (`If-Match`), après
  contrôle de l'empreinte gardée en base et relecture. Empreinte différente, illisible ou conflit : objet laissé tel
  quel, à instruire. Une facture **déjà** sous la clé courante est comparée aussi à l'empreinte de la base : si elle
  diffère, anomalie (code 1), sans aucune écriture. Un fichier sans ligne en base est réécrit et compté « sans ligne ». Au-delà de 11 Mo, l'objet
  n'est pas lu.
- **Son des visios** (`visio-audio/`) : **jamais réécrit**, seulement compté (10 premiers noms affichés). La
  conservation de 30 jours l'efface. 35 jours après la phase B, un son encore sous l'ancienne clé est une anomalie de
  purge : la signaler au fondateur, ne pas la supprimer à la main sans décision.

1. Essai (n'écrit rien) : `node_modules/.bin/tsx scripts/securite/rotation-cle-r2.ts`
2. **Contrôle côté SITE, avant tout `--appliquer` sur les fichiers** : le site doit répondre normalement avec la
   nouvelle clé. Console → Rendez-vous → « Enregistreur des visios » : « Clé de chiffrement (site) » doit dire
   « prête », et l'enregistreur répondre sans 503 (un succès est gardé 10 minutes en mémoire : attendre ce délai après
   la rotation de `setting`). Sinon : STOP. Pourquoi : le témoin lu par le script prouve que le script de base et celui
   des fichiers ont la même clé, pas que le site a la même.
3. Une seule facture : `… --appliquer --limite 1`. Son nom est celui qui figure en `[restants]` à l'essai et n'y
   figure plus après ce passage (il finit par `<identifiant de la facture>.pdf`). **Ouvrez la facture réécrite depuis
   la console du SITE** (Apporteurs → Commissions, « Ouvrir le PDF ») ; **si elle ne s'ouvre pas : STOP, ne lancez
   rien d'autre, gardez les deux clés en place, vérifiez que la clé courante est la même sur le site et sur le
   worker.** Si elle s'ouvre : `… --appliquer`.
4. Le lendemain, puis 35 jours après la phase B : `… --inventaire` (lit 4 octets de chaque objet du compartiment et
   trouve un usage oublié). Attendu : « VERDICT R2 : complet ».

**Le verdict est refusé** si : un objet reste sous l'ancienne clé, est illisible, en conflit ou d'empreinte différente ;
pour les factures : aucun objet (mauvais compartiment ? ou aucune facture jamais reçue : décision du fondateur), objet
vide, abîmé ou en clair, objet disparu entre la liste et la lecture, `cle_r2` de la base absent du stockage, objet trop
gros ; liste incomplète, `--limite` ou inventaire non fait.

**Codes de sortie** (priorité 2 > 1 > 3 > 0) : 2 = refus d'usage, rien n'est écrit ; 1 = anomalie à instruire ou échec
(l'objet en cause est nommé) ; 3 = verdict non concluant ; 0 = verdict complet.

Les noms d'objets portent un identifiant d'apporteur : ne pas coller ce journal dans un lieu public.

Les deux lignes « NON COUVERT [r2] » du script de base restent affichées : voir l'exception de la phase D.

### Retour arrière des fichiers

Le script refuse **exprès** de remettre les factures sous l'ancienne clé (clé courante égale à
`PII_EMPREINTE_SECRET` : code 2). Ce n'est pas nécessaire : tant que les **deux** clés restent en place, le site lit les
factures réécrites comme les autres. **Ne jamais retirer une clé pendant un retour arrière** : la nouvelle passe dans
`PII_ENCRYPTION_KEYS_LECTURE` (voir « En cas de problème »), elle ne disparaît pas.

## Phase D — Retirer l'ancienne clé (INTERDITE tant qu'il reste une colonne non réécrite ou un cas spécial)

Conditions, toutes : l'inventaire sort sans erreur ; les colonnes bloquées par un déclencheur et la table à clé
double sont réécrites (fiche 3), les JSON aussi (second passage compris) ; les fichiers R2 sont réécrits ou prouvés purgés (fiche 4) ; l'essai affiche
0 `lecture` et 0 `illisibles` partout, sans aucune ligne « NON RÉÉCRITE », « NON COUVERT » ni « IGNORÉE » (**seule
exception** : les deux lignes « NON COUVERT [r2] » des fichiers hors base, acceptées SEULEMENT si
`rotation-cle-r2.ts --inventaire` a rendu « VERDICT R2 : complet », code 0, avec les mêmes clés) ; les
empreintes de `--controle` sont identiques à celles d'avant (colonne par colonne, tout écart expliqué) ; plus aucune ligne n'a été écrite avec l'ancienne clé
depuis la phase B.

1. Retirer l'ancienne clé de `PII_ENCRYPTION_KEYS_LECTURE` sur app et worker, redémarrer.
2. Garder l'ancienne clé **hors ligne** (coffre) un an : une sauvegarde antérieure à la phase B n'est lisible qu'avec elle.

## En cas de problème

- Valeurs illisibles : ne rien écraser. Chercher quelle clé les a produites (sauvegarde, ancienne rotation).
- Retour arrière avant la phase D : remettre `PII_ENCRYPTION_KEY` = ancienne et la nouvelle dans `PII_ENCRYPTION_KEYS_LECTURE`
  (le trousseau lit les deux, rien n'est perdu).
- Le script ne journalise jamais une valeur en clair ni une clé : seuls des identifiants et des compteurs apparaissent.
