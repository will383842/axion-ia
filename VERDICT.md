BON AVEC RÉSERVES
Tête relue : cb14b1f121aea2057c65648db6b079919dd241e2 (PR #4093, « lecteurs du régime appel »), base main fe3593c9ee.

## Ce qui a été vérifié

- **Ordre de décision** (`src/lib/equipe/etat-rappel.ts:128-174`) : conforme. Fin, puis rappelé (`rappelPersonneAt` ou joint par l'équipe), puis `pas_joint` = relance, puis reprise = équipe, puis option/essai avec `appelJusquAt` à venir = fenêtre, puis offre ouverte (`appelEtat` vide, `gardeJusquAt` à venir, e-mail remis) = fenêtre, sinon équipe, avec début du tour = `repriseAt ?? appelJusquAt ?? gardeJusquAt ?? creeAt`. Comparaisons strictes : une échéance à l'heure pile est échue. Un régime inconnu ne passe jamais en fenêtre. Régime vide et `garde_v3` : chemin inchangé.
- **« Je prends » n'est pas un contact** : `appelPrisAt` ne décide d'aucun état ; il ne sert qu'au masque et au libellé de la console (« Pris par {prénom}, appel pas encore fait »). Le bouton « Reprendre la main » n'est pas proposé hors régime vide ou `garde_v3` (`file-rappel.ts:122`).
- **Pastille et liste** : elles lisent les mêmes champs et passent par le même `etatRappel` ; le test commun le vérifie.
- **Masque unique** (`masque-coordonnees.ts`), appelé par l'espace et par l'export : `appel_v4` reste masqué jusqu'à la prise et le redevient en cas de reprise ; un régime inconnu est toujours masqué ; `garde_v3` est inchangé. Le nom de l'entreprise reste masqué dans l'export, comme sur `main`.
- **Lecteurs passés en revue** : espace (lecture, actions, vues), console (liste, libellés, actions), pastille du menu, file de rappel, alertes de reprise, relances, passage des gardes, enregistrement, export de l'apporteur, export du client, suivi de garde, fenêtres, reprise, rattachement Calendly. Ceux qui filtrent explicitement sur `garde_v3` ne sont pas concernés.
- **Mise en ligne** : aucune migration ; les colonnes lues viennent de `20261218100000_demandes_appel_reel`, déjà sur `main`. Côté worker, les chemins (gardes, relances, alertes, file) tolèrent une table ou une colonne absente. Avec une base sans aucune ligne `appel_v4`, le comportement est identique à celui de `main` (`regimeDemande` rend toujours `null`, et le filet ne touche que les régimes inconnus).
- **Rebase** : `main` a avancé de 4 commits depuis la base e93dadda, aucun ne touche un fichier de la PR. `git merge-tree` est propre. La version de `main` du masque `garde_v3`, entreprise comprise, est conservée.
- **Exécution** : `prisma generate`, `tsc --noEmit` sans erreur ; `vitest related` : 79 fichiers, 834 tests, tous verts.

## Mutations (16 essayées, 13 rouges)

| #   | Mutation                                                     | Résultat                                                                                                   |
| --- | ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| M1  | option/essai : `<` → `<=` sur `appelJusquAt` (heure pile)    | rouge                                                                                                      |
| M2  | e-mail non remis ignoré pour l'offre ouverte                 | rouge                                                                                                      |
| M3  | reprise ignorée avant la fenêtre appel                       | rouge                                                                                                      |
| M4  | ordre du début de tour (`gardeJusquAt` avant `appelJusquAt`) | rouge                                                                                                      |
| M5  | régime inconnu admis en fenêtre                              | rouge                                                                                                      |
| M6  | masque : reprise ignorée                                     | rouge                                                                                                      |
| M7  | masque : régime inconnu démasqué                             | rouge                                                                                                      |
| M8  | relances : offre ouverte à l'heure pile                      | rouge                                                                                                      |
| M9  | relances : contact de la personne ignoré                     | rouge                                                                                                      |
| M10 | « Reprendre la main » proposé en régime appel                | rouge                                                                                                      |
| M11 | libellé console : branche « appel fait » retirée             | rouge                                                                                                      |
| M14 | espace : masque sans `repriseAt`                             | rouge                                                                                                      |
| M16 | filet des régimes inconnus retiré de `passerGardes`          | rouge                                                                                                      |
| M12 | alertes de reprise : `regime` retiré de la ligne             | **survit** (effet nul : ces lignes ont toujours une reprise, donc elles vont à l'équipe dans les deux cas) |
| M13 | pastille : `appelEtat` retiré du `select`                    | **survit** (voir réserve 3)                                                                                |
| M15 | filet : heure pile `>` → `>=`                                | **survit** (seul le filtre de la base garde la borne)                                                      |

## Réserves

1. **L'espace de la personne ne lit pas encore le régime appel.**
   - Où : `src/app/apporteur/dossier/[id]/[jeton]/demandes/lecture.ts:180-197` (l'objet `ligne` passé à `etatRappel`), `lecture.ts:208` (`regimeOffre` ne vaut que pour `garde_v3`), `VueDemandes.tsx:92-96`, `_v10/VueDemandesV10.tsx:111-115`, et `actions.ts:145`.
   - Effet : pour une ligne `appel_v4` ou d'un régime inconnu, l'espace calcule l'état comme pour une ligne ancienne et propose « J'ai parlé » et « J'ai essayé ». Le premier bouton est refusé par l'action (ligne 74). Le second est accepté, car il n'écarte que `garde_v3`, et il écrit une trace d'essai. Aujourd'hui sans effet (aucune ligne `appel_v4` n'existe), mais c'est contraire à « tous les lecteurs couverts » et à la description de la PR (« tout régime autre que vide ou garde_v3 est refusé »). Les coordonnées, elles, restent bien masquées.
   - Correction : passer `regime`, `appelPrisAt`, `appelJusquAt`, `appelEtat`, `gardeJusquAt` dans `ligne` (et les ajouter au `select`), masquer les deux boutons pour tout régime non vide, et dans `actions.ts:145` refuser comme à la ligne 74 (`ligne.regime && ligne.regime !== REGIME_GARDE` ou `garde_v3`). À faire au plus tard avec le premier écrivain d'`appel_v4`.

2. **Les relances ne suivent pas tout à fait l'ordre d'`etatRappel`.**
   - Où : `src/server/equipe/demandes/relances.ts:62`.
   - Effet : `offreOuOptionOuverte` ne regarde pas `rappelAxionIssue`. Une ligne jointe, ou « pas jointe », par l'équipe pendant une offre ou une option ouverte est sautée : l'arrêt « joint » ou la relance J+2/J+7 ne part qu'à l'échéance. Aucun e-mail n'est envoyé à tort, seulement en retard, mais le commentaire « même ordre que etatRappel » n'est pas exact.
   - Correction : `if (d.rappelAxionIssue) return false;` (ajouter `rappelAxionIssue` est inutile, il est déjà dans le `select`), et un test pour chaque cas.

3. **Un champ oublié dans un `select` ne fait rougir aucun test.**
   - Où : `src/lib/equipe/etat-rappel.ts:55-67` (champs optionnels) et doublures de `demandes-nav-counts`, `file-rappel`, `alertes-reprise`.
   - Effet : M13 survit, car les doublures rendent les objets complets quel que soit le `select`, et `tsc` ne voit rien puisque les champs sont optionnels. Si `appelEtat` est oublié, une option prise s'affiche comme une offre ouverte jusqu'à `gardeJusquAt`. Si `regime` est oublié, la ligne est lue comme ancienne (vue par l'équipe, donc sans risque de la cacher).
   - Correction : un test qui vérifie les clés du `select` pour chaque lecteur, ou des champs obligatoires (`null` explicite) dans `LigneRappel`.

4. **Condition de mise en ligne, à écrire dans le lot de l'écrivain.** Sur `main` d'aujourd'hui, une ligne `appel_v4` n'est pas masquée dans l'espace ni dans l'export, et les relances ne la sautent pas. Cette PR doit donc être en ligne sur l'app **et** sur le worker avant la première écriture d'`appel_v4` (règle app↔worker d'AGENTS.md). Rien à corriger ici ; à vérifier au moment de fusionner l'écrivain.

5. **Points mineurs.**
   - `src/server/actions/equipe/demandes.ts:120-125` : « Reprendre la main » ne refuse une ligne appel que parce qu'elle n'a pas de `fenetreRappelFinAt`, sans contrôle explicite du régime. À durcir si l'écrivain pose un jour ce champ.
   - Le commentaire de `acces-collaborateur.ts:103` n'énumère pas l'entreprise, qui est pourtant masquée.
