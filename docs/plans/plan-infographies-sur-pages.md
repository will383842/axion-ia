# Plan : les images d'épingle sur les pages du site

> Plan d'exécution, 02/12/2026. Document seul : aucune ligne de code n'est modifiée par cette PR.
> Décision de Will du 02/12/2026 : chaque image d'épingle Pinterest (les 38 existantes et toutes
> les suivantes) apparaît **automatiquement, sans saisie à la main**, sur la page du site que
> l'épingle vise.
> Code lu : `main` du site au commit `c91caec1`, `master` du Studio au commit `7a49c99`.

## 0. En bref

1. **Le Studio pousse, le site reçoit.** Le site n'appelle jamais le Studio, comme pour les
   vidéos (ADR Studio 0016). Le Studio envoie un `POST` signé (HMAC v1, le même contrat que
   `/api/interne/videos`) à une nouvelle route du site, `/api/interne/epingles`. Il y a aussi un
   `DELETE` pour retirer une image.
2. **L'image est hébergée sur axion-ia.com.** Le site télécharge l'image une seule fois par le
   relais signé du Studio, vérifie son empreinte, puis la range dans la **banque d'images**
   (`ImageAsset`, chaîne Sharp, volume `/var/data/image-bank`). Elle est ensuite servie par
   `https://axion-ia.com/image-bank/<uuid>/image-lg.webp?v=<empreinte>`. Pas de nouveau bucket,
   pas de CDN du Studio.
3. **Un seul composant serveur, `InfographiesDeLaPage`, sans JavaScript client.** Il est placé
   en bas des pages visées (secteurs, blog, implémentation) et rend `<figure><img loading="lazy"
width height>` avec une légende et un JSON-LD `ImageObject` complet.
4. **Le sitemap `sitemaps/images-fr.xml` gagne une branche « épingles ».** Elle rend
   `<loc>` = la page visée et `<image:loc>` = l'image sur axion-ia.com.
