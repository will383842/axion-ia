VERDICT OK sha=2c3d268d (AUDIT) — 7 fichiers (3 src + 4 tests, +200/−17), aucun chemin interdit ; vitest des 4 fichiers de tests touchés : 40/41 verts, le seul rouge (paquet4 « Jonction 4 », Zernio non relié) est aussi rouge sur master e4d3a364 ; tsc 158 erreurs = master, aucune neuve ; 4 mutations, toutes rouges (M1 6 rouges, M2 1, M3 1, M4 3).

## Tête et périmètre

- `origin/video/FIX-SERIE-PARTI-v21s` = `2c3d268d7457e426edb14936eedee5e6b1205b99` : la tête attendue (pas de « TÊTE CHANGÉE »).
- Base : `origin/master` = `e4d3a364`. Le diff à deux points et le diff à trois points sont identiques : la branche est à jour avec master.
- `git diff --stat origin/master...HEAD` :
  - `src/app/(studio)/ecrire/serie/actions.ts` (6)
  - `src/components/generateur/FeuilleSerie.tsx` (9)
  - `src/services/serie-ecriture.ts` (20)
  - `tests/e2e-verif1-bc-serie.test.ts` (11)
  - `tests/l2-13c-plafonds-claude.test.ts` (5)
  - `tests/paquet4-jonctions.test.ts` (3)
  - `tests/serie-hors-domaine-v21s.test.ts` (163, nouveau)
- Aucun fichier sous `.github/**`, `deploiement/**`, `outils/gardes/**` ni `scripts/echecs-connus.json`.
- Aucun secret ajouté. La seule clé utilisée est `CLE_ESSAI_CLAUDE`, une fausse clé déjà présente sur master (`tests/helpers/g0.ts`).
- Le diff est petit et colle au nom de la branche : une idée de la série arrêtée à 0 € n'est plus « partie ».

## Ce que fait le diff

- `ElementSerie.sort` gagne la valeur `"a-completer"`, avec un champ `manque`. Si `lancerGeneration` répond `ok: false`, l'élément est rangé « a-completer » et garde son `scriptMaitreId`, au lieu d'être compté « parti ».
- Journal : `Série : N idée(s) sur M en écriture · X hors du domaine d'Axion-IA, non lancée(s) · Y à compléter, non lancée(s)`.
- Action : elle renvoie `horsDomaine` et `aCompleter` seulement s'ils sont non nuls. `restes` ne compte plus que `reste` et `refuse`.
- Notification : `phraseLancementSerie` est une fonction pure, exportée et testée.
- `suiviSerie` traite « a-completer » comme « parti » (lecture du sujet), donc le suivi ne change pas. Une série déjà enregistrée avec l'ancien `"parti"` reste lisible.

## Argent, sécurité, données

- **Chemin payant : rien ne change avant l'appel.**
  - Aucune ligne modifiée dans `calculerPlanSerie`, `planSerie`, `exigerTotalConfirme` ni dans l'appel `lancerGeneration`. Le plafond et le refus avant l'appel sont ceux de master. Le test (i) le vérifie sur le texte du code, et j'ai relu le diff ligne à ligne.
  - Le changement porte seulement sur la façon de RANGER le résultat après coup.
  - Dans les tests (a) et (c), un faux fetch interdit tout appel réseau : `appelsClaude` reste vide, donc aucun appel à 0 € ne part vers Claude.
- **Garde de test assouplie : le seuil passe de 0,25 à 0,15** dans `tests/e2e-verif1-bc-serie.test.ts:280` (`fantomes`). Je l'ai vérifié :
  - Valeur mesurée sur la branche : `fantomes = 0.199513` $. Le commentaire « ~0,20 $ » est exact, et la marge au-dessus de 0,15 est réelle.
  - Sur master, ce fichier est **rouge à 9 tests sur 14**, parce que le faux Claude ne connaît pas les rôles de la chaîne courte. La branche le répare en ajoutant `ROLES_CHAINE_COURTE*` au faux Claude, et le fichier repasse au vert (14/14).
  - Les vraies gardes d'argent sont intactes : plafond relevé EXACTEMENT des appels sans réponse (`toBeCloseTo(g0.plafondUsd + fantomes, 6)`), dépense ≤ plafond, une seconde reprise ne relève rien.
  - Conclusion : c'est un recalage sur une mesure, pas un affaiblissement.
- **Les tests `l2-13c` « fondateur » et `paquet4` « sous-seuil » changent d'attendu**, de « parti » vers « a-completer ».
  - Leurs idées sont hors domaine (« Les réunions qui auraient pu être un e-mail », « Le devis refait trois fois »). Elles s'arrêtaient déjà à 0 € sur master : l'ancien « parti » était un vert trompeur.
  - La promesse du test fondateur tient toujours : `plan.partiront === IDEES.length`, aucun « refuse » ni « reste », aucun montant écrit.
