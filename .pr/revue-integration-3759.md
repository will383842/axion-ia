# Revue d'intégration · PR 3759 · `feat/images-integration` (système d'images publiques)

**Verdict : BONNE**, après deux correctifs bloquants que j'ai poussés moi-même sur la branche
(commit `e2244a74`, voir plus bas). La CI de ce commit était en cours au moment de l'écriture :
**elle fait foi**. Si elle rougit, le verdict redevient « à corriger ».

Base : `origin/main` (`d456a6aa`) et tête de branche `ddd111e1`, puis `e2244a74`.
Référence : `origin/verdict/revue-groupee-6:.pr/revue-groupee-6.md` et la plaquette
`origin/docs/plaquette-images-reference:docs/images/plaquette-identite-visuelle.html`.

## Comment j'ai vérifié

- J'ai appelé pour de vrai les gestionnaires `GET` des six routes, **sans `IMAGES_SIGNATURE_CLE`**
  (variable absente, vérifiée par le test) : `/api/og/carte/page/…` (17 chemins), `/api/og/images/*`
  (6), `/api/og/article/*` (9), `/api/og/ville/*` (5 villes + les 3 noms les plus longs + 1 inconnue),
  `/api/og/carte/<rôle>` avec une signature fausse, et `/api/og/kit/*` (5 formats + 1 format inventé).
- J'ai **regardé** les PNG produits (planche de 12 cartes) et les ai comparés à la plaquette.
- Vitest : `src/lib/images`, `src/app/api/og`, `src/lib/seo`, `src/lib/redirections`,
  `tests/unit/redirects`, `seo-carte-par-defaut` : **533 tests, tous verts** après correctif.
  `tsc --noEmit` complet : 0 erreur. Prettier et ESLint sur les fichiers touchés : OK.

## Les points demandés

| Contrôle                                    | Résultat                                                                                                                                                                                                                                                                                                                                   |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| og:image en 200 sans clé au build           | ✅ Toutes les URL servies par les pages répondent 200. La carte par défaut n'est plus signée (`/api/og/carte/page/<chemin>?v=1`, rôle et titre résolus côté serveur). Aucune page n'appelle `urlImage()`.                                                                                                                                       |
| Moins de 300 Ko                             | ✅ De 95 à 155 Ko sur les 47 rendus. Kit : de 110 à 138 Ko. `borner()` est appliquée dans `rendreImage`, et un test vérifie le poids pour chaque fixture et chaque format.                                                                                                                                                                       |
| Pas de cache immuable sur le repli          | ✅ Chemin inconnu, majuscules, plus de 6 segments, signature fausse, rôle inconnu : `max-age=86400, s-maxage=604800`, jamais `immutable`. Seules les cartes reconnues et versionnées portent un an.                                                                                                                                               |
| Redirections 301 vers une cible valide      | ✅ 136 + 2 d'origine (blog → `/api/og/article/generale`, pages d'offre → `/api/og/images/*?v=1`). Toutes les cibles répondent 200. ⚠️ **Il en manquait** : voir le bloquant 1, corrigé.                                                                                                                                                           |
| Aucune 404                                  | ✅ Après correctif. Le 404 reste voulu pour `/api/og/ville/<slug inconnu>` et `/api/og/images/<slug inconnu>` (`no-store`) : aucune page n'émet ces URL.                                                                                                                                                                                       |
| Charge serveur, route publique              | ✅ Après correctif. Les entrées sont bornées : segments `^[a-z0-9][a-z0-9-]{0,80}$`, 6 au plus, ville issue du catalogue (2 158), slugs et rubriques en table fermée, 5 formats de kit. Aucun texte libre n'est rendu sans signature. ⚠️ En revanche, chaque appel refaisait un rendu complet : voir le bloquant 2, corrigé.                    |
| Aucune photo de collaborateur               | ✅ Aucun binaire ajouté sous `public/`. Seuls 4 fichiers sont déplacés vers `private/` (les anciennes images du Tour). Le champ `photo` est retiré du schéma `collaborateur` (silhouette seule).                                                                                                                                                  |
| Aucun prix                                  | ✅ Aucun montant dans les cartes ni dans les textes alternatifs. « Diagnostic offert » et « journée offerte » ne sont pas des prix.                                                                                                                                                                                                                |

## Bloquants de la revue groupée 6 : tous corrigés

- Lot 0 :
  1. poids borné ;
  2. repli sans `immutable` (`versionnee && !repli`) ;
  3. plus aucune assertion de durée ;
  4. le module est sous `/api/og/carte`, avec `hmac.ts` sans `node:crypto` ;
  5. `photo` est retiré du schéma `collaborateur`.
