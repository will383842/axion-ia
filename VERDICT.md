# Verdict de relecture, PR #4180 (angle : exactitude, console, tests)

- **Tête relue** : `e58450948b86d231e7da4f8f2c422e5c29840644` (branche `claude/examen-appel-suites`)
- **Périmètre** : les trois commits propres à la PR (`a774486183`, `3d1db5d280`, `e58450948b`). Ce qui vient de `claude/filet-propre-entreprise`, `claude/console-gestes-equipe` et `claude/commission-examen-affichage` est écarté. L'argent et la concurrence relèvent d'un autre relecteur : je ne juge ici que l'exactitude, la console et les tests.
- **Verdict : BON AVEC RÉSERVES**

## Constats

### 1. Moyen : « Ne pas retenir » a désormais des suites sur la présentation et la commission, mais l'écran ne le dit pas

`src/components/admin/collaborateurs/FormulaireExamen.tsx:105` (bouton) et `src/server/equipe/demandes/examen-appel.ts:475` (message « Appel non retenu. »).
Avant la PR, clore un examen n'avait aucun effet hors de la ligne d'appel (l'en-tête du module le disait). Maintenant la présentation née de l'appel passe « démentie » dans la transaction, puis la commission est annulée ou retenue après coup. La personne qui clique voit un bouton sans mise en garde et un message qui ne mentionne rien. Le geste est devenu lourd, à un clic, après un simple motif.
Correctif : une phrase près des deux boutons (« Ne pas retenir met fin à la présentation liée et à sa commission si elle n'est pas versée »), et un message de résultat qui nomme l'effet (« Appel non retenu. La présentation liée est démentie. »). Aucun chiffre ni nom nécessaire.

### 2. Faible : une suite qui échoue ne se voit pas à l'écran

`examen-appel.ts` (fonction `suite`, vers la ligne 320) : l'échec est écrit dans `console.error` avec un code, puis la console répond « Appel non retenu. » comme si tout était fait. Le rejeu du passage quotidien rattrape, mais seulement pour une commission encore « vivante », et seulement après la prochaine nuit.
Correctif : faire remonter un indicateur (« suites à terminer, reprises cette nuit ») ou, au minimum, une alerte interne d'échec, au lieu d'un `console.error`.

### 3. Faible : deux alertes internes pour une même commission déjà versée

`src/features/apporteurs-reseau/appel-non-retenu.ts:134` et `:162` : clés différentes (`appel-non-retenu-deja-verse-…` à la clôture, `appel-examen-deja-verse-…` à l'ouverture). Chacune est bien unique (testé : rejouée, elle ne repart pas), mais une personne qui ouvre puis clôt reçoit deux messages pour le même objet. À assumer ou à regrouper sous une clé commune si « alerte unique » vaut pour la présentation entière.

### 4. Faible : message de correction refusée peu précis dans le nouveau cas

`src/server/equipe/demandes/appel-equipe.ts:66` : « Cet appel est en cours d'examen : il ne peut pas être corrigé maintenant. » Dans le nouveau cas (c'est la ligne de contact qui est en examen, pas celle qu'on corrige) la personne ne sait pas quelle ligne bloque. Correctif : « Un autre appel de cette demande est en cours d'examen… ».

### 5. Nit : code mort et code d'essai dans le code livré

- `appel-non-retenu.ts:38` et `:124` : `BilanNonRetenu.avertissements` est rempli mais lu par personne (la clôture et le rejeu l'ignorent).
- `appel-non-retenu.ts:65` : le paramètre `apresLecture` n'existe que pour les essais ; acceptable, à marquer clairement `@internal`.
- Plusieurs constantes exportées (`ACTION_ANNULEE`, `ACTION_RETENUE`, `CODE_ALERTE_*`, `ETATS_VIVANTS`) ne sont importées nulle part ailleurs : retirer `export` ou les utiliser dans les tests (aujourd'hui les tests recopient les chaînes).

### 6. Nit : la correction pendant un examen n'a de test que sur doublure

Le refus d'une correction quand la ligne de contact est en examen est testé dans `appel-equipe.spec.ts` (doublure de base), pas sur Postgres réel comme le reste de la PR. La garde rougit bien (voir contrôles), mais une course correction / ouverture n'est pas rejouée. Correctif : un cas dans `tests/integration/apporteurs/suites-examen-appel.spec.ts`.

## Ce qui est bon

- **Correction refusée pendant un examen** : lue sous le verrou de la demande, pour la ligne visée ET pour la ligne de contact de la demande ; un test montre aussi qu'une autre ligne passe quand le contact n'est pas en examen.
- **Ouverture** acceptée sur `a_controler` et sur `coherent` sans date de contrôle, refusée sur un `coherent` déjà daté (test dédié, qui rougit si l'un des deux états est retiré).
- **Alerte** à l'ouverture limitée à la présentation réellement née de l'appel (une demande `garde_v3` ou une présentation ordinaire n'en déclenche aucune ; cas testé) et dédoublonnée par clé stable.
- Les cinq tests existants modifiés ne sont pas affaiblis : quatre ajoutent seulement une doublure « tables de l'examen absentes » (`examenDisponible` faux) et une lecture de statut dans la doublure Prisma ; le cinquième ajoute une étape de lecture dans l'ordre attendu mais garde « le verrou d'abord » en tête. Le chemin de l'examen est couvert à part, sur Postgres réel.
- Suites rejouables, trace sans motif, aucun `.delete`, ordre des verrous (SIREN puis demandes) tenu et gardé par `tests/unit/ci/suites-examen-appel-gardes.spec.ts`.

## Contrôles réellement joués

- Intégration Postgres 16 réel `suites-examen-appel.spec.ts` : 27 tests verts.
- `vitest` : les 5 specs modifiées, `src/server/equipe/demandes` et la garde de structure : 52 fichiers, 990 tests verts. `tests/unit/ci` en entier : 247 fichiers, 2260 tests verts (1 fichier et 11 tests sautés d'origine).
- `tsc --noEmit` : sortie 0. `prettier --check` propre ; `eslint` sur les fichiers touchés : aucune sortie.
- Gardes retirées une à une, remises ensuite (le test doit rougir) :
  - correction pendant l'examen du contact : rougit (1) ; ligne visée en examen : rougit (1) ;
  - `a_controler` non ouvrable : rougit (5) ; `coherent` non ouvrable : rougit (5) ;
  - présentation « démentie » à la clôture : rougit (3) ; garde de naissance sous verrou (présentation écartée) : rougit (5, dont deux délais de 60 s) ;
  - annulation d'une commission non facturée : rougit (6 ou plus) ; commission versée laissée intacte : rougit (2) ; libellé neutre de l'avoir régénéré : rougit (1) ;
  - alerte non dédoublonnée, à l'ouverture : rougit (2) ; à la clôture : rougit (2) ;
  - alerte d'ouverture sur toute présentation de la demande (au lieu de celle née de l'appel) : rougit (1). Un premier essai plus faible (appeler la suite avec un identifiant bidon) ne rougissait pas : c'était un mutant équivalent, sans conséquence.
- Non joués : navigation réelle de la console ; relecture de l'argent et de la concurrence (autre relecteur).