- **Données** : aucune suppression. L'idée hors domaine reste reliée à son sujet (test g).
- **Exposition** : aucune donnée de personne ajoutée aux messages ou au journal.

## Tests lancés (branche 2c3d268d)

`npx vitest run tests/serie-hors-domaine-v21s.test.ts tests/e2e-verif1-bc-serie.test.ts tests/l2-13c-plafonds-claude.test.ts tests/paquet4-jonctions.test.ts` → **40 verts, 1 rouge sur 41**.

- Le rouge : `paquet4-jonctions` › « Jonction 4 · rappel Votre marque… geste TikTok », erreur `ZERNIO_NON_RELIE` dans `routage-publication.ts:52`.
- Il est **identique sur master e4d3a364** (même test, même erreur) : il est hérité et ne vient pas de la branche. Il n'est pas listé dans `scripts/echecs-connus.json` : à traiter à part.

Comparaison avec master sur les mêmes fichiers :

| Fichier               | master               | branche              |
| --------------------- | -------------------- | -------------------- |
| `e2e-verif1-bc-serie` | 9 rouges / 14        | 14/14 vert           |
| `l2-13c`              | vert                 | vert                 |
| `paquet4`             | 1 rouge (Jonction 4) | 1 rouge (Jonction 4) |

`NODE_OPTIONS=--max-old-space-size=8192 npx tsc --noEmit -p .` :

- 158 erreurs sur la branche, 158 sur master. Les sorties triées sont identiques : **aucune erreur neuve**.
- 120 de ces erreurs sont des `remotion` introuvables dans `docs/formats/**/prototypes`.
- Sans l'option mémoire, tsc s'arrête faute de mémoire, sur les deux arbres.

## Chaque comportement ajouté a un test qui dit sa promesse

| Comportement                                   | Test                                                                                                                  |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| « a-completer » au lieu de « parti »           | (a) « une idée hors domaine n'est pas partie »                                                                        |
| Journal juste (vrai et essai)                  | (b) « le Journal dit vrai »                                                                                           |
| Manque autre que hors domaine                  | (c) « un autre manque est « à compléter » » (ANCRAGE_MANQUANT, exécuté)                                               |
| Rien ne change si tout est dans le domaine     | (d) « toutes du domaine : rien ne change »                                                                            |
| Compteurs de l'action + phrase de notification | (e) « l'action et la notification » (comptes tous distincts)                                                          |
| Suivi inchangé                                 | (f) « le suivi est inchangé »                                                                                         |
| Lien idée → sujet gardé                        | (g) « une idée de « Idées » hors domaine reste reliée à son sujet »                                                   |
| Même geste renvoyé = même série                | (h) « même geste renvoyé : même série, aucun sujet de plus »                                                          |
| `restes` compte bien les refus                 | (j) « une idée REFUSÉE compte dans « restes » »                                                                       |
| Argent intact                                  | (i) « l'argent n'a pas bougé » (lit le texte du code ; c'est une garde faible, mais la relecture du diff le confirme) |

## Mutations (les miennes, appliquées une à une sur la branche puis annulées ; arbre propre ensuite)

| Mutation                                                                                                    | Résultat sur `tests/serie-hors-domaine-v21s.test.ts` |
| ----------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| M1 `serie-ecriture.ts` : `lance.ok` → `true` (tout redevient « parti »)                                     | **6 rouges** (a, b, c, …)                            |
| M2 `actions.ts` : `horsDomaine` compte tout « a-completer » (condition `manque === "HORS_DOMAINE"` retirée) | **1 rouge** (c)                                      |
| M3 `FeuilleSerie.tsx` : segment « à compléter » retiré de la phrase                                         | **1 rouge** (e)                                      |
| M4 `actions.ts` : `restes` = `sort !== "parti"` (comportement de master)                                    | **3 rouges** (c, e, j)                               |

Toutes rougissent : les tests mordent sur chaque comportement ajouté.

## Remarques (ne bloquent pas)

- Le test (i) vérifie l'argent en lisant le texte du code (`toContain`). Il ne détecterait pas un changement de logique qui laisse ces chaînes en place. La relecture du diff couvre ce point pour cette branche.
- Le rouge hérité « Jonction 4 » (Zernio non relié) sur master mérite son propre ticket ou une entrée dans `echecs-connus.json`. Ce n'est pas l'objet de cette branche.
- Installation : `pnpm install --frozen-lockfile --store-dir $TMPDIR/pnpm-store` (le magasin pnpm par défaut est en lecture seule ici). Clone dans `$TMPDIR/studio` plutôt que `/tmp/studio`, à cause du bac à sable. Aucune modification du code du Studio.
