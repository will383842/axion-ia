# Verdict — claude/appel-declaration-autre (PR #4198, brouillon)

Tête relue : `52091a13d30b9a6da24e962170ce65fca49d4533` (branche sœur `claude/appel-attribution-intervalle` fusionnée deux fois, la dernière à jour).

**Verdict : BON AVEC RÉSERVES**

## Ce qui est fait

1. **Déclaration pendant une proposition ou une option** (`cloture-autre-declaration.ts`, `presentations.ts`)
   - Titulaire lui-même : refus `demande_en_cours`, message qui le renvoie à sa demande.
   - Autre apporteur : la déclaration suit son cours ; si elle réserve l'entreprise, la demande du titulaire est close dans la même transaction, sous le verrou SIREN : `appel_etat = close_autre` (11 caractères), `reprise_at` = réception de la déclaration, `reprise_motif = autre_declaration`, `reprise_par = systeme`. Aucune prise en charge, ni à ce moment ni à l'échéance (la ligne est reprise, la réparation ne lit que `echue`).
   - Refusée ou en file d'attente : rien n'est clos. Périmètre par `memePerimetre`.
   - Espace du titulaire : nouvel état de carte `plus_disponible`, « Cette demande n'est plus disponible. ». Un geste refusé `reprise_equipe` sur cette carte affiche la même phrase.
   - Listes fermées mises à jour : `MotifReprise`, cause en console (`file-appels.ts`, `file-rappel.ts`), recensement des écrivains de `reprise_at`.
2. **Début de fenêtre** : `debutDeLIntervalle` (`regles.ts`) est utilisé par `commandeCouverte`. La réception est fournie par le chargeur commun `lirePresentationsProtegees`, ce qui couvre `presentationQuiCouvre`, `presentationPourEtablissement`, `etapeCommissions` (borne des factures comprise), l'étape « commande signée » (borne basse des devis comprise) et `avoir-commission-apporteur.ts`. Le rang reste `recueAt`.
3. **Attribution en console** : refus `option_autre_en_cours` aussi pendant la proposition faite à un autre apporteur. `attribution-appel.ts` et `cloture-autre-declaration.ts` sont classés dans `echeance-appel-ecrivains.spec.ts` avec un contrôle écriture par écriture : l'objet de données de chaque `reprisePar:` doit poser `appelEtat` à une constante dont la valeur lue n'est pas un état occupant.

## Tests réellement lancés (Postgres 16 local, Redis local)

| Fichier                                                                                                                                                                  | Résultat             |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------- |
| `tests/integration/apporteurs/declaration-autre-postgres.spec.ts` (nouveau)                                                                                              | 14/14                |
| `tests/integration/apporteurs/commande-reception-appel-postgres.spec.ts` (nouveau)                                                                                       | 6/6                  |
| `tests/integration/apporteurs/attribution-appel-postgres.spec.ts` (+4 cas)                                                                                               | 34/34                |
| `appel-reception`, `reception-appel`, `echeance-appel`, `option-appel`, `appel-gestes`, `appel-espace-actions`, `gestes-equipe`, `commission-decision-aucune` (Postgres) | tous verts           |
| `tests/unit/ci` en entier + `structure-document`, `rate-limit`, `limites-connexion-admin`, `delai-interne-sous-le-budget`                                                | 2293 passés, 0 échec |
| `src/features/apporteurs-reseau/__tests__`, `src/server/qualiopi/financements`, avoir                                                                                    | 6821 passés          |
| `src/server/equipe/demandes`, `src/lib/equipe`                                                                                                                           | 2023 passés          |
| `tsc --noEmit`, prettier, eslint des fichiers touchés                                                                                                                    | propres              |

Gardes retirées une fois, test vu rouge puis remis : clôture désactivée (8 rouges) ; refus du titulaire retiré (2 rouges) ; borne de réception retirée de `commandeCouverte` (2 rouges) ; contrôle du devis antérieur retiré (1 rouge) ; refus de la proposition retiré (2 rouges) ; état terminal remplacé par `option` (recensement rouge).

Scénarios exigés et couverts : deux déclarations simultanées (une seule clôture, une seule déclaration retient l'établissement) ; contact du titulaire et déclaration d'un autre, dans les deux ordres et en même temps (exactement un gagnant) ; option échue non balayée ; prise en charge déjà enregistrée (file) ; « toute l'entreprise » et deux SIRET ; ancien titulaire qui redéclare ; « Bien reçu » non bloqué. Point 2 : avant la demande, entre demande et déclaration (validation, une commission, six mois depuis la signature), déclaration tardive, devis antérieur, autre réservataire, second passage, avoir, un cas par mode (rendez-vous tenu, rendez-vous réservé).

## Réserves

1. **Aucun e-mail au titulaire** : aucun gabarit existant ne dit « Cette demande n'est plus disponible. » sans en donner la cause (`demande-appel-delai-fini` dit qu'Axion-IA.com s'en occupe). Le message est seulement dans l'espace. Un nouveau gabarit demanderait un nom neuf avec `gabaritRepli` : décision à prendre.
2. **« Réserve »** est jugé ainsi : non mise en file, aucune présentation d'un autre apporteur ne retient le périmètre à la réception, et aucun premier rang de file d'attente d'un autre n'a ses quinze jours (`presentations.ts`, après `enregistrerReservation`). Aucun chemin actuel de `creerPresentation` n'« attribue » directement.
3. **Proposition échue non balayée** d'un autre titulaire : elle est close elle aussi, sinon l'échéance aurait créé une prise en charge datée d'avant la déclaration. Celle du déclarant lui-même n'est pas touchée (comportement inchangé).
4. **Demande close → file de l'équipe** : `etatRappel` la range dans le tour d'Axion-IA.com (motif lisible en console). Elle n'entre dans aucune alerte (`MOTIFS_ALERTES`, `MOTIFS_U3` inchangés). À confirmer si l'équipe doit plutôt la voir terminée.
5. **`dateEmissionOpposable` n'est pas modifiée** : elle ne traite que la fenêtre de page (E9b). La borne de réception s'applique au devis dans `commandeCouverte`, avec la date que cette fonction rend.
6. **`confirmeeAt` = date de signature**, qui peut précéder `recueAt` (l'attribution va de la signature à la signature plus six mois). Aucune contrainte de base ne l'interdit ; un lecteur qui supposerait `confirmeeAt ≥ recueAt` n'a pas été trouvé.
7. **Priorités de 30 et 15 jours** en console : elles étaient déjà refusées par `affecterDeForce` avant `controlerAppel` (codes `deja_suivie` et message de premier rang, pas `option_autre_en_cours`). Des tests Postgres le prouvent ; le code n'a pas été dupliqué.
8. **Échecs antérieurs, hors de cette PR** : `carte-appel-espace.spec.tsx`, 4 tests en échec sur `claude/appel-assemblage` sans ces changements (coordonnées attendues sur les cartes « pris » et « essai »).
