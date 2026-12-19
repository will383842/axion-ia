BON AVEC RÉSERVES

# Relecture PR #4031 (lot B2 : console, accueil, rappel exact, RGPD)

- Tête lue : `3d0e64267e49a4ab853e0f2d8c03a02bbd3cac7b` (conforme à l'attendu). Base de fusion : `144f2083d7` (#4041) ; main est à `e93dadda8f` (+ #4042, #4095) ; la fusion de la tête dans main se fait sans conflit.
- Relecteur : Sonnet. Aucune PR modifiée.

## Les points demandés

| Point                                                                                                      | Résultat                                                                                                                                                                                                                                                                            |
| ---------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Comportement de main (#4041) conservé                                                                      | OUI. `garde-demande.ts` et `garde-clic.ts` ne sont pas dans le diff (23 fichiers, aucun de ces deux).                                                                                                                                                                               |
| Exemption des alertes de test                                                                              | Supprimée : `garde.ts` n'écarte plus aucune alerte (`soumissionsDeTest` retiré des deux passages d'échéance et d'orpheline). Aucune exemption fondée sur un texte saisi. `garde-test.ts` ne sert plus qu'aux compteurs de la console (`suivi-garde.ts`), et son commentaire le dit. |
| Aucune migration                                                                                           | OUI (rien sous `prisma/` ; le rappel reste dans `site_settings`).                                                                                                                                                                                                                   |
| Heures de Paris (avant 9 h → 11 h le jour même ; 9 h à 16 h → 18 h ; ensuite → 11 h du jour ouvré suivant) | Règle dans `garde-demande.ts`, inchangée par la PR et conforme. Les libellés de la PR (`libelleLimite`) s'affichent en heure de Paris.                                                                                                                                              |
| Rien d'actif interrupteurs éteints                                                                         | Presque : voir réserve 1.                                                                                                                                                                                                                                                           |

## Contrôles

- `tsc --noEmit` : propre (0 erreur, tas de 13 Go).
- `eslint` et `prettier --check` sur les 23 fichiers du diff : propres.
- Vitest : les 11 fichiers de test du diff passent (175 tests) ; `src/server/equipe/demandes`, `src/app/apporteur` et les tests RGPD liés passent (2 780 tests, 0 échec). `vitest related` complet n'a pas pu finir dans le temps imparti du runner (graphe trop large) ; remplacé par les dossiers touchés.
- Mutations (annulées ensuite, arbre propre) :
  1. rappel : tout refus noté « non envoyé, retenu » → 5 tests rouges (détectée) ;
  2. accueil : offres caduques comptées (`gardeJusquAt` non nul au lieu de `> maintenant`) → 1 rouge (détectée) ;
  3. RGPD : le choix de rappel n'est plus neutralisé (`actif: true`) → 1 rouge (détectée) ;
  4. retrait du dossier : appel à `neutraliserRappelGarde` retiré → 1 rouge (détectée) ;
  5. libellé de la fiche console « Offre acceptée par » modifié → 1 rouge (détectée) ;
  6. « envoyé » accordé à toute réponse sauf « indisponible » → 5 rouges (détectée) ;
  7. cas « aucune adresse » : ligne libérée au lieu de réservée → **0 rouge (NON détectée)**.

## Constats

1. **Réserve (fichier `src/app/apporteur/dossier/[id]/[jeton]/demandes/lecture.ts`, `lireAccueilDemandes`)** : `lireOffresEnCours` s'exécute AVANT le test de l'interrupteur de la fenêtre. Interrupteurs éteints, chaque accueil apporteur fait donc une lecture de plus en base (résultat vide, rendu identique), alors que le commentaire du site promet « éteint : le HTML d'avant, à l'identique » et que la consigne est « rien d'actif ». Aucun effet visible, mais une requête par affichage. Correctif : ne lire les offres que si l'interrupteur de la garde est allumé, ou ne le faire qu'une fois la ligne `regime` connue ; sinon documenter que la lecture est volontairement indépendante de l'interrupteur (une offre posée reste prenable jusqu'à son heure limite).
2. **Réserve (`src/server/equipe/demandes/garde.ts`, `passerRappels`, branche sans adresse)** : le test de la branche « aucune adresse » ne détecte pas la mutation « ligne libérée ». Conséquence possible si quelqu'un l'altère : le rappel est retenté à chaque passage et la note « non envoyé (aucune adresse) » est écrite au journal toutes les 5 minutes. Correctif : un test qui joue deux passages de suite et attend une seule note.
3. **Nit (`textes-garde.ts`, `accueilOffres`)** : hors jour même, la phrase donne « jusqu'à jeudi 17 décembre à 11 h 00 », lisible mais un peu lourd ; rien d'exact à corriger.

Rien n'a été trouvé de bloquant : rien du comportement de #4041 n'est défait, l'alerte part toujours, aucune coordonnée du client n'est exposée dans l'accueil ni la fiche console.
