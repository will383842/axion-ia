BON AVEC RÉSERVES — enquête sur la PR #4216 (2FA, parcours e2e), tête de la branche `claude/2fa-e2e-connexion` : 4d170df112432c388752dad55048ba176b7e3801 ; `origin/main` comparée : 656f05448e1bc40dad0f05d0587420e74c63bc25. Aucune correction poussée sur la branche : aucune n'était nécessaire.

## Réponse à la question 1 (parcours 3.1, 14.1, 06, 07, 18, 16.1 sur main puis sur la branche)

Même méthode des deux côtés : site construit une fois (`next build`, le code du site est identique : la branche ne change que `prisma/seed.ts`, des fichiers de test et la graine fictive), `pnpm start`, `CI=true`, 4 travailleurs, Chromium seul, sans reprise, base et Redis NEUFS, graine de chaque côté (graine de `main` sans 2FA, graine de la branche avec 2FA), clé de chiffrement `PII_ENCRYPTION_KEY` aléatoire de 64 caractères hexadécimaux, la même pour la graine, le semis des apporteurs et le serveur. Fichiers joués : `03-rdv-validation`, `06-resiliation`, `07-changement-rib`, `14-console-fiche`, `14-roles-fiche-contrat-pieces`, `16-console-entreprises`, `16-espace-onglet-par-onglet`, `18-*`.

| Série                                                             | Réussis | Échoués | Sautés | Non joués |
| ----------------------------------------------------------------- | ------- | ------- | ------ | --------- |
| `main`, base neuve                                                | 18      | 9       | 1      | 18        |
| branche, base neuve                                               | 18      | 9       | 1      | 18        |
| branche, premier essai (base neuve aussi, serveur plus « chaud ») | 36      | 2       | 2      | 6         |

- Les 9 échecs de `main` et les 9 de la branche (base neuve) sont **exactement les mêmes tests** : 03.2, 06.1, 06.2, 07.1, 14.1, 14.super_admin, 16.1 (console), 18.1, 18.9 (comparaison fichier par fichier : identique). C'est donc un **défaut préexistant, pas introduit par la PR** : rien n'a été corrigé.
- Cause visible des 9 : navigations de la console interrompues (`page.goto` « interrompu par une autre navigation », `ERR_ABORTED`) pendant que la page rebondit entre la page de connexion et la console, ou lien de contrat absent (14.super_admin). Elle touche aussi `main`. Elle dépend du moment (un premier essai de la branche en a eu 2 seulement : 14.super_admin, et 16.1 de l'espace sur « Aucune facture pour l'instant » faussé par une facture laissée par un test précédent sur la même base).
- **« Unsupported state or unable to authenticate data » n'a PAS été reproduit** : 0 occurrence sur les 4 séries ciblées et sur la suite complète. Le message est celui d'un déchiffrement qui échoue quand la clé ne correspond pas à celle qui a chiffré la donnée. Les semis (apporteurs, comptes de rôles) et le serveur doivent donc partager la même clé ; avec une clé cohérente le défaut disparaît. Attribution à l'environnement de la première session : **cohérente avec ce que je vois, non prouvée par une expérience inverse** (je n'ai pas désaccordé la clé exprès).
- Piège de rejeu à garder en tête : en CI, le bac à sable reçoit sa clé dans l'étape « Secrets éphémères » (64 caractères hexadécimaux), mais le job porte aussi une valeur factice non hexadécimale (`PII_ENCRYPTION_KEY` au niveau du job, réservée au build). Tout rejeu local doit poser la clé hexadécimale AVANT le semis ET le démarrage du serveur.

## Réponse à la question 2 (marge du plafond de connexion : 10 par compte et par quart d'heure)

Suite complète de la branche jouée comme la CI (`CI=true`, 4 travailleurs, 2 reprises, Chromium seul), 1 493 tests programmés : 873 réussis, 7 instables, 441 sautés, 84 échoués, 88 non joués, 2 h. Relevé des écritures Redis (`zadd`) sur les compteurs `auth:login:*` pendant la quasi-totalité de la suite (une fenêtre de ~6 minutes, à 10 h 00-10 h 06, n'a pas été observée) :

- **« Trop de tentatives » : 0 occurrence. « code 2FA refusé » : 0.**
- Compte par défaut `admin` : 7 connexions comptées sur 2 h, 3 au plus dans le même quart d'heure (plafond 10).
- Compte `super_admin` de test : 3 (les 3 essais du parcours 14.super_admin, qui échoue pour une autre cause).
- Compteur IP partagé (« unknown » en CI, plafond 20) : 11 écritures au total, **pic de 7 dans un quart d'heure**.
- Une connexion réussie coûte 1 comptage par compteur ; les deux consultations qui la précèdent ne comptent pas. Chaque code TOTP refusé coûte 1 de plus. Le premier essai du fixture est la fenêtre précédente, que le serveur accepte (fenêtre courante ± 1), donc en usage normal il n'y a pas de gaspillage.
- Marge théorique la plus mince : les 10 essais permis par `ESSAIS_TOTP_MAX` égalent le plafond du compte. Une panne répétée du code (rejeu refusé 9 fois) bloquerait le compte sans message utile pour le test. Le mur n'est pas atteint par la suite telle qu'elle est ; c'est la raison de la réserve ci-dessous.
- Les 84 échecs de la suite complète ne viennent d'aucun écran de connexion ou de 2FA : captcha refusé (39), instantanés de référence absents (12, `admin-baseline-screenshots`), formation de démonstration Qualiopi absente (9 et plus), éléments absents des parcours recrutement, etc. Cet environnement n'a ni captcha de test ni données de démonstration : ils ne disent rien de la PR. Je ne les ai pas rejoués sur `main` (2 h de plus) : à voir dans la CI de la PR.

## Constats classés

1. **Réserve, sans correction demandée** — `tests/e2e/fixtures/code-totp.ts:13` : `ESSAIS_TOTP_MAX = 10` égale le plafond de 10 du compte (`src/lib/limites-connexion-admin.ts`). Scénario : si le serveur refuse le code dix fois de suite (horloge du serveur décalée de plus d'une fenêtre, anti-rejeu), la dixième tentative épuise le compte et l'erreur lue est « code refusé 10 fois » au lieu de « trop de tentatives ». Correctif possible : descendre à 5-6 essais (les trois premiers couvrent précédente / courante / suivante, la seconde ronde la fenêtre suivante).
2. **Défaut préexistant, hors PR** — 9 parcours `apporteurs-ui` échouent pareil sur `main` (navigation interrompue entre connexion et console). À traiter dans une PR à part.
3. **Constat déjà noté** par la première relecture : le formulaire de connexion se vide après le premier envoi, ce qui oblige à ressaisir l'e-mail et le mot de passe à l'étape du code. Non touché.

## Tests lancés (résultats réels)

- Séries ciblées `apporteurs-ui` : `main` neuve 18 réussis / 9 échoués ; branche neuve 18 / 9 ; premier essai de la branche 36 / 2.
- Suite Playwright complète de la branche : 873 réussis, 7 instables, 84 échoués, 441 sautés, 88 non joués (2 h).
- Gitleaks, tsc, eslint, vitest : non relancés (aucun fichier de la branche modifié par cette enquête).

## Limites de cette enquête

- Aucun essai sur `main` pour la suite complète ; aucun désaccord de clé provoqué exprès pour confirmer la cause du message de déchiffrement ; fenêtre de ~6 min non observée sur le relevé du plafond ; environnement sans captcha ni démonstration Qualiopi.
