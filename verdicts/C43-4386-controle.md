VERDICT : BONNE

Relecture de contrôle, en lecture seule, de la PR #4386 (branche `blog/c43-strategue-souple`, tête `4a4a401c`). Elle vérifie que le correctif `4a4a401c` répond aux deux relectures « À CORRIGER » (Opus et Sonnet, faites sur `41e9c177`). Les deux défauts bloquants sont corrigés, et je n'en trouve pas de nouveau.

## Défauts bloquants

Aucun.

## Points vérifiés

**(a) Nombre de H2 hors bornes : une redemande, puis le refus. Conforme.**

- `strateg-brief.ts:1205-1206` : si `plan.length < H2_MIN || plan.length > H2_MAX`, `h2_nombre` part dans les `problemes`. `H2_MIN` et `H2_MAX` sont importés de `quality/seo-avant-publication.ts`, donc 3 et 8.
- Aucun chemin de `valider` ne rend `brief_pret` quand `problemes` n'est pas vide. Le retour anticipé sur la fourchette (`:1310-1316`) rend lui aussi un refus.
- `:900-905` : `h2_nombre` déclenche la redemande unique. Le résultat repasse par `valider`, qui refuse à nouveau si le plan reste hors bornes.
- Le bloc `problemes-du-code` donne la borne au modèle (`:949-956`).
- La chaîne publie en `blog_from_title` (`branchement/adaptateurs.ts:281`). Le plafond de la porte est donc 8, et non 15 (guide pilier) : la borne choisie est la bonne.
- Contrôle par mutation : sans la ligne `:1206`, 4 tests nouveaux échouent ; sans `h2_nombre` dans les déclencheurs de la redemande, les mêmes 4 tests échouent.

**(b) Bascule `faq` → `guide` : au moins `H2_MIN` H2. Conforme.**

- La condition `plan.length >= H2_MIN` est en `:1237`. En fait, c'est le refus par `h2_nombre` qui garantit ce point : sous 3 H2, le brief est refusé quel que soit le gabarit (voir le mineur 1).
- Un test couvre les deux sens : 1 H2 donne une redemande puis un refus ; 4 H2 à la redemande donnent `guide`.

**(c) Aucune fourchette dont le maximum est sous le plancher du plan. Conforme.**

- Le repli `repliMin`–`repliMax` est supprimé.
- `calculerFourchetteMots` (`structure-hn.ts`) rend `ok: false` dès que `plancher > motsMax`. Quand elle rend `ok: true`, `min >= plancher`, et la remise à 200 mots d'écart finale ne fait jamais tomber `max` sous `plancher`. J'ai relu toutes les branches.
- Dans les bornes 3 à 8, le plancher maximal est 860 mots. Tous les `motsMax` valent au moins 1 300 : `fourchette_impossible` n'arrive donc jamais en pratique.

**(d) `h1_marque_ou_separateur` bloque de nouveau. Conforme.**

- `:1258-1262` : ce code part dans les `problemes`. Il ne fait pas partie des déclencheurs de la redemande : le brief est refusé directement, en un seul appel.
- Contrôle par mutation : si on le remet en avertissement, le test « h1 avec « | » ou « Axion-IA » » échoue.
- Sur `main`, `h2_nombre` bloquait toujours, alors qu'il n'avertit plus que dans les bornes 3 à 8. C'est le comportement voulu, puisque la porte l'accepte dans ces bornes.

**(e) Redemande bornée, plafond de coût respecté. Conforme.**

