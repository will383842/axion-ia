# Audit chemin critique — 2026-12-18 (lecture seule)

Base : `main` = cb5ab51c. 83 PR ouvertes (60 + 23 lues par l'API REST ; GraphQL refusé). Aucune ne porte de dossier `prisma/migrations/*` : la règle « une migration par lot » ne contraint rien aujourd'hui.

| # | Action | Gain | Risque | Dépend de l'avenant ? |
|---|--------|------|--------|-----------------------|
| 1 | Fusionner #4026 (Gate B en 4 tranches) en premier | ~8-10 min par PR suivante | très bas (CI seule, 2 fichiers) | non |
| 2 | Fusionner #4029 (vocabulaire, libellés seuls) | lot C soldé | bas | libellés « 18 h / 11 h » seulement |
| 3 | Passer #4025, #4021, #3983, #3982 en « prête » quand leur CI est verte | 4 PR chaîne éditoriale | bas | non |
| 4 | Rebaser #3825 et #3987 (conflits) | débloque 2 PR | moyen (60 et 24 fichiers) | non |
| 5 | Geler #4028, #4027 ; traiter #4030, #4031 comme gelées jusqu'à décision | évite un rebase double | bas | OUI (voir § 2) |
| 6 | Sauter « TypeScript strict » du déploiement si Gate A vert sur ce SHA | ~3,4 min de machine | bas | non |
| 7 | Regrouper en un seul lot les ~35 PR SEO brouillon, une fusion/h | file vidée | moyen | non |
| 8 | Allumer après recette les interrupteurs cosmétiques (§ 4) | livraison visible | moyen | non |
| 9 | Fermer ou refondre les PR de 2026-10/11 (#1272…#1795) | bruit retiré | bas | non |
| 10 | Mesurer la CI PR sur plus de 2 runs (échantillon trop mince) | décisions fiables | nul | non |

## 1. PR ouvertes du lot demandes / apporteurs / collaborateurs

« Verdicts rouges » = « Gate A · couverture » et « Gate B · per-PR », rouges par construction en brouillon (AGENTS.md). Ce n'est pas un échec réel.

| PR | État | CI | Bloquée par | Dépendance |
|----|------|----|-------------|------------|
| #4031 lot B2 console/accueil (45 f.) | brouillon | verdicts rouges | brouillon ; base #4022 (fusionnée) | affiche l'heure limite 18 h/11 h → après décision avenant |
| #4030 lot B fin des « 4 h » (24 f.) | brouillon | idem | brouillon | `heureLimiteGarde` = règle 18 h/11 h |
| #4029 lot C vocabulaire (13 f.) | brouillon | idem | brouillon | aucune ; rebasée sur main |
| #4028 L8 branchement (5 f.) | brouillon | idem | **GELÉE** | règle appel réel |
| #4027 tests parcours (1 f.) | brouillon | idem | **GELÉE** | règle appel réel |
| #4026 Gate B 4 tranches (2 f.) | brouillon | idem | brouillon | aucune (touche `ci.yml`) |
| #4025 lot D doublons (13 f.) | **prête** | 4 jobs en cours, Gate A couverture rouge, Gate B per-PR rouge | tranches Gate B en cours | aucune |
| #4021 audit lot 6 (12 f.) | **prête** | 3 en cours, reste vert | attendre fin de run | aucune |
| #3983 / #3982 chaîne lots 4 et 7 | **prêtes** | en cours, 2 rouges | attendre fin de run | aucune |
| #3825 affectation + suivi (60 f.) | brouillon | idem | **conflit** (`dirty`) ; sa base (socle, migration 20261216110000) est déjà dans main | clés `affectation_auto_page`, `suivi_demande_page` |
| #3987 conservation 3 ans (24 f.) | brouillon | idem | **conflit** | aucune |
| #4002 landing apporteurs v2027, #3985 e-mails v2027 (67 f.), #3976 + 6 PR PDF (base `refonte/pdf-P0`), #3996 outil de recette | brouillon | idem | brouillon | PDF empilées sur #3976 : fusionner P0 d'abord |
| #3613, #3608 imprimés / e2e e-mail | brouillon / conflit | #3608 : 4 jobs rouges | conflit | à rebaser |

Chaînes empilées : PDF (#3976 → #4012, #4014, #4015, #4016, #4017, #4020) ; SEO (#3785 → #3786 → #3790 ; #3813 → #3822 → #3865 ; #3843 → #3866) ; candidatures (#1379 → #1389 → #1406).
Hors lot : ~35 PR SEO brouillon, 9 PR e-mails (#2091…#2110), 1272-1795 (2026-10/11) sans activité récente.

## 2. Chemin critique (hors règle « appel réel »)

Contraintes : une migration max par lot ; fusion une par une avec rebase ; plafond 40 tâches ; un seul run lourd par PR (brouillon pendant le travail, « prête » une fois).

1. **#4026** (CI) : tout le reste en profite (tranche 2 de Gate B = 29 min, la plus longue).
2. **#4029** puis, si Will confirme que « 18 h / 11 h » est acté dans les textes, **#4030** puis **#4031** (rebaser chacune ; #4031 touche 45 fichiers).
3. **Chaîne éditoriale** : #4021, #4025, #3983, #3982 dès CI verte, une par une, rebase entre chaque. Puis les brouillons chaîne (#3986, #3972, #3977, #3955, #3971, #3940) en un lot.
4. **PDF** : #3976 (P0), puis #4012, #4014, #4015, #4016, #4017, #4020 (interrupteurs éteints).
5. **#3985** (e-mails v2027), **#4002**, **#3968** (pages éteintes), **#3987** après rebase.
6. **#3825** après rebase (demande une recette avant tout allumage).
7. SEO en dernier : lot unique ; aucune migration.

Gelées : #4028, #4027. Tant que le mot « appel réel » n'est pas tranché, laisser #4030 et #4031 en brouillon.
Mise en ligne : un déploiement à la fois (`precheck`), ~23 min jusqu'au code en ligne ; regrouper les fusions plutôt que de viser une mise en ligne par PR.
Plafond 40 tâches (estimation, à vérifier) : un run PR ≈ 18 tâches (4 couverture + 3-4 Gate B + build + A + 0 + portée + D + verdicts). **Deux runs lourds en parallèle au maximum.**

## 3. Durées de job (workflows)

Échantillon : 20 derniers runs `ci.yml` sur main, 20 sur PR, 20 `deploy-coolify.yml` sur main. Jobs réussis ou rouges seulement ; sur PR seulement 2 runs aboutis (le reste annulé) → valeurs PR indicatives.

| Rang | Job | Médiane | Max |
|------|-----|---------|-----|
| 1 | Lighthouse CI post-deploy (deploy) | 27,4 min | 28,6 |
| 2 | Gate B · tranche 2/3 (PR) | 29,1 min | 29,3 |
| 3 | Gate B · tranche 3/3 (PR) | 19,8 min | 19,9 |
| 4 | Gate B · tranche 1/3 (PR) | 17,8 min | 18,6 |
| 5 | Gate A · couverture morceau 2/4 (PR) | 15,8 min | 18,5 |
| — | Build & push image (deploy) | 15,4 min | 16,6 |
| — | Gate A · per-commit (main) | 5,0 min | 10,5 |

Ce qui est en doublon ou peut bouger (propositions, rien modifié) :
- **Gate B tranche 2 = chemin critique** : #4026 la coupe en deux ; resserrer ensuite les tranches 1 et 3 à ~15 min.
- **« TypeScript strict (parallèle au build) »** (3,4 min, deploy) refait la vérification de types déjà faite par Gate A sur le même SHA. À sauter seulement si Gate A du SHA est vert (garde conservée par lecture du verdict).
- **Couverture ×4 + `tests-cibles` + `ombre-liste/ombre-comparaison`** : trois façons de lancer des tests liés ; vérifier si `ombre-*` (ombre = non bloquant) apporte encore un signal avant de le garder.
- **Warm edge cache** (7,8 min) et **Lighthouse** (27 min) ne bloquent plus la mise en ligne ; ne pas les remettre sur le chemin du créneau, mais ils occupent des runners.
- **Mise en ligne du worker** (4,7 min) suit le site ; le chevauchement avec le build N+1 est déjà prévu.
- Gate C (Docker smoke, timeout 60 min) : absent de l'échantillon PR, à confirmer qu'il ne tourne pas sur PR.

## 4. Interrupteurs `equipe.*`

Valeur : `SiteSetting`, `{actif, depuis}`. **Clé absente, mal formée, erreur de base ou build = ÉTEINT.** Les clés lues (une cinquantaine) dans le code (`src/server/equipe/interrupteurs.ts`, `CLES_EQUIPE`) sont donc toutes éteintes par défaut ; l'état réel de la base de production n'a pas été lu ici (pas d'accès). Aucune migration ne pose de valeur allumée (lecture de `20261216230000_demandes_garde`).

À ne PAS allumer : `equipe.garde_demandes` (offre de priorité = avenant, gelé), `equipe.fenetre_rappel` (ancien régime « 4 h », remplacé), `equipe.demandes.apporteur_recette` (réglage de #4028, gelée). Hors périmètre : `APPORTEUR_ESPACE_V10`.

Allumables après recette sur l'apporteur de test, du plus sûr au plus sensible :
1. `equipe.nouvel_arrivant` : mention cosmétique, 60 jours, réversible (code fusionné, b02e704d).
2. Allumage des pages (`cli/interrupteur.ts pages allumer`, dans l'ordre) : `contact_page`, `mini_fiche_carte`, `bloc_regions`, `signalement_moteurs`, `logo_photo`, `llms_collaborateurs`. Les 3 derniers sont publics (IndexNow, logo, llms.txt) : relire le résultat sur une page avant.
3. Chaîne page provisoire, dans l'ordre : `accord_provisoire_signature` → `page_provisoire` → `provisoire_sur_carte`.
4. Droits et suivi : `acces_demandes_contact` (données personnelles, RGPD : recette obligatoire), `affectation_auto_page` et `suivi_demande_page` (attendent #3825, en conflit).
Prudence : `redaction_auto`, `preparation_auto`, `examen_pages`, `anti_doublon_actif`, `photo_auto` (appels modèle, coûts) ; ne pas les allumer dans ce lot.

## 5. Limites de cet audit
- L'état « vert/rouge » vient des check-runs au moment de la lecture (08:20 UTC) ; 4 PR prêtes avaient des jobs en cours.
- Le nombre de tâches par run est estimé, pas mesuré par l'API.
- Aucun secret, montant, requête ni chiffre de trafic n'a été lu ni reporté.
