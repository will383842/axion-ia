# Bilan : rappels sans nouvelles, finitions

Branche de travail : `claude/rappels-finitions` (partie de `claude/appel-assemblage-suite`, qui n'a pas été touchée).
Tête exacte : `7b00a2d2a6be984ed0be6fc8abbbfd34bcef4cab` (fusion de `origin/main`, sans conflit). Commit de correction : `62943d28752fbdc95010b6b095714c6388f2fe56`.
Aucune PR ouverte. Aucune migration, aucun interrupteur touché.

Verdict : **BON AVEC RÉSERVES** (un point de la consigne n'est pas fait, voir « Non fait »).

## Fait

1. `rappels-sans-suite.ts` : la CTE `dernieres` est restreinte aux demandes candidates avant le `DISTINCT ON`.
2. Ajout de `d.issue = 'en_cours'`, `d.campagne_exclue_at IS NULL` et d'un `NOT EXISTS` sur une ligne « opposition » du journal. L'exclusion d'effacement est gardée.
3. Demandes d'essai : nom et e-mail lus, `estSoumissionDeTest` appliqué après lecture. Option `tests` : écartées par défaut avec `ecarteesCommeTest`, listées avec `testProbable` si `tests: true`. Nom et e-mail ne sortent pas de la fonction.
4. Commentaire sur les 24 et 31 décembre (jours entiers pour ce délai).
5. Page `a-relancer/page.tsx` : `filtres.tests` transmis ; nombre d'essais écartés dit (même quand la liste est vide) avec lien « Les afficher » ; étiquette « Test ? » ; « sans nouvelles depuis » ; `break-words` sur le nom ; `inline-block py-2` sur « Ouvrir la fiche » ; trace serveur à code fixe (`rappels_lecture`) dans le catch, sans donnée de la demande.

## Non fait

- `EspaceCadre.tsx` (ligne 440) : le bas du téléphone est bien `pb-28`, et j'avais posé `pb-[calc(7rem+env(safe-area-inset-bottom))]`. Mais 11 tests « interrupteur éteint = même HTML qu'avant » (`EspaceCadre-eteint-identique`, `mes-commissions/page-eteint-identique`, `supports/page-v10-eteint-identique`, `_v10/__tests__/accueil-eteint-identique`, `entreprises-eteint-ds6`) ont rougi : ils comparent à des instantanés figés. Changer ces instantanés videraient la garde, donc j'ai **remis le fichier tel quel**. À décider : modifier la classe et les instantanés exprès, ou ne rien faire tant que l'interrupteur V10 est éteint.

## Tests (résultats réels)

- Postgres `tests/integration/apporteurs/rappels-sans-suite-postgres.spec.ts` : **16/16** (base jetable, migrations appliquées), y compris sur la tête fusionnée.
- Nouveaux cas Postgres : issue autre que en_cours ; exclusion de campagne ; opposition (ligne plus ancienne que le rappel) ; motif « effacement » sans date ; demande d'essai écartée puis listée.
- Unitaires : `rappels-sans-suite.spec.ts`, `a-relancer/__tests__/page.spec.tsx` (22), nouveau `controles-contact-doute.spec.ts` (branches `doute` et `non_retenue`, transaction qui échoue au moindre accès) : 40/40 sur la tête fusionnée.
- `vitest related` hors EspaceCadre : 3 fichiers, 40/40.
- `tests/unit/ci` en entier + `a11y/structure-document`, `rate-limit`, `limites-connexion-admin`, `delai-interne-sous-le-budget` : 251 fichiers passés, 1 sauté ; 2293 tests passés, 11 sautés (lancé avant la fusion de main).
- tsc : sans erreur (avant et après fusion). eslint et prettier : propres sur les fichiers touchés.

## Preuves par mutation (chaque garde retirée une fois, test rouge, code remis)

- `d.issue = 'en_cours'` retiré : cas « issue » rouge.
- `campagne_exclue_at IS NULL` retiré : cas « campagne » rouge.
- `NOT EXISTS opposition` neutralisé : cas « opposition » rouge.
- filtre des essais retiré : cas « demande d'essai » rouge.
- exclusion `'effacement'` retirée : rouge sur le cas « motif sans date » (ajouté, car `campagne_exclue_at` couvrait déjà l'autre cas).
- `controlerEtReserverContact` : retrait de `non_retenue`, puis de `doute` : chaque fois un test rouge.
- page : `tests` non transmis aux rappels : test de page rouge.
- La restriction de la CTE ne change pas le résultat : pas de mutation observable, elle est vérifiée par le test de forme de la requête.

## Réserves

- Une exécution unique de `vitest related` complète n'a pas été refaite après la fusion de main ; les tests ciblés et tsc l'ont été.
- Le plafond de lecture SQL (200) s'applique avant l'écartement des essais : une liste très chargée en essais peut afficher moins de lignes que la limite.
