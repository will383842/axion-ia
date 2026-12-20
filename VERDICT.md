# Relecture de la PR #4230, angle exactitude

Tête relue : `574cc73d058562a17d3d209caef50910da31a44f`.

## Verdict : BON AVEC RÉSERVES

Le code suit le plan état par état. Je n'ai trouvé aucune 404 restante sous `/fr/equipe/<slug>`, ni de texte interdit. Deux points n'ont pas pu être vérifiés ici, et une réserve touche le délai de prise d'effet.

## Vérifié par lecture (état → réponse)

| État                                                            | Réponse relue                                                                           | Fichier                                                                                     |
| --------------------------------------------------------------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| actif, provisoire visible, préavis en cours (`resilieAt` vide)  | 200, page inchangée                                                                     | `src/lib/equipe/repli-fiche.ts` (`collaborateurSollicitable` reste vrai pendant le préavis) |
| adresse changée                                                 | 308 vers la nouvelle adresse                                                            | `src/app/[locale]/equipe/[slug]/page.tsx:263`                                               |
| parti, page encore publiée                                      | 307 vers `/fr/contact?depuis=relais-equipe#formulaire`                                  | `page.tsx:271`                                                                              |
| résilié, démission, purge, effacement                           | 308 vers la même cible                                                                  | `repli-fiche-regles.ts` (`natureRepli`)                                                     |
| personne, bloqué, dépublié, classé, jamais publié, slug inconnu | 307                                                                                     | `allerAuRepli`                                                                              |
| lecture en échec ou base stub                                   | 307                                                                                     | `lireNatureRepli`                                                                           |
| sous-page `/contact`                                            | toujours 307, jamais 308                                                                | `contact/page.tsx` ; verrouillé par `tests/unit/ci/equipe-jamais-404.spec.ts`               |
| aperçu expiré                                                   | 307 vers la fiche, ou vers le repli si le slug est mal formé                            | `apercu/page.tsx`                                                                           |
| `/fr/contact?depuis=relais-equipe`                              | page statique inchangée ; source `relais-equipe`, jamais un rattachement `equipe-page:` | `source-contact.ts:20`                                                                      |

Autres vérifications :

- Aucun `not-found.tsx` ni `loading.tsx` ne reste sous `equipe`.
- Les seuls `notFound()` restants testent la locale. La locale `en` est déjà renvoyée en 301 par le proxy.
- La carte de visite `/c/<code>` n'est pas touchée.
- Le libellé de la console est mis à jour (`collaborateurs/types/page.tsx`).

## Constats

### Réserve 1 : une fiche retirée peut rester servie en 200 jusqu'à 1 h

`src/app/[locale]/equipe/[slug]/page.tsx` (`revalidate = 3600`) et `src/features/apporteurs-reseau/page-equipe-retrait.ts:143`.

- Scénario : une fiche déjà en cache est servie en 200 après la prise d'effet du retrait. Le retrait et la résiliation n'appellent aucun `revalidatePath`. J'ai cherché `revalidate` dans `page-equipe-retrait.ts` et `resiliation.ts` : rien. La bascule n'arrive donc qu'à l'expiration du cache, au plus tard 1 h plus tard.
- Ce n'est pas un défaut introduit par la PR, mais la décision du 20/12 (« bascule DIRECTE ») n'est pas tenue pendant ce délai.
- Correctif : ajouter `revalidatePath("/fr/equipe/<slug>")` et `/fr/equipe` après la transaction de retrait. La PR peut aussi l'accepter et le dire. Le plan l'avait laissé hors lot.

### Réserve 2 : l'en-tête `Location` avec `#formulaire` n'est pas vérifié

- Non vérifié dans cet environnement : pas de base ni de serveur, donc aucun test E2E joué (`tests/e2e/equipe-repli-contact.spec.ts` est écrit mais pas exécuté).
- Si le fragment n'est pas dans l'en-tête `location`, la ligne discrète ne s'affiche pas. Le renvoi fonctionne quand même, et le plan prévoit de retirer la ligne si le fragment ne passe pas.
- À faire en CI ou en préproduction : contrôler `location`, puis une capture mobile et bureau (pas de chevauchement du premier champ).

### Remarque 3 (nit) : cache d'un 307 « jamais publiée »

Un 307 est gardé jusqu'à 1 h. Si une adresse sans page est visitée puis publiée, le visiteur peut voir le renvoi jusqu'à la revalidation. `apporteur-fiche-equipe.ts:31` et `photo-*` revalident déjà ; je n'ai pas vérifié la publication initiale. Impact faible : c'est le sens sûr.

## Tests lancés (résultats réels)

- `vitest run` sur `repli-fiche`, `repli-fiche-regles`, `source-contact`, `repli-textes-refuses`, `tests/unit/ci/equipe-jamais-404`, `src/app/[locale]/equipe/[slug]` et `src/features/unified-contact` : 24 fichiers, 190 tests verts.
- Non relancés : tsc, eslint, le dossier `tests/unit/ci` en entier ni les tests E2E. Le rapport du codeur les donne verts, je ne les ai pas rejoués.
