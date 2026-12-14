# Relecture finale : #3715 et #3722 (14/12/2026)

Relecteur Opus. Relecture seule, aucune ligne de code modifiée. Elle porte sur les têtes de branche `fix/equipe-vocab-gardes-reseau` (`9dd025962`) et `fix/kit-reseaux-epure` (`cdcc09b2d`), lues avec `gh pr diff` et `git show origin/<branche>:<fichier>`. Le point de départ est le bilan `.pr/revue-groupee-1.md` de la branche `chore/revue-groupee-1`.

| PR    | Verdict   | Bloquants du bilan n° 1 | Nouveaux bloquants |
| ----- | --------- | ----------------------- | ------------------ |
| #3715 | **BONNE** | 2 sur 2 corrigés        | 0                  |
| #3722 | **BONNE** | 1 sur 1 corrigé         | 0                  |

⚠️ **Avant de fusionner, deux conditions** :

- **La CI doit avoir rendu ses verdicts.** `gh pr checks` est encore vide sur les deux PR (elles ne sont plus en brouillon). Il faut pousser un commit ou relancer, puis attendre « Gate A · couverture » et « Gate B · per-PR » au vert.
- **Ordre de fusion.** Le conflit #3715 / #3721 sur `src/content/equipe/hub-type.ts`, décrit dans le bilan n° 1, reste valable.

`pnpm-lock.yaml` est identique à `main` sur les deux branches.

---

## #3715 : Équipe, gardes de vocabulaire : **BONNE**

### Bloquant 1 (llms) : corrigé

- `src/content/recrutement/en-bref-apporteurs.ts` est réécrit en « collaboratrices et collaborateurs », « La collaboratrice ou le collaborateur », « rejoindre l'équipe d'Axion-IA.com » et « statut d'entrepreneur ». Il ne contient plus aucun « apporteur » ni « indépendant ». Le montant reste absent (règle R7) et « Axion-IA.com » est toujours écrit en entier.
- Le module alimente les deux canaux : `src/app/_llms/llms-txt-court.ts:134` et `src/app/llms-full.txt/route.ts:231-233`.
- Les deux tests `route.apporteurs.spec.ts` (llms et llms-full) vérifient désormais `not.toMatch(/apporteu|ind[ée]pendan/i)` sur la section entière. Le contrôle porte sur la section, pas sur le seul texte : les URL `/devenir-commercial-ia` n'emploient aucun de ces deux mots, donc le contrôle est juste.

### Bloquant 2 (filtre de l'intitulé hors catégorie apporteur) : corrigé

- `schemaCommunV1.intitule` revient à `texte(1, 120)`, sans `refine`. C'est exactement l'état de `main`.
- `champsFicheSchema` n'applique `intituleApporteurAdmis` que si `category === "apporteur"`. Les autres catégories n'ont plus de filtre d'intitulé, comme sur `main`.
- `schemaCommunApporteurV2.intitule` garde `refine(intituleApporteurAdmis, …)`.
- Le test `garde-independance.spec.ts` garantit maintenant que « Développeur freelance » et « Un poste de manager » passent dans `schemaCommunV1`. Côté apporteur, « Développeur freelance » reste refusé dans `schemaCommunApporteurV2`.

### Régressions

Aucune trouvée.

- `intituleAdmis` (`src/lib/equipe/garde-independance.ts:129`) n'est plus appelée que par son test. L'export est inutilisé, mais sans effet : aucun outil d'exports morts ne tourne en CI.
- Le double espace du libellé de test (`hubs-par-type.spec.tsx:134`) est corrigé.

### Tests joués localement (tête `9dd025962`)

Commande : `pnpm vitest run` sur les deux `route.apporteurs.spec.ts`, `hubs-par-type.spec.tsx` et `src/lib/equipe`. Résultat : **76 fichiers, 826 tests, tous verts.** Les journaux `prisma:error DATABASE_URL` sont attendus (repli du rendu llms sans base).

### Mineurs (non bloquants, pour une PR suivante)

- **Hors périmètre de la PR, déjà sur `main`.** La page `/devenir-commercial-ia` affiche encore l'ancien « En bref », écrit en dur : `src/components/recrutement/landings/SectionsPrincipale.tsx:103` et `SectionsPub.tsx:160`. On y lit « Les apporteurs d'affaires d'Axion-IA sont des indépendants… », avec « Axion-IA » sans « .com » et la mention « Mis à jour le 9 novembre 2026 ». llms et la page ne disent donc plus la même chose. Le commentaire d'en-tête de `en-bref-apporteurs.ts` (« Une seule source ») ne vaut que pour les deux routes llms. À aligner, de préférence en faisant lire ce module à la page.
- Les mineurs du bilan n° 1 restent ouverts : bruit de `controle-rendu.ts` sur « commercial » et « réseau » ; prop `fondateur` inutilisée dans `BandeauDevenirCollaborateur.tsx`.

