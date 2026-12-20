# Relecture de la PR #4250

Tête relue : `c247341836d1476a9c432159b0cfa7bedb0871a5` (branche `claude/suivi-4233-annonce-reprise`, comparée à `origin/main`).

## Verdict : BON AVEC RÉSERVES

## Ce qui est vérifié

- Un seul émetteur du gabarit `apporteur-demande-via-page` : `src/server/equipe/demandes/informer.ts:223`. Le gabarit `garde-collaborateur-rappel` est le second chemin ; les deux ont maintenant un lecteur « au départ » (`src/server/email/relecture-au-depart.ts`, fonction `lecteurReprise`).
- Aucune coordonnée dans l'e-mail : la charge (`informer.ts`) ne porte plus que le nom de l'entreprise. Le gabarit (`src/lib/email/templates/apporteur-demande-via-page.tsx`) ne rend plus ni nom, ni téléphone, ni e-mail, ni message, ni ville, ni SIRET. Une ancienne charge encore en file n'affiche rien de tout cela.
- Masque des coordonnées : reprise ou demande terminée masque dans tous les régimes (`src/lib/equipe/masque-coordonnees.ts`, `src/lib/equipe/demande-terminee.ts`), pour l'espace et pour l'export.
- Aucun e-mail aux entreprises nouveau : le passage de relances reste derrière `equipe.relances_entreprise` (`relances.ts:141`) ; aucun fichier d'interrupteur modifié. Les ajouts ne font que réduire les envois.
- Aucune suppression : pas de `.delete(`, `deleteMany` ni `DELETE FROM` ajouté. Pas de migration, de dépendance, de workflow ni de modification d'`AGENTS.md`.
- Les gardes font rougir les tests : en retirant la retenue après reprise (`relecture-au-depart.ts`) et le masque (`masque-coordonnees.ts`), 6 tests deviennent rouges dans 3 fichiers ; remises en place, ils repassent.

## Constats

1. **Hors périmètre annoncé, à décrire dans la PR** — `src/server/equipe/demandes/relances.ts:127-131, 231-242, 260-261, 299-327`. Le passage de relances change de comportement : nouveaux motifs d'arrêt (`attribuee`, `autre_apporteur`), aucune relance un jour non ouvré, journaux d'erreur. Tout cela réduit les envois et reste derrière l'interrupteur éteint, mais ce n'est pas « l'annonce après reprise ». Correctif : le dire dans la description, ou le sortir dans une PR à part.
2. **Course possible, sans gravité** — `informer.ts` (mise en file puis `reprendreSansFenetre`) et `relecture-au-depart.ts:880-892`. Quand la reprise « sans fenêtre » est écrite juste après la mise en file, l'annonce part ou non selon que le worker lit la ligne avant ou après cette écriture. Les deux issues sont acceptables (rien d'indésirable ne part) ; seul le résultat n'est pas déterministe. Correctif facultatif : écrire la reprise avant la mise en file, ou assumer et documenter.
3. **Texte** — `apporteur-demande-via-page.tsx` (`c.avec.espace`) : « Ses coordonnées sont dans votre espace » est envoyé tel quel ; si la reprise tombe entre l'envoi et la lecture de l'espace, la phrase devient fausse. Sans conséquence de sécurité ; à garder en tête.

## Tests lancés (résultats réels)

- 12 fichiers de test touchés par la PR : 12 passés, 375 tests passés.
- Mutation des deux gardes : 6 tests rouges, puis verts une fois les gardes remises.
- `tests/unit/ci` en entier et `tests/unit/a11y/structure-document.spec.ts` : 250 fichiers passés, 1 ignoré ; 2282 tests passés, 11 ignorés.
- `tsc --noEmit` : aucune erreur.
- Non lancés : Prettier et ESLint seuls, les suites `rate-limit`, `limites-connexion-admin` et `delai-interne-sous-le-budget`, et les tests Postgres (pas de base dans ce bac à sable).