- 1a : le nom des villes vient de `getVilleCore().nameFr` (on lit bien « Saint-Étienne » sur la carte). Aucune clé n'est nécessaire au build.
- Kit (lot 8) : `urlKit()` existe et un test la vérifie contre la route ; le repli n'est pas mis en cache immuable.
- Lot 4 : « Diagnostic IA » tient dans l'objet incliné, ce que j'ai vérifié à l'œil.
- Lot 5 : la carte part de la banque existante, `photo-fondateur-banque.ts`, réexportée. Il n'y a plus de doublon et le JPEG de 459 Ko a disparu.
- Lot 7 (galerie) : abandonné, comme demandé.
- Conflits : une seule branche, `mergeable_state: clean`.

## Bloquants trouvés dans cette relecture, corrigés sur la branche (`e2244a74`)

1. **404 sur des og:image déjà émises.** La PR supprime
   `src/app/[locale]/implantations/[region]/[ville]/opengraph-image.tsx` : c'était l'og:image des
   2 158 pages ville, à l'adresse `/fr/implantations/<r>/<v>/opengraph-image`. Elle déplace aussi
   `src/app/tour-france-ia/{opengraph,twitter}-image.jpg`. Ces adresses sont gardées par LinkedIn,
   Facebook et Google Images, et elles seraient tombées en 404.
   - Ajouté dans `anciens-visuels.ts` : des 301 vers `/api/og/ville/:ville` (variantes `fr`, `en`
     et sans langue, produites par `etendreRedirections`) et vers
     `/api/og/images/tour-france-ia?v=1`.
   - Le garde `un-seul-saut.spec.ts` (« aucune source sans langue ne recouvre une route racine »)
     reçoit une exception fermée pour ces deux fichiers. L'exception est testée : les fichiers
     n'existent plus sous `src/app/tour-france-ia/`.
   - Total : 472 règles, sous la borne de 480.
2. **Un rendu Satori puis sharp à chaque requête.** Un rendu coûte environ 0,7 s de CPU ici. Or
   l'audit OG du dépôt note que Cloudflare classe ces réponses `DYNAMIC` : il ne les garde pas,
   car l'URL n'a pas d'extension. Chacune des ~1 500 pages faisait donc rendre sa carte au VPS à
   chaque récupération d'aperçu, et un simple paramètre ajouté (`?v=1&x=…`) contournait toute
   mise en cache.
   - `rendreImage` mémorise désormais les **64 derniers rendus** (clé : rôle, format et données ;
     environ 8 Mo) et partage les rendus en vol.
   - Les en-têtes de cache restent recalculés à chaque appel : un repli n'est jamais immuable.
   - Test : `__tests__/memoire-rendus.spec.ts`.

## Écarts mineurs, seulement notés

- **Seconde étoile à 4 branches encore à moitié cachée** au bord du panneau droit (x ≈ 672 à 690).
  Dans la plaquette, elle est entièrement visible entre 640 et 674. Il suffit de la décaler d'environ 30 px vers la gauche.
- **La route `/api/og/article/<rubrique>` a `force-static` et pas de `?v=`.** Si `IMAGES_VERSION`
  change, ces 9 URL ne changent pas, et Cloudflare ou les réseaux peuvent garder l'ancienne image
  tant que leur cache vit. Ajouter `?v=` dans `urlIllustrationArticle` le jour où le rendu change.
- **Cloudflare : une règle de cache sur `/api/og/*` reste souhaitable**, en respectant le
  `Cache-Control` de l'origine. Avec elle, la mémoire ajoutée devient un simple filet. C'est un
  réglage de la plateforme, à décider par Will.
- Le blog affiche l'illustration verte de rubrique à la place des photos, et le titre « Formation :
  le blog » est générique. Les formats verticaux du kit gardent l'échelle de la largeur. Ces deux
  points sont à valider par Will, comme le note déjà le corps de la PR.
- Les cartes d'article affichent « Par Williams Jullin » (le nom du fondateur, sans photo) : c'est conforme.

## Environnement

- J'ai lancé `pnpm install --frozen-lockfile --ignore-scripts` puis `prisma generate` ;
  `pnpm-lock.yaml` n'a pas changé.
- Pas d'accès réseau à axion-ia.com depuis cette session : l'état de la prod n'est pas vérifié.
- Le script de rendu de revue était temporaire et n'a pas été versionné.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
