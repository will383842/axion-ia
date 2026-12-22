# Verdict LOCAL-1H (branche `claude/local-socle`, dernier commit 02f428581)

## Fait (un commit poussé par point)
1. **Tour 0 comparé au plafond** : même comparaison « coût atteint + borne du tour ≤ plafond par appel » avant le premier tour. Si elle échoue : `plafond_appel`, non facturable, aucune requête `fetch` (la réservation peut être libérée par l'appelant).
2. **Borne cumulative** (`pireCoutTour`) : somme pour k = 0..N de (entrée de départ + k × jetons par outil), N = lectures + recherches restantes ; constantes nommées `JETONS_PAR_RECHERCHE` (20 000), `JETONS_PAR_OUTIL` (le plus grand de recherche/lecture), `JETONS_ENTREE_DEPART` (4 000, premier tour) ; en reprise, le dernier résultat d'outil est ajouté au départ (nouveau 4e paramètre `enReprise`). Sortie = `MAX_TOKENS`, recherches restantes payées. Si la borne dépasse le plafond par appel : refus (jamais max(plafond, borne)).
3. **Chiffre rattaché à son indicateur** (`controle.ts`, `motifValeurIndicateur`) : (a) la position de l'année n'est jamais candidate ; (b) valeur et mot-clé de l'indicateur dans la même proposition (séparateurs « , ; . et »), refus si elle contient le mot-clé d'un autre indicateur (« créations d'entreprises » reste accepté pour les créations), ou si un autre nombre (hors années et code entre parenthèses) est plus proche du mot-clé.
4. `reserverCoutFiche` relit l'interrupteur `equipe.fiches_departement` dans la transaction verrouillée, sans cache ; éteint, absent ou illisible = `{ ok: false, motif: "interrupteur_eteint" }`, aucune ligne écrite.
5. Mots-clés des secteurs : mot entier (pluriel en -s/-x admis). Dans la table, `credit` seul est remplacé par `credit bancaire`, et `hopitaux` ajouté.
6. `rechercherFicheDepartement` accepte `reservation` (`Reservation` ou `{ reserveUsd }`) comme plafond ; réservation refusée = plafond nul. `plafondParAppelUsd` reste accepté (compatibilité), ignoré si `reservation` est donnée.
7. Commentaire « compte A » → « compte désigné » dans `interrupteurs.ts`.

## Tests réels
`timeout 900 npx vitest run src/server/equipe/fiche-departement` : 5 fichiers, 207 tests verts. Nouveaux tests : tour 0 sans `fetch` ; borne calculée à la main (0,387 ; 0,507 en reprise ; 1,676 au premier tour) ; refus quand la borne dépasse ; « En 2021, 2 500 créations… » avec valeur 2021 refusé ; « 1 280 000 habitants et 95 000 entreprises » avec `entreprises`/1280000 refusé ; interrupteur éteint ; « tech » / « technicien » ; « credit » / nom de banque ; plafond pris sur la réservation. Chaque commit a passé le pré-commit (types, sans `--no-verify`). Pas de CI lancée.

## À faire sur `claude/local-tache` (PR #4400, `traiter.ts`)
- Appeler `rechercherFicheDepartement({ code, nomDepartement, reservation })` avec la `Reservation` rendue par `reserverCoutFiche`, au lieu de `plafondParAppelUsd` lu à part.
- Gérer le nouveau motif de refus `interrupteur_eteint` de `reserverCoutFiche` (même traitement que `plafond_absent` : rien d'envoyé).
- Le test de réservation de cette branche doit simuler la lecture de `equipe.fiches_departement` dans `siteSetting.findUnique` de la transaction.

## Incertain
- La borne cumulative est très prudente : un premier tour au budget complet (6 recherches + 6 lectures) est borné à plusieurs fois le coût d'un tour ordinaire. Le plafond par appel posé hors dépôt doit donc être calé en conséquence, sinon tous les appels seront refusés (sans dépense). Les constantes 20 000 / 4 000 sont des estimations à confirmer sur un appel réel.
- Une proposition sans aucun mot-clé d'indicateur (« …, 12 000 en 2022 ») reprend celui de la proposition précédente qui en porte un : nécessaire pour garder le cas légitime existant ; dans ce cas la règle « autre nombre plus proche » ne s'applique pas. Un cas ambigu de ce type peut donc encore passer.
- Un extrait légitime qui mêle deux indicateurs dans la même proposition (« taux de chômage des demandeurs d'emploi ») sera refusé : moins de chiffres, jamais un faux chiffre.
- Remplacer `credit` par `credit bancaire` va au-delà de « mot entier » : « Crédit Agricole » correspondrait encore à `credit` en mot entier.
