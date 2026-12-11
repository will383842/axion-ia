# Réécriture des articles « cas » : N par jour, un porteur de coût par article (éteinte par défaut)

## Ce que ça change

La file `cas-reecriture` ne fait plus UNE réécriture par passage : elle en fait jusqu'à `CAS_REECRITURES_PAR_JOUR`, sur le modèle de `file-maj-articles` (#2661).

- `CAS_REECRITURES_PAR_JOUR` : entier de 1 à 100, défaut 1 (objectif opérationnel : 20).
- `CAS_REECRITURE_PLAFOND_USD` : défaut **60** (était 3). Le plafond est vérifié avant chaque article, coût du passage compris.
- `CAS_REECRITURE_ACTIVE` : inchangé, **éteint par défaut** (seule la valeur exacte `true` allume).
- La file s'arrête toute seule quand la liste est vide (`rien-a-faire`, aucun appel payant). La liste est relue à chaque tour.
- 3 essais au plus par article (inchangé) ; un passage ne reprend jamais deux fois le même article.
- Un article réécrit doit passer le contrôle des cas, puis **`checkDoctrine`** (nouveau), puis la porte qualité / conformité / vérification des faits. Au moindre refus, l'ancien texte reste.
- **Porteur de coût distinct par article** (`obtenirPorteur(cas.id)`, mémorisé par article) : un porteur partagé ferait refuser les articles suivants en « plafond_job » (leçon de #2661). L'écriture sûre (`ecrireTexteSurPorteSure`) reçoit le porteur de son propre article.
- Le résultat de la file change de forme : `{ statut, resultats[], coutUsd }` (statuts de file : `desactive | quota | plafond | rien-a-faire | termine` ; statut par article : `reecrit | erreur-reecriture | refuse-par-controle | refuse-par-doctrine | non-enregistre`). Le worker ne lit que `statut` et `coutUsd`.

Pas de page de comptage. Aucune migration Prisma. Aucune mention de certification, Qualiopi, CPF, OPCO ou financement ajoutée (le prompt système existant les interdit toujours).

## À faire par un humain (non fait ici)

- `.github/workflows/coolify-drapeau.yml` est en lecture seule dans l'environnement de cette session : je n'ai **pas** ajouté `CAS_REECRITURES_PAR_JOUR` à la liste fermée des drapeaux. Pour l'ajouter comme l'a fait #2662 pour `MAJ_ARTICLES_PAR_JOUR` : une entrée dans les options et `|| [ "$CLE" = "CAS_REECRITURES_PAR_JOUR" ]` dans la validation `^([1-9][0-9]?|100)$`.
- Rien ne tourne tant que `CAS_REECRITURE_ACTIVE` n'est pas allumé. Pour 20 par jour : `CAS_REECRITURES_PAR_JOUR=20` sur le worker, puis allumer. Le coût attendu (20 × 3 $ = 60 $ au plus) tient sous le plafond de 60 $ : le coût du jour n'est lu qu'une fois avant la boucle, puis on y ajoute le total du passage (`noter` écrit déjà chaque coût dans Redis ; relire le compteur à chaque tour comptait le coût deux fois et divisait le plafond par deux). Même correction dans `file-maj-articles.ts`.

## Contrat app/worker

Aucune forme de tâche partagée (charge `{ tick }` seulement), aucune énumération, aucune colonne : rien à ordonner entre app et worker. Le suivi (essais, coût du jour, quota) reste dans Redis, mêmes clés qu'avant.

## Tests

- `file-reecriture-cas.spec.ts` (réécrit, 21 tests) : bornes de `CAS_REECRITURES_PAR_JOUR`, défaut 1 = un seul article par passage, 20 par jour avec 25 articles (le 21e reste), arrêt tout seul sur liste vide, quota consommé, plafond d'emblée et en cours de passage, coût compté une seule fois quand `noter` alimente le compteur lu par `coutAujourdhuiUsd` (20 articles à 3 $ sous 60 $ ; même test dans `file-maj-articles.spec.ts`), refus du contrôle, refus doctrine, refus d'écriture, erreur Claude sans interrompre le passage, 3 essais puis sortie de la file, deux lancements simultanés.
- `file-reecriture-cas-io.spec.ts` : un porteur distinct par article, réutilisé pour le même article.
- `file-reecriture-cas-worker.spec.ts` : adapté à la nouvelle forme du résultat.
- `pnpm vitest run` sur ces fichiers + `file-maj-articles.spec.ts` : verts ; `pnpm typecheck` (avec `NODE_OPTIONS=--max-old-space-size=8192`, sinon OOM local) et Prettier verts ; ESLint : 0 erreur.
- `pnpm-lock.yaml` inchangé, pas de réinstallation.
