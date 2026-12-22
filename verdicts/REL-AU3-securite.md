À CORRIGER

# Relecture sécurité AU3 — `claude/au3-durcissement-espace` (commit 53085cc9) contre `origin/main`

Le diff est juste dans son principe et n'ouvre aucun accès nouveau. Mais son objet principal (« refuser quand le stockage des limites est en panne ») n'est pas atteint : la conduite déclarée n'est pas appliquée dans tous les cas de panne.

## Problème bloquant

1. **Le refus sur panne n'est pas effectif dans un cas de panne courant** — `src/lib/rate-limit.ts:173-178` (`checkRateLimit`), et même motif en `:108-111` (`consulterRateLimit`).
   Le module ne traite comme une panne qu'une exception ou une réponse vide. Une réponse dont les commandes sont elles-mêmes en erreur n'est pas reconnue : `surPanne` n'est pas consulté, `panne` reste à `false` et rien n'est signalé. Vérifié avec le vrai module et un stockage de test local injoignable. Le défaut est antérieur à la PR et le module est partagé, mais il la prive d'effet.
   Correction proposée : dans les deux fonctions, traiter toute erreur de commande comme une panne : `if (!results || results.some(([e]) => e)) return surPanne(…)`. Essayée dans une copie jetable : refus et `panne: true` obtenus, `rate-limit.spec.ts` reste vert. Même contrôle à ajouter dans `enregistrerTentative` (`:129-151`), pour le signalement seulement.
   Portée : la correction rend effectif le refus pour **tous** les appels du site qui déclarent « refuser ». C'est le comportement documenté en tête du module, mais il change la conduite réelle pendant une panne : à annoncer dans la PR, ou à livrer dans une PR à part, fusionnée avant celle-ci.
   Test à ajouter dans `src/lib/rate-limit.spec.ts` : réponse dont chaque commande porte une erreur, dans les deux conduites. Les simulations actuelles ne couvrent que l'exception et la réponse vide.

## Points secondaires

2. **Les nouveaux tests ne prouvent que la valeur passée** — `avenants-limite-refuse-sur-panne.spec.ts:56-62` et `durcissement-espace-au3.spec.ts:46-52` simulent `checkRateLimit` et lisent `surPanne`. Ils n'exercent ni la panne, ni le refus rendu, ni l'absence d'écriture ; c'est pourquoi le point 1 leur échappe.
   Correction : vérifier aussi que `deposerPiece`, `signerContrat` et les trois `deciderAvenant*` ne sont pas appelés, et ce qui est rendu (message ou `?refus=debit`).
   `durcissement-espace-au3.spec.ts:47-51` : `modes.length > 0` accepterait qu'une seule des deux actions passe par la limite ; exiger 2 appels.

3. **Écritures de l'espace qui laissent encore passer en cas de panne** (à trancher et à écrire dans la PR) :
   - `actions.ts:90` : famille `activite` (coordonnées et activité, données bancaires comprises). Le commentaire `:84-87` la range sous « lecture et recherche », ce qui est inexact : elle écrit ;
   - `actions-declaration.ts:49`, `demandes/actions.ts:33`, `demandes/garde-actions.ts:36`, `demandes/appel/appel-actions.ts:43` et `:48`, `ma-page/sur-le-site/actions.ts:83` ;
   - `src/features/apporteurs-reseau/page-equipe.ts:168-171` : la limite par IP n'a pas de `surPanne`, donc la valeur par défaut. Atténué : les deux limites par dossier (`:247-259`) déclarent « refuser ».
   Toutes restent gardées par le lien personnel. Laisser passer peut être un choix (ne pas perdre une saisie), à condition de le dire. Correction minimale : corriger le commentaire.

4. **Sel d'IP absent : clé commune à tous** — `actions.ts:97-111`. La limite devient partagée par tous les apporteurs, y compris celle de la signature (6 par quart d'heure) : un usage normal peut alors être refusé à tort. La PR le journalise sans changer ce comportement. Correction proposée : après lecture du lien, limiter par dossier (`dossier.id`) quand l'empreinte d'IP manque.
   Le journal part sur `console.error` seul, alors que les actions d'avenant alertent par Sentry : ajouter une alerte Sentry, unique elle aussi. `actions-declaration.ts:56-58` avale le même cas en silence.

5. **Message affiché pendant une panne** — `actions.ts` (`TROP`, `textes.ts:159`) et les trois avenants annoncent « trop d'essais » à une personne qui n'en a fait aucun. Aucune fuite, mais trompeur. `checkRateLimit` rend `panne` pour cela : proposer « Service momentanément indisponible, réessayez dans quelques minutes ».

6. **Photo de « Ma page »** — `ma-page/actions.ts:39-42`. L'ordre est bon. Deux limites à connaître :
   - le corps de la requête est déjà reçu par le serveur avant l'action ; le gain porte sur la copie en mémoire, pas sur la réception ;
   - seul le lien est vérifié : un dossier non signé ou restreint fait encore lire le fichier avant le refus de `demanderMaPage`. Ajouter `dossier.restreint || etatDeLaPage(dossier.statut) !== "signe"` alignerait cette action sur `actions-v2.ts` et `_v10/photo/actions-photo.ts`.

## Vérifié, rien à signaler

- **Cloisonnement** : signature, pièces, photo et avenants relisent le dossier par `lireDossierParLien` (jeton lié à l'identifiant et à la version du lien, comparé à temps constant), puis n'emploient que `dossier.id`. Aucun identifiant de pièce, de photo ou d'avenant n'est lu dans le formulaire. Les routes d'image (`ma-page/photo/[taille]`, `ma-page/photo-espace`, `photo/vignette`) contrôlent le lien avant toute lecture et rendent un 404 neutre, sans cache partagé.
- **Avenants à clé propre** : les trois ont chacun leur clé de limite et passent bien toutes à « refuser », pour accepter comme pour décliner. Aucun autre appelant public de ces fonctions. Leur cas « sel absent » alerte déjà par Sentry, à chaque appel et non une seule fois. Elles restent soumises au point 1.
- **Messages d'erreur** : un lien invalide rend le même message neutre que toute autre indisponibilité ; `?refus=debit` est un code de liste fermée ; aucune erreur brute n'est rendue.
- **Journaux** : le nouveau message ne porte ni IP, ni jeton, ni identifiant ; il est bien émis une seule fois par processus.
- **Usage normal** : seuils inchangés (6 signatures et 30 pièces par quart d'heure) ; sans panne, aucun refus nouveau.

## Tests joués

- `pnpm install --frozen-lockfile` : OK.
- `pnpm exec vitest run src/app/apporteur src/lib/__tests__ src/lib/security rate-limit` : 339 fichiers, 3 880 tests, tous verts.
- `tsc --noEmit -p .` (NODE_OPTIONS=--max-old-space-size=12288) : OK.
- Sans le correctif (les 5 fichiers d'actions ramenés à `main`) : 6 échecs attendus (3 avenants, 1 photo, 1 pièce et signature, 1 journal du sel). Les tests discriminent la valeur déclarée, pas l'effet (point 2).
- Point 1 : sonde temporaire sur le vrai module, avec stockage injoignable puis sain (sain : le seuil est bien appliqué). Sonde supprimée, rien n'est ajouté à la PR.
- Voisins de `src/features/apporteurs-reseau` (avenants, signature, page d'équipe) : 46 fichiers, 660 tests, tous verts.
- Non joués : E2E, reste de `src/features/apporteurs-reseau` (non modifié par la PR).
