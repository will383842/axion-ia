VERDICT A CORRIGER sha=043c6ca6 (R1) : src/services/interrupteurs-ecriture.ts:30 — `lire()` lit encore `lireParametre(cle, false) === true` : sur base vide la console Réglages affiche les 3 mémoires « éteintes » alors que les services les lisent ALLUMÉES. Aligner les 3 clés `ecriture.memoire*` sur `lireParametre(cle, true) !== false` (garder l'ancienne lecture pour `adaptations_reseaux.actif`), revoir la garde « double clic » de `definirInterrupteurEcriture` (ligne 40) qui compare à l'état lu, et corriger le test `tests/reglages-interrupteurs-ecriture.test.ts` « base vide » qui fige l'affichage faux.

## Détail

Tête vérifiée : 043c6ca6445103fe4518f59eefead03687f4e9a3 (conforme).

Périmètre : 12 fichiers, 136+/32−. Rien sous `.github/`, `deploiement/`, `outils/gardes/`, `scripts/`, aucun secret. Les 3 changements `src/` sont minimaux et symétriques (`memoire-centrale.ts`, `memoire-cas-concret.ts`, `tableau-scripts/memoire.ts` : défaut `true`, `!== false`, catch → `false`).

### Défaut réel

- `src/services/interrupteurs-ecriture.ts` (non modifié par la branche) alimente `src/app/(studio)/reglages/page.tsx:162`. Base vide : les services sont allumés (ils dépensent), la page montre « éteint ». Will croit les mémoires coupées. Le test modifié (« l'affichage des 4 interrupteurs reste éteint ; les trois mémoires sont allumées ») consacre cette incohérence au lieu de la corriger.
- Après correction, vérifier la garde « double clic » : sur base vide, « éteindre » doit bien écrire `false`.

### Preuves lancées (Studio cloné dans /tmp, lecture seule)

- `npx vitest run tests/ecriture-commune tests/reglages-interrupteurs-ecriture.test.ts tests/cas-concret/memoire-commune tests/tableau-scripts/memoire-commune.test.ts tests/usine` : 740 passés, 2 échecs, tous dans `tests/usine-comite-affichage.test.ts` ; les mêmes 2 échecs existent sur origin/master (pré-existants).
- `npx tsc --noEmit -p .` : erreurs présentes (Notification/message), aucune dans les fichiers touchés ; je n'ai pas comparé le total à master.
- Promesses testées (nouveau `tests/ecriture-commune/allumer-payants-c-v1.test.ts`, ×3 clés) : « absent : allumé », « `false` écrit : éteint », « une autre valeur écrite n'éteint pas », « lecture qui échoue : éteint ». Bien nommés. Anciens tests élargis comme attendu.

### REMARQUES NON BLOQUANTES

- `tests/usine/inventaire/divers.test.ts` (+4 clés `epingles.articlesAuto*`) et `facecam-animee.test.ts` (+`ameliorerPrise`) n'ont aucun lien avec le nom de la branche : à justifier ou sortir.
- Aucune mutation lancée.
