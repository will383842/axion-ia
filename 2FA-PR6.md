# 2FA administrateurs · PR 6 : tests e2e avec des comptes à 2FA

Branche neuve `claude/2fa-e2e-connexion`, partie de `origin/main`. PR en BROUILLON, titre « Tests e2e : connexion avec 2FA », description « Adapte les comptes de test. » (rien de plus : dépôt public). Ne touche pas `auth.ts` ni le code de connexion.

Fichiers : `prisma/seed.ts`, les identifiants admin de développement (`identifiants-admin-dev.ts`), `tests/e2e/fixtures/admin-auth.ts`, `tests/e2e/apporteurs-ui/outillage/monde.ts` (qui crée aujourd'hui des comptes sans 2FA), `chauffe-serveur.ts`.
- Les comptes d'administration de test sont semés avec la 2FA active et un secret FICTIF, visiblement de test (si gitleaks le signale, ajoute l'exception au format déjà utilisé par le dépôt).
- Le fixture saisit le code TOTP calculé depuis ce secret. Arriver sur l'écran `/2fa` n'est PLUS compté comme une connexion réussie (sinon faux vert) : le test doit aboutir à la console.
- Plusieurs workers se connectent en même temps et un anti-rejeu du code va arriver : fais UNE connexion par compte dans le `globalSetup` (`chauffe-serveur.ts`, conditionnel), puis l'état de session partagé. Pour les tests sans cache partagé : essaie la fenêtre précédente, courante puis suivante, puis attends la fenêtre suivante, 10 essais au plus par compte.
- Ne fais pas échouer les parcours existants : joue au moins les parcours e2e qui se connectent en administrateur dans `tests/e2e/apporteurs-ui` (serveur construit) et `tests/unit/e2e-harness`.

Rendu : `VERDICT.md` sur la branche `verdict/2fa-pr6` (neuve, partie de `origin/main`, ce seul fichier) : première ligne BON / BON AVEC RÉSERVES / À CORRIGER, numéro de PR et tête ; ce qui a été joué et les résultats.
