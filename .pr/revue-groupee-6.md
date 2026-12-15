# Revue groupée 6 : système d'images publiques (PR 3731, 3738, 3740, 3741, 3746, 3747, 3739, 3745)

Relecture en lecture seule, aucun code modifié. Base : `origin/main` au commit `8de4b2111`.
Plaquette de référence : `origin/docs/plaquette-images-reference:docs/images/plaquette-identite-visuelle.html`.

## Comment les cartes ont été vérifiées

- Chaque branche a été extraite (`git archive`) et **rendue pour de vrai** : toutes les fixtures du
  module (`rendreImage`), plus les routes appelées directement (`GET` du gestionnaire) :
  `/api/og/carte/[role]` (3738), `/api/og/images/[slug]` (3741), formats du kit (3740). J'ai
  regardé les PNG produits.
- Conflits : `git merge-tree --write-tree` sur `main` et sur chaque paire de branches.
- Pas de navigateur dans l'environnement : la plaquette est comparée à partir de son code HTML
  (positions, tailles et couleurs de la fonction `carte()`), pas à partir d'une capture.

## Synthèse

| PR   | Lot                          | CI        | Verdict                                      |
| ---- | ---------------------------- | --------- | -------------------------------------------- |
| 3731 | 0, module                    | verte     | **À CORRIGER**                               |
| 3738 | 1a, carte par défaut         | verte     | **À CORRIGER**                               |
| 3740 | 8, kit réseaux sociaux       | verte     | **À CORRIGER**                               |
| 3741 | 4, service, offre, événement | verte     | **À CORRIGER**                               |
| 3746 | 5, photos du fondateur       | verte     | **À CORRIGER**                               |
| 3747 | 7, galerie                   | verte     | **À CORRIGER**                               |
| 3739 | 3, articles                  | **rouge** | non relue (consigne : seulement si CI verte) |
| 3745 | 2, villes                    | **rouge** | non relue (consigne : seulement si CI verte) |

Points conformes, mesurés sur les huit branches :

- le style « flex » seul : aucun `inline-flex` ni `grid` ;
- toutes les routes sont sous `/api/og/` avec `runtime = "nodejs"` ;
- les polices sont lues par `readFile` ;
- aucun import de `@/env` ni de `@/lib/brand` (seulement `../brand/couleurs-marque`, un fichier sans aucun import : conforme) ;
- aucun prix, aucun montant, et le mot « réseau » est refusé : vérifié par la route, qui rend la carte neutre ;
- 1200 × 675, avec logo et mentions dans la zone sûre 1200 × 630 ;
- aucune photo de collaborateur ajoutée au dépôt.

Le rendu suit bien la plaquette sur l'essentiel :

- fond encre `#14100e` et trame de points ;
- deux lueurs et deux étoiles à 4 branches ;
- logo rectangle sur pilule blanche ;
- titre blanc en Manrope 800 avec un mot coloré et souligné ;
- côté droit en dégradé à 135°.

## Bloquant transversal : les huit PR sont en conflit deux à deux

Chaque PR embarque **sa propre copie** du module du lot 0 au lieu d'être empilée sur 3731. Chacune
corrige à sa façon le cliquet RGPD 39-5 dans `logo.ts` et `photos.ts`. On trouve donc **8 versions
différentes** de ces deux fichiers. Chaque branche fusionne proprement seule sur `main`, mais
**les 28 paires sont en conflit** : au minimum sur `src/lib/images/logo.ts` et `src/lib/images/photos.ts`.

S'y ajoutent `url.ts` et `__tests__/url-cache.spec.ts` (3738 contre toutes les autres). Et
`regles.ts`, `fixtures.ts` et `roles/{service,offre,evenement,ville,article}.tsx`, `charte.ts`
(3741, 3745, 3739).

Ordre conseillé :

1. Corriger puis fusionner **3731 seule**, avec les correctifs communs ci-dessous : cliquet 39-5,
   chemin `/api/og/carte`, HMAC sans `node:crypto` repris de 3738, borne à 300 Ko reprise de 3740.
2. Rebaser chaque lot sur `main` en ne gardant **que son delta**.

Sans cela, la deuxième fusion casse.

## 3731 · lot 0 · `feat/images-systeme-lot0-v2` : À CORRIGER

Bloquants :

