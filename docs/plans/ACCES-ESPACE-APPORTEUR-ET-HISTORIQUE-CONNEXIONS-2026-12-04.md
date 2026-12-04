# Accès à l'espace d'un apporteur et historique de ses connexions : plan par lots

> **Écrit le** 2026-12-04 sur `origin/main` à `33e717bc`. **Aucun code produit** : ce document est un
> plan pour des développeurs Sonnet. Chaque lot est une PR ouverte en brouillon, passée en « prête »
> une seule fois, à la fin du lot (règle CI-LOT1 de `AGENTS.md`).
> **Tient compte de** : le plan de refonte de la console (`docs/plans/REFONTE-CONSOLE-APPORTEURS-2026-12-04.md`,
> branche `plan/refonte-console-apporteurs`, PR #2871) et ses PR brouillons #2879 (lot 0), #2889
> (lot 1), #2893 (lot 3), #2880 (lot 4), #2882 (lot 5), #2878 (lot 6), #2874 (lot 7), #2876 (lot 8)
> et #2875 (lot 9). **Le lot 2 de la refonte n'est pas encore ouvert.** C'est lui qui pose les
> onglets de la fiche (`P/[id]/page.tsx`).
> **Demande de Williams** : (1) depuis la fiche d'un apporteur, ouvrir « sa page », c'est-à-dire
> voir son espace comme il le voit ; (2) savoir à chaque fois qu'il s'est connecté, avec un
> historique clair sur sa fiche.

---

## 0. Résumé pour Williams (en clair)

1. Sur la fiche d'un apporteur, un bouton **« Voir son espace »** affiche son espace tel qu'il le voit :
   accueil, entreprises, commissions, documents, etc.
2. En haut de cet écran, un bandeau bien visible indique **« Vue administrateur — lecture seule »** :
   rien n'y est cliquable pour agir à sa place, et rien ne change dans son dossier.
3. Vous ne vous connectez pas « en tant que lui » : on vous montre ses écrans avec ses données. Son lien
   personnel n'est ni utilisé ni copié, et il n'est pas déconnecté.
4. Chaque ouverture de son espace par quelqu'un de l'équipe est notée, avec le nom de la personne et l'heure.
5. Un nouvel onglet **« Connexions »** de la fiche liste chaque visite de l'apporteur : jour et heure,
   durée, nombre de pages vues, appareil (téléphone ou ordinateur), navigateur et ville approximative.
6. Les **tentatives ratées** y figurent aussi, par exemple « a essayé un ancien lien ». Un bouton vous mène
   alors directement à l'envoi d'un nouveau lien.
7. En haut de la fiche, une ligne résume : « Dernière connexion : mardi 2 décembre à 18 h 42, sur téléphone ».
8. Le suivi **commence le jour de la mise en ligne**. Avant cette date, aucune connexion n'avait été
   enregistrée, et l'écran l'indique.
9. RGPD : l'adresse IP n'est jamais conservée en clair, seulement une empreinte. La politique de
   confidentialité est complétée **avant** le début de l'enregistrement.
10. **Une seule décision vous est demandée** (§ 6) : au bout de 12 mois, alléger ces lignes (on garde la
    date, on retire l'appareil et la ville) ou tout garder.

---

## 1. Ce qui existe aujourd'hui (vérifié dans le code)

### 1.1 Comment un apporteur entre dans son espace

**Il n'y a ni mot de passe ni session.** L'espace est un **lien personnel signé** :

```
https://axion-ia.com/apporteur/dossier/<apporteurId>/<jeton>
```

- `src/features/apporteurs-reseau/jeton.ts` : `jeton = HMAC(clé, "apporteur-dossier:v1:" + id + ":" + versionLien)`.
  Rien n'est stocké. Le serveur **recalcule** le jeton à chaque page et le compare à temps constant
  (`jetonDossierValide`).
- `ApporteurReseau.versionLien` (`prisma/schema.prisma:16548`) : incrémenter cette valeur **révoque
  tous les liens déjà envoyés**.
- **Chaque page** de l'espace appelle `lireDossierParLien(id, jeton)`
  (`src/features/apporteurs-reseau/donnees.ts:330`). Elle renvoie `null` pour un lien faux ou révoqué,
  et un dossier `restreint: true` pour un dossier retiré ou résilié avec de l'argent encore en jeu.
  15 `page.tsx`, 8 `route.ts` (PDF) et les actions serveur l'appellent.
- **Déconnexion** (`actions-deconnexion.ts` → `features/apporteurs-reseau/deconnexion.ts`) : incrémente
  `versionLien` et écrit `ActivityLog { action: "apporteur.deconnexion" }`.
- **« Retrouver mon espace »** (`src/app/apporteur/dossier/retrouver/actions.ts`) : il s'agit d'un
  **lien magique**. L'apporteur tape son e-mail et reçoit le lien de la version courante. La réponse
  est la même que l'adresse soit connue ou non, et le nombre de demandes est limité par IP et par adresse.
- **Navigation de l'espace** : de simples `<a>`, rechargement complet à chaque page (`EspaceCadre.tsx`,
  composant serveur). **Il n'y a pas de `layout.tsx` sous `[jeton]`.**
- Le layout racine `src/app/apporteur/layout.tsx` se trouve hors `[locale]` et hors `matcher` du proxy.
  Les en-têtes (`no-store`, `noindex`, CSP) viennent de `next.config.ts`.

### 1.2 Une trace de connexion existe-t-elle ? **Non.**

- `ActivityLog` (`schema.prisma:1713`) ne contient que la **déconnexion** (`apporteur.deconnexion`).
  Aucune ouverture n'est tracée.
- Aucune colonne `dernierAcces` ni `lastSeen` dans `ApporteurReseau`, et aucune table de session
  apporteur. `AdminUser.lastLoginAt` existe, mais seulement pour l'équipe.
- Aucun usage des en-têtes Cloudflare `cf-ipcountry` ou `cf-ipcity`, et aucune bibliothèque d'analyse
  du navigateur.
- Outils réutilisables : `hashIp` et `hashUserAgent` (`src/lib/security/ip-hash.ts`, SHA-256 salé,
  16 hex), `getClientIp` / `getClientUserAgent` (`src/lib/client-ip.ts`), `checkRateLimit`
  (`src/lib/rate-limit.ts`), et `after` de `next/server` (déjà utilisé dans
  `src/server/notifications/apres-reponse.ts`).

**Conséquence** : l'historique ne peut pas être reconstitué pour le passé. Il démarre à la mise en ligne
du lot 9, et l'écran doit le dire.

### 1.3 Côté console

- Fiche : `src/app/[locale]/(admin)/[adminPrefix]/apporteurs/[id]/page.tsx`. Garde :
  `gardePage("consultation")`. Les données personnelles s'affichent si
  `peutOuvrirDossierApporteur(role)` est vrai, soit `super_admin`, `admin`, `responsable_qualite` et
  `secretaire` (`src/server/auth/habilitations.ts:437`).
- Modèle de trace d'une consultation admin : `apporteurs/[id]/pieces/[pieceId]/route.ts:68-80`
  (`ActivityLog { adminUserId, action: "apporteur_reseau.piece_ouverte", targetType: "apporteur_reseau" }`),
  qui ne bloque jamais.
- Refonte (plan #2871) : le **lot 2** transformera la fiche en **6 onglets** `?onglet=` (`dossier`,
  `contrat`, `activite`, `echanges`, `reseau`, `fin`), avec un en-tête `AdminPageHeader` portant
  **une seule action pleine**. La charte est terracotta, sans aucun bleu (`.admin-ton-apporteurs`,
  lot 0 / #2879). **Ce plan-ci s'y insère** (lot 11), sans toucher aux fichiers des lots de la refonte.

---

## 2. Choix techniques justifiés

### 2.1 « Voir son espace » : on rend les mêmes écrans dans la console, on n'usurpe pas sa session

**Retenu** : une route **console** `…/apporteurs/[id]/espace/[[...onglet]]` qui rend **les mêmes
composants** que l'espace, avec les données de l'apporteur lues par son identifiant, en **mode
console**.

**Écarté** : fabriquer le jeton de l'apporteur (`urlDossier`) et ouvrir son vrai lien, que ce soit
directement ou dans un `iframe`. Raisons :

1. **Le jeton est une clé complète.** Il permet de déclarer une entreprise, de déposer une pièce, de
   changer l'IBAN, d'accepter un avenant ou de se déconnecter. Ouvrir l'espace avec ce jeton, c'est
   **pouvoir agir à sa place**. La règle « lecture seule » ne tiendrait que par discipline.
2. **Ce jeton ne se révoque pas pour l'admin seul.** Il n'y a qu'une `versionLien` : couper l'accès de
   l'admin couperait aussi celui de l'apporteur.
3. **Fuite du secret.** L'URL portant le jeton se retrouverait dans l'historique du navigateur de
   l'admin, dans les journaux Cloudflare et dans l'en-tête `Referer`.
4. **Historique faussé.** Chaque visite de l'admin compterait comme une connexion de l'apporteur.
5. **Pas de trace nominative.** L'espace ne connaît pas la session NextAuth (avec 2FA) de l'équipe : on
   ne saurait pas **qui** a regardé.
6. **Défense en profondeur avec le rendu console.** Aucun jeton n'existe dans la page console. Si un
   formulaire de l'espace s'y glissait par erreur, son action serveur appellerait
   `lireDossierParLien(id, "")`, qui renverrait `null`, et **rien ne s'écrirait**.

**Ce que cela coûte** : extraire le corps de chaque page de l'espace dans un composant « vue »
réutilisable (lots 3 à 5). C'est aussi ce qui garantit qu'**il n'y a qu'une seule source** : l'admin
voit exactement le composant que l'apporteur voit, sans copie qui pourrait dériver.

### 2.2 Le « contexte » de rendu

Un type unique, transmis à chaque vue :

```ts
// src/app/apporteur/dossier/[id]/[jeton]/_vues/contexte.ts  (dossier privé « _ » : non routé)
export type ContexteEspace =
  | { mode: "apporteur"; id: string; jeton: string; base: string } // base = /apporteur/dossier/<id>/<jeton>
  | { mode: "console"; id: string; base: string }; // base = /fr/<adminPrefix>/apporteurs/<id>/espace
```

**Règles du mode console**, toutes vérifiées par des tests :

- **aucun `jeton`** dans le HTML : aucun `name="jeton"`, aucun chemin `/apporteur/dossier/` ;
- **aucun `<form>`** et aucun composant client interactif de l'espace, à savoir
  `DeclarationEntreprise`, `DepotPiece`, `MonCompteBancaire`, `AcceptationAvenant`, `FormulaireAide`,
  `FormulairePage`, `OutilsCommunication`, `LienAide`, `DossierEnLigne` et le bouton de déconnexion.
  Chacun est remplacé par un encart inerte `ActionReservee` : « Ici, l'apporteur voit le bouton
  « Déclarer une entreprise ». Il ne fonctionne pas dans la vue administrateur. » ;
- les **liens de navigation** entre onglets pointent vers `base` (la route console). Les liens vers
  des **documents** (PDF du contrat, relevés, factures, charte, livret, guide, fiche commissions) et
  vers les pages hors menu (ma-page, outils, avenant, grille) sont rendus en **texte non cliquable**,
  suivi de la mention « (lien actif pour l'apporteur) » ;
- **aucune URL signée R2** n'est fabriquée (`getSignedUrlR2` de `documents/page.tsx`) ;
- **aucune écriture en base.** Vérifié : les lecteurs appelés par les pages de l'espace ne font aucun
  `update`/`create` (`donnees.ts` n'écrit que dans des fonctions d'action). Un test de garde le vérifie
  sur la route console (§ lot 6).

### 2.3 Droits : qui peut voir l'espace et l'historique ?

**Recommandation : les 4 rôles qui voient déjà les données personnelles de la fiche**, soit
`super_admin`, `admin`, `responsable_qualite` et `secretaire`. `editor` et `reader` sont exclus.

- La vue de l'espace ne montre **rien de plus** que la fiche : identité, entreprises, commissions,
  IBAN **masqué**, pièces avec leur état, mais **jamais leur contenu**. Williams a décidé que
  `responsable_qualite` et `secretaire` auront accès au contrat et aux pièces : leur fermer une vue
  **moins riche** n'aurait pas de sens.
- C'est précisément l'outil d'une secrétaire qui répond au téléphone : « Je ne trouve pas où déclarer »
  → elle ouvre la même page que lui.
- Deux fonctions **SSOT**, dans `habilitations.ts`, sont créées pour pouvoir diverger plus tard sans
  toucher les écrans :
  `peutVoirEspaceApporteur(role)` et `peutVoirConnexionsApporteur(role)`. Toutes deux valent
  aujourd'hui `peutOuvrirDossierApporteur(role)`.
- Le **contrat en PDF** et les **pièces** gardent leurs propres gardes de route (`admin` et
  `super_admin` aujourd'hui). La vue de l'espace ne les ouvre pas (texte non cliquable, § 2.2). Quand la
  décision de Williams sur ces deux routes sera codée (PR séparée, point 4 du § 4 de la refonte), rien
  ne changera ici.

### 2.4 Ce qu'est une « connexion »

L'espace n'a pas de session : **chaque page chargée** est un accès vérifié. Une ligne par page
noierait Williams. Une ligne de l'historique représente donc une **visite** :

> **Visite** : des pages ouvertes avec un lien valide, depuis le même appareil (même empreinte d'IP et
> même navigateur), sans pause de plus de **30 minutes**. Elle porte une heure de début, une heure de
> dernière activité et un nombre de pages.

Les autres événements de l'historique :

| `evenement`           | Quand                                                                                   | Libellé pour Williams                           |
| --------------------- | --------------------------------------------------------------------------------------- | ----------------------------------------------- |
| `ouverture`           | lien valide, l'espace s'affiche (y compris en mode restreint)                           | « S'est connecté »                              |
| `echec_ancien_lien`   | le jeton correspond à une **ancienne** `versionLien` (de 1 à 20 versions en arrière)    | « A essayé un ancien lien (remplacé depuis) »   |
| `echec_lien_invalide` | identifiant d'apporteur existant, mais jeton qui ne correspond à aucune version récente | « Lien incorrect (mal copié ?) »                |
| `echec_espace_ferme`  | lien valide, mais l'espace est fermé (refusé, résilié ou retiré sans argent en jeu)     | « A essayé d'ouvrir son espace, qui est fermé » |
| `deconnexion`         | bouton « Se déconnecter »                                                               | « S'est déconnecté »                            |
| `lien_demande`        | « Retrouver mon espace » a **envoyé** un lien à cette fiche                             | « A demandé un nouveau lien par e-mail »        |

Règles :

- **Rien pour un identifiant inconnu.** Une URL au hasard ne crée aucune ligne, pour que la table ne
  puisse pas être remplie de l'extérieur.
- **Les échecs se regroupent aussi** : même apporteur, même événement, même empreinte d'IP, à moins de
  30 minutes. `nombre` est alors incrémenté (« 3 tentatives »).
- **Plafond** : `checkRateLimit("apporteur:journal:<id>", { limit: 60, windowSec: 3600, surPanne: "autoriser" })`
  sur la **création** de lignes. Au-delà, rien n'est écrit (et `signalerErreurReseau` est appelé une
  fois). L'écriture de l'historique n'est pas un acte de sécurité : en cas de panne de Redis, on
  l'autorise.
- **Ouvertures automatiques** : les logiciels de messagerie (Outlook SafeLinks, scanners
  antivirus, aperçus de liens) ouvrent le lien **avant** l'apporteur. Le navigateur est classé
  `automatique = true` s'il correspond à une liste fermée (`bot`, `crawler`, `spider`, `preview`,
  `Microsoft Office`, `MSOffice`, `Outlook`, `GoogleImageProxy`, `HeadlessChrome`, `python`, `curl`,
  `Go-http-client`, `facebookexternalhit`, `Slackbot`, `WhatsApp`, ou navigateur absent). Ces lignes
  sont **enregistrées mais masquées par défaut** (« 2 ouvertures automatiques par un logiciel de
  messagerie — afficher »). Sans cela, Williams croirait que l'apporteur s'est connecté à la seconde
  où l'e-mail est parti.
- **Ce qui n'est pas une connexion** : le téléchargement d'un PDF (`route.ts`), l'aperçu console
  (§ 2.1) et le lien d'exemple `ID_DOSSIER_EXEMPLE`.

### 2.5 Où l'enregistrement se branche

Un **nouveau `layout.tsx` sous `src/app/apporteur/dossier/[id]/[jeton]/`**. Il couvre les 15 pages
d'un coup, mais aucune `route.ts` (PDF), ce qui est voulu.

- La navigation se fait par `<a>` (rechargement complet) : le layout s'exécute **à chaque page**.
- Pour ne pas doubler les requêtes, `lireDossierParLien` est **mémoïsée par requête** avec `cache`
  de React (`export const lireDossierParLien = cache(lireDossierParLienBrut)`). Le layout et la page
  partagent ainsi le même résultat. Hors rendu (actions, routes), `cache` laisse passer l'appel sans
  mémoïser : le comportement est inchangé. **À vérifier dans `node_modules/next/dist/docs/` avant
  d'écrire** (règle d'`AGENTS.md`).
- Le layout **lit les en-têtes pendant le rendu** (IP, navigateur, `cf-ipcountry`, `cf-ipcity`), puis
  confie l'écriture à `after()`. La page n'attend jamais l'écriture. ⚠️ Dans un composant serveur,
  `headers()` n'est pas disponible **dans** le rappel de `after` : il faut les lire avant.
- L'écriture ne lève **jamais** d'erreur : `try/catch` puis `signalerErreurReseau("apporteurs:journal-connexions", err)`.
  Une table absente (code `P2021`, migration ratée en silence, cf. `AGENTS.md`) ne casse pas l'espace.
- Le layout ne rend rien d'autre que `{children}` : aucun HTML, **0 Ko de JavaScript client**.

### 2.6 Données enregistrées (minimisation)

| Donnée              | Stockage                                                                                   | Pourquoi                                                                          |
| ------------------- | ------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------- |
| IP                  | **jamais en clair** : `ip_hash` = `hashIp(ip)` (SHA-256 salé, 16 hex)                      | regrouper les visites et repérer « nouvel endroit », sans pouvoir remonter à l'IP |
| Navigateur          | **jamais la chaîne brute** : un résumé `appareil` / `systeme` / `navigateur`, sans version | lisible par Williams, peu identifiant                                             |
| Pays                | `cf-ipcountry` (2 lettres)                                                                 | toujours fourni par Cloudflare                                                    |
| Ville approximative | `cf-ipcity`, **seulement si** Cloudflare l'envoie                                          | voir ci-dessous                                                                   |
| Version du lien     | `version_lien`                                                                             | expliquer « ancien lien »                                                         |

**Ville** : Cloudflare n'envoie `cf-ipcity` que si la règle **« Add visitor location headers »**
(Managed Transforms) est activée dans le tableau de bord Cloudflare. C'est une action manuelle
de Williams, gratuite, et facultative. Sans elle, la colonne reste vide et l'écran affiche le pays
seul. On ne fait **aucune** géolocalisation maison (pas de base GeoIP, pas d'appel externe).
Les en-têtes `cf-*` ne sont lus **que si** la requête vient d'un relais Cloudflare
(`estUnRelaisCloudflare`, `src/lib/client-ip-core.ts:137`), même logique que pour l'IP. Un accès
direct au VPS ne doit pas pouvoir inventer une ville.

### 2.7 Base de données : une table **nouvelle**, et c'est tout

- Nouvelle table `apporteur_connexions`, **aucune colonne ajoutée** à `apporteurs_reseau` : la
  « dernière connexion » se lit dans la table, par son index. **Aucune suppression, aucune
  modification de données existantes.**
- **Pas de clé étrangère**, comme `ApporteurMessageRecu`. Une fiche effacée par le circuit RGPD
  existant n'est donc pas bloquée, et la fenêtre app/worker reste sans risque.
- **Pas d'énumération Postgres** : `evenement`, `appareil` et les autres colonnes sont des `VARCHAR`
  dont les valeurs sont listées en TypeScript. Ajouter une valeur ne demande donc jamais de migration,
  ce qui est la règle d'`AGENTS.md` pour la fenêtre app/worker.
- Les colonnes descriptives sont **nullables**. Les seules `NOT NULL` ont une valeur par défaut, sur une
  table **vide à sa création**.

### 2.8 Fenêtre app/worker (`AGENTS.md`, « DEUX conteneurs »)

- **Qui écrit** : l'app seule (layout, déconnexion, « retrouver »). **Qui lit** : l'app seule
  (console). La migration est jouée par l'entrypoint de l'**app**, **avant** son démarrage. App et
  migration atterrissent donc ensemble.
- **Le worker** ne touche la table que par l'export et l'effacement RGPD (`rgpd-reseau-apporteur.ts`,
  `rgpd-erase.ts`, lot 7) et par l'allègement (lot 12). Comme pour les tables récentes, chaque appel
  **tolère la table absente** (`P2021` → liste vide ou rien à faire). Un worker plus récent que la
  migration ne plante donc pas.
- **Aucune forme de tâche BullMQ** n'est créée ni modifiée, et **aucune énumération** n'est ajoutée.
- Le lot 12 (worker) part **dans un créneau postérieur** à celui du lot 7.

### 2.9 RGPD

- **Base légale** : intérêt légitime (art. 6.1.f). Il s'agit d'assurer la sécurité de l'espace
  (repérer un lien qui circule ou un accès inhabituel) et d'aider l'apporteur (« je n'arrive pas à
  entrer »).
- **Information** (art. 13) : une phrase est ajoutée à la section « Réseau d'apporteurs d'affaires »
  de `src/content/legal.ts`, en FR et en EN. **Elle est fusionnée avant le lot 9** : l'information
  précède la collecte. Texte proposé :
  > « Historique de connexion à votre espace : à chaque visite de votre espace personnel, nous
  > enregistrons la date et l'heure, le nombre de pages vues, le type d'appareil, le système et le
  > navigateur (sans leur version), le pays et, s'il est connu, la ville approximative déduite de
  > votre connexion. Votre adresse IP n'est jamais conservée en clair, seulement une empreinte
  > irréversible. Les tentatives d'accès avec un lien incorrect ou ancien sont notées de la même façon.
  > Finalités : la sécurité de votre espace et l'aide que nous vous apportons pour y accéder. Base
  > légale : notre intérêt légitime (RGPD art. 6.1.f). Seule l'équipe d'Axion-IA y a accès. Durée :
  > [12 mois, au-delà desquels seules la date et la nature de la visite sont gardées] — **selon la
  > décision du § 6**. »
- **Durée proposée : 12 mois** pour le détail. C'est la fourchette haute de la recommandation CNIL sur
  la journalisation (6 mois à 1 an). Au-delà, l'**allègement** (lot 12) retire l'empreinte d'IP,
  l'appareil, le système, le navigateur, le pays et la ville, mais garde la date et l'événement. Ce
  n'est **pas** une suppression de ligne, ce qui reste fidèle à « je ne veux surtout pas
  d'effacement » (`la-notice-dit-vrai-sur-les-apporteurs.spec.ts`). **Décision de Williams requise**
  (§ 6). Sans décision, le lot 12 n'est pas livré et la notice dit « 12 mois » seulement si l'allègement
  existe. Les deux sont couplés par un test (lot 8).
- **Droits** :
  - l'**export art. 15** (`src/lib/rgpd-reseau-apporteur.ts`) inclut l'historique ;
  - l'**effacement** (`src/lib/rgpd-erase.ts`) le supprime **pour la personne qui le demande**, comme
    `apporteurMessageRecu.deleteMany` (`rgpd-erase.ts:3438`). C'est une demande de la personne, pas
    une purge automatique.
- **Annotation obligatoire** du modèle : `/// rgpd: dossier-client`. La garde
  `tests/unit/ci/les-tables-du-dossier-client-suivent-la-personne.spec.ts` impose alors la mention
  dans l'export **et** dans l'effacement : les deux sont dans le **même lot** que la migration (lot 7).
- **Consultations de l'équipe** : un `ActivityLog` par ouverture, données déjà couvertes par le
  journal d'audit existant.

### 2.10 Performance (budget `AGENTS.md`)

- **Côté apporteur** : le layout est serveur, avec 0 Ko de JavaScript. Grâce à la mémoïsation, aucune
  requête n'est ajoutée sur le chemin de succès. L'écriture passe par `after()`, hors du temps de
  réponse. Effet attendu sur le LCP : nul.
- **Côté console** : la route `espace` est rendue par le serveur, sans île client propre, puisque le
  mode console **retire** les composants client de l'espace. On mesure le chunk `page-*.js` avant et
  après (`next build --experimental-build-mode compile`), et on vérifie le bucket « console admin »
  de `pnpm bundle:check`. **Si un cliquet doit monter : STOP & ASK Williams.**
- **Onglet « Connexions »** : composant serveur, liste paginée (50 lignes), aucun graphique.

---

## 3. Maquettes texte

### 3.1 Fiche de l'apporteur, en-tête (après le lot 2 de la refonte)

```
← Apporteurs
┌──────────────────────────────────────────────────────────────────────────────┐
│ [photo] Marie Dupont   (●Signé)  Dupont Conseil · SIREN 123 456 789           │
│         Dernière connexion : mardi 2 décembre à 18 h 42, sur téléphone        │
│                                         [ Voir son espace ]  [■ Voir les commissions ] │
└──────────────────────────────────────────────────────────────────────────────┘
 Dossier | Contrat | Activité | Échanges | Connexions | Réseau | Fin
```

- « Voir son espace » est **secondaire** (contour terracotta), car la règle « une seule action pleine »
  de la refonte s'applique.
- Si l'apporteur ne s'est jamais connecté : « Pas encore de connexion enregistrée (suivi depuis le
  4 décembre 2026) ».
- Rôle `editor` ou `reader` : ni le bouton ni la ligne ne s'affichent.

### 3.2 Onglet « Connexions »

```
Connexions à son espace
Suivi depuis le 4 décembre 2026. L'adresse IP n'est jamais gardée en clair.

┌ Résumé ───────────────────────────────────────────────────────────────┐
│ 12 visites sur 30 jours · dernière : mardi 2 décembre, 18 h 42          │
│ 1 tentative ratée récente → [ Renvoyer son lien ] (ouvre l'onglet Contrat) │
└───────────────────────────────────────────────────────────────────────┘

 Quand                         Ce qui s'est passé            Appareil                      Lieu (approx.)
 mar. 2 déc. 2026, 18 h 42     ● S'est connecté              Téléphone · Android · Chrome  Lyon, France
                               6 pages · 12 min
 lun. 1 déc. 2026, 09 h 05     ▲ A essayé un ancien lien     Ordinateur · Windows · Edge   France
                               3 tentatives
 ven. 28 nov. 2026, 21 h 10    ● S'est déconnecté            Ordinateur · macOS · Safari   Grenoble, France
 …
 [ Plus anciennes ]                       ☐ Afficher les 2 ouvertures automatiques (logiciel de messagerie)

Ouvertures de son espace par l'équipe (vue administrateur)
 mer. 3 déc. 2026, 10 h 12   Williams J. (administrateur) — onglet Commissions
```

- Les pastilles (●, ▲) sont accompagnées d'un mot : la couleur n'est jamais seule porteuse de sens.
  Succès en vert sauge (`success`), échec en terracotta foncé (`danger`), neutre en mocha. **Aucun
  bleu.**
- « Renvoyer son lien » est un **lien** vers `?onglet=contrat#envoi-lien` (l'envoi existe déjà dans
  le lot 4 de la refonte). Aucune action n'est ajoutée ici.
- État vide : `AdminEmptyState` « Aucune connexion enregistrée depuis le 4 décembre 2026. »
- Lecture impossible (table absente, erreur) : bloc « Lecture impossible » du modèle
  `qualiopi/clients`. La fiche ne casse pas.

### 3.3 Vue de l'espace depuis la console

```
┌ VUE ADMINISTRATEUR — LECTURE SEULE ──────────────────────────────────────────┐
│ Vous voyez l'espace de Marie Dupont tel qu'elle le voit. Rien ne fonctionne   │
│ ici : aucun bouton n'agit à sa place, rien n'est modifié.   [ ← Revenir à sa fiche ] │
└──────────────────────────────────────────────────────────────────────────────┘
┌──────────────┬───────────────────────────────────────────────────────────────┐
│ AXION·IA     │ Bonjour Marie                                                 │
│ ▸ Accueil    │ ┌ Déclarer une entreprise ───────────────────────────────┐    │
│   Entreprises│ │ Ici, l'apporteur voit le bouton « Déclarer une entreprise ». │
│   Commissions│ │ Il ne fonctionne pas dans la vue administrateur.        │    │
│   Stats      │ └──────────────────────────────────────────────────────────┘    │
│   Documents  │ [vignettes, graphique, nouvelles… identiques à son écran]     │
│   Factures   │ Contrat signé (PDF) (lien actif pour l'apporteur)             │
│   Aide       │                                                               │
│ (pas de « Se déconnecter »)                                                  │
└──────────────┴───────────────────────────────────────────────────────────────┘
```

- Bandeau : fond `mocha`, texte clair, bordure gauche terracotta de 6 px, `role="note"`, **toujours
  au-dessus** (non masquable), titre `h2` « Vue administrateur — lecture seule ».
- Dossier **pas encore signé** :
  - en cours ou à compléter : « Marie remplit son dossier en ligne. Il lui manque : … » (liste
    `manquesDuDossier`). Le parcours en 4 étapes n'est **pas** rejoué en console en v1 ;
  - à vérifier : même écran « Dossier reçu » que l'apporteur, pièces en lecture ;
  - restreint : même écran que l'apporteur, dépôts remplacés par `ActionReservee` ;
  - **fermé** (refusé, résilié ou retiré sans argent) : « Marie ne peut plus ouvrir son espace : son
    lien mène à une page neutre. » ;
  - fiche inconnue : 404 console.

---

## 4. Ordre des lots et dépendances

Deux pistes **indépendantes**, que l'on peut mener en parallèle :

```
Vue de l'espace :   L1 → L2 → L3 → L4 → L5 → L6 ─┐
                                                 ├→ L11 (après le lot 2 de la refonte)
Historique :        L7 (MIGRATION) → L8 → L9 → L10 ─┘
                                        └→ L12 (créneau postérieur à L7, décision de Williams)
```

**Règles communes** (reprises de la refonte) :

- **un lot = une PR Sonnet en brouillon**, et aucun fichier n'appartient à deux lots (§ 5) ;
- chaque lot passe `pnpm typecheck`, `pnpm lint`, `pnpm test` et `pnpm bundle:check` ;
- un test existant qui vérifie un **texte ou un emplacement** déplacé voit son attente mise à jour,
  **jamais son intention** ;
- aucune classe `blue-`, `sky-` ou `indigo-`, aucun ton `info`, aucun `#1a4dd9` ;
- textes : phrases en toutes lettres, sans émoji dans les boutons ;
- **lire `node_modules/next/dist/docs/` avant d'écrire** un layout, `after`, `cache` ou un segment
  optionnel `[[...x]]` (règle d'`AGENTS.md`).

---

### Lot 1 — Socle : lecture de l'espace sans jeton, droits, contexte

**But** : donner à la console un moyen de lire « l'espace tel que l'apporteur le voit » **sans
jeton**, avec **exactement** la logique de `lireDossierParLien`. Aucun changement visible.

**Fichiers :**

- `src/features/apporteurs-reseau/donnees.ts` :
  - extraire de `lireDossierParLien` une fonction interne
    `dossierSelonStatut(id, statut): Promise<DossierVue | null>`, qui contient la partie
    « retiré / résilié / argent en jeu » des lignes 344-364. `lireDossierParLien` l'appelle après la
    vérification du jeton : **comportement identique** ;
  - ajouter `export async function lireEspacePourConsole(apporteurId: string): Promise<EspaceConsole>` :
    ```ts
    type EspaceConsole =
      | { etat: "absent" }
      | { etat: "ferme"; prenom: string } // lien → page neutre pour l'apporteur
      | { etat: "ouvert"; dossier: DossierVue }; // dossier.restreint possible
    ```
    Elle renvoie `absent` si `DATABASE_URL` contient `stub.invalid` (contrat ADR 0026) ou si l'id
    n'est pas un UUID. Sinon, elle lit `statut` et utilise `dossierSelonStatut`. `ferme` correspond
    à : vue `null`, ou `etatDeLaPage(statut) === "neutre"` sans `restreint`. Dans ce cas, le prénom
    est lu par `lireDossier` ;
- `src/server/auth/habilitations.ts` : `peutVoirEspaceApporteur(role)` et
  `peutVoirConnexionsApporteur(role)`, égales à `peutOuvrirDossierApporteur(role)`. Chacune porte un
  commentaire qui renvoie à ce plan (§ 2.3) ;
- `src/app/apporteur/dossier/[id]/[jeton]/_vues/contexte.ts` (nouveau) : type `ContexteEspace`
  (§ 2.2) et helpers purs :
  - `lienOnglet(ctx, chemin)` : `${ctx.base}${chemin}` ;
  - `lienDocument(ctx, chemin)` : `null` en mode console ;
  - `estConsole(ctx)` ;
- tests :
  - `src/features/apporteurs-reseau/__tests__/lire-espace-pour-console.spec.ts` : pour chaque statut
    (`dossier_en_cours`, `a_completer`, `a_verifier`, `signe`, `refuse`, `resilie` avec et sans
    argent, retiré avec et sans argent), `lireEspacePourConsole` donne le même dossier, ou la même
    fermeture, que `lireDossierParLien` avec un jeton valide (Prisma mocké, même modèle que les tests
    existants de `donnees.ts`) ;
  - test de non-régression : les tests existants de `lireDossierParLien` restent verts **sans
    modification** ;
  - `habilitations` : table rôle → booléen pour les deux fonctions (6 rôles) ;
  - `contexte.spec.ts` : `lienDocument` vaut `null` en console.

**Risques** : modifier `lireDossierParLien` par erreur. **Parade** : extraction mécanique, puis tests
existants inchangés.

---

### Lot 2 — Cadre de l'espace en mode console, encart « action réservée », bandeau

**Dépend de** : lot 1.

**Fichiers :**

- `src/app/apporteur/dossier/[id]/[jeton]/EspaceCadre.tsx` : nouvelle prop optionnelle
  `contexte?: ContexteEspace`. Absente, le rendu est **identique** à aujourd'hui. En mode `console` :
  - pas de `FormDeconnexion` (ni dans la colonne, ni dans l'en-tête téléphone) ;
  - `aside` en `h-auto min-h-[640px]` au lieu de `h-dvh sticky`, et barre du bas en `sticky` au lieu
    de `fixed`. Le cadre s'insère dans la page console sans recouvrir le menu de la console ;
  - liens des onglets construits depuis `contexte.base`. Un onglet absent de la console est rendu
    sans lien (cf. lots 3 à 5) ;
- `src/app/apporteur/dossier/[id]/[jeton]/_vues/ActionReservee.tsx` (nouveau, **serveur**) :
  `{ libelle: string }`. Il affiche un encart pointillé neutre, sans aucun élément interactif :
  « Ici, l'apporteur voit le bouton « {libelle} ». Il ne fonctionne pas dans la vue administrateur. » ;
- `src/app/apporteur/dossier/[id]/[jeton]/_vues/LienInerte.tsx` (nouveau, serveur) : rend un `<span>`
  avec le texte du lien suivi de « (lien actif pour l'apporteur) ». Il est utilisé quand
  `lienDocument` vaut `null` ;
- `src/components/admin/apporteurs/espace/BandeauLectureSeule.tsx` (nouveau, serveur) :
  `{ prenom, nom, ficheHref }`, maquette du § 3.3. Jetons de la console uniquement ;
- `src/app/apporteur/dossier/[id]/[jeton]/textes-espace.ts` : textes `actionReservee`, `lienInerte`
  et `bandeau*`, réunis à un seul endroit ;
- tests :
  - `EspaceCadre.spec.tsx` (existant) : **ajouter** des cas. En mode console, aucun `<form`, aucun
    `name="jeton"`, aucun `/apporteur/dossier/`, aucune occurrence de « Se déconnecter ». Sans
    `contexte`, le HTML est **identique** à l'actuel (instantané de comparaison avant/après) ;
  - `ActionReservee.spec.tsx` : aucun `button`, `a`, `input` ni `form` ;
  - `BandeauLectureSeule.spec.tsx` : le texte exact « Vue administrateur — lecture seule », le lien
    de retour vers la fiche, aucun `#1a4dd9` ni classe bleue.

**Risques** : régression visuelle de l'espace réel. **Parade** : prop optionnelle et test
d'égalité du HTML sans `contexte`.

---

### Lot 3 — Vues « Accueil » et « Entreprises »

**Dépend de** : lot 2.

**But** : déplacer le **corps** de `page.tsx` (accueil, toutes branches d'état) et de
`entreprises/page.tsx` dans des vues qui reçoivent `{ dossier, contexte }`. Les pages deviennent de
fines enveloppes : `lireDossierParLien`, `notFound`, puis `<VueAccueil dossier={…} contexte={{ mode: "apporteur", … }} />`.

**Fichiers :**

- `…/[jeton]/_vues/VueAccueil.tsx` et `…/[jeton]/_vues/VueEntreprises.tsx` (nouveaux, serveur) ;
- `…/[jeton]/page.tsx` et `…/[jeton]/entreprises/page.tsx` (allégés) ;
- en mode console, dans ces vues :
  - `DeclarationEntreprise` → `ActionReservee libelle="Déclarer une entreprise"` ;
  - `DepotPiece` → `ActionReservee libelle="Déposer {libellé de la pièce}"`, avec l'état de la pièce
    (déposée, à renvoyer) affiché **en texte** ;
  - `MonCompteBancaire` → l'état seul (fin d'IBAN masquée, demande en cours), sans formulaire ;
  - `EncartChallenge`, `AnnonceChallenge` et `LienReglementsPasses` : rendus **sans** `jeton`. Leurs
    liens passent par `lienOnglet` (challenge) ou `LienInerte` (règlements) ;
  - liens `contrat?dl=1`, `ma-page` → `LienInerte` ;
  - branche « dossier en cours » : à la place de `DossierEnLigne`, un `EcranEtat` « {prénom} remplit
    son dossier en ligne » et la liste `manquesDuDossier`. **Le mode apporteur garde
    `DossierEnLigne` tel quel.**
- tests :
  - les specs existants de l'accueil et des entreprises restent verts : `l-accueil-*.spec.tsx`,
    `dossier-public-client.spec.tsx`, `declaration-entreprise-client.spec.tsx`,
    `page-archive-interrupteur.spec.tsx`, `le-mode-restreint-n-ouvre-que-la-vigilance.spec.ts`,
    `le-lien-d-exemple-de-l-apercu-n-est-jamais-un-404.spec.tsx`. On met à jour **les chemins
    d'import seulement** si nécessaire ;
  - `_vues/__tests__/vues-console-accueil-entreprises.spec.tsx` (nouveau) : rendu
    `renderToStaticMarkup` de chaque vue, pour chaque état (`dossier_en_cours`, `a_verifier`,
    `signe`, restreint), en mode console. Aucun `<form`, aucun `jeton`, aucun `/apporteur/dossier/`,
    aucun `href` qui finit par `/contrat`, `/releves/…`, `/factures/…`, `/charte`, `/livret`,
    `/guide` ou `/fiche-commissions`. **Mêmes titres et mêmes chiffres** qu'en mode apporteur (même
    dossier mocké).

**Risques** : la page d'accueil compte 541 lignes et plusieurs branches. **Parade** : déplacer sans
réécrire. Un rendu `renderToStaticMarkup` en mode apporteur, avant et après, doit être identique
(test d'instantané temporaire, retiré à la fin du lot).

---

### Lot 4 — Vues « Commissions », « Stats », « Factures »

**Dépend de** : lot 2. Ce lot est parallélisable avec le lot 3, puisqu'aucun fichier n'est commun.

**Fichiers :**

- `…/[jeton]/_vues/VueMesCommissions.tsx`, `VueStats.tsx` et `VueFactures.tsx` (nouveaux) ;
- `…/[jeton]/mes-commissions/page.tsx`, `stats/page.tsx` et `factures/page.tsx` (allégés) ;
- mode console : liens PDF des relevés et des factures → `LienInerte`. Les interrupteurs
  (`mesCommissionsActive`) s'appliquent **à l'identique**, l'admin voit ce que voit l'apporteur ;
- tests : specs existants verts (`factures/page.spec.tsx`, `stats/page.spec.tsx`,
  `l-espace-ne-compare-jamais.spec.ts`…), et `vues-console-commissions.spec.tsx` (nouveau) avec les
  mêmes assertions que le lot 3.

**Risques** : faibles, ces pages sont en lecture pure.

---

### Lot 5 — Vues « Documents », « Challenge », « Aide »

**Dépend de** : lot 2. Ce lot est parallélisable avec les lots 3 et 4.

**Fichiers :**

- `…/[jeton]/_vues/VueDocuments.tsx`, `VueChallenge.tsx` et `VueAide.tsx` (nouveaux) ;
- `…/[jeton]/documents/page.tsx`, `challenge/page.tsx` et `aide/page.tsx` (allégés) ;
- mode console :
  - documents : **aucun appel à `getSignedUrlR2`**, chaque document devient un `LienInerte` ;
  - aide : `FormulaireAide` → `ActionReservee libelle="Envoyer une demande d'aide"` ;
  - challenge : la règle affichée est la même, et les liens de règlement deviennent des `LienInerte` ;
- pages **hors menu** (`ma-page`, `outils`, `avenant`, `commissions` (grille), `challenge/reglements`,
  `challenge/reglement/[id]`) : **non extraites en v1**. Dans la console, les liens qui y mènent sont
  des `LienInerte`. C'est écrit dans la PR comme une limite volontaire ;
- tests : specs existants verts (`challenge/*.spec.tsx`, `aide/aide.spec.tsx`,
  `l-accueil-mene-a-mes-documents.spec.tsx`), et `vues-console-documents.spec.tsx` (nouveau). On
  vérifie que `getSignedUrlR2` mocké n'est **jamais appelé** en mode console.

---

### Lot 6 — Route console « Voir son espace » et trace d'audit

**Dépend de** : lots 3, 4 et 5. On peut livrer après le lot 3 seul : les onglets non encore
extraits affichent alors « Cet onglet n'est pas encore visible depuis la console ».

**Fichiers :**

- `src/app/[locale]/(admin)/[adminPrefix]/apporteurs/[id]/espace/[[...onglet]]/page.tsx` (nouveau,
  serveur, `force-dynamic`, `robots: noindex`) :
  1. `gardePage("consultation", …)`, puis **`peutVoirEspaceApporteur(acces.role)`**, sinon
     `<AccesRefuse motif="Réservé aux personnes qui voient les données des apporteurs." />`. **Rien
     n'est lu avant ce contrôle** ;
  2. `onglet` ∈ {accueil, entreprises, commissions, stats, challenge, documents, factures, aide},
     avec `accueil` par défaut et **404** pour toute autre valeur ;
  3. `lireEspacePourConsole(id)` : `absent` → `notFound()` ; `ferme` → bandeau puis écran « ne peut
     plus ouvrir son espace » ; `ouvert` → bandeau, puis `EspaceCadre contexte={{ mode: "console", id, base }}`,
     puis la vue de l'onglet ;
  4. **Trace d'audit**, après le contrôle de rôle et quel que soit l'état (y compris `ferme`) :
     `prisma.activityLog.create({ adminUserId, action: "apporteur_reseau.espace_consulte", targetType: "apporteur_reseau", targetId: id, changes: { onglet, role } })`
     dans un `try/catch`, puis `signalerErreurReseau("apporteurs-espace:journal", err)`. Elle ne
     bloque jamais, comme `pieces/[pieceId]/route.ts:68-80` ;
- `…/[id]/espace/[[...onglet]]/loading.tsx` (nouveau) : `AdminLoadingState variant="detail-header"`
  (CLS 0) ;
- `src/components/admin/apporteurs/espace/LienVoirEspace.tsx` (nouveau, serveur) : rend
  `AdminButton` `secondary` « Voir son espace » vers la route, ou **rien** si
  `!peutVoirEspaceApporteur(role)`. Il n'est **pas encore branché** (lot 11) ;
- tests :
  - `…/espace/__tests__/page.spec.tsx` (modèle `qualiopi/clients/__tests__/page-filtre-statut.spec.tsx`,
    `vi.mock` de `gardePage`) :
    - rôles `editor` et `reader` : refus nommé, **aucun appel** à `lireEspacePourConsole` ni à
      `activityLog.create` ;
    - pour les 4 rôles autorisés : bandeau présent, et `activityLog.create` appelé **une fois** avec
      `action: "apporteur_reseau.espace_consulte"` et le bon `targetId` ;
    - pour chaque onglet : aucun `<form`, aucun `jeton`, aucun `/apporteur/dossier/` ;
    - `activityLog.create` qui lève : la page s'affiche quand même ;
    - onglet inconnu : `notFound` ;
  - **garde statique** `tests/unit/apporteurs/la-vue-console-ne-fabrique-aucun-jeton.spec.ts` : aucun
    fichier sous `…/[id]/espace/`, `src/components/admin/apporteurs/espace/` ni `_vues/` n'importe
    `jetonDossier`, `urlDossier`, `deconnecterApporteur` ou un module `actions*.ts` de l'espace ;
  - **garde « aucune écriture »** : avec Prisma mocké, le rendu de chaque onglet en mode console
    n'appelle **aucune** méthode `create`, `update`, `upsert`, `delete`, `createMany`, `updateMany`,
    `deleteMany`, `$executeRaw` ni `$transaction`, **sauf** l'unique `activityLog.create` ;
  - e2e `tests/e2e/apporteurs-ui/17-console-voir-espace.spec.ts` (bac à sable
    `APPORTEUR_BAC_A_SABLE=1`, `semer`, `loginAsAdmin`) : il ouvre la route d'un apporteur signé semé,
    voit le bandeau, parcourt les onglets et vérifie qu'aucune requête POST d'action serveur n'est
    émise (`page.on("request")`).

**Budget** : mesurer le `page-*.js` de la nouvelle route (attendu : quelques Ko, sans composant
client) et le bucket « console admin » de `pnpm bundle:check`. Dépassement : **STOP & ASK Williams**.

**Risques** :

- le cadre de l'espace utilise les jetons publics (`bg-bg`, `mocha`, `terracotta`). Ils sont chargés
  par `src/app/[locale]/layout.tsx` (`globals.css`), donc disponibles dans la console. À vérifier
  visuellement par une capture ;
- la sous-navigation de la refonte (lot 0, `P/layout.tsx`) enveloppera aussi cette route, ce qui est
  attendu.

---

### Lot 7 — 🗄️ MIGRATION : table `apporteur_connexions`, module d'écriture, RGPD

> **Seul lot qui porte une migration.** Elle est additive : une table nouvelle et deux index. Pas
> de clé étrangère, pas d'énumération, aucune donnée touchée.

**Dépend de** : rien. Ce lot est parallélisable avec les lots 1 à 6.

**Fichiers :**

- `prisma/schema.prisma` : nouveau modèle, à placer **après** `ApporteurMessageRecu` :
  ```prisma
  /// Historique des connexions d'un apporteur à son espace (plan 2026-12-04, ACCES-ESPACE-…).
  /// Une ligne = une VISITE (pages à moins de 30 min d'écart, même appareil) ou un événement
  /// (échec, déconnexion, lien demandé). Sans clé étrangère (fenêtre app/worker, effacement RGPD).
  /// IP jamais en clair (`hashIp`), navigateur résumé sans version.
  /// rgpd: dossier-client
  model ApporteurConnexion {
    id          String    @id @default(uuid()) @db.Uuid
    apporteurId String    @map("apporteur_id") @db.Uuid
    /// ouverture | echec_ancien_lien | echec_lien_invalide | echec_espace_ferme | deconnexion | lien_demande
    evenement   String    @db.VarChar(30)
    debutAt     DateTime  @default(now()) @map("debut_at") @db.Timestamptz(3)
    /// Dernière page de la visite (ou dernière tentative regroupée). Nul = événement ponctuel.
    finAt       DateTime? @map("fin_at") @db.Timestamptz(3)
    /// Pages vues (ouverture) ou tentatives regroupées (échec).
    nombre      Int       @default(1)
    /// telephone | tablette | ordinateur | inconnu
    appareil    String?   @db.VarChar(20)
    systeme     String?   @db.VarChar(30)
    navigateur  String?   @db.VarChar(30)
    /// Logiciel de messagerie, robot, aperçu de lien : masqué par défaut dans la console.
    automatique Boolean   @default(false)
    pays        String?   @db.Char(2)
    ville       String?   @db.VarChar(80)
    ipHash      String?   @map("ip_hash") @db.VarChar(16)
    versionLien Int?      @map("version_lien")
    /// Allègement à 12 mois (lot 12) : date où les colonnes descriptives ont été vidées.
    allegeeAt   DateTime? @map("allegee_at") @db.Timestamptz(3)

    @@index([apporteurId, debutAt(sort: Desc)])
    @@index([debutAt])
    @@map("apporteur_connexions")
  }
  ```
- `prisma/migrations/<horodatage>_apporteur_connexions/migration.sql` : l'horodatage est **postérieur
  au dernier dossier existant**. Le dernier est aujourd'hui `20261205090100_…` : relire
  `ls prisma/migrations | tail` au moment d'écrire, puis prendre par exemple `20261206090000`. Contenu :
  `CREATE TABLE IF NOT EXISTS "apporteur_connexions" (…)`, puis
  `CREATE INDEX IF NOT EXISTS "apporteur_connexions_apporteur_id_debut_at_idx" ON … ("apporteur_id", "debut_at" DESC)`,
  puis `CREATE INDEX IF NOT EXISTS "apporteur_connexions_debut_at_idx" ON … ("debut_at")`.
  **Rien d'autre.**
- `…/rollback.sql` : il **met de côté sans supprimer**
  (`ALTER TABLE "apporteur_connexions" RENAME TO "apporteur_connexions_mise_de_cote_<date>"`), comme les
  migrations apporteurs récentes. Lire `prisma/migrations/20261128180000_apporteurs_avenants/rollback.sql`
  pour le modèle ;
- `src/features/apporteurs-reseau/journal-connexions-regles.ts` (nouveau, **pur**, sans Prisma) :
  - `type EvenementConnexion` (6 valeurs) et `LIBELLE_EVENEMENT` (libellés du § 2.4) ;
  - `resumerNavigateur(ua: string | null): { appareil; systeme; navigateur; automatique }` : des
    expressions régulières seulement, **aucune dépendance npm**. Il faut tester `Edg/` avant
    `Chrome/`, `SamsungBrowser`, `OPR/`, `Firefox/`, `CriOS`, `FxiOS`, et `Safari` sans `Chrome`.
    Systèmes : iPhone/iPad (iOS), Android, Windows, macOS, Linux. La tablette correspond à `iPad`, ou
    à `Android` sans `Mobile`. Pour `automatique`, la liste du § 2.4 ;
  - `DUREE_VISITE_MS = 30 * 60_000`, `PLAFOND_LIGNES_HEURE = 60`, `VERSIONS_ANCIENNES_TESTEES = 20` ;
  - `memeVisite(ligne, entree, maintenant): boolean` ;
- `src/features/apporteurs-reseau/journal-connexions.ts` (nouveau, `server-only`) :
  - `noterConnexion(entree: { apporteurId; evenement; ip: string | null; ua: string | null; pays: string | null; ville: string | null; versionLien: number | null })`
    regroupe dans la visite courante (`update` de `finAt` et `nombre + 1`) ou crée une ligne. Le
    plafond `checkRateLimit` ne vaut que pour la **création**. **Ne lève jamais** :
    `try/catch`, puis `signalerErreurReseau("apporteurs:journal-connexions", err)` ;
  - `motifEchecLien(apporteurId, jeton): Promise<{ evenement; versionLien } | null>` : `null` si l'id
    n'est pas un UUID ou si l'apporteur n'existe pas (aucune ligne). Sinon, il teste
    `jetonDossierValide` sur les 20 versions précédentes, ce qui donne `echec_ancien_lien` avec la
    version trouvée, ou `echec_lien_invalide` ;
  - `entreeDepuisEntetes(h: Pick<Headers,"get">)` : l'IP par `ipVisiteurOuNull`, le navigateur, et
    `cf-ipcountry` / `cf-ipcity` **seulement si** `estUnRelaisCloudflare` (§ 2.6). Ville : 80
    caractères au plus, décodée si elle est encodée en URL ;
- `src/lib/rgpd-reseau-apporteur.ts` : ajouter l'historique à l'export art. 15 (date, événement,
  appareil, système, navigateur, pays, ville, **sans** `ip_hash`), avec la tolérance `estTableAbsente`
  du modèle `apporteurMessageRecu` (ligne ~181) ;
- `src/lib/rgpd-erase.ts` : `apporteurConnexion.deleteMany({ where: { apporteurId: a.id } })` à côté
  de `apporteurMessageRecu.deleteMany` (ligne ~3438), dans un `try/catch` qui tolère `P2021` (fenêtre
  app/worker) ;
- tests :
  - `tests/unit/ci/apporteur-connexions-migration-additive.spec.ts` (modèle
    `apporteurs-avenants-migration-additive.spec.ts`) : exactement 1 `CREATE TABLE IF NOT EXISTS` et
    2 `CREATE INDEX IF NOT EXISTS`, aucun `DROP`, `DELETE`, `UPDATE`, `ALTER TABLE … DROP`,
    `REFERENCES` ni `CREATE TYPE` ; un rollback sans `DROP` ;
  - `journal-connexions-regles.spec.ts` : au moins 25 chaînes de navigateur réelles (iPhone Safari,
    Android Chrome, Samsung, Windows Edge, macOS Safari, Firefox, Outlook SafeLinks,
    GoogleImageProxy, HeadlessChrome, `null`) avec le résumé attendu ;
  - `journal-connexions.spec.ts` (Prisma et rate-limit mockés) : regroupement à 29 min, pas de
    regroupement à 31 min ni avec un autre appareil, échecs regroupés, plafond atteint (aucune
    création), Prisma qui lève (aucune exception propagée), `P2021` (aucune exception), identifiant
    inconnu (aucune écriture), ancien lien détecté (jeton de la version v-1 → `echec_ancien_lien`),
    en-têtes `cf-*` ignorés hors relais Cloudflare, **jamais d'IP en clair** dans les données
    écrites ;
  - la garde existante `les-tables-du-dossier-client-suivent-la-personne.spec.ts` doit passer, puisque
    le modèle est mentionné dans l'export et l'effacement ;
  - `rgpd-erase` et l'export : un cas chacun, plus le cas de la table absente.

**Risques :**

- **Migration ratée en silence**, car l'entrypoint fonctionne en best-effort (`AGENTS.md`). Après
  l'atterrissage, il faut vérifier avec `prisma migrate status` (procédure d'`AGENTS.md`). Le module
  tolère la table absente : aucune page ne casse.
- **Horodatage de migration antérieur** au dernier existant : relire la liste.

---

### Lot 8 — Notice d'information des apporteurs

**Dépend de** : lot 7 (le texte décrit ce que le module enregistre). **Doit être fusionné avant le
lot 9, ou dans le même créneau.**

**Fichiers :**

- `src/content/legal.ts` : dans la section FR « Réseau d'apporteurs d'affaires » (~ligne 664),
  ajouter le paragraphe du § 2.9 **avant** « Vous disposez des droits… ». Ajouter son miroir dans la
  section EN « Business introducer network » (~ligne 798). La durée reste entre crochets **tant que
  Williams n'a pas tranché** (§ 6) :
  - sans décision, écrire « conservé tant que votre dossier existe ; vous pouvez en demander
    l'effacement » ;
  - avec « alléger à 12 mois », écrire la phrase du § 2.9 ;
- `src/content/__tests__/la-notice-dit-vrai-sur-les-apporteurs.spec.ts` : **ajouter** deux cas :
  - (a) la section FR et la section EN mentionnent l'historique de connexion, l'empreinte d'IP et la
    ville approximative ;
  - (b) **couplage** : la notice dit « 12 mois » **si et seulement si**
    `src/features/apporteurs-reseau/journal-connexions-allegement.ts` existe (lot 12). Une seule
    vérité.

**Risques** : un texte juridique publié. Williams relit la phrase dans la PR (une ligne dans la
description : « texte à relire par Williams »).

---

### Lot 9 — Enregistrement des connexions (espace, déconnexion, « retrouver »)

**Dépend de** : lot 7, et lot 8 fusionné (information avant collecte).

**Fichiers :**

- `src/features/apporteurs-reseau/donnees.ts` : `lireDossierParLien` devient
  `cache(lireDossierParLienBrut)` (import `cache` de `react`). Signature et comportement inchangés.
  ⚠️ **Le lot 1 a déjà modifié ce fichier** : partir de `main` après la fusion du lot 1, ou rebaser ;
- `src/app/apporteur/dossier/[id]/[jeton]/layout.tsx` (nouveau, serveur) :
  1. `const { id, jeton } = await params` ; `ID_DOSSIER_EXEMPLE` : rendre `children` et rien d'autre ;
  2. `const d = await lireDossierParLien(id, jeton)` (mémoïsé, partagé avec la page) ;
  3. lire les en-têtes **maintenant** (`headers()`), puis `entreeDepuisEntetes` ;
  4. `after(async () => { … })` :
     - `d` non nul et (`d.restreint` ou `etatDeLaPage(d.statut) !== "neutre"`) → `ouverture` ;
     - `d` non nul mais neutre → `echec_espace_ferme` ;
     - `d` nul → `motifEchecLien(id, jeton)`, puis l'événement d'échec ou rien ;
  5. `return children`. **Aucun HTML ajouté.**
- `src/features/apporteurs-reseau/deconnexion.ts` : **après** la transaction réussie (hors de
  celle-ci), `noterConnexion({ evenement: "deconnexion", … })`. Les en-têtes sont lus par l'action
  appelante `actions-deconnexion.ts`, qui les transmet en paramètre optionnel. Sans eux, l'IP, le
  navigateur et le lieu restent nuls ;
- `src/app/apporteur/dossier/[id]/[jeton]/actions-deconnexion.ts` : transmet les en-têtes ;
- `src/app/apporteur/dossier/retrouver/actions.ts` : **seulement** quand un lien est réellement
  envoyé à une fiche, `noterConnexion({ evenement: "lien_demande", apporteurId: fiche.id, … })`.
  **La réponse à l'utilisateur ne change pas** (anti-énumération). Le spec existant `actions.spec.ts`
  doit rester vert ;
- tests :
  - `…/[jeton]/__tests__/layout-journal.spec.tsx` (`after`, `headers` et le module de journal
    mockés) : lien valide → `ouverture` ; mode restreint → `ouverture` ; dossier refusé → `echec_espace_ferme` ;
    ancien lien → `echec_ancien_lien` ; identifiant inconnu → aucun appel ; `ID_DOSSIER_EXEMPLE` →
    aucun appel ; `noterConnexion` qui rejette → le layout rend quand même `children` ;
  - `actions-deconnexion.spec.ts` (existant) : ajouter l'appel `deconnexion` ;
  - `retrouver/actions.spec.ts` : `lien_demande` est noté pour une adresse connue, **rien** pour une
    adresse inconnue, et la réponse est identique dans les deux cas ;
  - garde de performance : un test vérifie que le layout n'appelle `lireDossierParLien` **qu'une fois**
    par rendu, layout et page compris (compteur sur le mock avec `cache`). Si `cache` ne mémoïse pas
    dans l'environnement de test, la garde se fait sur le **code** : le layout appelle la même
    fonction exportée que les pages ;
  - e2e `tests/e2e/apporteurs-ui/18-journal-connexions.spec.ts` : ouvrir le lien d'un apporteur semé,
    puis 2 pages, vérifier en base **une** ligne `ouverture` avec `nombre = 3` ; ouvrir un lien
    d'ancienne version, puis vérifier une ligne `echec_ancien_lien`.

**Risques :**

- **Écritures en double** si une action serveur fait re-rendre le layout. C'est sans gravité, car
  regroupé dans la même visite (`nombre + 1`).
- **`after` non pris en charge** dans un environnement donné : le repli consiste à appeler
  `noterConnexion` sans `await`, avec `.catch`. On le documente dans la PR.
- **Fenêtre app/worker** : rien côté worker, et aucun contrat partagé n'est modifié.

---

### Lot 10 — Console : lecture et affichage de l'historique (composants non branchés)

**Dépend de** : lot 7.

**Fichiers :**

- `src/features/apporteurs-reseau/journal-connexions-lecture.ts` (nouveau, `server-only`) :
  - `lireConnexions(apporteurId, { page, avecAutomatiques })` : 50 lignes par page, `debutAt desc` ;
  - `resumeConnexions(apporteurId)` : dernière ouverture non automatique, nombre de visites sur
    30 jours, échecs sur 7 jours, date du **début du suivi** (la plus ancienne ligne, ou à défaut la
    constante `DEBUT_SUIVI_CONNEXIONS` fixée à la date de fusion du lot 9) ;
  - `lireOuverturesParLEquipe(apporteurId)` : les `ActivityLog` `apporteur_reseau.espace_consulte`
    de cette fiche, avec le nom de l'admin (`adminUser`). 20 au plus ;
  - table absente (`P2021`) → `{ indisponible: true }`, **jamais d'exception**. Ce ne doit pas être
    confondu avec « aucune connexion » ;
- `src/components/admin/apporteurs/fiche/ConnexionsEspace.tsx` (nouveau, **serveur**) : maquette du
  § 3.2. `AdminCard`, tableau dans `overflow-x-auto rounded border bg-paper`, `AdminBadge`
  (`success`, `danger`, `neutral`, **jamais `info`**), `AdminEmptyState`, `AdminPagination` par
  `?onglet=connexions&page=N`. La case « Afficher les ouvertures automatiques » est un lien GET
  (`&auto=1`), donc **sans JavaScript**. Lien « Renvoyer son lien » : `?onglet=contrat#envoi-lien`,
  **seulement** s'il y a un échec dans les 7 derniers jours ;
- `src/components/admin/apporteurs/fiche/DerniereConnexion.tsx` (nouveau, serveur) : la ligne
  d'en-tête du § 3.1 ;
- `src/components/admin/apporteurs/fiche/textes-connexions.ts` : tous les libellés (dates au format
  « mardi 2 décembre à 18 h 42 », `Europe/Paris`) ;
- tests :
  - `journal-connexions-lecture.spec.ts` : tri, pagination, exclusion des automatiques, table
    absente, résumé sans aucune ligne ;
  - `ConnexionsEspace.spec.tsx` : chaque événement donne le bon libellé et le bon ton ; « Renvoyer son
    lien » est présent seulement s'il y a un échec récent ; aucune classe bleue ni `#1a4dd9` ;
    aucun `ip_hash` affiché ; affichage « Lecture impossible » quand `indisponible` ; état vide qui
    affiche la date de début du suivi ;
  - `DerniereConnexion.spec.tsx` : jamais connecté, connecté, seulement des ouvertures automatiques
    (affiche « jamais »).

**Budget** : 0 Ko de JavaScript client (composants serveur).

---

### Lot 11 — Branchement dans la fiche refondue

**Dépend de** : **lot 2 de la refonte fusionné** (`P/[id]/page.tsx` à onglets), lot 6 et lot 10.

**Fichiers :**

- `src/app/[locale]/(admin)/[adminPrefix]/apporteurs/[id]/page.tsx` :
  - nouvel onglet **`connexions`** (« Connexions »), placé entre `echanges` et `reseau`. Il est affiché
    seulement si `peutVoirConnexionsApporteur(role)`. Il n'est **lu que s'il est actif** (règle de la
    refonte) ;
  - en-tête : `DerniereConnexion` dans `meta` (si `peutVoirConnexionsApporteur`) et `LienVoirEspace`
    dans `actions`, **à gauche** de l'action pleine de l'état ;
  - `ancre id="envoi-lien"` sur le bloc d'envoi du lien de l'onglet `contrat`, si le lot 4 de la
    refonte ne l'a pas posée. Vérifier dans `BlocsFiche.tsx` ; sinon, poser l'`id` sur l'enveloppe
    **dans la page**, sans toucher le composant du lot 4 ;
- `P/[id]/__tests__/onglets-fiche.spec.tsx` (créé par le lot 2 de la refonte) : **ajouter** l'onglet
  `connexions` à la liste attendue ;
- tests nouveaux :
  - rôle `secretaire` : onglet et bouton présents ; `editor` : ni l'un ni l'autre ;
  - onglet inactif : `lireConnexions` n'est **pas** appelée ;
  - e2e : prolonger `14-console-fiche.spec.ts` (refonte) d'un passage par « Connexions », puis par
    « Voir son espace » → bandeau visible → « Revenir à sa fiche ».

**Si Williams veut la fonction avant la refonte** : poser provisoirement `LienVoirEspace` et
`DerniereConnexion` en haut de l'actuelle fiche (une carte), et `ConnexionsEspace` en dernier bloc.
Ce lot de repli entre alors en **conflit de fichier** avec le lot 2 de la refonte : à décider par
Williams, **non recommandé**.

---

### Lot 12 — Allègement à 12 mois (worker) — **seulement après la décision de Williams**

**Dépend de** : la décision du § 6, et le lot 7 **en production depuis un créneau au moins**.

**Fichiers :**

- `src/features/apporteurs-reseau/journal-connexions-allegement.ts` (nouveau) :
  `allegerConnexionsAnciennes(maintenant)`. Il fait un `updateMany` sur `apporteur_connexions`
  avec `debutAt < maintenant − 12 mois` et `allegeeAt = null`, puis met `ipHash`, `appareil`,
  `systeme`, `navigateur`, `pays` et `ville` à `null` et `allegeeAt` à `maintenant`. Le traitement se
  fait par paquets de 1 000. **Aucune ligne n'est supprimée, et aucune autre table n'est touchée.**
  Table absente (`P2021`) : on journalise et on sort ;
- `src/features/apporteurs-reseau/passage-quotidien.ts` : appel en fin de passage, dans un `try/catch`
  qui n'interrompt **jamais** les autres étapes. **Aucune nouvelle file ni forme de tâche BullMQ** ;
- `src/content/legal.ts` : la durée entre crochets devient la phrase « 12 mois » du § 2.9 (le
  couplage du lot 8 passe au vert) ;
- tests :
  - `journal-connexions-allegement.spec.ts` : une ligne de 12 mois et 1 jour est allégée ; une ligne
    de 11 mois est intacte ; une ligne déjà allégée n'est pas retouchée ; aucun appel à `delete*` ;
    table absente → aucune exception ;
  - garde statique : le module ne contient ni `delete` ni `deleteMany`, et ne nomme aucune autre
    table que `apporteurConnexion` ;
  - passage quotidien : une erreur d'allègement n'empêche pas les étapes suivantes.

**Fenêtre app/worker** : le worker peut tourner ce code avant que l'app n'ait migré. C'est pourquoi
ce lot vient **dans un créneau postérieur** au lot 7, et tolère `P2021`.

---

## 5. Table de propriété des fichiers (aucun chevauchement)

| Lot | Fichiers (abréviations : `E` = `src/app/apporteur/dossier/[id]/[jeton]`, `P` = `src/app/[locale]/(admin)/[adminPrefix]/apporteurs`, `C` = `src/components/admin/apporteurs`, `F` = `src/features/apporteurs-reseau`) |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `F/donnees.ts` (extraction), `src/server/auth/habilitations.ts`, `E/_vues/contexte.ts`, tests associés                                                                                                               |
| 2   | `E/EspaceCadre.tsx`, `E/EspaceCadre.spec.tsx`, `E/textes-espace.ts`, `E/_vues/{ActionReservee,LienInerte}.tsx`, `C/espace/BandeauLectureSeule.tsx`                                                                   |
| 3   | `E/page.tsx`, `E/entreprises/page.tsx`, `E/_vues/{VueAccueil,VueEntreprises}.tsx`                                                                                                                                    |
| 4   | `E/{mes-commissions,stats,factures}/page.tsx`, `E/_vues/{VueMesCommissions,VueStats,VueFactures}.tsx`                                                                                                                |
| 5   | `E/{documents,challenge,aide}/page.tsx`, `E/_vues/{VueDocuments,VueChallenge,VueAide}.tsx`                                                                                                                           |
| 6   | `P/[id]/espace/**`, `C/espace/LienVoirEspace.tsx`, garde `tests/unit/apporteurs/la-vue-console-ne-fabrique-aucun-jeton.spec.ts`, e2e 17                                                                              |
| 7   | `prisma/schema.prisma`, `prisma/migrations/<horodatage>_apporteur_connexions/**`, `F/journal-connexions{,-regles}.ts`, `src/lib/rgpd-reseau-apporteur.ts`, `src/lib/rgpd-erase.ts`, garde de migration               |
| 8   | `src/content/legal.ts` (paragraphe), `src/content/__tests__/la-notice-dit-vrai-sur-les-apporteurs.spec.ts`                                                                                                           |
| 9   | `F/donnees.ts` (`cache` seulement, **après** le lot 1), `E/layout.tsx`, `F/deconnexion.ts`, `E/actions-deconnexion.ts`, `src/app/apporteur/dossier/retrouver/actions.ts`, e2e 18                                     |
| 10  | `F/journal-connexions-lecture.ts`, `C/fiche/{ConnexionsEspace,DerniereConnexion}.tsx`, `C/fiche/textes-connexions.ts`                                                                                                |
| 11  | `P/[id]/page.tsx` et `P/[id]/__tests__/onglets-fiche.spec.tsx` (**après** le lot 2 de la refonte)                                                                                                                    |
| 12  | `F/journal-connexions-allegement.ts`, `F/passage-quotidien.ts`, `src/content/legal.ts` (durée)                                                                                                                       |

- `F/donnees.ts` est touché par les lots 1 et 9, **en séquence** (le lot 9 dépend du lot 1).
- `src/content/legal.ts` est touché par les lots 8 et 12, **en séquence**.
- **Aucun fichier des lots 0 à 10 de la refonte** n'est touché. Seul le lot 11 modifie `P/[id]/page.tsx`,
  après le lot 2 de la refonte.

---

## 6. Points à faire trancher par Williams

1. **Durée de conservation du détail des connexions.** Recommandation : **alléger à 12 mois**. On
   garde la date et la nature de la visite, et on retire l'empreinte d'IP, l'appareil et la ville.
   Aucune ligne n'est supprimée (lot 12). Autre choix : tout garder tant que le dossier existe. C'est
   légalement plus fragile (CNIL : 6 mois à 1 an pour des journaux de connexion).
2. **Ville approximative.** Il faut activer dans Cloudflare « Add visitor location headers » (Rules →
   Transform Rules → Managed Transforms). C'est gratuit et prend 1 minute. Sans cela, seul le pays
   s'affiche.
3. **Rôles** : la vue de l'espace et l'historique sont ouverts à `responsable_qualite` et `secretaire`
   (recommandation, § 2.3). Pour les fermer, il suffit de modifier une seule ligne dans
   `habilitations.ts`.
4. **Texte de la notice** (lot 8) : à relire avant fusion.

## 7. Ce qui n'a pas été vérifié

- Le comportement exact de `cache` (React) et de `after` (Next 16.2) dans un `layout.tsx` hors
  `[locale]`. C'est à lire dans `node_modules/next/dist/docs/` (absent de ce clone) avant le lot 9.
  Un repli est décrit.
- L'apparence du cadre de l'espace dans la console (jetons publics chargés par le layout `[locale]`) :
  capture à faire au lot 6.
- Le nom exact de l'ancre d'envoi du lien après le lot 4 de la refonte (#2880) : à lire au lot 11.
- La présence de `cf-ipcity` en production : dépend du réglage Cloudflare (point 2 du § 6).
