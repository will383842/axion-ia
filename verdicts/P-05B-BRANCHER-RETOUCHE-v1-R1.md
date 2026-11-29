VERDICT OK sha=292f0459 (R1) — 3 fichiers (chaine.ts, dependances.ts, tests/facecam/p05b-brancher-retouche.test.ts), 22 tests facecam/p05b verts + 61 fichiers/799 tests demo-facecam, generateurs, note-extraits, zoom-gratuit verts, tsc 158 erreurs = identique à master (remotion absent), aucune mutation lancée.

Tête vérifiée : 292f04597b8073ccf4891188782cb7326fb2ac24 (pas de « TÊTE CHANGÉE »).

## Diff

- +317 / -7, 3 fichiers, cohérent avec le nom de la branche. Rien dans .github/**, deploiement/**, outils/gardes/**, scripts/echecs-connus.json, aucun secret.
- chaine.ts : le `catch` de `ameliorer` relance `EnCoursChaineV4`. Toute autre erreur donne `null` (prise brute).
- dependances.ts : `urlLecture` et `urlDepot` sortis en constantes (comportement identique). Ajout de `ameliorer` : suivre `image`, soumettre si `travailInconnu`, `EnCoursChaineV4` si en file/en cours, `EnCoursChaineV4(nature "injoignable")` si injoignable, `null` si échec, sinon `{ priseCle }`.
- Import `cleDemo` (valeur) de chaine.ts dans dependances.ts : pas de cycle à l'exécution (chaine.ts n'importe pas dependances.ts), tests verts.

## Promesses et tests nommés

- Retouche en cours relancée, aucun rendu : « EnCoursChaineV4 est RELANCÉE… ».
- Reprise sans état intermédiaire, même appelId : « reprise après l'attente… ».
- Succès / échec définitif / autre erreur / option absente : les 4 tests de « succès, échec définitif, option absente ».
- Dépendances réelles : terminé, travail inconnu (corps exact de soumission), inconnu puis terminé, injoignable (suivi et soumission), en file/en cours, échec définitif.

## REMARQUES NON BLOQUANTES :

- Pas de test enchaînant le vrai `ameliorer` (dependancesDemoParDefaut) avec `avancerChaineDemo` ; les deux moitiés sont testées séparément.
- Pas de test de la reprise après `injoignable` côté chaîne (le compteur de pannes relève de la chaîne v4, hors périmètre) ; `EnCoursChaineV4` est lancée avec `etat` undefined.
- `suivre` qui lève une exception (réseau) dans `ameliorer` donne `null` via la chaîne (prise brute) : comportement voulu, mais non testé explicitement dans `dependances`.
- Aucune fiche fournie : l'élargissement des tests de master « figés » n'a pas pu être vérifié ; les tests existants de tests/demo-facecam passent sans modification.
- `pnpm install` a dû utiliser un magasin temporaire ; le paquet `remotion` (studio-rendu) manque, d'où l'échec de tests/facecam-animee hors périmètre et les 158 erreurs tsc déjà présentes sur master.
