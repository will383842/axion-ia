# LOGO-L2-PARTOUT : nouvelle PR en brouillon, après #4247

#4247 (logo `-l2`, interrupteur `equipe.logo_photo`) est en fusion auto. Ce lot l'aligne partout. Il doit être fusionné AVANT qu'on allume l'interrupteur.

## Branche
- Si #4247 est déjà fusionnée : `git checkout -b fix/logo-l2-partout origin/main`.
- Sinon : `git checkout -b fix/logo-l2-partout origin/claude/page-apporteur-claire`. Après la fusion de #4247, fais `git rebase --onto origin/main origin/claude/page-apporteur-claire fix/logo-l2-partout` si la branche existe encore, sinon `git merge origin/main`.

## À faire
1. BLOQUANT : `src/lib/equipe/controle-publication.ts` (ligne 180 environ). `ficheDepuisMembre(m)` est appelé sans `logoPhoto`. Quand l'interrupteur est allumé, la photo est lue en `redirect: "manual"`, la réponse est donc le 301, et le contrôle après mise en ligne échoue et alerte sur toutes les pages.
   - Correctif : lire `interrupteurEquipeActif(CLES_EQUIPE.logoPhoto).catch(() => false)` UNE fois avant la boucle, puis passer `{ logoPhoto }`.
   - Ajoute un test : interrupteur allumé, la photo répond 200 et `photoOk` est vrai ; interrupteur éteint, comportement d'avant.
2. Même alignement (l'état lu une fois, puis passé à `adressePhoto` ou `ficheDepuisMembre`) dans :
   - `src/lib/equipe/hub.ts` (lignes 59 et 94 environ), `hub-type.ts` (ligne 58) ;
   - `_llms/collaborateurs.ts` (ligne 99) ;
   - `src/app/api/og/equipe/[slug]/route.tsx` (ligne 80) ;
   - `supports/reseaux/personne.ts` (ligne 121) ;
   - `src/server/content-gen/pages-collaborateurs/liste-studio.ts` (ligne 130). Ce fichier est permis pour CE lot, mais on ne change que l'appel à `adressePhoto`.
   Retrouve les vrais chemins avec `grep -rn "adressePhoto\|ficheDepuisMembre(" src`. À la fin, aucun appel ne doit rester sans l'état, sauf ceux qui listent volontairement les deux formes (purges).
3. Tests : `pnpm vitest run src/lib/equipe src/server/equipe src/app/equipe tests/unit/ci tests/unit/seo` et les tests des fichiers touchés ; tsc, Prettier et ESLint. Tout doit être VERT.
4. UNE poussée (jamais `--no-verify`), puis `gh pr create --draft`, avec le titre « fix(equipe): adresse de la photo selon l'interrupteur du logo, partout ». Rien de privé dans la description.
5. Rapport sur `verdict/logo-l2-partout`, fichier RAPPORT.md : numéro de la PR, tête, liste des appels alignés et résultats réels des tests.