1. **Les cartes avec photo dépassent 300 Ko.** `rendreImage` renvoie le PNG brut de Satori, sans
   aucune borne (`src/lib/images/index.ts:83-90`). Mesuré :
   - `service/audit-photo` : **752 Ko** ;
   - `article/photo` : **997 Ko** ;
   - `fondateur/defaut` : **553 Ko**.

   Aucun test ne mesure le poids : `__tests__/rendu.spec.ts` ne vérifie que la signature PNG et
   les dimensions. Correctif : appliquer dans `rendreImage` la fonction `borner()` de 3740
   (`kit.ts`, palette puis JPEG). Elle tient sous 300 Ko sur tous les formats mesurés (110 à 273 Ko).
   Ajouter aussi un test `octets.length <= 300 * 1024` par fixture.

2. **La carte neutre de repli est mise en cache pour un an, en `immutable`.** `lireUrlImage`
   calcule `repli`, mais personne ne le lit. La route (3738) passe `versionnee: lu.versionnee`,
   et `index.ts:88` en tire `Cache-Control: public, max-age=31536000, immutable`.

   Mesuré par la route de 3738 : une signature fausse, un rôle inconnu ou une clé absente au
   runtime rendent la carte « marque » **avec le cache d'un an**. Une clé oubliée ou changée dans
   Coolify fige donc, pour un an, la carte neutre sur toutes les URL signées : Cloudflare, aperçus
   LinkedIn et Facebook. Correctif dans le module : `versionnee && !repli`, ou bien
   `CACHE_NON_VERSIONNE` dès que `repli`.

3. **Le test de durée fait rougir la CI.** Le plafond est de 2 000 ms par rendu
   (`__tests__/rendu.spec.ts:33` et `:53`). C'est exactement la cause du rouge de 3739 et de 3745
   (« format story : dimensions exactes », lot 3 morceau 3/4 et lot 2 morceau 3/4). Le corps de
   3746 note déjà 2 008 ms. Un temps mesuré sur le runner partagé n'est pas déterministe
   (AGENTS.md, « les octets se lisent sur une passe ; le TBT… »). Il faut retirer ces deux
   assertions de durée, ou les porter à un seuil large (10 s).
4. **La route visée n'est pas sous `/api/og/`.** On a `CHEMIN_IMAGES = "/api/images"`
   (`src/lib/images/url.ts:15`). 3738 le corrige en `/api/og/carte`, mais 3740, 3741, 3746 et 3747
   gardent `/api/images`. À corriger ici, une fois pour toutes, avec `hmac.ts` de 3738 : `seo.ts`
   est importé par des routes edge, où `node:crypto` casse le build.
5. **Un chemin d'entrée existe pour une photo de collaborateur dans le dépôt public.** Le schéma
   `collaborateur` accepte `photo: SRC_PHOTO.optional()` (`src/lib/images/regles.ts:275-276`), et
   `chargerPhoto` ne lit que sous `public/`. Une carte de collaborateur avec photo exige donc de
   committer la photo dans le dépôt public. Il faut retirer le champ (silhouette seule) tant que les
   photos ne viennent pas d'un stockage hors dépôt.

Écarts de fidélité à la plaquette (à corriger, ou à faire valider par Will) :

- **Pastille.** Elle est **au-dessus** du titre, petite. La plaquette la place **sous** le titre
  (`top:520`, 27 px, inclinée de −2,5°), suivie d'une phrase.
- **Seconde étoile coupée.** Le panneau droit commence à x = 660 (`formats.ts:25`). La plaquette
  le fait commencer à 690, ce qui laisse visible l'étoile de 640 à 674.
- **Citation.** Le texte est entier en Fraunces italique, sans mot coloré ni souligné. La plaquette
  écrit « L'IA doit servir _l'activité réelle_ » en Manrope 800, avec le mot souligné.
- **Ville.** Le côté droit est ivoire ou pêche avec la carte de France. La plaquette met une France
  ivoire sur un dégradé brique, avec le cachet de la ville.
- **Collaborateur.** Le prénom est blanc et n'est pas souligné. La plaquette le met en couleur et
  souligné (`sou0`).
- **Hub équipe.** « L' équipe » s'affiche avec une espace après l'apostrophe : l'accent est coupé
  dans `TitreAccent`.

## 3738 · lot 1a · `feat/images-lot1a-carte-defaut` : À CORRIGER

Route réelle appelée, avec et sans clé :

- avec signature valide : 200, carte du rôle, 106 Ko ;
- sans clé, avec une signature fausse, un rôle inconnu, « 490 € HT » ou « réseau » dans le titre :
  200, carte neutre.

La carte rendue (« Audit IA de votre entreprise ») est fidèle à la plaquette, aux écarts du
lot 0 près.

Bloquants :

