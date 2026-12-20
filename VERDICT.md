# Verdict : parcours 31, attribution d'une demande par l'équipe

Tête relue : `394cd99328` (PR n° 4215, brouillon). Partie de `origin/claude/appel-assemblage` (`13a22474de`).

**Verdict : BON AVEC RÉSERVES.** Le parcours est vert et dure moins de 3 minutes. Deux défauts du produit sont écrits en `test.fixme`, sans contournement. Aucun code du produit n'a été touché.

## Ce qui est joué (tout par l'écran)

| Cas                                  | Résultat                                                                                                                                                                                                                                                                              |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| (a) attribution avec motif           | Vert. Le journal de la fiche dit « Attribuée par affectation le JJ/MM : motif ». La liste montre « Attribuée à un apporteur · Appel du client non noté ». L'espace montre « Cette demande est à vous. » et « Voir mon entreprise ». Une attribution et une présentation sont écrites. |
| (b) motif trop court                 | Vert. Le compteur affiche « 10 / 15 », le navigateur refuse l'envoi, rien n'est écrit.                                                                                                                                                                                                |
| (c) déjà suivie par un autre         | Vert. Message « Entreprise déjà suivie par … : la commande lui revient ». Rien n'est écrit pour cette demande.                                                                                                                                                                        |
| (d) propre entreprise de l'apporteur | Vert. Premier envoi refusé avec « Cette entreprise est celle du collaborateur lui-même. », puis la case de confirmation apparaît. Une fois cochée, l'attribution passe. Aucune commission créée.                                                                                      |
| (e) rôle sans droit                  | Vert. L'administrateur lit la demande, ne voit ni « Attribuer cette entreprise » ni le formulaire. Aucune écriture.                                                                                                                                                                   |
| (f) 390 px                           | Vert. (a) au clavier (Entrée sur le résumé, saisie, Tab jusqu'au bouton, Entrée), (b) à la souris. Aucun débordement horizontal.                                                                                                                                                      |

## Constats

1. **Message de résultat perdu** (`src/components/admin/apporteurs/fiche/AffecterDeForce.tsx`, usage dans `collaborateurs/demandes/[id]/page.tsx`, section « Attribuer cette entreprise »). Scénario : le super administrateur envoie une attribution valide. L'action rafraîchit la fiche, la fiche ne rend plus le formulaire dès qu'une attribution existe, donc la zone « Entreprise attribuée à … » (rôle `status`, qui devait recevoir le focus) disparaît avant d'être lue. Le journal confirme ensuite le résultat, mais la personne perd le message et le focus. Correctif possible : garder le formulaire monté jusqu'à lecture du message, ou afficher le résultat dans la fiche. Écrit en `test.fixme` (a-bis).
2. **Bouton trop bas à 390 px** (même composant, classe `min-h-11`). Mesuré : 36 px au lieu de 44 px. Correctif : vérifier que la classe `admin-button-cta` n'écrase pas la hauteur minimale. Écrit en `test.fixme` (f-bis).
3. **Étiquette de la liste réservée au régime d'appel** (`src/lib/equipe/etat-rappel.ts`, lignes 126-127). Une demande du régime d'avant (née du formulaire, sans promotion) attribuée par l'équipe reste « À rappeler par … » dans la file de rappel : l'étiquette « Attribuée à un apporteur » n'existe que pour le régime d'appel. Constaté dans un premier passage, non couvert par un test (le parcours pose le régime d'appel, comme le 29). À trancher par l'équipe produit.
4. **Interrupteur de la console d'appels** : avec `console_appels` allumé, la file d'appels retire la demande attribuée et l'étiquette n'apparaît plus. Le parcours joue donc avec cet interrupteur éteint. Ce n'est pas un défaut, mais un cas à connaître.
5. **Garde des délais déjà rouge avant ce lot** : `tests/unit/e2e-harness/delai-interne-sous-le-budget.spec.ts` échoue sur les parcours 27 et 29 de la branche de départ (elle ne lit pas la constante `DELAI_AVEC_VERROU_MS` dans `test.setTimeout`). Le 31 l'évite avec une valeur littérale (1 740 000 ms, commentée). Les parcours 27 et 29 n'ont pas été modifiés.

## Tests lancés (résultats réels)

- Parcours 31 seul, serveur construit (`pnpm build` puis `pnpm start`), Postgres 16 et Redis locaux : 3 passages verts (6 verts, 2 en `fixme` ; 3,0 min avant optimisation, puis 2,3 min).
- Parcours 27 et 31 ensemble : 17 verts, 2 `fixme`, 5,5 min. Ils ne se gênent pas (verrou commun).
- `tsc --noEmit` : sans erreur. ESLint et Prettier sur les 3 fichiers touchés : propres.
- `tests/unit/ci` en entier : 248 fichiers verts, 1 ignoré (2271 tests verts).
- `structure-document`, `rate-limit`, `limites-connexion-admin` : verts. `delai-interne-sous-le-budget` : rouge, uniquement à cause des parcours 27 et 29 (constat 5).

## Non joué

- `vitest related` : aucun fichier de `src/` touché, rien de lié.
- La règle « retirer une garde, voir le test rougir, la remettre » n'a pas été appliquée : elle demanderait de modifier le code du produit, interdit ici.
- Le 2FA, les e-mails réels et le worker n'existent pas dans le bac à sable : les e-mails restent dans la file locale, non lus.
