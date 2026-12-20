À CORRIGER — tête relue `74d173b0689a0d934ccfc32dcffd4afb53c24036` (branche `claude/appel-avant-allumage`, PR #4213, brouillon)

Un seul point bloque la fusion, et il est dans un test : le parcours 29 n'a pas été aligné sur la nouvelle règle
« réception en service = deux interrupteurs ». Il rougira la Gate B (tranche 3, qui joue `apporteurs-ui/`) dès le
passage en « prête ». Le correctif tient en une ligne et a été vérifié en local (voir plus bas). Le code de la PR,
lui, n'a pas de défaut bloquant.

## Bloque la fusion

1. **`tests/e2e/apporteurs-ui/29-parcours-appel-complets.spec.ts:43`** : `garde_demandes: false` avec
   `appel_reception: true`.
   - Scénario : `promouvoir` lance le vrai moteur de réception. Avec la règle de `reception-en-service.ts`
     (`garde_demandes` ET `appel_reception`), la réception est « hors service », la demande est reprise sans offre
     (`garde.ts:596`). Le cas (a) reçoit `prise_en_charge` au lieu de `garde` ; les 19 cas suivants (série) ne
     tournent pas. Joué ici : 1 vert, 1 rouge, 1 sauté, 19 non joués.
   - Correctif : `garde_demandes: true` (et l'en-tête du fichier, qui décrit encore l'ancienne règle). Essayé en
     local, sans rien pousser sur la PR : **21 verts, 1 sauté** (le `test.fixme` (0b), déjà là avant), 10,2 min.
     Le cas (i) « interrupteurs éteints » reste vert.

## Avant allumage

2. **`src/server/equipe/demandes/reception-en-service.ts:46`** (`offreDejaPosee`) : tout `appelEtat` non vide
   compte comme « offre posée ». Or l'attribution par la console écrit `appelEtat = attribuee` ou `forcee`
   (`attribution-appel.ts`) **avant** d'appeler `emettreAttribuee` (`affectation-forcee.ts:615`).
   - Scénario : les deux interrupteurs sont allumés ; une demande « appel » est reprise **sans offre** (apporteur
     sans SIREN, entreprise fermée au registre) ; la réception est ensuite éteinte ; l'équipe attribue la demande.
     L'e-mail « attribuée » part, et le contrôle au départ le laisse passer. La documentation (runbook, commentaire
     du module) dit pourtant « aucune offre posée : rien ne part ».
   - Correctif : décider. Soit c'est voulu (l'attribution est un fait) et il faut l'écrire dans le runbook ; soit
     `offreDejaPosee` ne doit retenir que les traces d'une vraie offre (`gardeJusquAt`, ou les états nés d'une
     offre : `option`, `essai`, `contact`, `echue`, `close_autre`). Ajouter un test Postgres du cas.
3. **`src/server/equipe/demandes/courrier-examen-defavorable.ts:63`** : nouveau gabarit
   `apporteur-examen-appel-non-retenu` émis **sans** `gabaritRepli`, contre la règle générale d'`AGENTS.md`. C'est un
   choix écrit (et repris dans `docs/runbooks/allumer-la-reception-appel.md`) : un worker plus ancien reporte le job
   jusqu'à 90 min puis l'échoue (« gabarit inconnu »). Avant d'allumer `equipe.console_appels`, vérifier que le worker
   en ligne contient ce lot (contrôle par le contenu, comme le dit `AGENTS.md`).

## Détails

4. **`src/server/equipe/demandes/file-rappel.ts:286` et `:317`** : l'étiquette « attribuée » vaut pour tous les
   régimes et ne dépend d'aucun interrupteur d'appel. Si `equipe.affectation_forcee` est déjà allumé et que des
   attributions existent, la file de l'équipe change **dès la fusion** (ces demandes sortent de « à appeler »).
   C'est la correction voulue (parcours 31), mais c'est le seul changement visible interrupteurs d'appel éteints.
5. **`src/features/apporteurs-reseau/avenant-page/acceptation-appel.ts:241` et `:264`** : dans la transaction, seul
   le contrat est relu. L'éligibilité (statut, retrait, résiliation) est lue avant le verrou, et la date
   d'acceptation écrite est le `maintenant` du début de la fonction, pas `maintenantTx` (le commentaire annonce
   « heure prise dans la fonction relancée »). La fenêtre est de quelques millisecondes. Correctif simple : relire
   l'éligibilité avec `tx` et passer `maintenantTx`.
