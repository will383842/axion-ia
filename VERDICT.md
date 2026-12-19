# Verdict PR #4153 — tests d'interface « demandes depuis la page d'un collaborateur »

**BON AVEC RÉSERVES**

Tête relue : `e48d0dca1e29df0df44e3683f3e0240766deff99` (branche `claude/tests-ui-demandes-2`).
Fichiers : `tests/e2e/apporteurs-ui/27-demandes-depuis-page.spec.ts`, `outillage/aides-demandes.ts`, `outillage/monde-demandes.ts`. Aucun code du site touché.

## Ce que j'ai joué

- `prisma generate` puis `tsc --noEmit` (mémoire 13 Go) : aucune erreur.
- Prettier : propre. ESLint sur les 3 fichiers : propre.
- Sans `CI` ni `APPORTEUR_BAC_A_SABLE` : les 10 tests sont **sautés** (« 10 skipped »), rien n'est lancé.
- Je n'ai **pas** pu jouer les parcours eux-mêmes (pas de base e2e ni de site construit ici) : la vérité des attentes vient de la lecture et de la comparaison des textes avec le code du site.

## Les attentes prouvent-elles le comportement ?

Oui, dans l'ensemble. Tous les textes attendus existent dans le code (« C'est envoyé, merci. » dans `EcranEnvoyeEcrireA.tsx:36`, « Aucune demande pour l'instant », « Vous avez indiqué avoir rappelé… », « Rappelé par », « À rappeler par », « doit rappeler MAINTENANT », etc.) et les identifiants `#ecrire-*` existent dans `FormulaireEcrireA.tsx`.
Points solides : chaque « n'apparaît pas » est précédé d'un contrôle positif (b : l'apporteur A voit bien sa demande avant de vérifier qu'il ne voit pas celle de B) ; l'état en base est relu et comparé à l'écran (a, c, e, g) ; les jetons modifiés donnent bien 404 (b).

## Réserves (aucune ne bloque la fusion)

1. **Test (h), partie « résilié » — attente creuse.** `27-demandes-depuis-page.spec.ts:264` : `for (const l of demandesDe(resilie.id)) expect(…)` ne vérifie rien si la liste est vide, ce qui est le cas normal. La ligne 257 accepte aussi indifféremment un succès ou une erreur. Les contrôles « pas d'e-mail ni de téléphone » sur une page 404 sont toujours verts. Correctif : exiger explicitement `expect(demandesDe(resilie.id).filter(l => l.informe === "avec_coordonnees")).toHaveLength(0)`.
2. **Les interrupteurs ne sont jamais remis à l'état d'avant.** `aides-demandes.ts:59` pose `equipe.*` dans la base partagée de la tranche ; `beforeAll` les allume, (j) les éteint, aucun `afterAll` ne rétablit. Un autre test de la même base qui dépend de ces clés dépendrait de l'ordre d'exécution. Correctif : relever les valeurs au début et les remettre dans `afterAll`.
3. **Recherche par texte fragile côté console** (c, d, g, h) : `locator("li, article, tr, div").filter({hasText}).last()` désigne l'élément le plus profond qui contient le nom, pas forcément la carte entière. Risque d'échec à tort (faux rouge), pas de faux vert. Correctif : cibler la carte par un attribut de test ou un rôle.
4. **Deux attentes de 31 s** (cache des interrupteurs) : (j) à lui seul ajoute 31 s et le `beforeAll` 31 s ; acceptable mais à garder en tête pour la tranche Playwright.
5. **Nettoyage Redis large** : `aides-demandes.ts:74` supprime toutes les clés non `bull:*` du Redis local, pas seulement les compteurs de débit. Sans danger tant que le Redis est celui du bac à sable (hôte local vérifié), mais le commentaire dit « compteurs de débit ». Correctif : filtrer sur le préfixe des limiteurs.

## La garde « base locale seulement » est-elle solide ?

Oui. `monde-demandes.ts:189-194` refuse sans `APPORTEUR_BAC_A_SABLE=1`, refuse tout hôte hors `localhost / 127.0.0.1 / ::1`, refuse un nom de base sans `e2e|test|bac`, et une `DATABASE_URL` absente tombe sur un hôte invalide donc refus. Le Redis est refusé hors hôte local (`aides-demandes.ts:70`). La spec appelle `sauterSansBacASable()` (`:33`), qui contrôle en plus l'environnement du serveur : SMTP local sur port Mailpit, aucun jeton de service réel, destinataires en `@exemple.invalid`. Réserve mineure : le motif `test` du nom de base est large (par exemple « latest ») ; il est identique à celui des autres outils du dossier.

## Données réelles, envois

Aucune donnée réelle : noms fictifs, e-mails `@exemple.invalid`, SIREN/SIRET générés (préfixe 9, clé de Luhn valide) et jamais lus depuis une source réelle. Aucun envoi : les e-mails restent dans la file locale (le commentaire d'en-tête le dit ; la garde de la spec refuse tout relais non Mailpit).

## Se sautent-ils en CI sans `APPORTEUR_BAC_A_SABLE=1` ?

Hors CI : oui (vérifié, 10 sautés). En CI : `armerBacASable()` pose lui-même la variable quand `CI` est défini ET que la base est locale e2e ; ce n'est donc pas « sauté sans variable » mais « armé automatiquement sur Gate B », comme les autres parcours du dossier. En CI sur une base non locale, le test est sauté. Comportement voulu et cohérent avec `bac-a-sable.ts:253`.

## Divers

`(f)` est marqué `test.fixme` avec un défaut constaté sur `main` (sa propre entreprise reçoit les coordonnées) : à suivre dans un ticket séparé, ce n'est pas un défaut de cette PR.
