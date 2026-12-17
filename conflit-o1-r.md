# Conflit o1-r (PR 3932, seo/o1-r) contre origin/main

Merge de origin/main dans seo/o1-r annulé (`git merge --abort`). Aucune modification poussée sur seo/o1-r.

## Fichiers en conflit
1. `.github/workflows/coolify-drapeau.yml` (workflow CI, donc de fond)
   - Liste des options : main ajoute `SEO_ALERTES_VALEUR_ENABLED`, la branche ajoute `SEO_ROBOTS_DIFF_ENABLED`. Les deux ajouts se combinent sans souci.
   - Regex « worker seulement » : la branche porte `SEO_ROBOTS_DIFF_ENABLED`, main porte `SEO_ALERTES_VALEUR_ENABLED`. Il faut les deux, dans l'ordre alphabétique.
2. `docs/runbooks/R37-pilotage-seo-interrupteurs.md` : deux lignes de tableau ajoutées, une de chaque côté. Garder les deux.
3. `src/server/seo-pilotage/alertes/tache.ts` (logique, donc de fond)
   - Branche : `const robotsDiff = await etapeRobotsDiff({...})`, puis `...robotsDiff` dans le tableau retourné.
   - main : `valeursLues` / `valeurs` (`collecterAlertesValeur`, `enregistrerAlertesValeur`), puis `...valeurs` à la fin du tableau.
   - Les deux blocs sont indépendants.
4. `tests/unit/ci/pilotage-seo-drapeaux-et-variables-posables.spec.ts` : fusion automatique, à revérifier après résolution.

## Recommandation
Garder les deux côtés partout : les deux blocs de `tache.ts` l'un après l'autre, et `...robotsDiff` et `...valeurs` dans le retour. Ajouter les deux clés à la liste et à la regex du workflow. Lancer ensuite le test cible, eslint et prettier. La résolution est mécanique, mais le prompt classe workflow CI et logique comme « fond », donc un humain valide.