1. **Noms de ville fabriqués depuis le slug.** `src/lib/seo.ts:682` fait
   `segments.at(-1).replace(/-/g, " ")` puis met une majuscule à la première lettre. Les ~2 000
   pages `/implantations/<région>/<ville>` affichent donc « Saint etienne », « Aix en provence »,
   « L isle d abeau » : le schéma `ville` les accepte, c'est vérifié.

   Il faut prendre `getVilleCore(slug).nameFr`, comme le fait déjà 3747 (`galerie.ts`). Les pages
   `/departement/<code>` (4 segments) tombent par chance sur la carte neutre : « 69 » est refusé.

2. **Aucune clé au build.** Le corps de la PR demande `IMAGES_SIGNATURE_CLE` « RUN **et** build
   GH Actions ». Pourtant la PR ne touche ni `Dockerfile` ni `deploy-coolify.yml`. Toutes les pages
   pré-rendues sortent donc avec `/api/og/carte/marque?v=1`. Les pages sans `revalidate` le
   gardent jusqu'au build suivant, c'est-à-dire toujours.

   Il faut soit passer la clé en secret de build (décision de Will, c'est un secret), soit
   documenter que l'image signée n'existe qu'en ISR.

3. **Cache d'un an sur le repli.** C'est le bloquant 2 du lot 0, ici dans
   `src/app/api/og/carte/[role]/route.tsx:14`.
4. **Affirmation fausse dans le corps de PR.** Il dit : « la limite 300 Ko / PNG est couverte par
   les tests du lot 0 (`rendu.spec.ts`) ». C'est faux, voir le lot 0, bloquant 1. Cette carte
   est servie à environ 1 500 pages.
5. **Conflits** avec les 7 autres PR (`url.ts`, `logo.ts`, `photos.ts`, `url-cache.spec.ts`).

À noter : `primaryImageOfPage` (accueil, journée IA) n'a ni `caption` ni `name`. L'alt neutre
existe (`ALT_NEUTRE`) : il faudrait le reprendre dans l'`ImageObject`.

## 3740 · lot 8 · `feat/images-lot8-kit-reseaux` : À CORRIGER

Rendus réels : 5 formats × 6 fixtures, tous **sous 300 Ko** (110 à 273 Ko), dimensions exactes.
`imageObjetKit` fournit `caption` et `description`. La borne `borner()` est la bonne réponse au
poids : elle doit remonter dans le lot 0.

Bloquants :

1. **Route inatteignable avec signature.** `src/app/api/og/kit/[format]/route.ts:17` lit le rôle
   dans `?role=`, mais aucune fonction ne fabrique cette URL. `urlImage()` met le rôle dans le
   **chemin** (`/api/images/<rôle>`), et aucun appelant n'existe (`git grep og/kit` : rien hors de
   la route). En l'état, toute URL du kit rend la carte neutre. Il faut ajouter un `urlKit(format,
