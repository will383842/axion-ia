BON AVEC RÉSERVES

# Verdict #4093 (relecture complète, exactitude et écrans)

Tête relue : cb14b1f121aea2057c65648db6b079919dd241e2 (2 commits, 20 fichiers). Vérifié : 7 fichiers de test de la PR (96 tests) verts ; 11 fichiers voisins (file de rappel, console, relances, alertes, garde, soit 141 tests) verts ; ESLint propre ; `tsc --noEmit` sans erreur (client Prisma régénéré depuis le schéma de la PR).

## Constats

- **Régime vide et `garde_v3` inchangés** : `coordonneesMasquees` rend toujours faux pour un régime vide et la même règle qu'avant pour `garde_v3` ; dans `etatRappel`, le nouveau bloc ne s'exécute que pour un régime non vide et différent de `garde_v3`. Mutation (`garde_v3` traité comme `appel_v4`) : 2 tests rougissent.
- **Masque unique** : espace de la personne et export passent par la même fonction ; un régime inconnu est toujours masqué ; `appel_v4` masqué tant que l'appel n'est pas pris ou si l'équipe a repris. Mutations (inconnu non masqué ; `appel_v4` sans preuve) : 3 tests rougissent chacune, côté lecture comme côté export.
- **Comptages pastille = liste** : `compterDemandesARappeler`, `lireFileRappel` et `passerAlertesDemandes` lisent les cinq mêmes champs de régime et appellent la même `etatRappel`. Un test compare la pastille et la liste sur des lignes appel, inconnu, vide et garde : même nombre. Mutation (un régime inconnu entre dans la fenêtre) : ce test rougit.
- **Ordre de décision et « Je prends » n'est pas un contact** : appliqué (fin, rappelé, pas joint, reprise, option ou essai en cours, offre ouverte, sinon équipe). Un régime inconnu ne passe jamais par la fenêtre : une demande n'est jamais cachée. Le bouton « rappel de la personne » refuse tout régime autre que vide ou `garde_v3` (mutation : 2 tests rougissent). Les relances sautent une offre ou une option ouverte sans poser d'arrêt (mutation : 3 tests rougissent).
- **Filet des régimes inconnus** : actif interrupteur allumé et éteint ; les deux appels sont couverts par un test (mutation sur chacun : rouge). L'alerte ne porte qu'un lien de console.
- **Tests qui rougissent vraiment** : 7 mutations du code de production, toutes détectées.

## Réserves (exactitude des textes, sans blocage)

1. `src/server/equipe/demandes/file-rappel.ts:83` : `motifAxion` rend « Appel non pris » pour tout régime autre que `garde_v3`. Quand la personne a cliqué « Je prends » mais n'a pas appelé avant la fin de l'option (`appelPrisAt` posé), la carte dit « Appel non pris » alors que la console (`console.ts:171`) dit « Pris par X, appel pas encore fait » : deux textes qui se contredisent. Correction : si `l.appelPrisAt`, rendre « Appel pas fait » (ou « Pris par X, appel pas fait ») ; garder « Appel non pris » pour une offre jamais prise ; pour un régime inconnu, un texte neutre (« Demande à traiter »). Ajouter le cas au test `regime-appel-lecteurs.spec.ts:167`, qui n'éprouve que l'offre non prise.
2. `src/server/equipe/demandes/console.ts:170-171` : « Pris par X, appel pas encore fait » commence par une majuscule alors que les autres états du même champ sont en minuscules (« à faire », « fait le … », « appel fait le … »). À aligner (« pris par X, appel pas encore fait »).
3. `src/server/equipe/demandes/garde.ts` (`passerRegimesInconnus`) : le filtre `regime: { not: null, notIn: [...] }` n'est éprouvé que sur une base simulée. Sans conséquence aujourd'hui (aucun écrivain d'autre régime que `garde_v3`), mais à vérifier sur une vraie base avant d'écrire `appel_v4`.
