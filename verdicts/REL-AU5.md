À CORRIGER

# Relecture AU5 — `claude/au5-equipe-404` (commit 3c6dbe59) contre `origin/main`

Objet : sur `/fr/equipe/<slug>`, un slug jamais publié répond 404 ; une fiche publiée puis retirée garde son 307 vers le formulaire.
Le changement de `page.tsx` est juste dans son principe et ne touche ni la fiche du fondateur (branche `williams` traitée avant), ni les fiches publiées (`membre`, `provisoire`, `auteur`), ni les 301 (`deplace`, ancien hub), qui passent tous avant le `notFound()`. Mais il casse une garde CI bloquante, deux tests E2E de Gate B, et fait passer en 404 des adresses qui ont été en ligne.

## Problèmes bloquants

1. **Garde CI rouge** — `tests/unit/ci/equipe-jamais-404.spec.ts:20-27` (« décision du 20/12 : jamais de 404 », tout `notFound()` doit être sur une ligne qui teste la locale) échoue sur `src/app/[locale]/equipe/[slug]/page.tsx:500` (`if (!resolu) notFound();`). Joué : 1 échec.
   Correction : mettre la garde à jour dans la même PR (autoriser explicitement le `notFound()` de `!resolu` dans `[slug]/page.tsx`, garder la règle pour `contact/` et `apercu/`) et renommer son `describe`. La décision du 20/12 étant renversée, la faire acter par Will et l'écrire là où elle était consignée.

2. **E2E de Gate B qui vont échouer** (non mis à jour par la PR) :
   - `tests/e2e/equipe-publication.spec.ts:214-219` : « Avant : la page n'existe pas pour le public → 307 ». La fiche n'a jamais été publiée : elle rendra 404. Correction : attendre 404 sans `location`.
   - `tests/e2e/equipe-examen.spec.ts:300-307` (`attendreRenvoi`) : « page non publiée → 307, jamais de 404 ». Même cas. Correction : attendre 404 (ou renommer la fonction en `attendre404`).

3. **Pages provisoires déjà en ligne qui tombent en 404** — les pages provisoires sont servies et listées dans `src/app/sitemaps/equipe.xml/route.ts` (indexables), mais l'empreinte de redirection n'est notée que si `publishedAt !== null` :
   `src/features/apporteurs-reseau/page-equipe-retrait.ts:288-291`, `src/server/equipe/retrait/retrait.ts:262` et `:363-365`, `src/server/actions/equipe/collaborateurs.ts:821`.
   Une page provisoire retirée, ou simplement éteinte sans retrait (accord retiré, préavis ouvert, délai de 90 jours dépassé, interrupteur `pageProvisoire` éteint : `lireFicheProvisoire` rend `null`), donne `resoudreFicheEquipe → null` et donc **404 sur une adresse qui a été indexée** (avant : 307). Cela contredit le but de la PR (« une fiche déjà publiée garde sa redirection »).
   Correction proposée : (a) noter l'empreinte aussi quand la page provisoire a été mise en ligne (`publishedAt !== null || provisoireEnLigneAt !== null`, lu avant la mise à zéro) ; (b) dans `resoudreFicheEquipe`, avant `return null`, rendre `{ type: "retire" }` si une ligne `teamMember` existe pour ce slug avec une page provisoire déjà mise en ligne ou un statut du parcours provisoire ; (c) un test unitaire par cas.

## Points secondaires

4. `src/app/[locale]/equipe/[slug]/contact/page.tsx:80` : la sous-page `/fr/equipe/<slug-inconnu>/contact` répond toujours 307 alors que la fiche répond 404. Incohérence à trancher (aligner sur 404 pour un slug jamais publié) ; les commentaires `contact/page.tsx:5-6` et `:74` (« jamais de 404 ») sont à revoir dans tous les cas.
5. Effet de bord à faire valider : le code HTTP distingue désormais « adresse ayant existé » (307) et « jamais existé » (404). L'ancienne règle (« un seul code, il ne dit rien de l'état ») évitait cette distinction ; le compromis doit être une décision explicite, pas un effet de la PR.
6. Cas limites (sans correction exigée, à connaître) :
   - slug publié écrit en majuscules : 404 (avant 307), aucune normalisation dans `src/proxy.ts` ; slug retiré en majuscules : 307 (l'empreinte met en minuscules). Acceptable pour le SEO (l'adresse canonique est en minuscules).
   - slug accentué ou mal formé : 404, aucune lecture de la base. OK.
   - hub par type (F2) éteint ou vidé, auteur `AuthorProfile` désactivé, ancien slug (`previousSlugs`) d'une fiche retirée : 404 désormais (avant 307). Le premier est voulu par le test modifié ; les deux autres ne sont pas couverts.
   - secret d'empreinte indisponible : toutes les fiches retirées passent en 404 (avant : 307 masquait la panne). Journalisé une fois seulement.
   - ISR 1 h : un 404 rendu avant publication reste en cache jusqu'à la revalidation de l'adresse à la publication.
7. `src/app/[locale]/equipe/[slug]/__tests__/redirection-page-retiree.spec.tsx` : le test « slug mal formé : 404 sans lecture de la base » est sans portée (`resoudreFicheEquipe` est simulé, `m.ligne` n'est jamais appelé quel que soit le slug) ; les appels `ligne(...)` des cas « retiré » sont aussi sans effet. Antérieur à la PR, à nettoyer.
8. Test E2E `tests/e2e/equipe-repli-contact.spec.ts` : cohérent avec le nouveau comportement (404, pas de `location`). Il ne couvre pas le cas « fiche retirée → 307 » (couvert seulement par l'e2e prod `tests/e2e-prod/09-moteur-de-recherche.spec.ts:68-80`, toujours juste).

## Tests joués

- `pnpm install --frozen-lockfile` : OK.
- `pnpm exec vitest run 'src/app/[locale]/equipe/[slug]/__tests__' src/lib/equipe/__tests__/repli-fiche.spec.ts src/lib/equipe/__tests__/repli-fiche-regles.spec.ts tests/unit/ci/equipe-jamais-404.spec.ts` : 97 passés, **1 échec** (`equipe-jamais-404.spec.ts`, point 1).
- Sans le correctif (`page.tsx` de `main`), les tests modifiés échouent bien : 3 échecs (`redirection-page-retiree` ×2, `hubs-par-type` ×1). Les tests discriminent.
- `eslint` sur les 5 fichiers touchés : OK. `prettier --check` : OK.
- `tsc --noEmit -p .` (NODE_OPTIONS=--max-old-space-size=12288) : OK.
- E2E non joués (pas de serveur) ; échecs du point 2 déduits de la lecture.
