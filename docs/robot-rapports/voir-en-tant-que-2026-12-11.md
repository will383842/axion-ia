# Rapport — « Voir son espace » devient « voir en tant que » (2026-12-11)

- Branche livrée : `feat/voir-en-tant-que-apporteur`, commit `5d5bb4d37` (poussée, **pas de PR ouverte**, rien fusionné).
- Base de départ : `origin/train/fiches-apporteurs-1` = `4761f3f85af76afdd1c4904e39fab13fee719805` (PR #3576, pas encore fusionnée : la branche devra être rebasée sur `main` après sa fusion).
- `pnpm-lock.yaml` : identique entre `origin/main` et la base ; aucune dépendance ajoutée, rien réinstallé.
- Aucun workflow `.github` touché. Aucune donnée privée dans le code ni dans les tests (données fictives).
- ⛔ **Relecture Opus + auditeur sécurité obligatoires avant fusion** (authentification, emprunt d'identité).

## Ce qui est fait

### 1. Session d'emprunt (« voir en tant que »)

- Adresse de l'espace emprunté : `/apporteur/dossier/<id>/voir-en-tant-que[/…]`. Le segment `voir-en-tant-que` remplace le jeton : il n'a pas la forme d'un jeton (43 caractères base64url) et ne peut donc **jamais** en être un. L'adresse peut se partager : elle n'ouvre rien sans la session.
- Ce qui ouvre l'espace : un **cookie** `axion_emprunt_espace`
  - httpOnly, `Secure` en production, `SameSite=Strict` ;
  - **limité au chemin** `/apporteur/dossier/<id>/voir-en-tant-que` : le navigateur ne l'envoie que pour cet apporteur ;
  - signé HMAC (fabrique commune `lien-signe`, domaine propre `apporteur-emprunt`, clé dérivée d'`AUTH_SECRET`), **échéance signée de 30 minutes**, lié au **compte admin** et à **l'apporteur** : `<adminId>.<apporteurId>.<mode>.<échéance>.<signature>` ;
  - « Prolonger 30 min » dans le bandeau (nouvelle échéance, même mode).
- **À chaque requête** (`src/features/apporteurs-reseau/emprunt/verification.ts`) : cookie intact, non expiré, fait pour CET apporteur ; session admin courante (`auth()`) = le compte qui a ouvert l'emprunt ; rôle `super_admin` ou `admin`.
- **Un seul branchement** : `etatLienDossier` (`donnees.ts`). Toutes les pages, routes (PDF des fiches, carte recto/verso/PDF, kit réseaux PNG, photos, contrat, guide, livret, relevés, factures) et Server Actions de l'espace passent déjà par lui : elles acceptent la session d'emprunt sans modification. Import paresseux : rien n'est chargé pour un apporteur ordinaire.
- Le jeton réel n'est ni fabriqué, ni lu, ni révélé, ni invalidé (`versionLien` jamais touché), aucun e-mail. « Se déconnecter » dans l'espace emprunté **quitte l'emprunt** au lieu de révoquer le lien de l'apporteur.
- Rien n'entre dans l'historique de connexions de l'apporteur (le layout ne note rien sous `voir-en-tant-que`).

### 2. Bandeau et journal

- Bandeau permanent (collant en haut, charte mocha/terracotta) : « Vous voyez l'espace de <Prénom Nom> comme lui », échéance, **Prolonger**, **Quitter** (retour à la fiche console). Rendu par le layout de l'espace, donc aussi sur la page neutre (404) d'un dossier fermé.
- Journal d'audit (`activity_logs`, cible `apporteur_reseau`) :
  `apporteur_reseau.emprunt_ouvert`, `…emprunt_prolonge`, `…emprunt_agir_active`, `…emprunt_consultation`, `…emprunt_quitte`, `…emprunt_action` (chaque écriture acceptée), `…emprunt_action_refusee` (chaque écriture bloquée). Détails : mode, essai, identifiant d'action Next, chemin de la page (sans requête). **Jamais** la valeur du cookie ni un jeton (testé).

### 3. Actions : essai / réel

- **Dossier d'ESSAI** (règle existante `estDossierEssaiParIdentite` : SIREN de la Société, note « ESSAI recette », ou nom ESSAI + `+essai@`) : tout est actif, chaque écriture journalisée.
- **Apporteur RÉEL** : en consultation, **toute Server Action est refusée côté serveur** (traitée comme un lien invalide) et journalisée. Navigation, aperçus et téléchargements (GET) restent libres.
  - Détection d'écriture : en-tête `next-action`, ou corps de formulaire sans en-tête `rsc` (soumission sans JavaScript). Exception mesurée dans `next/dist/server/app-render/action-handler.js` : le GET interne qui suit la redirection d'une action recopie `content-type` mais pose `rsc: 1` et retire `next-action` → lecture.
  - Côté navigateur, une petite garde (`GardeConsultation`) arrête l'envoi des formulaires de l'espace et affiche « Mode consultation : cette action modifierait le dossier réel de X. Rien n'a été fait. » avec un lien vers « Agir comme lui ». Les recherches en GET passent.
  - **« Agir comme lui »** : case de confirmation obligatoire (« Je confirme agir au nom de X… »), puis mode `action` (journalisé), « Revenir en consultation » à tout moment.

### 4. Cloisonnement et rôles

- Cookie pour A + adresse de B → « invalide », B n'est même pas lu (test IDOR).
- Autre compte admin (cookie volé), session absente, rôle non administrateur → « invalide ».
- `peutVoirEspaceApporteur` (matrice des habilitations, source unique) = **`super_admin`, `admin` seulement**. ⚠️ Cela **retire** l'accès que le plan ACCES-ESPACE (§ 2.3) donnait à `responsable_qualite` et `secretaire` pour l'ancienne vue lecture seule (consigne : « aucun accès pour un rôle non administrateur »). Ils gardent la fiche, le contrat, les pièces et les connexions. À confirmer par Will.
- Les commandes ne redirigent vers le préfixe console (secret) **qu'après** avoir vérifié un admin ; sinon page neutre `/apporteur/dossier/retrouver`. Pas de redirection ouverte (sous-chemin et retour en liste fermée / préfixe de l'espace).
- Interrupteurs inchangés (Google Business, EN, Stripe, purge RGPD) : aucun n'est touché ; les pages réelles appliquent les leurs.

### 5. Console

- L'URL d'entrée du bouton est **gardée** : `/fr/<prefix>/apporteurs/<id>/espace[/<onglet>]`. Elle affiche maintenant un écran « Voir l'espace de X comme lui » (mode annoncé : essai = tout actif / réel = consultation) avec **Ouvrir son espace** (Server Action : un cookie ne se pose pas depuis une page). L'onglet demandé est conservé (`supports/kit-reseaux`, `ma-page`, etc.).
- Retirés (plus d'usage) : `OngletConsole`, `EnveloppeConsole`, `BandeauLectureSeule`, `VueKitReseauxConsole` et leurs specs.

## Tests

Nouveaux ou étendus (tous verts) :

| Fichier | Couvre |
| --- | --- |
| `emprunt/__tests__/jeton-emprunt.spec.ts` (22) | signature, expiration, autre apporteur, altération (mode, échéance, admin), sans secret en prod, rôles, détection écriture/lecture |
| `emprunt/__tests__/verification.spec.ts` (18) | VRAIE chaîne `etatLienDossier` → emprunt : valide / expirée / falsifiée / IDOR / rôle interdit / autre admin / écriture bloquée sur réel / action confirmée / essai / GET interne après redirection / base factice / aucune trace avec cookie ou jeton |
| `emprunt/__tests__/commandes.spec.ts` (14) | ouverture (cookie httpOnly/Strict/chemin, journal), refus des rôles non admin sans fuite du préfixe, confirmation obligatoire, autre admin, redirections ouvertes, quitter |
| `_emprunt/BandeauEmprunt.spec.tsx` (7) | bandeau selon réel/action/essai ; garde navigateur |
| `supports/fiche/[cle]/pdf/route.spec.ts` (+2) | **téléchargement PDF actif** en emprunt ; 404 sans session |
| `actions-deconnexion.spec.ts` (+1) | se déconnecter en emprunt ne révoque rien et n'écrit rien |
| `layout-journal.spec.tsx` (+2) | bandeau sous emprunt, aucune écriture dans l'historique |
| page console `espace/[[...onglet]]/__tests__/page.spec.tsx` (réécrit) | refus nommé avant lecture, 404, formulaire, aucun jeton |
| `droits-espace-apporteur.spec.ts`, `LienVoirEspace.spec.tsx`, `fiche-apporteur-voir-espace.spec.tsx` | nouveaux rôles |
| `tests/unit/apporteurs/la-vue-console-ne-fabrique-aucun-jeton.spec.ts` | garde étendue aux dossiers `emprunt` et `_emprunt` |

Commandes jouées :

- `npx tsc --noEmit` (tas 12 Go) : **vert**. ⚠️ `pnpm typecheck` tel quel tombe en manque de mémoire (tas par défaut 4 Go) dans ce bac à sable — environnement, pas le code.
- `pnpm lint` : **0 erreur** (288 avertissements préexistants, aucun dans les fichiers touchés ; `eslint --max-warnings=0` sur les fichiers touchés : vert).
- `vitest run src/app/apporteur src/features/apporteurs-reseau` : 585 fichiers, 7 082 tests verts.
- `vitest run tests/unit/ci tests/unit/apporteurs tests/unit/console tests/unit/epingles` : 239 fichiers verts, **1 rouge hors sujet** : `tests/unit/ci/galerie-archive-webp.spec.ts` — « Docker ou node:22-alpine indisponible sur le runner: expected null not to be null » (pas de Docker dans ce bac à sable).
- `src/server/auth`, `src/components/admin`, console apporteurs : verts ; `AssistantDevisBranche.spec.tsx` (devis Qualiopi, hors sujet) a échoué une fois pendant un build en parallèle, **32/32 vert relancé seul**.

Poids JS (build local `next build --webpack --experimental-build-mode compile`, base factice `stub.invalid`) :

- `pnpm bundle:apporteur` : **vert**, toutes les pages de l'espace à 132,7 Ko (plafond 137,7 Ko).
- Le seul JS ajouté est le chunk du **layout** de l'espace (`GardeConsultation`) : 1 514 o, **949 o gzip**. Aucun `page-*.js` ne contient le code de l'emprunt (vérifié par recherche dans `.next/static/chunks`).
- `pnpm bundle:check` : **ROUGE** sur le bucket « Routes /apporteur/dossier » : « Package size limit has exceeded by 11.12 kB » (72,12 kB pour 61 kB). Ce bucket somme les `page-*.js` de l'espace ; aucun ne contient le code de cette branche, donc le dépassement vient de la base (#3576 et ce qui la précède) ou de l'écart build local / CI. **Non vérifié** par un build de la base seule (≈ 25 min de plus) : la CI fera foi. Autres buckets verts (shell 126,5 / 139 ; public 296,67 / 297 ; /appel 12,05 / 110 ; console admin vert).
- `admin-gardes:check`, `contrast:check`, `i18n:check`, `zod:check` : verts. Hook pré-commit complet (lint-staged, anti-SIREN, anti-hex, use-client, radius, typecheck) : vert.

## Limites connues, à trancher

1. **Signature « comme lui »** : en mode « Agir comme lui », signer le contrat, accepter un avenant ou déclarer une entreprise enregistre les preuves de l'action (IP hachée, navigateur) **de l'administrateur** au nom de l'apporteur. La consigne l'autorise après confirmation ; juridiquement, c'est à valider par Will (option : bloquer toujours la signature sur un apporteur réel).
2. **Contournement volontaire par l'admin lui-même** : un administrateur qui forge à la main une requête de formulaire avec l'en-tête `rsc: 1` passerait pour une lecture (Next n'expose pas la méthode HTTP aux composants serveur). Ce n'est pas une élévation (il peut de toute façon cliquer « Agir comme lui ») mais l'action échapperait au journal `emprunt_action`. Signalé pour l'auditeur.
3. **Lien expiré** : l'emprunt ignore l'expiration à 30 jours du lien (l'admin voit l'espace là où l'apporteur verrait « lien expiré »). Un dossier fermé montre la page neutre, avec le bandeau.
4. **Écritures « de lecture »** déjà présentes dans les routes : télécharger une fiche/carte peut créer le code de carte de l'apporteur s'il n'en a pas (`assurerCodeCarte`), comme lorsqu'il le fait lui-même. Les quotas des routes PDF sont par IP (donc ceux de l'admin) ; ceux des actions sont parfois par dossier (consommés en mode action).
5. Une action lancée par un bouton sans formulaire n'est pas arrêtée par la garde navigateur : le serveur la refuse, l'écran montre alors son propre message d'erreur (générique), pas « mode consultation ».
6. Code devenu sans appelant, laissé en place pour un lot de nettoyage : `lireEspacePourConsole` (+ son spec) et le mode `console` des `_vues` (`LienInerte`, `ActionReservee`).
7. Le layout de l'espace importe désormais un petit composant client (`GardeConsultation`) : il entre dans le JS de toutes les pages `/apporteur/dossier/…` (voir mesure ci-dessus).
8. Plusieurs onglets sur des apporteurs différents coexistent (un cookie par chemin) ; deux emprunts du **même** apporteur partagent la même session.

## Corps de PR proposé

**Titre** : feat(apporteurs) : « Voir son espace » ouvre le vrai espace de l'apporteur, comme lui

> Remplace la vue console « lecture seule » par une session d'emprunt de 30 min liée au compte admin et à l'apporteur (cookie signé, httpOnly, Strict, limité au chemin de l'apporteur, revérifié à chaque requête avec `auth()`). Vrais écrans, vraies routes, liens actifs (PDF, carte, kit, photos, Ma page web, commissions, entreprises) à l'adresse `/apporteur/dossier/<id>/voir-en-tant-que`. Jeton personnel jamais fabriqué, lu, révélé ni révoqué ; aucun e-mail ; rien dans l'historique de connexions de l'apporteur.
>
> - Branchement unique dans `etatLienDossier`.
> - Apporteur réel : Server Actions refusées en consultation (journalisées) ; « Agir comme lui » après confirmation, chaque action journalisée. Dossier d'essai : tout actif.
> - Bandeau permanent (Quitter, Prolonger, Agir comme lui).
> - Réservé à `super_admin` / `admin` (retire l'accès qualité/secrétariat à l'ancienne vue : à confirmer).
> - URL d'entrée console conservée.
>
> ⛔ Relecture Opus + auditeur sécurité obligatoires. Voir `docs/robot-rapports/voir-en-tant-que-2026-12-11.md` (limites 1 à 8). À rebaser sur `main` après la fusion de #3576.
>
> 🤖 Generated with [Claude Code](https://claude.com/claude-code)
