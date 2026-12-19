BON AVEC RÉSERVES

# Relecture PR #4030 (lot B : fin de la promesse « 4 heures »)

- Tête lue : `51058733d0f7ab9ca3fd5a2c540a3c94776aad82` (conforme à l'attendu). Base de fusion : `dbd65db991` ; main est 3 commits plus loin (#4041, #4095, #4042) ; la fusion de la tête dans main se fait sans conflit et ne touche aucun de leurs fichiers.
- Relecteur : Sonnet. Aucune PR modifiée.

## Ce que fait réellement la PR (14 fichiers hors tests)

Les textes publics (fiche, page « Écrire à », FAQ, e-mails) étaient déjà sans délai chiffré sur main (#4038) ; la PR ne les modifie pas. Elle apporte : le renommage `promesseQuatreHeures` → `promesseInformation`, le calcul unique de `finPriorite` par `heureLimiteGarde`, les deux libellés d'alerte Telegram du motif d'échéance et de l'offre caduque, et des commentaires alignés. Tout cela est annoncé dans la description de la PR.

## Les points demandés

| Point                                                                | Résultat                                                                                                                                                                             |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Plus aucune trace visible (pages, FAQ, e-mails, données structurées) | Pages équipe, fiche, FAQ (et donc le JSON-LD qui en est tiré), e-mails : aucune trace. **Une trace visible reste** dans l'espace du collaborateur : réserve 1.                       |
| Nouveaux textes exacts face au code                                  | Oui : l'alerte « fenêtre de suivi interne écoulée » correspond bien au motif `echeance` (240 min ouvrées internes, `fenetre-rappel.ts`) et « offre caduque » au motif `garde_echue`. |
| Simples, « Axion-IA.com » en entier, jamais « Grenoble »             | « Axion-IA.com » en entier partout dans les lignes ajoutées ; aucun « Grenoble » ajouté. « fenêtre de suivi interne » est un peu technique pour un message d'alerte (nit 5).         |
| `alerte-telegram.ts` garde tout ce que main contient                 | Oui : la différence avec main se limite à la zone modifiée par la PR (8 lignes ajoutées, 6 retirées) ; aucune autre alerte touchée.                                                  |
| Pas de régression de rendu ni de poids                               | Aucun changement de balisage ni de composant visible (renommages et commentaires) ; aucun import ajouté côté page ; poids inchangé à l'octet près en pratique.                       |
| Aucun changement non annoncé par le rebase                           | Aucun trouvé : les trois commits de la PR correspondent à sa description.                                                                                                            |

## Contrôles

- `tsc --noEmit` : propre. `eslint` et `prettier --check` sur les fichiers du diff : propres.
- Vitest : 113 fichiers (`src/lib/equipe`, `src/server/equipe/demandes`, tests de la PR, test des alertes), 1 390 tests, 0 échec.
- Mutations (annulées ensuite, arbre propre), toutes détectées :
  1. `finPriorite` revenue à « +4 h » → 7 tests rouges ;
  2. libellé d'alerte de l'échéance remis à « Les 4 heures ouvrées sont passées » → 1 rouge ;
  3. libellé « (offre caduque) » retiré → 1 rouge ;
  4. phrase de la fiche « vous recontacte sous 4 heures » → 3 rouges ;
  5. `promesseInformation` rendue vraie au moindre doute → 5 rouges ;
  6. limite d'avant 9 h passée de 11 h à 12 h → 18 rouges.

## Constats

1. **Réserve (`src/app/apporteur/dossier/[id]/[jeton]/demandes/textes-demandes.ts:10`, `enteteFenetre`)** : l'écran « Demandes reçues » du collaborateur dit encore « vous pouvez rappeler le client vous-même dans les 4 heures ouvrées qui suivent (du lundi au vendredi, de 9 h à 19 h) ». C'est une trace visible de la promesse, et elle n'est plus exacte sous le régime des heures limites (18 h / 11 h). La PR la déclare « hors périmètre, autre PR ». Correctif : la reformuler comme `fenetreDebut` (« jusqu'à <heure limite> ») ou la retirer, dans la PR qui reprendra ce fichier, avant la fin des interrupteurs éteints.
2. **Réserve (`src/features/apporteurs-reseau/affectation-demande-regles.ts`, `finPriorite`)** : changement de comportement (4 h ouvrées → heure limite de l'offre), signalé « à valider » dans la PR. Je n'ai trouvé aucun appelant hors tests pour ce module : l'effet est donc latent aujourd'hui. À valider par Will avant qu'un appelant ne le branche.
3. **Nit (`src/server/equipe/interrupteurs.ts:567-569`)** : le libellé de l'interrupteur de la console s'appelle encore « Fenêtre de 4 heures pour rappeler le client ». Interne, non public, déclaré hors périmètre ; à aligner avec la réserve 1.
4. **Nit (commentaires périmés)** : `src/server/actions/equipe/information.ts:34-35` (« dispose de 4 heures »), `src/lib/equipe/jour-rappel.ts:5`, `src/server/equipe/demandes/fenetre.ts:2` et `informer.ts:101` parlent encore de la fenêtre de 4 h comme d'une règle de la personne ; sans effet visible.
5. **Nit (texte d'alerte)** : « La fenêtre de suivi interne est écoulée » pourrait se dire plus simplement, par exemple « Le délai de rappel prévu est passé » ; le sens exact est conservé dans les deux cas.
