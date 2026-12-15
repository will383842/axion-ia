# Revue groupée 4 : PR 3734, 3748, 3750

Relecture en lecture seule (aucun code modifié). Branches lues à leur dernier commit sur `origin`.

## Synthèse

| PR   | Branche                             | Verdict                                                 |
| ---- | ----------------------------------- | ------------------------------------------------------- |
| 3734 | `fix/espace-apporteur-liens-legaux` | **BONNE**                                               |
| 3748 | `feat/equipe-fiches-3-4`            | **BONNE**                                               |
| 3750 | `fix/fiche-mobile-2-v3`             | **À CORRIGER** (corps de PR seulement, le code est bon) |

## 3734 · liens légaux de l'espace privé (sécurité du jeton) : BONNE

Vérifié :

- **Referer** : l'espace reçoit `Referrer-Policy: same-origin` (`next.config.ts:1285-1287`). Les pages légales sont sur la même origine : sans précaution, elles recevraient l'adresse complète, jeton compris. Chaque lien porte `rel="noreferrer noopener"` et `referrerPolicy="no-referrer"` (`_communs/LiensLegaux.tsx:30-37`). Les adresses sont fixes (l. 15-19) : ni l'identifiant ni le jeton.
- **Fuite existante corrigée au passage** : les liens « Voir ma page » (`ma-page/page.tsx:216-222`, vers `/fr/equipe/<slug>`) et l'adresse publique de `ma-page/MaPageV2.tsx:152-158` partaient avec le Referer `same-origin`. Ils portent désormais les deux protections.
- **Liens externes** : il ne reste dans l'espace aucun lien `/fr/…` ni `https://…` sans protection. `formalites.entreprises.gouv.fr` (`textes.ts:70`) est d'une autre origine, donc aucun Referer avec `same-origin`, et son lien porte déjà `noreferrer` (`DossierEnLigne.tsx:608`).
- **Journaux** : la PR n'ajoute aucun `console.*` ni aucun journal. Le composant est serveur, ne reçoit aucune donnée du dossier et n'envoie aucun JavaScript.
- **Pas de double pied de page** : `Coquille` (l. 42) et `EspaceCadre` (l. 477) / `CadreV10` (l. 361) sont rendus dans des branches exclusives (`aide`, `documents`, `challenge`, `VueAccueil:165`). Absents de la console (`enConsole`), absents des écrans neutres (sans `titre`).
- Vocabulaire visible : « Mentions légales », « CGV », « Confidentialité », « (nouvel onglet) ». Rien d'interdit. Texte à 18 px, cible de 48 px.
- `pnpm vitest run 'src/app/apporteur/dossier/[id]/[jeton]/'` : 124 fichiers, 1381 tests verts. ESLint et Prettier propres sur les fichiers touchés.

## 3748 · fondateur dans llms.txt, lien vers le hub, alt du portrait : BONNE

- `src/app/_llms/collaborateurs.ts:125` : « fondée et dirigée par ${FOUNDER.fullName} ». `FOUNDER.fullName` vaut « Williams Jullin » (`src/lib/brand.ts:103`) : le nom est écrit en entier.
- `src/app/[locale]/a-propos/page.tsx:560-562` : alt « Portrait de Williams Jullin, fondateur d'Axion-IA.com ». Il s'agit de la photo du fondateur, déjà présente sur `main`. **Aucune nouvelle photo de collaborateur, aucun prix.**
- `page.tsx:578-585` : lien « Voir toute l'équipe d'Axion-IA.com » vers `/equipe`, en FR seulement. Le hub sert uniquement le FR (`notFound()` hors FR, sans interrupteur sur la page elle-même). Même `Link` que sur les autres pages qui pointent vers `/equipe`.
- `TeamGrid.tsx:45` : `photoAlt ?? name`, rétrocompatible.
- Tests liés (a-propos, `_llms`, `equipe-vocabulaire-l11`, `sections`) : 20 fichiers, 120 tests verts. Prettier propre. Les 2 avertissements ESLint de `equipe-vocabulaire-l11.spec.tsx:7-8` existaient déjà (imports non modifiés).
- Détail sans conséquence : l'alt utilise l'apostrophe droite (`d'Axion-IA.com`), le lien l'apostrophe typographique. Pas bloquant.
- Le titre du commit annonce « fiches 3 et 4 » alors que le diff ne contient que les trois points ci-dessus. Si le corps de PR parle de fiches livrées, le vérifier.

## 3750 · fiche téléphone allégée v3 : À CORRIGER (corps de PR)

Le code est conforme. Vérifié :

- Seuls les 11 fichiers de la fiche sont touchés, plus le corps de PR.
- Par rapport à `7e6706d4c` (v2), le seul écart dans le code est le commentaire de `ZoneCollaborateur.tsx:16`. Les autres différences de l'arbre viennent de `main`.
- Les repliages sont en CSS sous `@supports selector(:has(*))` et `max-width:599px` (`fiche-v4-mobile-css.ts`). Les `details` sont vides et il n'y a aucun JavaScript.
- Le ruban `b-sol` et la ligne « Secteurs connus » ne prennent `dbl` que si `v2.secteurs.length > 0` (`PreuvesFiche.tsx:35`, `SectionsPersonneA.tsx:125`). C'est cohérent : `RubanFiche` reçoit `v2.secteurs` (`ProfilCollaborateur.tsx:262`).
- Listes de villes : 6 au plus par liste (`ZoneCollaborateur.tsx:95-106`).
- `pnpm vitest run src/components/equipe/__tests__` : 35 fichiers, 375 tests verts, comme le corps l'annonce. ESLint et Prettier propres.

À corriger dans `.pr/fix-3717-v3.md` :

1. **`.pr/fix-3717-v3.md:18`** : « Pourquoi Axion » doit s'écrire **Axion-IA.com** en entier, par exemple « Pourquoi Axion-IA.com : une carte visible ».
2. **`.pr/fix-3717-v3.md:20`**, le corps n'est pas exact : il annonce « déroulé, attestation et remboursement de la Journée IA repliés ». Le code replie aussi la ligne `LIGNE_BRAS_DROIT` (`ServicesEtDirection.tsx:144`, `<p className="bd-ia sup">`). Il faut l'ajouter à la liste des éléments repliés.

Non bloquant : `pnpm typecheck` n'a pas pu tourner ici non plus (manque de mémoire, code 134, machine de 15 Go). Gate A fait foi, comme le corps de PR le dit déjà.

## Vocabulaire, nom du dirigeant, photos et prix (les trois PR)

- Aucun texte visible ajouté ne contient « apporteur », « indépendant », « réseau » ou « commercial ». Ces mots n'apparaissent que dans des chemins et des noms de fichiers déjà présents (`src/app/apporteur/…`, `ReseauFiche.tsx`, `lien-apporteurs.spec.tsx`).
- « Williams Jullin » est écrit en entier partout où le nom apparaît.
- Aucune photo de collaborateur et aucun prix ajoutés au dépôt public.

## VERDICT

- 3734 : **BONNE**
- 3748 : **BONNE**
- 3750 : **À CORRIGER** : `.pr/fix-3717-v3.md:18` (« Axion » → « Axion-IA.com ») et `.pr/fix-3717-v3.md:20` (ajouter le repli de `LIGNE_BRAS_DROIT`, `ServicesEtDirection.tsx:144`). Aucun changement de code nécessaire.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