---

## #3722 : kit réseaux épuré : **BONNE**

### Bloquant 1 (anciens identifiants en 404) : corrigé

- `zones.ts` exporte `idVisuelActuel(reseau, id)`, réexportée par `supports/reseaux/index.ts`. `specVisuel` passe par cette même fonction : il n'y a plus qu'une seule table d'alias.
- **Route de l'espace** (`src/app/apporteur/dossier/[id]/[jeton]/supports/kit-reseaux/[reseau]/[visuel]/png/route.ts`) : l'identifiant demandé est d'abord validé par sa forme (`/^[a-z0-9-]{1,60}$/`). Il est ensuite traduit (`const visuel = idVisuelActuel(cle, visuelDemande)`). La liste blanche `kitDe(...)` ne vient qu'après, et l'identifiant traduit sert aussi au rendu, à l'aperçu réduit, au nom de fichier et au journal d'erreur.
- **Route de la console** (`src/app/[locale]/(admin)/[adminPrefix]/apporteurs/[id]/kit-apercu/[reseau]/[visuel]/route.ts`) : même ordre, même traduction avant `r.visuels.some(...)`.
- La table couvre les quatre anciens identifiants de `main` : `facebook` et `linkedin` × `banniere-ordinateur` et `banniere-telephone`. Ils mènent à `couverture` (Facebook) et `banniere` (LinkedIn). Les identifiants des autres réseaux n'ont pas changé.
- Tests :
  - `png/route.spec.ts` charge la **vraie** table, via `importActual` de `zones`. Il vérifie que `facebook/banniere-telephone?dl=1` rend 200 avec le rendu demandé sous `couverture`, et qu'un identifiant inconnu rend 404.
  - Le nouveau `kit-apercu/.../route.spec.ts` (3 tests) couvre la route de la console.

### Régressions

Aucune trouvée.

- L'alias est appliqué après la validation de forme et avant tout accès à la base ou au débit : l'ordre de sécurité est conservé.
- Un identifiant non aliasé passe tel quel et reste soumis à la liste blanche.
- Les clés de la table sont préfixées par le réseau (`facebook/…`) : aucune collision possible avec les propriétés du prototype.
- Plus aucun `banniere-ordinateur` ni `banniere-telephone` dans `src/` ou `tests/`, en dehors de la table d'alias, des tests et des fixtures.

### Tests joués localement (tête `cdcc09b2d`)

Périmètre : `supports/kit-reseaux`, `kit-apercu`, `visuels-directs.spec.tsx` et `src/features/apporteurs-reseau/supports`. Résultat : **28 fichiers verts, 668 tests verts.** `epure-kit.spec.tsx` (79 tests) est vert, ainsi que les rendus `sharp` de Facebook, Instagram et TikTok.

Les trois seuls échecs sont dans `affiche-journee-ia.spec.tsx`, un fichier que la PR ne touche pas. Ils viennent de l'environnement : « pdftotext (poppler-utils) absent : la zone de sécurité n'est pas vérifiée ». Ce n'est pas une régression ; la CI, qui installe poppler, fait foi.

### Mineurs (non bloquants)

Ceux du bilan n° 1 restent ouverts :

- le plancher de 56 px de l'étiquette n'est garanti que par les cas testés (un `Math.max(56, …)` le garantirait partout) ;
- le corps de la PR devrait dire que `zones-sures.spec.tsx` est supprimé et que `epure-kit.spec.tsx` reprend sa couverture.

---

## Non joué

- `pnpm typecheck` : le processus est tombé en manque de mémoire sur ce runner (`Aborted (core dumped)`, code 134). C'est « Gate A · per-commit » qui fait foi.
- `pnpm lint`, `next build` et `bundle:check` : non joués. La CI fait foi.
- Note d'environnement : sur la machine de relecture, `package.json` est monté en lecture seule. Le passage d'une branche à l'autre n'a donc pas pu le remplacer. Il garde la version de `main`, qui ne diffère de celle des branches que par les plafonds de bundle de #3728. Les tests n'en dépendent pas.