- Il n'y a qu'un appel de `redemanderBrief`. On y entre uniquement à partir de `premier`, jamais à partir du résultat de la redemande : il n'y a donc pas de boucle.
- L'appel passe par `appelerRole`. Une erreur, y compris un plafond atteint, rend `null` et garde le refus d'origine ; seule l'annulation du job remonte.
- Pire cas pour le stratège : 4 appels (premier appel, correction JSON, relance d'angle, redemande). Ce nombre est borné.
- Je l'ai vérifié par un test temporaire, retiré ensuite : plan de 2 H2 et appel à 0,59 USD. Résultat : un seul appel, coût 0,59 (sous 0,60), verdict `brief_invalide`, et aucune redemande payée au-delà du plafond.

**(f) Fond non assoupli. Conforme.**

- `verifierReglesMarque` bloque toujours.
- `pas_de_matiere` bloque toujours dans trois cas : moins de 2 apports, aucun apport de type B ni C, ou absence de note et de page lue. Il s'applique au premier appel comme à la redemande, puisque le schéma de lecture `exigerFaits` est transmis à `redemanderBrief`.
- `hrefInterdit` retire tout lien `/appel` ou `calendly` dans les deux branches. Un nouveau test couvre le cas avec `pagesReelles`.

**(g) Les tests prouvent bien les points (a) à (e).** Les mutations M1, M3 et M4 sont détectées. La mutation M2 (bascule sans minimum) survit, mais c'est attendu : voir le mineur 1.

**(h) Aucune régression pour l'orchestrateur ni pour les autres rôles.**

- `orchestrateur.ts` n'est pas touché. Il ne lit que `brief.avertissements` (journal) et le verdict.
- `problemes` reste un `string[]` sans nouveau `CodeRefus`.
- Les suites `chaine`, `plan-365` et `quality` sont vertes.

**(i) `docs/contenu/controler-titres-2027.mjs` n'est branché nulle part.**

- `git grep` ne le trouve que dans `docs/contenu/C43-STRATEGE-FORME-FOND.md`, qui le décrit comme non branché. Rien dans `package.json`, dans `.github` ni dans le worker.
- Son emplacement dans `docs/` n'est pas bloquant.

`pnpm-lock.yaml` est identique entre `origin/main` et la branche.

## Mineurs (non bloquants)

1. **Garde redondante dans la bascule (`strateg-brief.ts:1237`).** `&& plan.length >= H2_MIN` ne change rien : sous 3 H2, `h2_nombre` refuse déjà le brief. La mutation qui la retire passe donc tous les tests. Elle ne fait pas de mal, mais le commentaire laisse croire que c'est elle qui protège.
2. **Les bornes du gabarit et celles de la porte ne concordent plus.** Le gabarit `faq` prévoit 0 à 2 H2 (`structure-hn.ts:116-117`), `guide` jusqu'à 10 et `guide-pilier` jusqu'à 9. Or le premier prompt du stratège ne donne aucun nombre de H2. Conséquences :
   - une FAQ en gabarit libre, sans bascule (6 questions ou plus), avec 0 à 2 H2 donnera presque toujours une redemande payée, puis souvent un refus ;
   - le plan 2027 n'impose ni `faq` ni `guide-pilier` (172 `guide`, 16 `analyse`, 5 `comparatif`) : le cas ne concerne que le gabarit libre.

   À aligner plus tard : `GABARITS_REGLES` bornées à 3 à 8, et « 3 à 8 H2 » écrit dans le prompt système.

3. **Comptage des H2 différent de celui de la porte.** Le stratège compte toutes les entrées de `planHn`. La porte, elle, exclut les H2 qui commencent par « Sources », « FAQ » ou « Questions fréquentes » (`TITRES_HORS_COMPTE`, `seo-avant-publication.ts:71`). Prenons un plan de 3 H2 dont un s'intitule « Questions fréquentes sur… » : il est accepté par le stratège, puis retenu à la publication. C'est un cas limite. Il suffirait d'appliquer le même filtre avant le contrôle des bornes.
4. **Le test « aucune fourchette rendue n'a un maximum sous 60 + 100 × nbH2 » peut devenir vide.** Il n'exige pas qu'au moins un `brief_pret` ait été obtenu. Il faudrait compter les briefs prêts et vérifier qu'il y en a au moins un.
5. **Pas de test permanent pour un plafond de coût atteint pendant une redemande.** Le comportement est juste (vérifié par mon test temporaire), mais il n'est pas figé dans la suite. Le test du h1 ne vérifie pas non plus le code `h1_marque_ou_separateur` lui-même, même si la mutation est bien détectée.
6. **Mineurs des relectures précédentes encore ouverts :**
   - `reponse-precedente` est coupé à 4 000 caractères, et la redemande ne reçoit pas les pages lues ;
   - un `brief_schema` provoqué par le code (par exemple un `urlSite` qui n'est pas en https) donne une redemande payée pour rien ;
   - C726 se termine par « Aucun résultat promis. », trop proche de « Aucun gain garanti » : à faire trancher par le propriétaire ;
   - le script signale encore C723, que le document ne cite pas.

## Tests

- `pnpm vitest run src/server/content-gen/chaine src/server/content-gen/plan-365 src/server/content-gen/quality`, sur la tête `4a4a401c` (aucune réinstallation, lockfile identique) : **154 fichiers, 2 922 tests, tous verts** (34 s).
- Mutations sur `strateg-brief.ts`, une à la fois, puis restauration :
  - M1, `h2_nombre` hors bornes retiré : 4 échecs ;
  - M2, garde de bascule retirée : 0 échec (garde redondante, voir le mineur 1) ;
  - M3, `h1_marque_ou_separateur` en avertissement : 1 échec ;
  - M4, `h2_nombre` retiré des déclencheurs de la redemande : 4 échecs.
- Test temporaire de plafond pendant la redemande : vert, puis retiré.
- `eslint` sur `strateg-brief.ts` et `strateg-brief.test.ts` : propre.
- `pnpm typecheck` : **non concluant**. Le processus a manqué de mémoire dans cet environnement (Node interrompu, code 134). La CI (Gate A) fait foi.