5. **Le contrôle avant départ (PR Studio #2025) vérifie la présence de CETTE image sur la page**
   grâce à un marqueur stable, `data-epingle="<clé>"`.
6. **Découpage : 4 PR site et 4 PR Studio**, toutes courtes, chacune derrière un interrupteur
   éteint par défaut.

---

## 1. Ce que le code fait aujourd'hui (constats)

### Côté site (`will383842/axion-ia`)

| Sujet                                    | Constat                                                                                                                                                                                                                                                                                                             | Où                                                                                                                                       |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Banque d'images                          | Modèle `ImageAsset` avec ses traductions (`alt` 255 car., `caption` 500 car.). Licence CC BY 4.0 par défaut, chaîne Sharp (variantes WebP/AVIF, EXIF retiré). Le champ `subjectOfUrl` existe mais ne pointe que vers `/fr/implementations/...` (au pluriel, donc faux) et aucune page ne s'en sert.                 | `prisma/schema.prisma` ~l. 3702-3853, `src/server/image-bank/services/image-import.service.ts`, `image-taxonomy-detector.service.ts:360` |
| Fichiers                                 | Volume `/var/data/image-bank`, servi par la route `src/app/image-bank/[id]/[file]/route.ts` (variantes autorisées seulement, cache immuable si `?v=`). Le volume est déclaré dans Coolify, pas dans le dépôt (ADR 0042).                                                                                            | `src/server/image-bank/utils/paths.ts`                                                                                                   |
| Import                                   | Seulement par session admin (`/api/image-bank/import`, puis une tâche BullMQ du worker). **Aucune entrée de machine à machine.**                                                                                                                                                                                    | `src/app/api/image-bank/import/route.ts`                                                                                                 |
| Contrat signé déjà en place              | HMAC v1 : `v1\n<ts>\n<nonce>\n<MÉTHODE>\n<chemin>\n<sha256(corps)>`, fenêtre de 300 s, journal des nonces, secret courant + secret précédent, porte commune `controlerEntree`. Suites dans `after()` : `revalidatePath`, purge Cloudflare, IndexNow.                                                                | `src/server/videos/signature.ts`, `entree.ts`, `reception.ts`, `apres-publication.ts`                                                    |
| Sitemap images FR                        | `<loc>` = la page de galerie `/fr/galerie/<slug>`, filtrée par `isGalleryPageIndexable`. `force-dynamic`, revalidation toutes les 3600 s, XML vide pendant le build.                                                                                                                                                | `src/app/sitemaps/images-fr.xml/route.ts`                                                                                                |
| Modèle « image listée sur sa page hôte » | `sitemap-images-services.xml` lit le manifeste statique `PAGE_IMAGES_MANIFEST`. Ce manifeste est du code statique, donc il ne convient pas à des épingles qui arrivent au fil de l'eau.                                                                                                                             | `src/lib/seo/page-images.ts`                                                                                                             |
| JSON-LD image                            | `buildImageObjectJsonLd` (`src/lib/seo.ts` ~l. 2382) et `buildImageGraphJsonLd` (~l. 2455). La personne `FOUNDER_PERSON_ID` est déjà déclarée.                                                                                                                                                                      | `src/lib/seo.ts`, `src/lib/brand.ts`                                                                                                     |
| Pages visées                             | `/fr/secteurs/[secteur]` : ISR 3600. `/fr/blog/[slug]` : ISR 3600, **deux rendus** (gabarits V2 et ancien rendu). `/fr/implementation/<8 sous-pages>` : pied commun `ImplementationSubPageExtras`, mais **aucun `revalidate`**, donc ces pages sont statiques au build, quand la base est un bouchon qui rend `[]`. | voir § 3                                                                                                                                 |
| CSP                                      | `img-src 'self' data: blob: https:` : une image servie par axion-ia.com passe partout.                                                                                                                                                                                                                              | `src/lib/csp.ts:275`                                                                                                                     |

### Côté Studio (`will383842/studio-axion-ia-public`, dépôt **public**)

| Sujet                 | Constat                                                                                                                                                                                                                                                                                              | Où                                                                           |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Données               | Pas de Prisma : une seule table `documents(collection, id, data jsonb)`. Les collections qui nous concernent sont `visuels`, `publications`, `creneauxEditoriaux`, `fichiers` et `parametres`.                                                                                                       | `src/donnees/postgres/index.ts`                                              |
| Épingle               | Un `Visuel` de `famille: "epingle"` porte `epingle { titre, lien, texteAlternatif, image { cle, largeur, hauteur, mime, sha256, taille } }`. La clé stable vient de `cleEpingle` : `ep2-<sha(lien normalisé \| sha image)>`.                                                                         | `src/domaine/visuels/visuel.ts:23`, `src/domaine/epingles/cle-epingle.ts:31` |
| Origines des épingles | (a) import d'un lot JSON (`importer-epingles`, `import-lot.ts`) ; (b) épingles d'articles automatiques (`epingles-articles-auto.ts`, image 1000×1500 rendue par `TableauEpingleArticle`) ; (c) épingles tirées d'une vidéo ; (d) publications **rapatriées de Zernio**, qui n'ont ni visuel ni lien. | `src/services/epingles/*`, `src/domaine/rapatriement-zernio.ts`              |
| Stockage              | R2 **privé**, lu par URL signée. Un relais public à jeton existe : `/api/medias-publics/<jeton>/image.png\|image.jpg`, sans WebP. Le bucket public `axion-ia.com/medias/*` prévu pour les vidéos **n'est pas encore branché** (`stockagePublicFacticeCourant`).                                      | `src/fournisseurs/r2/stockage.ts`, `src/services/relais-medias.ts`           |
| Client du site        | Signature, transport (délai de 10 s, `redirect: "error"`) et lecture des erreurs 401/409/410/422/503 sont déjà écrits, ainsi qu'un site simulé pour les tests.                                                                                                                                       | `src/fournisseurs/site/{signature,http,fournisseur,simulation}.ts`           |
| Garde-fous de contenu | `contientPrix` et les mots interdits. `MOTIF_PHOTO_FONDATEUR` repère les épingles « photo du fondateur », mais ne sert aujourd'hui qu'à varier les épingles d'un jour à l'autre, **pas à bloquer**. Il n'existe aucune détection de visage ou de client sur les images.                              | `src/domaine/epingles/prix.ts`, `genre-epingle.ts`                           |
| Statuts               | Le passage à `publiee` se fait par le suivi Zernio (`synchroniserEtatsZernio`, `suivrePublicationConfirmee`). **Aucun crochet n'existe vers le site.**                                                                                                                                               | `src/services/zernio.ts:575`, `:280`                                         |
| Tâches de fond        | Une boucle de 5 s sous verrou Postgres (`boucle.ts`, `lancerAnnexe`) et une tâche quotidienne (`veille.ts`). Pas de BullMQ.                                                                                                                                                                          | `src/services/boucle.ts`                                                     |

---

## 2. Le transfert Studio → site (schéma)

### 2.1 Trois options pesées

| Option                                                                                                                                           | Sécurité                                                                                                                                                                                                                 | Vie privée                                                                     | Idempotence                                                 | Panne d'un côté                                                                     | Verdict                                                                                                                                                                                                                 |
| ------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------ | ----------------------------------------------------------- | ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A. Flux JSON public publié par le Studio, lu par le site**                                                                                     | Il faut ouvrir une route publique sur le Studio, alors que tout y est derrière une session. Le site devient client du Studio, ce qui va contre l'ADR 0016.                                                               | Tout ce qui est dans le flux est lisible par n'importe qui.                    | Facile, par la clé.                                         | Studio en panne : le site garde son dernier état. Site en panne : rien n'est perdu. | ❌ Écarté : il expose et il inverse le sens établi.                                                                                                                                                                     |
| **B. Dépôt de fichiers sur un bucket public `axion-ia.com/medias/epingles/`, puis POST des métadonnées** (le schéma des vidéos)                  | Bon.                                                                                                                                                                                                                     | Bon.                                                                           | Bon, avec des clés versionnées par contenu.                 | Bon.                                                                                | ⏸ Repoussé : il **dépend d'un bucket public qui n'existe pas encore** (action du fondateur, toujours en attente pour les vidéos). Les images ne profiteraient pas non plus de la chaîne Sharp (AVIF/WebP, EXIF retiré). |
| **C. POST signé des métadonnées et d'une URL de relais à usage court ; le site télécharge l'image une fois et la range dans sa banque d'images** | Bon : HMAC v1 déjà éprouvé. Le site ne télécharge que depuis un hôte **figé** (`studio.axion-ia.com`, chemin `/api/medias-publics/`), sans redirection, avec un plafond de taille et une vérification du sha256 annoncé. | Bon : les EXIF sont retirés par Sharp, plus les gardes des deux côtés (§ 2.4). | Clé `cle` + `sha256` : un même envoi rejoué ne change rien. | Voir § 2.5.                                                                         | ✅ **Recommandé.** Rien de nouveau à installer, et l'image est sur axion-ia.com.                                                                                                                                        |

### 2.2 Le contrat (option C)

`POST https://axion-ia.com/api/interne/epingles`, en-têtes HMAC v1. Secret propre :
`EPINGLES_STUDIO_HMAC_SECRET` (+ `_PRECEDENT`) côté site et `SITE_EPINGLES_SECRET` côté Studio.
**On ne réutilise pas** le secret des vidéos ni celui des guides : un secret par usage, pour
pouvoir en révoquer un seul.

```json
{
  "version": 1,
  "cle": "ep2-3f9a…",
  "chemin": "/fr/secteurs/btp",
  "image": {
    "url": "https://studio.axion-ia.com/api/medias-publics/<jeton>/image.png",
    "sha256": "…64 hex…",
    "largeur": 1000,
    "hauteur": 1500,
    "mime": "image/png",
    "taille": 412345
  },
  "texteAlternatif": "Infographie verticale … (80 à 500 caractères, en français, décrit le visuel)",
  "legende": "Titre de l'épingle (10 à 160 caractères)",
  "titre": "Titre de l'épingle",
  "creeLe": "2026-12-02T10:00:00Z"
}
```

`DELETE https://axion-ia.com/api/interne/epingles` avec le corps `{ "version": 1, "cle": "ep2-…" }`.

**Règles du site** (réponses lues par `src/fournisseurs/site/fournisseur.ts`, déjà écrit) :

| Cas                                                                                                                                                                                                                            | Réponse                                                                                                          |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| Interrupteur `EPINGLES_SUR_PAGES_ENABLED` différent de `"true"`, secret absent, ou base bouchon `stub.invalid`                                                                                                                 | 503                                                                                                              |
| Signature fausse, hors fenêtre ou nonce déjà vu                                                                                                                                                                                | 401                                                                                                              |
| `chemin` hors des pages qui portent l'emplacement (liste `ROUTES_AVEC_INFOGRAPHIES`, § 3.2), page inconnue, `chemin` hors `/fr/`, ou paramètres dans le chemin                                                                 | 422 « page sans emplacement »                                                                                    |
| Texte alternatif hors 80 à 500 caractères, texte anglais (`altEstAnglais`, apporté par la PR #2698), prix (même motif que `contientPrix`), mot interdit, ou image hors bornes (2:3 ±1 %, largeur ≥ 1000, ≤ 20 Mo, PNG ou JPEG) | 422 avec le motif en français                                                                                    |
| Même `cle` et même `sha256` déjà reçus                                                                                                                                                                                         | 200 `{ "etat": "deja-recu" }`, sans téléchargement ni écriture                                                   |
| Même `cle` avec un nouveau `sha256` (image refaite)                                                                                                                                                                            | nouvelle version : nouvel `ImageAsset`, l'ancien est retiré **après** que le nouveau est rangé                   |
| Même `cle` avec un autre `chemin` (lien corrigé)                                                                                                                                                                               | l'image change de page, et les deux pages sont revalidées                                                        |
| Téléchargement du relais en échec (délai de 10 s, 4xx/5xx, sha différent)                                                                                                                                                      | 502 « image non récupérée » ; le Studio réessaie                                                                 |
| Succès                                                                                                                                                                                                                         | 201 `{ "etat": "publie", "url": "https://axion-ia.com/image-bank/<uuid>/image-lg.webp?v=…", "chemin": "/fr/…" }` |

Le téléchargement et Sharp tournent **dans la route, en synchrone**, comme pour les vidéos.
Une image de 1000×1500 se traite en 1 à 2 s. On **ne crée pas** de tâche BullMQ : une nouvelle
forme de tâche ouvrirait le risque de décalage entre l'app et le worker décrit dans
`AGENTS.md` (§ « DEUX conteneurs »), et on n'en a pas besoin.

### 2.3 Les données côté site (migration additive)

Une nouvelle table `EpingleSurPage`, plutôt que de détourner `subjectOfUrl` : ce champ a déjà
un autre sens, et la galerie s'en sert pour son JSON-LD.

```
model EpingleSurPage {
  id            String    @id @default(cuid())
  cle           String    @unique           // ep2-…, clé du Studio
  chemin        String    @db.VarChar(300)  // /fr/secteurs/btp
  imageAssetId  String                       // FK ImageAsset (fichiers, largeur, hauteur, licence)
  sha256        String    @db.Char(64)
  texteAlt      String    @db.VarChar(500)
  legende       String    @db.VarChar(160)
  ordre         Int       @default(0)
  recueLe       DateTime  @default(now())
  retireeLe     DateTime?
  @@index([chemin, retireeLe])
}
model EpingleReception { nonce String @id; recueLe DateTime @default(now()) } // journal des nonces, comme SiteVideoReception
```

Toutes les colonnes nouvelles sont nullables ou ont une valeur par défaut : c'est la règle
symétrique app↔worker. Le worker ne lit pas cette table.

`ImageAsset` est créé avec `sourceType = "epingle"`, `licenseType = "cc-by-4.0"`,
`copyrightHolder = "Axion-IA"`, `isActive = true`, une traduction FR (`alt`, `caption`), et
**sans publication dans la galerie** : `publishedAt` reste `null`, sauf décision contraire de
Will (§ 6). La galerie et le sitemap de la galerie, filtrés sur `publishedAt`, ne changent donc pas.

**Prérequis à vérifier en production avant la PR S-2** (impossible depuis la CI) :
`curl -sI https://axion-ia.com/image-bank/<uuid>/image-lg.webp` doit répondre 200
`image/webp` (ADR 0042), et le conteneur **app** doit monter `/var/data/image-bank` en
écriture. Si ce n'est pas le cas, il faut d'abord l'action Coolify.

### 2.4 Vie privée : jamais de visage ni de voix de Will, de client ou de prix

Il y a deux barrières, l'une dans le Studio, l'autre dans le site. Aucune ne demande de saisie
image par image.

**Studio, avant tout envoi** (module pur `src/domaine/epingles/eligible-site.ts`) :

- **Seules les images partent.** Jamais de vidéo, donc jamais de voix. Les épingles tirées
  d'une vidéo (`epingle.video` présent) sont exclues.
- **Exclusion automatique des photos de personnes.** Le genre `photo-fondateur`
  (`MOTIF_PHOTO_FONDATEUR`, `genre-epingle.ts`) devient une **exclusion**. Un lot importé doit
  porter, **une fois par lot** et non une fois par image, le champ facultatif
  `"surSite": "infographie-sans-personne"` dans le format JSON v1 (`format-lot.ts`, champ
  ajouté de façon rétrocompatible). Sans ce champ, l'épingle reste sur Pinterest et ne va pas
  sur le site. Les épingles d'articles automatiques (`TableauEpingleArticle` : texte seul,
  aucune photo) sont éligibles d'office.
- `contientPrix` et les mots interdits sont repassés sur le texte alternatif, la légende et le
  titre.
- Statut du visuel `valide`, `programme` ou `publie`, et jamais en corbeille.
- Lien qui passe `lienDuSite` et `lienPageVide`, réduit à son chemin (les `utm_*` sont retirés
  par `normaliserLienEpingle`).

**Site, à la réception** : les mêmes motifs de prix et de mots interdits (copie locale, testée
sur les mêmes exemples), le contrôle d'anglais, le retrait des EXIF (les coordonnées GPS
disparaissent avec Sharp) et les bornes de l'image.