role, donnees)` testé contre la route.
2. **Cache d'un an sur le repli** (`route.ts:22`), comme au lot 0.
3. **Conflits** sur `logo.ts` et `photos.ts`.

Remarque à valider par Will : dans les formats verticaux (story 1080 × 1920, épingle), le texte
garde l'échelle de la largeur. Le titre occupe alors moins d'un quart de la hauteur, sur un grand
aplat encre. La plaquette annonce sa maquette « après validation » : ces formats ne sont donc pas
encore fidèles à une référence.

## 3741 · lot 4 · `feat/images-lot4-service-offre-evenement` : À CORRIGER

Route réelle : les 6 slugs rendent 200, de 113 à 155 Ko, avec un cache immuable légitime (contenu
fixe). Un slug inconnu rend 404 `no-store`. `imageObjectCarte` est complet (`name`, `caption`,
`width`, `height`, `encodingFormat`). Les titres font 8 mots au plus. La carte offre « guide » suit
la plaquette (objet encre incliné, soleil, cachet).

Bloquants :

1. **« Diagnostic » déborde de l'objet incliné** sur la carte `diagnostic-ia` (rendu regardé : le
   mot est coupé au bord droit de la carte encre). En cause : `src/lib/images/roles/offre.tsx:70`,
   où `fontSize: Math.round(58 * e)` est fixe alors que `regles.ts` accepte un objet de 24
   caractères. Il faut adapter la taille à la longueur, ou plafonner `objet`.
2. **Conflits** avec toutes les autres PR (`regles.ts`, `fixtures.ts`, `roles/*`, `logo.ts`,
   `photos.ts`).

À noter : l'alt de `/appel` (anglais désactivé) passe en français pour les deux langues, sans
effet tant que la version anglaise reste coupée. Le déplacement des anciennes images du Tour vers
`private/` est inoffensif.

## 3746 · lot 5 · `feat/images-lot5-fondateur` : À CORRIGER

Bloquants :

1. **Doublon d'un module existant.** `src/lib/images/photos-fondateur.ts:18-56` déclare
   `PhotoFondateur`, `PHOTOS_FONDATEUR` et `photoFondateurPour`, **les mêmes noms** que
   `src/lib/equipe/photo-fondateur.ts` (#3705, décision de Will : portraits AVIF figés, hachage par
   rendez-vous, « ne jamais renommer un `id` »). Les deux ont des contenus et des règles de
   rotation différents.

   Le nouveau module n'est **branché nulle part** (aucun import hors de son test). Il faut soit
   brancher le rôle `fondateur` sur la banque existante (en extrayant la liste dans un fichier sans
   `@/lib/brand`), soit renommer et justifier.

2. **Alt contradictoire pour la même photo.** Sur
   `axion-ia-williams-jullin-reunion-dirigeant.webp`, ce fichier écrit « échange avec **une
   dirigeante** » et `fixtures.ts` écrit « avec **un dirigeant** ».
3. **Portrait trop lourd.** `axion-ia-fondateur-williams-jullin-portrait-professionnel.jpg` pèse
   459 Ko et produit une carte de 553 Ko : c'est le bloquant 1 du lot 0.
4. **Conflits** sur `logo.ts` et `photos.ts`.

## 3747 · lot 7 · `feat/images-lot7-galerie` : À CORRIGER

La PR réécrit **669 binaires** de `public/images/` (webp, avif, vignettes) en cartes du système,
sous les mêmes slugs. Avant et après regardés sur 4 fichiers.

Bloquants :

1. **Le texte des images ne correspond plus à ce qu'elles montrent.** Les textes alternatifs, mots
   clés et légendes de la banque d'images (`prisma/seeds/image-bank/seed-images.ts`, base de
   production) décrivent les anciennes images. Par exemple, `…analyse-contrat-clauses-risque-68-pages…`
   (mots clés « IA analyse contrat clauses risque pages ») devient une carte « Tableaux de bord et
   suivi ». L'infographie « méthode d'audit en 5 étapes » devient une carte générique. La PR ne
   touche à aucun alt.

   Pour Google Images, c'est un alt mensonger à grande échelle, sur des URL déjà indexées.

2. **Doublons.** Des fichiers distincts deviennent la même image : `…paris-pme-startups…` et
   `…methode-5-etapes…` donnent tous deux « Auditer votre entreprise avec l'IA ». En cause, le repli
   par rubrique dans `src/lib/images/galerie.ts:65` et `:71`.
3. **Bandes ivoire.** `regenerer-galerie.ts:40` et `:50` font `fit: "contain"` sur fond ivoire :
   chaque image hors 16/9 (1536 × 1024, 1704 × 923…) reçoit des bandes. La plaquette n'en a pas.
4. **Décision produit avant code.** Remplacer toute la galerie d'illustrations par des cartes de
   texte change le site (les héros et les articles utilisent ces fichiers). Il faut une décision de
   Will sur le périmètre, puis régénérer **avec** les alts.
5. **Conflits** sur `logo.ts` et `photos.ts`.

## 3739 · lot 3 (articles) et 3745 · lot 2 (villes) : non relues, CI rouge

La consigne ne les fait relire que si la CI est verte. Causes du rouge relevées dans les journaux :

- **3739** : `src/lib/images/__tests__/rendu.spec.ts`, « format story : dimensions exactes »,
  durée au-delà de 2 000 ms (Gate A couverture, morceau 3/4). C'est le bloquant 3 du lot 0, pas un
  défaut du lot 3.
- **3745** : la même durée de `rendu.spec.ts` (morceau 3/4), **et**
  `tests/unit/ci/rgpd-les-suppressions-ne-font-que-baisser.spec.ts` (cliquet 39-5 dépassé,
  morceau 1/4). Le correctif « caches sans `.delete(` » appliqué aux six autres branches manque ici.

Après rebase sur le lot 0 corrigé, les deux devraient repasser au vert. Elles restent en conflit
avec toutes les autres (`regles.ts`, `roles/ville.tsx`, `roles/article.tsx`, `charte.ts`).

## Environnement

- `pnpm install` non relancé ; `pnpm-lock.yaml` non touché (branche partie de `main`).
- Aucun fichier de code modifié ; seul ce fichier est ajouté.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
