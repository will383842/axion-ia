# Corrections de l'avenant « option d'appel » avant son activation

- **Tête** : `304854a83bdde5cfd865ce1a8c17862417dde397` (`claude/appel-avenant-corrections`), PR brouillon n° 4209, base `claude/appel-avenant`. Aucune nouvelle validation sur `origin/claude/appel-avenant` au moment de la fusion : rien à fusionner. Aucune migration, interrupteurs éteints.

## Points faits

- **N° 1** : la fiche et le service ne gardent que la fin demandée par l'apporteur (effet immédiat). La fin décidée par la Société est refusée côté serveur (pas seulement bouton caché). Le geste global n'est pas dans ce lot.
- **N° 2** : une ligne `retire` dont `retire_at` est dans le futur compte comme active. Appelants de `lireAvenantPageActif` vérifiés : `proposerAvenantAppel`, `lireAvenantAppelConsole` (`proposition-appel.ts`) et, ajouté, `proposerAvenantPage` (`proposition.ts`) ; aucun autre. Les deux chemins de proposition relisent la ligne et écrivent dans une même transaction Serializable (verrou de la fiche en première requête, instant lu dans la transaction, relance sur conflit).
- **N° 3** : pas de voie de remplacement. Message exact : « Cet apporteur a déjà accepté l'avenant précédent, la nouvelle proposition n'est pas possible pour lui aujourd'hui. » Le refus reste.
- **N° 4** : version et empreinte du contrat sont rangées dans `preuve.contrat` à la proposition, contrôlées à l'acceptation (à défaut de `contrat`, l'empreinte est relue dans le texte). Écart : refus « Votre contrat a changé, nous vous envoyons une nouvelle proposition. », rien d'écrit, alerte Telegram (salon Apporteurs, lien console seulement).
- **N° 5** : gabarit propre `apporteur-avenant-appel-enregistre`, émis sans `gabaritRepli` : un worker qui ne le connaît pas échoue (jamais un autre texte). Seul un envoi réussi à ce nom au journal compte comme notification ; l'ancienne variante est retirée du gabarit de l'avenant 2.8. Inscrit dans tous les registres (types, envois, catalogue, familles, récapitulatif, cliquets).
- **N° 6** : la fin du contrat (`resilie_at` ≤ date) arrête la prise d'une offre non prise, comme la fin de l'avenant ; elle manquait dans `avenantAppelFini`, ajoutée. Pendant le préavis de résiliation, l'avenant continue.
- **N° 7** : empreinte absente (ou version sans empreinte correspondante) : proposition refusée, message clair à l'équipe.
- **N° 8** : acte d'audit propre `avenant_appel`. **N° 9** : alerte « Technique » si la première mise en file échoue. **N° 10** : clé de renvoi arrondie à la minute. **N° 12** : test unitaire du filtre de version de `avenantPageAccepte`, test Postgres de course acceptation contre retrait.
- N° 11 (écriture pendant le rendu) : non demandé, inchangé.

## Gardes retirées une à une (puis remises) : le test rougit

N° 1, 2 (unitaire et Postgres), 4, 5 (unitaire et Postgres), 6, 7, 8, 9, 10, 12 (filtre de version) et la condition de statut de `changerStatutPage` (course : 2 tests rouges). Tous rouges ; source restaurée à chaque fois.

## Tests réellement lancés (Postgres 16 et Redis jetables)

- `avenant-appel-postgres.spec.ts` (13) et `isolation-entre-apporteurs.spec.ts` (407) : 420 verts.
- `tests/unit/ci` en entier + `structure-document`, `rate-limit`, `limites-connexion-admin`, `delai-interne-sous-le-budget` : 251 fichiers verts (1 ignoré), 2 294 tests verts.
- `src/lib/email`, `src/server/email` : 190 fichiers, 7 699 tests verts. `avenant-page`, `emprunt`, fiche apporteur : verts. `src/server/equipe/demandes` + worker e-mails : 64 fichiers, 858 verts.
- `tsc --noEmit` (crochet de commit), ESLint et Prettier sur les fichiers touchés : propres.
- `src/features/apporteurs-reseau` en entier : 541 fichiers, 7 065 tests verts (3 ignorés).

## Reste

- Le contrôle du contrat à l'acceptation se fait juste avant l'écriture, hors transaction : une fenêtre de quelques millisecondes subsiste si un avenant de contrat est enregistré exactement à ce moment.
- Les dettes de cliquets de l'e-mail (poids ~62 Ko, signature et durées du texte contractuel copié dans le corps) sont inscrites pour ce gabarit, avec leur raison ; elles viennent du texte figé, pas du gabarit.
- Le worker doit connaître `apporteur-avenant-appel-enregistre` avant l'émetteur ; aucun repli n'existe volontairement (jamais allumer `equipe.avenant_appel` avant).
- Le geste global de fin décidée par la Société, et le test Playwright d'interface `30-avenant-option-appel`, ne sont pas dans ce lot.