⚠️ **Limite assumée** : aucun des deux côtés ne sait « voir » un visage dans une image. La
garantie repose sur l'origine de l'image (une infographie rendue par le Studio, ou un lot
déclaré sans personne). Ce point est une décision de Will (§ 6, D3).

Le dépôt Studio étant public, **aucune donnée réelle** (clé, URL d'épingle, nom de client)
n'entre dans le code, les tests ou la documentation : les tests utilisent des épingles
fictives.

### 2.5 Panne d'un des deux côtés, idempotence

- **Une file d'envoi côté Studio**, collection `envoisEpinglesSite` :
  `{ cle, action: "publier" | "retirer", sha256, chemin, etat: a_envoyer | envoye | refuse | echec, essais, prochainEssai, dernierMotif }`.
  Un tour `tourEpinglesSite` passe par `lancerAnnexe` (toutes les 5 min, au plus 10 envois par
  tour). Les nouveaux essais s'espacent : 1 min, 5 min, 30 min, 2 h, puis 6 h, jusqu'à 20 essais.
  - Un 401, 409 ou 422 donne `refuse`, sans nouvel essai, et le motif s'affiche dans la fiche
    de l'épingle.
  - Un 503, 502, 5xx ou un délai dépassé donne un nouvel essai.
- **Site en panne ou en déploiement** : les envois attendent dans la file et rien n'est perdu.
  Les épingles partent quand même sur Pinterest ; seul le contrôle avant départ avertit (§ 4.5).
- **Studio en panne** : le site garde ce qu'il a, en base et sur le volume. Les pages
  continuent d'afficher les images.
- **Rejeu** : la même `cle` avec le même `sha256` répond 200 `deja-recu`. Le nonce empêche le
  rejeu d'une même requête, et la clé empêche le doublon d'une même image.
- **Retour en arrière du site** : la table est additive, donc l'ancien code l'ignore et les
  images ne s'affichent plus, sans erreur. Si l'on éteint `EPINGLES_SUR_PAGES_ENABLED`, le
  composant ne rend rien et la route répond 503.
- **Après chaque mise en ligne du site** : les pages ISR sont rendues au build avec la base
  bouchon, donc **sans image**, puis se remplissent à la revalidation suivante (≤ 1 h). Pour ne
  pas perdre les images une heure à chaque créneau, le job `warm` du workflow de déploiement
  appelle déjà les pages. Il suffit d'y ajouter les chemins portés par `EpingleSurPage`, ou que
  le composant lise la base à la requête (§ 3.1, choix retenu).

### 2.6 Quand le Studio envoie-t-il ?

**À la validation de l'épingle**, et non à sa publication sur Pinterest : il faut que l'image
soit sur la page **avant** que l'épingle parte, pour que le contrôle avant départ puisse la
voir. Les points d'appel sont :

- `validerLot` (`import-lot.ts`), juste après `programmerVisuel` ;
- la validation au calendrier (`valider-entree.ts`) ;
- le passage d'un visuel en corbeille, ou en `echec_envoi` définitif, met en file un `retirer` ;
- une modification du lien ou de l'image d'un visuel déjà envoyé remet un `publier` en file.

---

## 3. Le composant du site et les pages concernées

### 3.1 `InfographiesDeLaPage` (composant serveur, zéro JavaScript client)

Fichier : `src/components/epingles/InfographiesDeLaPage.tsx`, **sans `"use client"`**.

```tsx
// Lecture : prisma.epingleSurPage.findMany({ where: { chemin, retireeLe: null }, include: { imageAsset } })
// mise en cache par unstable_cache, étiquette `epingles-page:${chemin}` (revalidateTag à la réception).
<section aria-labelledby="infographies-titre" className="…">
  <h2 id="infographies-titre">Infographies</h2>
  <figure data-epingle={cle}>
    <img
      src="https://axion-ia.com/image-bank/<uuid>/image-lg.webp?v=<sha12>"
      srcSet="…image-md.webp 768w, …image-lg.webp 1200w"
      sizes="(max-width: 768px) 100vw, 480px"
      width={1000}
      height={1500}
      loading="lazy"
      decoding="async"
      alt={texteAlt}
    />
    <figcaption>{legende} · Infographie Axion-IA, Williams Jullin, licence CC BY 4.0</figcaption>
  </figure>
  <JsonLd data={imageObject} />
</section>
```

- `<img>` natif, sans `next/image` : aucun chargeur client, et des attributs exactement
  connus (ce qu'exige le contrôle). Les dimensions `width` et `height` sont celles de
  l'`ImageAsset`, donc le ratio est réservé et le **CLS vaut 0**.
- Jamais de `priority`, jamais de `fetchPriority="high"`, jamais de préchargement.
- Rien n'est rendu (pas même le `<h2>`) s'il n'y a aucune image, si l'interrupteur est éteint,
  si la base est le bouchon, ou en cas d'erreur de lecture (attrapée, journalisée, jamais
  propagée à la page).
- Au plus **4 images par page**, les plus récentes. Au-delà, elles restent dans le sitemap
  images mais ne sont pas affichées (décision de Will, § 6, D5).
- Le bloc est placé **en bas de page, avant le dernier appel à l'action**, toujours sous la
  ligne de flottaison.

### 3.2 Pages concernées et emplacement

| Route                                                                                                          | Emplacement                                                                                                                                           | Rendu                     | Ce qu'il faut ajouter                                                                                                         |
| -------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `/fr/secteurs/[secteur]`                                                                                       | avant la FAQ (vers l. 455, après « Qui vous accompagne »)                                                                                             | ISR 3600                  | rien de plus                                                                                                                  |
| `/fr/blog/[slug]`                                                                                              | ancien rendu : après `ArticleSources`, avant `SuggestedContent` ; gabarits V2 : prop `infographies` passée à `ArticleGabarit`, rendue au même endroit | ISR 3600, `dynamicParams` | **les deux rendus**, et un test pour chacun                                                                                   |
| `/fr/implementation/{agents,chatbot,crm-erp,documents,ia-custom,integrations,no-code,processus,structuration}` | dans `ImplementationSubPageExtras` (pied commun déjà documenté)                                                                                       | **statique au build**     | `export const revalidate = 3600` sur les 9 pages (ne change pas le JS), sinon le bloc reste vide jusqu'au déploiement suivant |
| `/fr/journee-ia` (une épingle sur quatre y renvoie, `epingles-articles-auto.ts`)                               | avant le CTA final                                                                                                                                    | à vérifier dans la PR     | idem si la page est statique                                                                                                  |
| Autres chemins visés par les 38 épingles existantes                                                            | à lister par la PR St-4 en mode essai (§ 4)                                                                                                           | —                         | une ligne par route dans `ROUTES_AVEC_INFOGRAPHIES` et le composant posé                                                      |

`src/server/epingles/routes-avec-infographies.ts` déclare la liste des motifs de routes. Un
test lit chaque `page.tsx` correspondant et **échoue si le composant n'y est pas importé**.
Un `chemin` reçu hors de cette liste répond 422 : ainsi une page sans emplacement est connue
du Studio, au lieu d'une image envoyée qui n'apparaîtrait jamais.

### 3.3 Impact Web Vitals (mesurable)

| Seuil                              | Effet attendu                                                                               | Comment on le mesure                                                                                                                                                                                                                                                   |
| ---------------------------------- | ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| First Load JS ≤ 75 KB gz par route | **+0 octet** : composant serveur, aucun import client                                       | `pnpm bundle:check` (bloquant) : public 265 KB inchangé. Plus un test `infographies-sans-js-client.spec.ts` qui refuse `"use client"`, `next/image` et tout `useEffect` dans `src/components/epingles/**`.                                                             |
| LCP ≤ 1 800 ms                     | inchangé : l'image est sous la ligne de flottaison, en `lazy`, sans préchargement           | un test refuse `priority`, `fetchPriority` et `preload`. Le `lhci` post-déploiement mesure 5 URL : y ajouter **une page secteur qui porte une épingle**, lue en médiane sur 3 passages (règle d'`AGENTS.md` : le temps se lit en médiane, jamais sur une seule passe). |
| CLS = 0                            | inchangé : `width` et `height` sont toujours présents, et rien n'est injecté après le rendu | un test refuse un `<img>` sans `width` ou `height` dans le composant, et le `lhci` post-déploiement contrôle le CLS.                                                                                                                                                   |
| INP ≤ 100 ms                       | inchangé (aucun gestionnaire d'événement)                                                   | —                                                                                                                                                                                                                                                                      |
| Poids HTML                         | environ +1,5 Ko par image (balise et JSON-LD), au plus 4 images                             | lecture d'une page avant et après en préproduction                                                                                                                                                                                                                     |

---

## 4. Sitemap images et JSON-LD

### 4.1 JSON-LD `ImageObject` (un par image affichée)

Nouveau constructeur `buildEpingleImageObject` dans `src/lib/seo/epingle-image.ts`. Il réutilise
les constantes de `src/lib/seo.ts` et **ne modifie pas** `buildImageObjectJsonLd`, que la PR
#2698 touche.

```json
{
  "@context": "https://schema.org",
  "@type": "ImageObject",
  "@id": "https://axion-ia.com/fr/secteurs/btp#infographie-ep2-3f9a",
  "contentUrl": "https://axion-ia.com/image-bank/<uuid>/image-lg.webp?v=<sha12>",
  "url": "https://axion-ia.com/image-bank/<uuid>/image-lg.webp?v=<sha12>",
  "width": 1000,
  "height": 1500,
  "encodingFormat": "image/webp",
  "caption": "<légende>",
  "description": "<texte alternatif>",
  "inLanguage": "fr",
  "license": "https://creativecommons.org/licenses/by/4.0/",
  "acquireLicensePage": "https://axion-ia.com/fr/conditions-generales",
  "creditText": "Axion-IA — Williams Jullin",
  "copyrightNotice": "© 2026 Axion-IA",
  "author": { "@type": "Person", "@id": "<FOUNDER_PERSON_ID>", "name": "Williams Jullin" },
  "creator": { "@type": "Person", "@id": "<FOUNDER_PERSON_ID>", "name": "Williams Jullin" },
  "copyrightHolder": { "@id": "https://axion-ia.com/#organization" },
  "uploadDate": "<recueLe ISO>",
  "isPartOf": { "@id": "https://axion-ia.com/fr/secteurs/btp" }
}
```

Chaque bloc doit être **lisible seul** : c'est la règle 5 du contrôle #2025, d'où un `@context`
dans chaque bloc. On garde les `width` et `height` en nombres, ce que lit le contrôle #2025
(`o[k] !== undefined`). Le `name` et l'`@id` de la personne viennent de `FOUNDER` et
`FOUNDER_PERSON_ID` (`src/lib/brand.ts`), jamais écrits en dur.

### 4.2 `sitemaps/images-fr.xml`

Dans `src/app/sitemaps/images-fr.xml/route.ts`, on ajoute une **deuxième source** après les
pages de galerie (fonction pure `entreesEpinglesSitemap(lignes)` dans
`src/server/epingles/sitemap.ts`) :

```xml
<url>
  <loc>https://axion-ia.com/fr/secteurs/btp</loc>
  <image:image>
    <image:loc>https://axion-ia.com/image-bank/<uuid>/image-lg.webp?v=<sha12></image:loc>
    <image:title><![CDATA[<légende>]]></image:title>
    <image:caption><![CDATA[<texte alternatif>]]></image:caption>
    <image:license>https://creativecommons.org/licenses/by/4.0/</image:license>
  </image:image>
  <!-- jusqu'à 1000 images par <url> ; on reste sous 4 -->
</url>
```

- On regroupe par `chemin`, avec **un seul `<url>` par page** dans ce fichier.
- On ne liste que les pages indexables : `chemin` dans `ROUTES_AVEC_INFOGRAPHIES`, sans
  noindex connu, et hors des pages secteur × prestation vides que la PR #2694 redirige en 301
  (même liste `lienPageVide`).
- On garde le même comportement au build : XML sans la branche si la base est `stub.invalid`,
  repli vide sur erreur.
- Revalidation : la réception appelle `revalidatePath("/sitemaps/images-fr.xml")`, en plus des
  3600 s actuelles.
- `sitemap-index.xml` est inchangé, car `images-fr` y est déjà toujours listé.
- Les tests `sitemap-hygiene.spec.ts` (prédicat `isGalleryPageIndexable` partagé) restent verts :
  la branche épingles a son propre prédicat, documenté dans le test.

### 4.3 Suites après réception (dans `after()`, comme les vidéos)

On appelle `revalidateTag("epingles-page:<chemin>")`, `revalidatePath(<chemin>)` et
`revalidatePath("/sitemaps/images-fr.xml")`, puis la purge Cloudflare de ces trois URL
(`revalidateAndPurge`) et IndexNow pour la page. En cas d'échec, on journalise sans annuler la
réception : l'ISR rattrape en au plus 1 h.

### 4.4 Ce que la page doit montrer pour être « conforme »

Il faut un `<figure data-epingle="<clé>">` contenant un `<img>` dont le `src` contient
`/image-bank/`, avec `width`, `height`, `loading="lazy"` et un `alt` de 80 à 500 caractères, plus un
`<figcaption>`. Le JSON-LD doit avoir un `ImageObject` dont l'`@id` finit par
`#infographie-<clé>`.

### 4.5 Branchement sur le contrôle avant départ (PR Studio #2025)

La règle 12 de #2025 cherche aujourd'hui « une image avec un alt français » et « un
ImageObject complet » **quelconques** sur la page. Il faut ajouter la règle **12 bis :
l'image de CETTE épingle est sur la page** :

- trouver dans le `<main>` un élément `data-epingle="<cle>"` contenant un `<img>` aux attributs
  du § 4.4 ;
- trouver un `ImageObject` dont l'`@id` finit par `#infographie-<cle>` et qui porte
  `contentUrl`, `width`, `height`, `caption`, `license`, `creditText` et `author` ;
- en option, si les sitemaps ont été lus, trouver dans `images-fr.xml` le `<loc>` de la page
  avec l'`<image:loc>` de l'épingle.

Gravité : **avertissement** au départ, puis **bloquant** derrière un interrupteur
`publication.controle_epingle_image_sur_page_bloquant`, éteint par défaut et allumé par Will
quand le rattrapage des 38 est fait (§ 6, D6). En cas de doute réseau (règle commune de
#2025), on n'émet qu'un avertissement, jamais un blocage.

---

## 5. Découpage en PR courtes

Ordre : **S = site** (`axion-ia`, branche depuis `main`), **St = Studio** (branche depuis
`master`). Chaque PR est ouverte en brouillon pendant le travail, puis passée en « prête » une
seule fois (règle CI-LOT1). Elle commence par un test rouge, nomme ce test dans sa
description, et ne fusionne pas sans relecture.

| #        | Dépôt  | Contenu                                                                                                                                                                                                                                                                                                                                                  | Tests qui rougissent d'abord                                                                                                                                                                                                                                                                                                                                                     | Relecteur                                                                                               | Retour arrière                                                                              |
| -------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| **S-1**  | site   | Migration additive `EpingleSurPage` et `EpingleReception`. Contrat pur `src/server/epingles/contrat.ts` (schéma Zod du corps, bornes, motifs de prix et d'anglais, `ROUTES_AVEC_INFOGRAPHIES`). Copie JSON du contrat dans `docs/epingles/contrat/` (exemples valides et invalides, sans donnée réelle).                                                 | `tests/unit/epingles/contrat.spec.ts` (bornes du texte alternatif, chemin hors liste, prix, anglais, ratio) ; `routes-avec-infographies.spec.ts` (rouge tant que le composant n'est pas posé, donc marqué `todo` jusqu'à S-3)                                                                                                                                                    | **Opus** (données, migration)                                                                           | migration additive : on laisse la table vide, on ne revient jamais en arrière par un `DROP` |
| **S-2**  | site   | Route `POST/DELETE /api/interne/epingles`, réutilisant `controlerEntree` (HMAC v1). Téléchargement borné depuis l'hôte figé du relais (sans redirection, ≤ 20 Mo, sha256 vérifié), import par `ImageImportService` en synchrone, idempotence, suites `after()`. Interrupteur `EPINGLES_SUR_PAGES_ENABLED` éteint.                                        | `tests/unit/epingles/reception.spec.ts` : 401 signature fausse, 401 nonce rejoué, 503 interrupteur éteint, 503 bouchon, 422 hôte de relais autre que celui attendu (SSRF), 502 sha différent, 200 `deja-recu`, changement de page qui revalide les deux chemins, `DELETE` qui pose `retireeLe`                                                                                   | **Opus** (sécurité : SSRF, signature, écriture disque)                                                  | variable d'environnement éteinte : 503                                                      |
| **S-3**  | site   | Composant `InfographiesDeLaPage`, constructeur `buildEpingleImageObject`, pose sur `secteurs/[secteur]`, sur les **deux** rendus de `blog/[slug]` et dans `ImplementationSubPageExtras`, plus `revalidate = 3600` sur les 9 sous-pages d'implémentation.                                                                                                 | `infographies-sans-js-client.spec.ts` (pas de `use client`, de `next/image`, de `priority` ni de `fetchPriority`) ; `infographies-rendu.spec.tsx` (img `lazy` avec width/height, figcaption, `data-epingle`, JSON-LD complet avec `author` Williams Jullin, rien rendu si vide ou interrupteur éteint) ; `routes-avec-infographies.spec.ts` (passe à vert) ; `pnpm bundle:check` | Sonnet (front), plus **Opus** pour le JSON-LD                                                           | retrait de l'import, ou interrupteur éteint : le composant ne rend rien                     |
| **S-4**  | site   | Branche épingles du sitemap `images-fr.xml` ; une page secteur qui porte une épingle ajoutée au `lhci` post-déploiement.                                                                                                                                                                                                                                 | `tests/unit/epingles/sitemap.spec.ts` (regroupement par page, `<loc>` = page visée, `image:loc` sur axion-ia.com, pages 301 exclues, XML inchangé au build) ; `sitemap-hygiene.spec.ts` toujours vert                                                                                                                                                                            | Sonnet                                                                                                  | on retire la branche, et le sitemap redevient celui de la galerie                           |
| **St-1** | Studio | Module pur `src/domaine/epingles/eligible-site.ts` (§ 2.4), champ facultatif `surSite` dans `format-lot.ts` (rétrocompatible), `MOTIF_PHOTO_FONDATEUR` qui exclut, et alt des épingles d'articles allongé à 80 caractères au moins (`texte-epingle-article.ts:104`, qui produit aujourd'hui une phrase trop courte).                                     | `tests/epingles/eligible-site.test.ts` : photo du fondateur exclue, vidéo exclue, lot sans `surSite` exclu, prix exclu, corbeille exclue, épingle d'article éligible ; `tests/pinterest/pr6-import-lot` toujours vert                                                                                                                                                            | **Opus** (vie privée)                                                                                   | module pur, sans effet tant que St-2 n'est pas branché                                      |
| **St-2** | Studio | Client `src/fournisseurs/site/epingles.ts` (réutilise signature et transport, plus le site simulé), collection `envoisEpinglesSite`, tour `tourEpinglesSite` dans `lancerAnnexe`, et paramètre `epingles.surSite` (éteint par défaut, sens direct, n'est allumé que par `true`).                                                                         | `tests/site-epingles/client.test.ts` (corps signé, jeton de relais, lecture 401/409/422/503) ; `file.test.ts` (essais espacés, `refuse` sans nouvel essai, idempotence du rejeu) ; `reseau-interdit` toujours actif                                                                                                                                                              | **Opus** (envoi, secret, interrupteur)                                                                  | `epingles.surSite` éteint : la file se remplit mais n'envoie rien                           |
| **St-3** | Studio | Branchements : mise en file à `validerLot`, à la validation au calendrier, à la corbeille et au changement de lien ou d'image. État visible dans la fiche de l'épingle (« sur le site », « en attente », « refusé : motif »).                                                                                                                            | `tests/site-epingles/branchements.test.ts` : chaque point met en file exactement un envoi, et rien n'est mis en file pour une épingle non éligible                                                                                                                                                                                                                               | Sonnet ; **Opus** si `zernio.ts` est touché (zone interdite : **ne pas le toucher**, brancher en amont) | interrupteur éteint                                                                         |
| **St-4** | Studio | Rattrapage des épingles existantes : action `rattraperEpinglesSurSite` avec un **mode essai** (liste des éligibles et des exclus avec leur motif, chemins sans emplacement), puis mise en file réelle sur action de Will. Règle **12 bis** dans le contrôle avant départ (après fusion de #2025), en avertissement, avec l'interrupteur bloquant éteint. | `tests/site-epingles/rattrapage.test.ts` (un essai n'écrit rien, une publication rapatriée de Zernio sans visuel est comptée « exclue : pas d'image ») ; `tests/controle-epingle-avant-depart.test.ts` (12 bis : absente = avertissement, présente = rien, bloquant si l'interrupteur est allumé)                                                                                | **Opus**                                                                                                | interrupteur éteint ; `DELETE` en masse possible par clé                                    |

**Ordre de fusion** : S-1 → S-2 → St-1 → St-2 → S-3 → S-4 → St-3 → St-4. Chaque côté est
inerte tant que l'autre n'est pas prêt, grâce aux interrupteurs. On n'allume rien avant que
les quatre PR site soient **en ligne** : un créneau de mise en ligne suit la fusion
(12 h, 17 h, 22 h…), donc une fusion seule ne suffit pas, il faut vérifier l'en-tête
`x-axion-build-sha`.

**Mise en route (actions de Will, dans cet ordre)** :

1. Vérifier le prérequis du volume (§ 2.3).
2. Poser les secrets des deux côtés.
3. Allumer `EPINGLES_SUR_PAGES_ENABLED=true` sur l'app seulement (le worker n'en a pas besoin).
4. Allumer `epingles.surSite`.
5. Lancer le rattrapage en mode essai, lire la liste, puis le lancer en réel.
6. Après 7 jours sans refus inattendu, allumer la règle 12 bis en bloquant.

**Retour arrière global** : éteindre `epingles.surSite` (plus rien ne part) puis
`EPINGLES_SUR_PAGES_ENABLED` (plus rien ne s'affiche, la route répond 503). Les images
restent sur le volume, inertes. Rien n'est à défaire en base.

---

## 6. Risques de conflit avec les PR ouvertes

| PR                                                                                     | Ce qu'elle touche                                                                                                                                                                         | Risque                                                                                                                           | Conduite                                                                                                                                                                                   |
| -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **site #2694** (301 des pages secteur × prestation vides)                              | `secteurs/[secteur]/page.tsx`, `secteurs/[secteur]/[activite]/page.tsx`, `sitemap.ts`, `next.config.ts`                                                                                   | **Moyen** sur `secteurs/[secteur]/page.tsx` (S-3). Sur le fond, une épingle qui vise une page 301 doit être refusée (422).       | Fusionner #2694 **avant** S-3. S-1 réutilise la même définition de « page vide » ; on n'en fait pas une copie qui divergerait.                                                             |
| **site #2698** (qualité des pages cibles : H1, JSON-LD image, FAQPage, sitemap images) | `blog/[slug]/page.tsx`, `secteurs/[secteur]/page.tsx` (ajoute `DateMiseAJour`), `src/lib/seo/page-images.ts`, **crée** `src/lib/image-alt-fr.ts` (`altEstAnglais`), `ImageObject` du blog | **Élevé** : même fichier blog, même fichier secteur, et même sujet (JSON-LD image). S-1 et S-2 **dépendent** de `altEstAnglais`. | Fusionner #2698 **avant** S-1. Ne pas modifier `buildImageObjectJsonLd` ni `page-images.ts` : on crée un constructeur à part. Rebaser S-3 sur `main` après #2698.                          |
| **site #2709** (articles signés Williams Jullin, llms.txt)                             | `blog/[slug]/page.tsx`, gabarits `GabaritAnalyse`, `GabaritChiffres` et `GabaritFaq`, `auteur-article.ts`, `seo-content-gen-factories.ts`                                                 | **Moyen** : même page blog, et S-3 doit passer une prop aux gabarits V2.                                                         | Fusionner #2709 avant S-3. Réutiliser **son** auteur (`auteur-article.ts`) pour `author`, si c'est la source de vérité qu'elle installe.                                                   |
| **Studio #2025** (contrôle avant départ, 14 règles)                                    | `controle-avant-depart.ts`, `lecture-page-cible.ts`, `valider-entree.ts`, `zernio.ts`, `inscription.ts`, `registre.ts` (interrupteurs)                                                    | **Élevé** pour St-3 (`valider-entree.ts`) et St-4 (12 bis dans le même module, nouvel interrupteur dans le même registre).       | St-3 et St-4 partent de `master` **après** la fusion de #2025. St-1 et St-2 ne touchent aucun de ses fichiers et peuvent avancer en parallèle. Aucune PR de ce plan ne touche `zernio.ts`. |

À noter : la règle 12 de #2025 ne demande pas `creditText` ni `author`. Le JSON-LD de S-3 les
porte quand même (exigence de Will), et la règle 12 bis de St-4 les vérifie.

---

## 7. Ce qui est décision de Will

| #      | Décision                                                                                                                                                                                        | Recommandation                                                                                      |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| **D1** | Option de transfert : C (relais et banque d'images du site), ou B (bucket public `/medias/epingles/`, à créer)                                                                                  | **C** : rien à installer, et l'image est sur axion-ia.com dès S-2.                                  |
| **D2** | Licence des infographies : CC BY 4.0 (défaut de la banque d'images) ou « tous droits réservés »                                                                                                 | CC BY 4.0, cohérent avec la galerie ; le crédit « Axion-IA — Williams Jullin » est exigé.           |
| **D3** | Garantie « aucune personne » : origine de l'image (infographie rendue par le Studio, ou lot déclaré `surSite` une fois par lot) plutôt qu'une détection automatique de visage, qui n'existe pas | Accepter l'origine comme garantie ; **photos du fondateur toujours exclues**.                       |
| **D4** | Les épingles apparaissent-elles **aussi** dans la galerie `/fr/galerie` ?                                                                                                                       | Non au départ (`publishedAt` nul) : on évite deux pages pour une même image. À revoir après 1 mois. |
| **D5** | Nombre maximal d'infographies affichées par page, et titre du bloc (« Infographies » ?)                                                                                                         | 4 au maximum ; titre « Infographies ».                                                              |
| **D6** | Règle 12 bis : avertissement ou bloquante, et à partir de quand                                                                                                                                 | Avertissement, puis bloquante 7 jours après le rattrapage.                                          |
| **D7** | Ajouter `revalidate = 3600` aux 9 sous-pages d'implémentation (sinon pas d'image avant le déploiement suivant)                                                                                  | Oui : sans effet sur le JS, et cela rend ces pages fraîches.                                        |
| **D8** | Secrets, variables Coolify, montage du volume en écriture sur l'app, allumage des interrupteurs, lancement du rattrapage réel                                                                   | Actions du fondateur, dans l'ordre du § 5.                                                          |
| **D9** | Ajout d'une page secteur portant une épingle aux 5 URL du `lhci` post-déploiement (≈ +5 min sur un job qui suit l'atterrissage)                                                                 | Oui.                                                                                                |

## 8. Ce que ce plan n'a pas pu vérifier

- **Le nombre exact et l'origine des 38 épingles** : il faut lire la base du Studio, auquel ce
  plan n'avait pas accès. Le mode essai de St-4 répond à la question. Une épingle **rapatriée
  de Zernio** n'a ni image ni lien stockés dans le Studio : elle sera listée « exclue, pas
  d'image » et ne pourra apparaître sur le site qu'en la réimportant par un lot JSON.
- **Le service de `/image-bank/*` en production** (ADR 0042) : la production n'était pas
  joignable depuis cette session. C'est le prérequis de S-2.
- **La liste complète des chemins visés** au-delà des secteurs, du blog, de l'implémentation et
  de `/fr/journee-ia` : elle sera produite par le mode essai de St-4. Toute route manquante
  devient une ligne de `ROUTES_AVEC_INFOGRAPHIES` et la pose du composant, dans une petite PR
  site.