6. **`src/components/admin/apporteurs/fiche/FormulaireGesteAppel.tsx:30`** : la même zone passe de `status` à
   `alert` au moment où le texte arrive. Certains lecteurs d'écran n'annoncent pas une zone dont le rôle change en
   même temps que son contenu. Un même refus répété ne sera pas annoncé deux fois. Correctif : deux zones fixes
   (une `status`, une `alert`), toujours présentes.
7. **`FormulaireGesteAppel.tsx:68`** : l'action du formulaire n'a pas de `try/catch`. Une coupure réseau remonte à
   la page d'erreur au lieu d'afficher le message « panne » prévu dans `retour-geste-appel.ts`.

## Vérifié sans constat

- **Interrupteurs éteints** : `receptionAppelEnService` est faux, aucune demande « appel » ne naît, et les envois
  exigent une offre. La vue de l'avenant reste `null` sans avenant accepté. Les alertes ne lisent que les motifs
  d'appel. L'espace ne calcule `offreEteinte` que s'il a des demandes « appel ». Seule exception : le point 4.
- **Argent** : le diff ne crée ni n'annule aucune commission par lui-même. Le chemin d'attribution est inchangé, et
  le courrier d'examen ne change que de gabarit. Le parcours 31 (d) confirme qu'aucune commission ne naît du geste.
  `suites-examen-appel` (37 cas Postgres, commissions annulées, retenues, avoirs, courses) est vert.
- **Verrous et données** : acceptation de l'avenant en Serializable avec `FOR UPDATE` en première requête, lectures
  par `tx`, alerte après la transaction. Aucune suppression ajoutée, aucune migration, aucune dépendance.
- **Accès console** : les gestes de l'avenant gardent leur contrôle de rôle côté serveur (`super_admin`,
  `contresigner`). Seule la garde d'interrupteur est levée pour la fin et le renvoi, sur un avenant déjà accepté.
  L'attribution garde son contrôle de rôle côté serveur, et la fiche d'une demande exige le droit et l'interrupteur.
- **Préavis** : il ne retient plus que les e-mails d'appel (seuls appelants de `motifApporteurInactif`), y compris
  le message au client. C'est cohérent avec la règle écrite (article 15.5).

## Joué (résultats réels, bac à sable : Postgres 16 jetable, Redis local, aucun envoi)

- `tsc --noEmit` : propre. ESLint des fichiers changés : 0 erreur, 1 avertissement `no-console` déjà présent sur
  `main` (`cli/interrupteur.ts:205`). Prettier : propre.
- Vitest, dossiers touchés (`src/server/equipe/demandes`, `cli`, `src/lib/equipe`, `avenant-page`, fiche apporteur,
  `src/server/email`, `src/lib/email`, espace apporteur, worker « gabarit inconnu ») : **593 fichiers, 12 988 verts**,
  61 sautés.
- `tests/unit/ci` en entier, `tests/unit/e2e-harness` (dont `delai-interne-sous-le-budget`), `structure-document`,
  `rate-limit`, `limites-connexion-admin` : **259 fichiers verts** (1 sauté), 2 332 tests.
- Postgres, les 15 fichiers `tests/integration/apporteurs/*appel*` : **326 verts**. Un premier passage rouge venait de
  ma clé de chiffrement de test mal formée (même rouge sur `main`), pas de la PR.
- `pnpm build` complet, puis `pnpm bundle:check` : console admin **680,31 kB / 683**, public 259,59 / 302, shell
  129,48 / 139, `/apporteur/dossier` 106,7 / 110. `pnpm bundle:apporteur` : toutes les pages sous leur plafond.
- Playwright Chromium, serveur construit (`pnpm start`) : **parcours 31 : 8 verts sur 8** ; **parcours 27 : 11 verts
  sur 11** ; **parcours 29 : rouge** (point 1), vert une fois corrigé en local.
- Garde retirée une fois : l'exclusion des demandes closes ailleurs dans `alertes-appel.ts`. Le test unitaire se
  saute sans base, donc rien n'est prouvé par ce test ; elle est couverte par `alertes-appel-postgres` (vert).

## Pas joué / non concluant

- **Parcours 30** : non concluant ici. La fiche apporteur (onglet Contrat) ne finit pas de charger sur une base neuve
  (première étape du parcours, inchangée par la PR, aucune erreur au journal du serveur). Il faut le juger sur la
  Gate B.
- Parcours 29 non rejoué sur `main` : son vert sur `main` est déduit de l'ancienne règle, pas mesuré.
- Firefox et WebKit, worker d'e-mails, e-mails réels, 2FA : absents du bac à sable.
