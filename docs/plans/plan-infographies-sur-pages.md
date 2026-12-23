# Plan : les images d'épingle sur les pages du site

> Plan d'exécution, 02/12/2026, **révisé deux fois le 02/12/2026** : une relecture de complétude
> (26 manques, voir la § 10 « Manques intégrés »), puis une relecture Opus (verdict « à
> corriger » : 6 bloquants et les points importants, tous intégrés, voir la fin de la § 10).
> Document seul : aucune ligne de code n'est modifiée par cette PR.
> Décision du propriétaire du projet, 02/12/2026 : chaque image d'épingle Pinterest (les 98
> existantes et toutes les suivantes) apparaît **automatiquement, sans saisie à la main**, sur la
> page du site que l'épingle vise.
> Code lu : `main` du site au commit `c91caec1`, `master` du Studio au commit `7a49c99`.
> Non lu : un recensement interne des épingles du 02/12/2026 (hors dépôt). Les
> chiffres qui en viennent (98 épingles existantes dont 60 `vis_ep` et 38 `vis_ep2`, 55 pages,
> 15 épingles au sujet faible) sont repris tels quels et marqués « audit ».

## Lots et ordre de fusion

| Lot      | Dépôt  | Dépend de                      | Relecture                      |
| -------- | ------ | ------------------------------ | ------------------------------ |
| **S-1**  | site   | rien (après #2694 et #2698)    | Opus (concepteur + auditeur)   |
| **S-2**  | site   | S-1                            | Opus (concepteur + auditeur)   |
| **St-1** | Studio | S-1                            | Opus                           |
| **St-2** | Studio | St-1, S-2                      | Opus                           |
| **S-3**  | site   | S-2 (après #2709)              | Sonnet + Opus (JSON-LD)        |
| **S-4**  | site   | S-3 (après #2709)              | Sonnet                         |
| **S-5**  | site   | S-2                            | Opus (`deploy-coolify.yml`)    |
| **S-6**  | site   | S-3                            | Sonnet                         |
| **St-3** | Studio | St-2, S-6 (après Studio #2025) | Sonnet (Opus si `zernio.ts`)   |
| **St-4** | Studio | St-3                           | Opus                           |
| **S-7**  | site   | S-2                            | Opus (suppression de fichiers) |

**Ordre de fusion** : S-1 → S-2 → St-1 → St-2 → S-3 → S-4 → S-5 → S-6 → St-3 → St-4 → S-7.
**Rien ne s'allume avant que S-1 à S-6 soient en ligne** (vérifier `x-axion-build-sha`, pas la fusion).

## 0. En bref

1. **Le Studio pousse, le site reçoit.** Le site n'appelle jamais le Studio, comme pour les
   vidéos (ADR Studio 0016). Le Studio envoie un `POST` signé (HMAC v1, le même contrat que
   `/api/interne/videos`) à une nouvelle route du site, `/api/interne/epingles`. Il y a aussi un
   `DELETE` pour retirer une image.
2. **La clé du site est l'id du visuel du Studio** (`vis_…`), et non plus la clé `ep2-…`, qui
   est un hachage du lien. Attention : pour une épingle **importée**, cet id n'est **pas** un
   `vis_` + UUID ; il vaut `vis_${cle}`, la clé étant un hachage du lien et de l'image. Il n'est
   stable que si le lien est corrigé **dans la fiche existante**, jamais par réimport (§ 2.2).
3. **L'image est hébergée sur axion-ia.com.** Le site télécharge l'image une seule fois par le
   relais signé du Studio (jeton de 15 min), vérifie son empreinte, la range dans la **banque
   d'images** (`ImageAsset`, chaîne Sharp, volume `/var/data/image-bank`) et y **réécrit le
   crédit en XMP** (Sharp retire tout). Elle est servie par
   `https://axion-ia.com/image-bank/<uuid>/<nom-parlant>-lg.webp?v=<empreinte>`.
4. **La licence suit la source de l'image.** Une infographie 100 % maison, sans personne, est
   sous CC BY 4.0, détenteur AXION IA SAS ; le crédit visible partout (légende, JSON-LD, XMP) est
   `IDENTITE_LEGALE.legalName` (« Axion IA SAS »), seul. Une épingle dont le fond est une photo
   **Unsplash** (cas possible parmi les 60 épingles `vis_ep`, qui portent le titre inscrit sur
   l'image : l'audit ne dit pas que ce sont des photos) n'est **jamais** déclarée CC BY 4.0 ni
   « Axion-IA détenteur » : le photographe est crédité, et la licence déclarée est celle
   d'Unsplash. Une image où apparaît une personne est « tous droits réservés » par défaut (D3).
   Sans source connue, l'image ne part pas sur le site (§ 2.3).
5. **La photo de Williams est autorisée sur le site** (elle y est déjà : `a-propos`,
   `equipe/williams`), avec alt, `ImageObject` et XMP, toujours par le relais, **jamais dans le
   dépôt public du Studio**. Les photos d'autres personnes (clients, stagiaires) restent exclues
   (§ 2.4, décision D3).
6. **Sort des épingles déjà faites** : les **98 épingles existantes** (60 `vis_ep` et 38
   `vis_ep2`, toutes **programmées, aucune publiée**) passent par le rattrapage en mode essai
   (St-4), triées en trois listes : « partent telles quelles », « partent après crédit du
   photographe », « restent sur Pinterest seulement ». Calendrier réel (décision W5 = A) : les
   98 épingles **partent à leur date** sur Pinterest, et l'image **arrive plus tard** sur la
   page ; rien n'attend le chantier. Sur les **15 épingles au sujet faible** (audit), **5 liens ont été corrigés le 02/12 (à vérifier) ; les 10 autres gardent leur lien**
   (étape 0, § 5, § 8, D11) ; le mode essai liste ces 10 (liste tenue hors dépôt).
7. **Un seul composant serveur, `InfographiesDeLaPage`, sans JavaScript client.** Il est placé
   en bas des pages visées et rend `<figure><img loading="lazy" width height>`, une légende, le
   texte de l'infographie en HTML et un JSON-LD `ImageObject` complet. Les pages sont en **ISR**
   (`revalidate`) avec `unstable_cache`, et un **préchauffage** après chaque mise en ligne évite
   le trou d'une heure (§ 2.5).
8. **Le sitemap `sitemaps/images-fr.xml` gagne une branche « épingles ».** `images-en.xml` ne
   bouge pas tant que `EN_LOCALE_ENABLED` est éteint.
9. **Le contrôle avant départ (PR Studio #2025) vérifie la présence de CETTE image sur la page**
   grâce au marqueur stable `data-epingle="<id du visuel>"`.
10. **Le contrat a un champ `type`** (`epingle` seulement en V1 ; `story`, `carrousel`,
    `video` prévus en V4), pour que les Stories 9:16, les carrousels et les vidéos s'ajoutent
    sans nouvelle route (§ 2.8).
11. **Découpage : 7 PR site (S-1 à S-7) et 4 PR Studio**, toutes courtes, chacune derrière un
    interrupteur éteint par défaut (S-6 : pages à ajouter ; S-7 : retrait des orphelins).

---

## 1. Ce que le code fait aujourd'hui (constats)

### Côté site (`will383842/axion-ia`)

| Sujet                                    | Constat                                                                                                                                                                                                                                                                                                                                                                                                                   | Où                                                                                                                                             |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Banque d'images                          | Modèle `ImageAsset` avec ses traductions (`alt` 255 car., `caption` 500 car.). Licence CC BY 4.0 **par défaut** (`licenseType`, `licenseUrl`), `copyrightHolder` « Axion-IA » par défaut, mais aussi `photographerName`, `photographerUrl` et `sourceUrl` : les champs pour créditer un tiers **existent déjà**. Le champ `subjectOfUrl` ne pointe que vers `/fr/implementations/...` (faux) et aucune page ne s'en sert. | `prisma/schema.prisma` (modèle `ImageAsset`, champs l. 41-50 du modèle), `image-taxonomy-detector.service.ts:360`                              |
| `sourceType`                             | **Pas une énumération Prisma** : `String @db.VarChar(20)`, défaut `"photo"`. Le code TypeScript, lui, borne les valeurs : `SOURCE_TYPES = ["local", "upload", "ai_generated"]`. `"epingle"` (7 car.) tient dans la colonne, mais il faut l'ajouter à `SOURCE_TYPES`. La valeur `ai_generated` affiche « Générée par IA » (`taxonomy.ts:271`) : à ne jamais utiliser ici.                                                  | `src/server/image-bank/constants.ts:211`, `src/server/image-bank/taxonomy.ts:271`                                                              |
| Fichiers                                 | Volume `/var/data/image-bank`, servi par `src/app/image-bank/[id]/[file]/route.ts` (variantes autorisées seulement, cache immuable si `?v=`). Le volume est déclaré dans Coolify, pas dans le dépôt (ADR 0042). C'est le **seul exemplaire** des fichiers.                                                                                                                                                                | `src/server/image-bank/utils/paths.ts`                                                                                                         |
| Import                                   | Par session admin seulement (`/api/image-bank/import`, puis tâche BullMQ `image-bank-import` du worker). `importImage()` lui-même est **synchrone** et ne met rien en file. Mais le worker d'import, puis `upload.action.ts`, mettent en file **`image-bank-enrich`**, qui **régénère l'alt et la légende** par IA (`enrichAndSave`, mode `regenerate`).                                                                  | `src/server/image-bank/services/image-import.service.ts:47`, `src/server/queue/workers/image-bank-import-worker.ts:70`, `upload.action.ts:162` |
| Métadonnées                              | Sharp, sans `.withMetadata()`, **retire tout** (EXIF, XMP, IPTC) : c'est voulu pour le GPS. Aucun crédit n'est donc écrit dans le fichier servi. Précédent d'écriture ciblée : `withExif()` dans le worker de conversion. Sharp est en `^0.35` (`withXmp()` disponible).                                                                                                                                                  | `image-import.service.ts:9` et `:76-84`, `image-bank-auto-convert-worker.ts:154`, `package.json:190`                                           |
| Mention IA                               | Règle déjà écrite : aucune mention du procédé de création (ni `isBasedOn`, ni `digitalSourceType`) dans le JSON-LD de la banque.                                                                                                                                                                                                                                                                                          | `src/server/image-bank/services/image-seo.service.ts:210`                                                                                      |
| Contrat signé déjà en place              | HMAC v1 : `v1\n<ts>\n<nonce>\n<MÉTHODE>\n<chemin>\n<sha256(corps)>`, fenêtre de 300 s, journal des nonces, secret courant + précédent, porte commune `controlerEntree`. Suites dans `after()`. **Le journal des nonces `SiteVideoReception` n'est jamais purgé.**                                                                                                                                                         | `src/server/videos/signature.ts`, `entree.ts`, `reception.ts:60-82`, `apres-publication.ts`                                                    |
| Sitemap images FR                        | `<loc>` = `/fr/galerie/<slug>`, filtré par `isGalleryPageIndexable`. `force-dynamic`, revalidation 3600 s, XML vide pendant le build. `images-en.xml` répond vide et n'est pas listé tant que `EN_LOCALE_ENABLED` n'est pas `"true"`.                                                                                                                                                                                     | `src/app/sitemaps/images-fr.xml/route.ts`, `images-en.xml/route.ts:32,110`, `sitemap-index.xml/route.ts:329`                                   |
| Modèle « image listée sur sa page hôte » | `sitemap-images-services.xml` lit le manifeste statique `PAGE_IMAGES_MANIFEST`. Du code statique : ne convient pas à des épingles qui arrivent au fil de l'eau.                                                                                                                                                                                                                                                           | `src/lib/seo/page-images.ts`                                                                                                                   |
| JSON-LD image                            | `buildImageObjectJsonLd` (`src/lib/seo.ts` ~l. 2382) : `acquireLicensePage` = **les CGV** (l. 2481), qui ne disent **rien** de la licence des images, et `copyrightNotice` porte l'année **en dur** (« © … 2026 — CC BY 4.0 », l. 2498). La raison sociale « AXION IA SAS » est dans `IDENTITE_LEGALE.legalName`.                                                                                                         | `src/lib/seo.ts`, `src/lib/identite-legale-ssot.ts:51`, `src/lib/brand.ts:32`                                                                  |
| Photo de Williams                        | **Déjà publiée sur le site** : `/illustrations/home-founder-william.avif` (2048×2048), avec un `ImageObject` `#portrait` relié à la `Person`. Montrée sur `a-propos`, `equipe/williams`, `presse` et l'accueil.                                                                                                                                                                                                           | `src/lib/seo/williams-person.ts:45-83`, `src/app/[locale]/a-propos/page.tsx:553`                                                               |
| Robots                                   | Aucun robot d'IA n'est bloqué (décision du 09/11/2026), seuls trois aspirateurs le sont. `/image-bank/` n'est pas dans `COMMON_DISALLOW`. Les règles Cloudflare (pare-feu, défi) ne sont pas dans le dépôt.                                                                                                                                                                                                               | `src/app/robots.ts:5-30`                                                                                                                       |
| llms.txt                                 | Cite la galerie et `sitemaps/images-fr.xml`, pas les images d'épingle.                                                                                                                                                                                                                                                                                                                                                    | `src/app/llms.txt/route.ts:135-139`                                                                                                            |
| Préchauffage après mise en ligne         | Le job `warm` revalide une **liste fixe** de 24 chemins (`PATHS`), qui doit rester identique à la liste de purge (verrou `tests/unit/ci/deploy-warm-listes.spec.ts`).                                                                                                                                                                                                                                                     | `.github/workflows/deploy-coolify.yml` ~l. 1334-1400                                                                                           |
| Pages visées                             | Voir le tableau complet § 3.2. Les 9 sous-pages `implementation/<x>` et les 13 pages `implementation/par-fonction/[slug]` (`dynamicParams = false`) n'ont **aucun `revalidate`** : elles sont figées au build, quand la base est un bouchon.                                                                                                                                                                              | § 3.2                                                                                                                                          |
| CSP                                      | `img-src 'self' data: blob: https:` : une image servie par axion-ia.com passe partout.                                                                                                                                                                                                                                                                                                                                    | `src/lib/csp.ts:275`                                                                                                                           |

### Côté Studio (`will383842/studio-axion-ia-public`, dépôt **public**)

| Sujet                     | Constat                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Où                                                                                                                                     |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Données                   | Pas de Prisma : une table `documents(collection, id, data jsonb)`. Collections utiles : `visuels`, `publications`, `creneauxEditoriaux`, `fichiers`, `parametres`.                                                                                                                                                                                                                                                                                                                  | `src/donnees/postgres/index.ts`                                                                                                        |
| Visuel                    | `id` = `"vis_" + randomUUID()` pour un visuel créé dans le Studio ; pour une épingle **importée par lot**, `id` = `vis_${cle}` (`import-lot.ts` ~l. 116, `cle` = hachage `ep-` / `ep2-` du lien et de l'image) : **il change si le lien change**. `famille` : `carrousel`, `carrousel-continu`, `infographie` ou `epingle`. Une épingle porte `epingle { titre, lien, texteAlternatif, contenuIA, image {…}, video?, cle }`. Aucun champ de **source** ni de **crédit** de l'image. | `src/domaine/visuels/visuel.ts:22-40`                                                                                                  |
| Clé d'épingle             | `cleEpingle` = `ep2-` + sha256(lien normalisé \| sha de l'image). **Elle change quand le lien change.** Elle sert à l'anti-doublon de l'import ; et, parce que l'id d'un visuel importé en dérive (`vis_${cle}`), **réimporter un lien corrigé crée un autre visuel, donc un autre id** (§ 2.2).                                                                                                                                                                                    | `src/services/epingles/cle-epingle.ts:31` (et non `src/domaine/…`, faute de la v1 du plan)                                             |
| Origines des épingles     | (a) import d'un lot JSON ; (b) épingles d'articles automatiques (image 1000×1500, `TableauEpingleArticle`, dont une sur quatre vers `/fr/journee-ia`) ; (c) épingles tirées d'une vidéo ; (d) publications **rapatriées de Zernio**, sans visuel ni lien.                                                                                                                                                                                                                           | `src/services/epingles/*`, `epingles-articles-auto.ts:38`, `src/domaine/rapatriement-zernio.ts`                                        |
| Fond Unsplash             | Le Studio ne note nulle part qu'un fond vient d'Unsplash. Côté site, le choix d'images de héros prend « Unsplash d'abord », avec le nom du photographe.                                                                                                                                                                                                                                                                                                                             | `src/server/content-gen/images/select-hero-image.ts` (site), cité par `src/formats/cas-concret/catalogue/articles-blog.ts:39` (Studio) |
| Stockage, relais          | R2 **privé**. Relais public à jeton `/api/medias-publics/<jeton>/<nom>`. Le jeton vit **30 jours** (`DUREE_JETON_MEDIA_BUFFER_SEC`), durée pensée pour Buffer. Le bucket public `axion-ia.com/medias/*` n'est pas branché.                                                                                                                                                                                                                                                          | `src/lib/jeton-media-buffer.ts:13`, `src/services/relais-medias.ts`                                                                    |
| Client du site            | Signature, transport (10 s, `redirect: "error"`), lecture des erreurs 401/409/410/422/503 et site simulé déjà écrits. Les vidéos sont identifiées par **l'id du Studio** (`studioVideoId`), pas par un hachage : c'est le modèle à suivre.                                                                                                                                                                                                                                          | `src/fournisseurs/site/{signature,http,fournisseur,simulation,types}.ts`                                                               |
| Mots interdits            | Liste partagée : famille « certifié », Qualiopi ; en plus pour Zernio : « Grenoble », « Aucun gain garanti ». **Manquent** : « Williams seul », « son équipe », « lui-même », « OÜ », « générée par IA », frais de déplacement.                                                                                                                                                                                                                                                     | `src/domaine/mots-interdits-envoi.ts`                                                                                                  |
| Prix, photos              | `contientPrix`. `MOTIF_PHOTO_FONDATEUR` ne sert qu'à varier les épingles. Aucune détection de visage.                                                                                                                                                                                                                                                                                                                                                                               | `src/domaine/epingles/prix.ts:35`, `genre-epingle.ts`                                                                                  |
| Zernio                    | Le client connaît `PUT /v1/posts/{id}` (utilisé pour les médias d'un post) et `DELETE /v1/posts/{id}` (« retirer-post »). Rien ne dit si un `PUT` change le **lien** d'une épingle **déjà publiée** sur Pinterest.                                                                                                                                                                                                                                                                  | `src/fournisseurs/publication/zernio-client.ts:357-359`, `:1057`                                                                       |
| Statuts, tâches de fond   | Passage à `publiee` par le suivi Zernio (`zernio.ts:575`, `:280`). Boucle de 5 s sous verrou Postgres (`lancerAnnexe`), tâche quotidienne (`veille.ts`). Pas de BullMQ.                                                                                                                                                                                                                                                                                                             | `src/services/zernio.ts`, `src/services/boucle.ts`                                                                                     |
| Fichiers réels hors dépôt | Le README dit que médias et données de référence sont retirés de la version publique. La garde qui compare les fichiers réels du serveur au dépôt n'est **pas visible** dans le dépôt public.                                                                                                                                                                                                                                                                                       | `README.md:3`                                                                                                                          |

---

## 2. Le transfert Studio → site (schéma)

### 2.1 Trois options pesées

| Option                                                                                               | Sécurité                                                                                                                                                                                                                     | Vie privée                                     | Panne d'un côté | Verdict                                                                            |
| ---------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- | --------------- | ---------------------------------------------------------------------------------- |
| **A. Flux JSON public publié par le Studio, lu par le site**                                         | Route publique à ouvrir sur le Studio ; le site devient client du Studio, contre l'ADR 0016.                                                                                                                                 | Tout le flux est lisible par n'importe qui.    | Bonne.          | ❌ Écarté.                                                                         |
| **B. Fichiers sur un bucket public `axion-ia.com/medias/epingles/`, puis POST des métadonnées**      | Bonne.                                                                                                                                                                                                                       | Bonne.                                         | Bonne.          | ⏸ Repoussé : le bucket public n'existe pas encore, et on perdrait la chaîne Sharp. |
| **C. POST signé des métadonnées et d'une URL de relais à jeton court ; le site télécharge une fois** | HMAC v1 éprouvé. Téléchargement depuis un hôte **figé** (`studio.axion-ia.com`, chemin `/api/medias-publics/`), sans redirection (sauf contrôle du cas R2 signé, § 2.2), plafond de taille, sha256 vérifié, jeton de 15 min. | EXIF retirés par Sharp, gardes des deux côtés. | § 2.5.          | ✅ **Recommandé.**                                                                 |

### 2.2 Le contrat (option C)

`POST https://axion-ia.com/api/interne/epingles`, en-têtes HMAC v1. Secret propre :
`EPINGLES_STUDIO_HMAC_SECRET` (+ `_PRECEDENT`) côté site, `SITE_EPINGLES_SECRET` côté Studio.
**Décision (2026-12-03) : aucune nouvelle clé à saisir.** Si `EPINGLES_STUDIO_HMAC_SECRET`
est absent ou < 32 caractères, la route retombe sur la paire des oppositions du réseau
(`secretsOppositionsReseau`, `GUIDES_RESEAU_HMAC_SECRET`, la clé que le Studio utilise déjà pour
`/api/content-gen/articles-epingles`), **jamais** sur `VIDEOS_STUDIO_HMAC_SECRET` (testé).
**Compromis : une fuite de la clé du réseau ouvre aussi la route
épingles** (on ne peut plus révoquer un usage seul) ; définir la variable propre pour retrouver
« un secret par usage ». La signature couvre le chemin ; le journal anti-rejeu et le débit
(`internal:epingles`) restent propres à la route ; `EPINGLES_SUR_PAGES_ENABLED` reste éteint par
défaut. `SITE_EPINGLES_SECRET` est posé **hors
dépôt** (variables du serveur du Studio) ; seule une ligne vide est ajoutée à
`deploiement/env.exemple`, comme `SITE_VIDEOS_SECRET` (l. 232).

```json
{
  "version": 1,
  "type": "epingle",
  "visuelId": "vis_0b8e…",
  "index": 0,
  "chemin": "/fr/secteurs/btp",
  "lienZernio": "https://axion-ia.com/fr/secteurs/btp?utm_source=pinterest",
  "image": {
    "url": "https://studio.axion-ia.com/api/medias-publics/<jeton 15 min>/image.png",
    "sha256": "…64 hex…",
    "largeur": 1000,
    "hauteur": 1500,
    "mime": "image/png",
    "taille": 412345
  },
  "source": {
    "genre": "maison",
    "photographe": null,
    "urlPhoto": null,
    "licence": null
  },
  "personne": "aucune",
  "texteAlternatif": "Infographie verticale … (80 à 500 caractères, en français ; ~150 si le texte est déjà en HTML)",
  "legende": "Titre de l'épingle (10 à 160 caractères)",
  "texteInfographie": "Le texte lisible dans l'image, en clair (0 à 2 000 caractères)",
  "titre": "Titre de l'épingle",
  "nomFichier": "ia-btp-chiffrage-chantier",
  "creeLe": "2026-12-02T10:00:00Z"
}
```

- **Clé du site = `visuelId` + `index`** (index 0 pour une épingle, 0 à n-1 pour un
  carrousel). Le marqueur de page est `data-epingle="vis_0b8e…"` (`…#2` pour la 3ᵉ image d'un
  carrousel).
- ⛔ **L'id n'est pas toujours un `vis_` + UUID.** Dans le Studio, `import-lot.ts` (~l. 116)
  fabrique l'id d'une épingle importée : `vis_${cle}`, `cle` = hachage `ep-` / `ep2-` du lien et
  de l'image. Les 98 épingles existantes sont dans ce cas (60 `vis_ep…`, 38 `vis_ep2…`). Cet id
  n'est stable que si le lien est corrigé **DANS la fiche existante**. Règles :
  - **ne jamais corriger un lien par réimport** : le réimport crée un autre visuel, donc un autre
    id, donc une deuxième image sur le site ;
  - l'ancien visuel, mis à la corbeille, envoie un `DELETE` (retrait de son image) ;
  - la clé de l'image du site = l'id du visuel ; le test du Studio refuse tout flux qui change
    l'id d'une épingle déjà envoyée sans passer par la corbeille.
- **L'ancienne clé `ep2-…` est retirée du contrat du site.** Elle reste dans le Studio pour
  l'anti-doublon de l'import, où elle a son vrai rôle. Le site ne la stocke pas.
- `source.genre` : `"maison"` (rendue par le Studio, aucune photo de tiers) ou `"tiers"`. Pour
  `"tiers"`, `photographe`, `urlPhoto` et `licence` (`"unsplash"` seulement en V1) sont
  **obligatoires**, sinon 422.
- `personne` : `"aucune"` ou `"williams"`. Toute autre valeur est refusée (§ 2.4).
- `lienZernio` : le lien **tel qu'il est réellement chez Zernio** pour cette épingle (voir § 2.6,
  point « lien »). `chemin` est le chemin où l'image est affichée, calculé par le Studio : le
  chemin de `lienZernio`, ou la **cible de la 301** si ce chemin est redirigé (#2694, pilier du
  secteur). Le site refait le même calcul avec la même table et refuse en 422 si les deux
  diffèrent.
- `nomFichier` : 3 à 80 caractères `[a-z0-9-]`, en français, sans « axion » ni date ; sert au
  nom de fichier parlant (§ 4.6).
- `texteInfographie` : facultatif ; pour une épingle d'article, c'est le texte que
  `TableauEpingleArticle` dessine. Quand il est présent, il est rendu en HTML sous la figure : le
  texte alternatif reste alors court (**~150 caractères**) pour ne pas le doubler.
- **Image remplacée** (nouveau `sha256`) : l'ancienne URL `?v=` est encore **servie 30 jours**
  (ou redirigée vers la nouvelle) au lieu de répondre 404 : pages en cache, Google Images, IA.

`DELETE https://axion-ia.com/api/interne/epingles`, corps `{ "version": 1, "visuelId": "vis_…" }`
(toutes les images du visuel) ou avec `"index"`.

**Règles du site** (réponses lues par `src/fournisseurs/site/fournisseur.ts`, déjà écrit) :

| Cas                                                                                                                                                   | Réponse                                                                                                                                                       |
| ----------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `EPINGLES_SUR_PAGES_ENABLED` différent de `"true"`, secret absent, ou base bouchon `stub.invalid`                                                     | 503                                                                                                                                                           |
| Signature fausse, hors fenêtre ou nonce déjà vu                                                                                                       | 401                                                                                                                                                           |
| `type` différent de `"epingle"` (V1)                                                                                                                  | 422 « type pas encore reçu »                                                                                                                                  |
| `chemin` hors `ROUTES_AVEC_INFOGRAPHIES` (§ 3.2), hors `/fr/`, avec paramètres, ou différent de la cible calculée depuis `lienZernio`                 | 422 « page sans emplacement » ou « chemin incohérent »                                                                                                        |
| `personne: "williams"` sur une page hors de la liste autorisée par D3                                                                                 | 422 « photo de Williams : page non autorisée »                                                                                                                |
| `source.genre: "tiers"` sans photographe, sans URL ou licence inconnue                                                                                | 422 « source de l'image incomplète »                                                                                                                          |
| Texte (alt, légende, titre, texte de l'infographie) hors bornes, anglais (`altEstAnglais`, #2698), prix, mot de la **liste partagée** § 2.7           | 422 avec le motif en français                                                                                                                                 |
| Image hors bornes du `type` (§ 2.8 : épingle 2:3 ±1 %, largeur ≥ 1000, ≤ 20 Mo, PNG ou JPEG) ou **vrai type du fichier** (octets) différent de `mime` | 422                                                                                                                                                           |
| `chemin` valide mais **pas encore dans la liste fermée** (§ 3.2)                                                                                      | 422 « page sans emplacement » **+ alerte** : notification au Studio **et** à Telegram « 🔧 Technique » (à coder en St-2 ou St-3) ; jamais un refus silencieux |
| Même `visuelId`/`index` et même `sha256`, même `chemin`, mêmes textes                                                                                 | 200 `{ "etat": "deja-recu" }`, sans téléchargement ni écriture                                                                                                |
| Même clé, même `sha256`, textes ou `chemin` différents                                                                                                | mise à jour **sans** retélécharger : textes changés, ou image déplacée de page (les deux pages revalidées)                                                    |
| Même clé, nouveau `sha256`                                                                                                                            | nouvel `ImageAsset` ; l'ancien est désactivé **après** que le nouveau est rangé                                                                               |
| Téléchargement du relais en échec (10 s, 4xx/5xx, sha différent, jeton expiré)                                                                        | 502 « image non récupérée » ; le Studio réessaie avec un **nouveau** jeton                                                                                    |
| Succès                                                                                                                                                | 201 `{ "etat": "publie", "url": "…/image-bank/<uuid>/<nom>-lg.webp?v=…", "chemin": "/fr/…" }`                                                                 |

Le téléchargement, Sharp et l'écriture XMP tournent **dans la route, en synchrone** (1 à 2 s
pour 1000×1500 : **à mesurer**, car l'import fabrique WebP **et** AVIF en 4 tailles, face au
délai de **10 s** du client du Studio, `src/fournisseurs/site/http.ts`). **Cette mesure est une porte AVANT S-2** : si elle dépasse
6 s au 95ᵉ centile, l'import devient **asynchrone avec un statut** (201 « reçu », puis `GET`
d'état), ou le client du Studio reçoit un **délai propre de 30 s** pour ce seul usage, dans un chantier qui ne crée pas de nouvelle forme de tâche vue par l'ancien worker.
Garde-fous : Sharp avec `limitInputPixels` (plafond de pixels) et vérification du **vrai type**
du fichier par ses octets, avant tout traitement.

**Deux envois simultanés de la même clé** : la réception prend un **verrou** (verrou Redis ou
transaction avec `pg_advisory_xact_lock` sur `visuelId:index`), relit la ligne sous verrou, et
la contrainte `@@unique([visuelId, index])` fait le reste : jamais deux images en banque pour une
même clé ; le second envoi reçoit `deja-recu` ou attend. **Le verrou n'est pas gardé pendant le téléchargement** : on télécharge et on vérifie l'empreinte d'abord, puis on prend le verrou pour l'écriture. Test : deux `POST` parallèles.

**Jeton de 15 min et relais** : à vérifier avant S-2 si le relais du Studio
(`/api/medias-publics/…`) **répond directement** ou **renvoie vers une URL R2 signée**. Dans le
second cas, la règle « sans redirection » ferait échouer tous les téléchargements : il faut alors
n'autoriser **que** cette redirection, vers l'hôte R2 figé, une seule fois. On appelle `ImageImportService.importImage()` **directement**, jamais la route
`/api/image-bank/import` ni `upload.action.ts` : **aucune tâche BullMQ n'est mise en file**, ni
`image-bank-import` ni surtout `image-bank-enrich`, qui réécrirait l'alt du Studio par une
génération IA. Pas de nouvelle forme de tâche, donc pas de décalage app↔worker (`AGENTS.md`,
« DEUX conteneurs ») : le worker ne lit ni n'écrit rien de ce chantier.

### 2.3 Les données côté site (migration additive)

Une nouvelle table `EpingleSurPage`, plutôt que de détourner `subjectOfUrl`.

```
model EpingleSurPage {
  id               String    @id @default(cuid())
  visuelId         String    @db.VarChar(64)   // vis_…, id stable du Studio
  index            Int       @default(0)       // rang dans un carrousel
  type             String    @default("epingle") @db.VarChar(20) // epingle | story | carrousel | video (V4)
  chemin           String    @db.VarChar(300)  // /fr/secteurs/btp
  lienZernio       String?   @db.VarChar(1000)
  imageAssetId     String                       // FK ImageAsset
  sha256           String    @db.Char(64)
  texteAlt         String    @db.VarChar(500)
  legende          String    @db.VarChar(160)
  texteInfographie String?   @db.Text
  personne         String    @default("aucune") @db.VarChar(20)
  ordre            Int       @default(0)
  recueLe          DateTime  @default(now())
  majLe            DateTime  @updatedAt
  retireeLe        DateTime?
  @@unique([visuelId, index])
  @@index([chemin, retireeLe])
}
model EpingleReception { nonce String @id; recueLe DateTime @default(now()) @@index([recueLe]) }
```

Toutes les colonnes nouvelles sont nullables ou ont une valeur par défaut (règle symétrique
app↔worker). `type` est une chaîne, **pas une énumération Prisma** : ajouter `story` en V4 ne
demandera pas de migration (même choix que `ImageAsset.sourceType`).

**`ImageAsset` créé à la réception** : `sourceType = "epingle"` (ajouté à `SOURCE_TYPES`,
`constants.ts:211` ; **jamais** `"ai_generated"`, qui afficherait « Générée par IA »),
`isAiGenerated = false`, `isActive = true`, une traduction FR (`alt`, `caption`) copiée du
Studio, `publishedAt = null` (hors galerie, D4). Licence **selon la source** :

| `source.genre`                                     | `licenseType`         | `licenseUrl`                                   | `copyrightHolder`                                                         | `photographerName` / `photographerUrl` | `sourceUrl`              |
| -------------------------------------------------- | --------------------- | ---------------------------------------------- | ------------------------------------------------------------------------- | -------------------------------------- | ------------------------ |
| `maison`, `personne: "aucune"`                     | `cc-by-4.0`           | `https://creativecommons.org/licenses/by/4.0/` | `Axion IA SAS` (SSOT)                                                     | vides                                  | vide                     |
| `maison`, `personne: "williams"`                   | `all-rights-reserved` | page de licence du site                        | `Axion IA SAS` (provisoire : vérifier qui détient les droits de la photo) | vides                                  | vide                     |
| `tiers`, `licence: "unsplash"` (**pas Unsplash+**) | `unsplash`            | `https://unsplash.com/license`                 | le photographe                                                            | nom et page du photographe             | URL de la photo Unsplash |

Le **crédit visible** de l'image maison est `IDENTITE_LEGALE.legalName` (« Axion IA SAS », décision W1 = A) : légende, JSON-LD, XMP. Williams Jullin peut rester **auteur** (`Person`) dans le JSON-LD, mais n'est pas le crédit affiché. **Une image où apparaît une personne** (photo de Williams) n'est **pas** CC BY 4.0 par défaut : `licenseType = "all-rights-reserved"` (D3).

Une image de tiers n'est **jamais** déclarée CC BY 4.0 ni « Axion-IA détenteur », ni dans la
base, ni dans le JSON-LD (§ 4.1), ni dans le sitemap (§ 4.2), ni dans le XMP (§ 4.7). La mise en
page reste d'Axion-IA, mais l'image entière n'est pas sous licence libre. Les valeurs par défaut
de `ImageAsset` (CC BY 4.0, « Axion-IA ») ne doivent **jamais** s'appliquer par oubli : la
réception écrit les cinq champs à chaque fois, et un test le vérifie pour les deux genres.

**Prérequis à vérifier en production avant S-2** : `curl -sI
https://axion-ia.com/image-bank/<uuid>/image-lg.webp` répond 200 `image/webp` (ADR 0042), et le
conteneur **app** monte `/var/data/image-bank` en écriture. Ce volume est le **seul
exemplaire** des fichiers : vérifier qu'il est dans la sauvegarde du VPS ; sinon, le Studio
garde l'original dans R2 et l'action « tout renvoyer » (§ 2.5) reconstruit tout.

**Purge** (dans S-2, **au fil des réceptions seulement** : à chaque réception, on supprime les
nonces `EpingleReception` de plus de 7 jours, la fenêtre étant de 300 s). **Jamais une tâche
quotidienne dans le worker** : ce serait une nouvelle forme de tâche exposée au piège des deux
conteneurs BullMQ (`AGENTS.md`). Les `ImageAsset` `sourceType = "epingle"` désactivés depuis plus
de 30 jours, et les dossiers du volume sans ligne en base (orphelins), sont listés puis retirés
par une **action admin avec mode essai**, confiée à une **PR nommée : S-7**, **jamais** par une
purge automatique (règle disque du VPS). Même chose pour `SiteVideoReception`, qui n'est pas
purgé aujourd'hui : signalé, traité dans une PR à part.

### 2.4 Vie privée : ce qui part et ce qui ne part jamais

**Correction de la v1 du plan.** La règle « jamais le visage de Williams » vaut pour le **dépôt
public du Studio**, pas pour le site. le propriétaire du projet veut sa photo visible dans Google Images et dans les
réponses des IA. Le site la publie déjà (`williams-person.ts:45`, `a-propos/page.tsx:553`).

| Contenu                             | Site                                                                                                                                                                                                                                                         | Dépôt public du Studio                                                                |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| Photo de Williams                   | **Autorisée**, avec alt, `ImageObject` (sujet : la `Person` Williams Jullin), XMP. Pages : selon D3 (recommandé : `a-propos`, `equipe/williams` et la page visée par l'épingle). Toujours par le relais. Licence : **tous droits réservés** par défaut (D3). | **Jamais** : ni image, ni clé R2, ni URL dans le code, les tests ou la documentation. |
| Photo d'un client, stagiaire, tiers | **Jamais**.                                                                                                                                                                                                                                                  | Jamais.                                                                               |
| Voix (vidéo)                        | Pas en V1 (§ 2.8).                                                                                                                                                                                                                                           | Jamais.                                                                               |
| Prix, mots interdits                | Refusés des deux côtés (§ 2.7).                                                                                                                                                                                                                              | —                                                                                     |

**Studio, avant tout envoi** (module pur `src/domaine/epingles/eligible-site.ts`) :

- Seules les images partent en V1. Les épingles tirées d'une vidéo sont exclues.
- `personne` est **déclaré**, jamais deviné : `"williams"` pour le genre `photo-fondateur`
  (`MOTIF_PHOTO_FONDATEUR`) ou un lot qui le déclare ; `"aucune"` pour les épingles d'articles
  (texte seul) et pour un lot déclaré `"surSite": "infographie-sans-personne"` (une fois par
  lot, champ rétrocompatible dans `format-lot.ts`). Sans déclaration : l'épingle reste sur
  Pinterest.
- La **source** est déclarée de la même façon, une fois par lot : `"sourceImage": "maison"` ou
  `{ "genre": "tiers", "photographe": …, "urlPhoto": …, "licence": "unsplash" }` par image.
  Sans source : pas d'envoi, motif « source de l'image inconnue » dans la fiche.
- Liste partagée § 2.7 sur l'alt, la légende, le titre et le texte de l'infographie.
- Statut `valide`, `programme` ou `publie`, jamais en corbeille ; lien qui passe `lienDuSite`.

**Site, à la réception** : la même liste (copie locale testée sur les mêmes exemples), le
contrôle d'anglais, le retrait des EXIF (GPS compris) par Sharp, les bornes de l'image, la règle
« photo de Williams seulement sur les pages autorisées ».

⚠️ **Limite assumée** : aucun des deux côtés ne sait « voir » un visage. La garantie repose sur
la déclaration (par lot ou par genre). Décision D3.

### 2.5 Panne, idempotence, écart entre les deux côtés

- **File d'envoi côté Studio**, collection `envoisEpinglesSite`, clé `visuelId:index` :
  `{ visuelId, index, action: "publier" | "retirer", sha256, chemin, etat: a_envoyer | envoye | refuse | echec, essais, prochainEssai, dernierMotif }`.
  Tour `tourEpinglesSite` dans `lancerAnnexe` (toutes les 5 min, 10 envois au plus). Essais
  espacés : 1 min, 5 min, 30 min, 2 h, puis 6 h, jusqu'à 20. 401/409/422 → `refuse` sans nouvel
  essai, motif dans la fiche. 502/503/5xx/délai → nouvel essai, avec un **nouveau jeton** de
  relais à chaque essai.
- **Site en panne** : les envois attendent. **Studio en panne** : le site garde tout.
- **Rejeu** : même clé, même `sha256` → 200 `deja-recu`. Le nonce bloque le rejeu d'une requête.
- **Écart entre les deux côtés** (une ligne perdue, un volume restauré, un envoi refusé puis
  corrigé à la main) :
  - côté site, `GET /api/interne/epingles/etat` (signé) rend la liste `visuelId, index,
sha256, chemin` des images actives ;
  - côté Studio, la tâche quotidienne (`veille.ts`) compare cette liste à ses épingles
    éligibles ; tout écart remet un `publier` ou un `retirer` en file et **alerte** (notification
    du Studio, et canal Telegram « 🔧 Technique » si plus de 5 écarts) ;
  - une action « **Tout renvoyer** » dans le Studio remet en file toutes les épingles
    éligibles ; grâce à `deja-recu`, elle ne coûte presque rien. C'est aussi le moyen de
    reconstruire le volume `/var/data/image-bank`, seul exemplaire côté site, depuis R2.
- **Retour en arrière du site** : table additive, l'ancien code l'ignore. Interrupteur éteint →
  composant vide, route 503.
- **Rendu : ISR, choix tranché** (la v1 hésitait entre « lecture à la requête » et ISR). Les
  pages restent en ISR (`revalidate`), le composant lit la base par `unstable_cache` (étiquette
  `epingles-page:<chemin>`), et la réception appelle `revalidateTag` + `revalidatePath`. On ne
  passe **aucune** page en dynamique.
- **Préchauffage après chaque mise en ligne** : les pages sont construites avec la base bouchon,
  donc sans image. Pour éviter le trou d'une heure :
  - S-5 ajoute au site `POST /api/internal/revalidate/epingles` (même secret
    `REVALIDATE_SECRET` que l'appel existant), qui lit les `chemin` distincts de
    `EpingleSurPage`, les revalide, et les purge chez Cloudflare **par paquets de 30 URL**
    (plafond de l'offre gratuite) ;
  - le job `warm` de `deploy-coolify.yml` l'appelle juste après l'appel existant. La liste fixe
    `PATHS` et la liste de purge **ne changent pas**, donc le verrou
    `tests/unit/ci/deploy-warm-listes.spec.ts` reste vert ; un nouveau test vérifie l'appel.

### 2.6 Quand le Studio envoie-t-il ?

**À la validation de l'épingle**, avant la publication sur Pinterest, pour que le contrôle avant
départ voie l'image. Points d'appel : `validerLot` (`import-lot.ts`, après `programmerVisuel`),
la validation au calendrier (`valider-entree.ts`), la corbeille ou l'`echec_envoi` définitif
(`retirer`), une modification du lien ou de l'image (`publier`).

**Lien : l'image va là où l'épingle mène vraiment.** Une épingle déjà programmée ou publiée chez
Zernio garde **l'ancien lien** même si le Studio le corrige ensuite. L'image doit donc être sur
la page où l'internaute arrive :

1. `lienZernio` = le lien envoyé à Zernio (lu dans la publication du Studio ; s'il n'y est pas,
   lu chez Zernio par `GET /v1/posts/{id}`) ; à défaut (pas encore envoyée), `epingle.lien` ;
2. `chemin` = son chemin, ou la cible de la 301 si la page est redirigée (#2694 : pilier du
   secteur) ;
3. si le lien est corrigé **dans la fiche existante** (jamais par réimport, § 2.2) alors que
   l'épingle est déjà chez Zernio :
   - **pas encore publiée** (le cas des **98 épingles existantes : toutes programmées, aucune
     publiée**) : supprimer le post chez Zernio (`DELETE /v1/posts/{id}`, déjà dans le client)
     puis le recréer avec le bon lien ; l'image suit au nouvel envoi ;
   - **déjà publiée** : ne concerne **aucune** des 98 épingles existantes ; cas futur seulement,
     selon la réponse à la vérification du § 8. Si le lien est modifiable, le changer puis
     renvoyer ; sinon, l'image **reste** sur la page de l'ancien lien (ou sa cible 301) (D11).

---

### 2.7 Liste partagée des textes interdits (testée des deux côtés)

Une seule liste, écrite en clair, copiée **à l'identique** dans le Studio
(`src/domaine/mots-interdits-envoi.ts`, étendu) et dans le site
(`src/server/epingles/textes-interdits.ts`), avec un même fichier d'exemples JSON
(`docs/epingles/contrat/textes-interdits.exemples.json`, sans donnée réelle) que les deux suites
de tests lisent. Elle s'applique à l'alt, à la légende, au titre et au texte de l'infographie.

| Interdit                             | Pourquoi / exception                                                                      |
| ------------------------------------ | ----------------------------------------------------------------------------------------- |
| « Williams seul »                    | positionnement                                                                            |
| « son équipe »                       | positionnement                                                                            |
| « lui-même »                         | positionnement                                                                            |
| « OÜ », « Estonie »                  | identité légale : AXION IA SAS, société française ; ces mots ne doivent jamais apparaître |
| « générée par IA » (et variantes)    | aucune mention du procédé sur le site                                                     |
| « Aucun gain garanti »               | promesse de gain (déjà dans la liste Zernio)                                              |
| frais de déplacement (toute mention) | tarifs                                                                                    |
| « Grenoble »                         | sauf si `chemin` est la page Grenoble des implantations                                   |
| famille « certifié », « Qualiopi »   | déjà dans la liste partagée du Studio                                                     |
| tout prix (`contientPrix`)           | aucun prix dans le Studio                                                                 |

**Mentions IA côté site** : l'import ne doit en ajouter **aucune**. Vérifié dans le code : pas de
`digitalSourceType` ni d'`isBasedOn` (`image-seo.service.ts:210`) ; il reste à garantir, par
test, que `sourceType` n'est jamais `ai_generated`, que `isAiGenerated` est faux, et que **aucune
légende d'enrichissement automatique n'est appliquée** (pas de file `image-bank-enrich`, § 2.2).
Le `contenuIA` du Studio reste une donnée Pinterest ; il n'est pas transmis au site.

**JSON-LD** : « Axion IA SAS » vient de `IDENTITE_LEGALE.legalName`, **sans année en dur**
(l'actuel `seo.ts:2498` en a une ; on ne le copie pas).

### 2.8 Autres formats : Stories, carrousels, vidéos (V4)

La V1 ne reçoit que `type: "epingle"`. Le contrat est prêt pour la suite sans nouvelle route :

| `type`      | Réseaux                       | Images           | Ratio (bornes)                               | Largeur min. | V          |
| ----------- | ----------------------------- | ---------------- | -------------------------------------------- | ------------ | ---------- |
| `epingle`   | Pinterest                     | 1                | 2:3 ±1 %                                     | 1000         | V1         |
| `story`     | Instagram, Facebook           | 1                | 9:16 ±1 %                                    | 1080         | V4         |
| `carrousel` | Instagram, Facebook, LinkedIn | 2 à 10 (`index`) | 1:1 ±1 % ou 4:5 ±1 %, même ratio pour toutes | 1080         | V4         |
| `video`     | tous                          | —                | —                                            | —            | V4, à part |

- Les bornes vivent dans une table `BORNES_PAR_TYPE` du contrat pur (S-1), testée par type.
- Un carrousel = un `visuelId`, plusieurs lignes `index`. Le composant les montre dans l'ordre.
- **Vidéos** : elles ont déjà leur route `/api/interne/videos` (modèle `SiteVideo`, clé
  `studioVideoId`). En V4, une `story` ou un `carrousel` qui accompagne une vidéo porte
  `videoStudioId` pour que la page relie les deux ; la vidéo **n'emprunte pas** la route des
  épingles. Choix : **extension** de la table `EpingleSurPage` (champ `type`) plutôt qu'une table
  générique `VisuelSurPage` ; un renommage éventuel se fera en V4 si la table sert à plus de
  trois types.

### 2.9 Écarts constatés à l'écriture de S-2 (03/12/2026)

Six points où le code livré s'écarte de la lettre du plan. Aucun n'élargit le contrat.

1. **Variante `md` au lieu de `-lg`.** `importImage()` ne fabrique `lg` (1200 px) que si la source
   est au moins aussi large : pour une épingle de **1000 px**, le fichier principal est `md`
   (960 px). La réponse `201` et la route `image-bank` ne fixent donc pas `-lg` : l'URL rendue
   dérive de `filePath` (`/image-bank/<uuid>/<nomFichier>-md.webp?v=…` pour 1000 px).
   Les consommateurs (S-3, S-4) lisent la variante dans l'URL, jamais « lg » en dur.
2. **XMP : paramètre facultatif de l'import, pas un second passage.** § 4.7 prévoyait l'appel
   « après `importImage()` ». Réécrire le XMP après coup obligerait à réencoder (Sharp retire les
   métadonnées) : `ImportInput` reçoit donc un champ **facultatif** `xmp`, appliqué par
   `.withXmp()` sur chaque variante (WebP, miniature, AVIF, OG). Sans `xmp`, le comportement est
   strictement identique (aucune métadonnée), verrouillé par `xmp.spec.ts`.
3. **Changement de source = réimport.** § 2.2 ne tranchait pas le cas « même `sha256`, source ou
   personne différentes ». La licence est écrite dans le fichier (XMP) : changer la source change
   donc le fichier. La réception **réimporte** (nouveau dossier, ancien asset désactivé après),
   elle ne met jamais à jour la licence en base seule. La mise à jour sans téléchargement ne
   concerne que les textes et le chemin (et le retour d'une image retirée).
4. **Personne `williams` selon le contrat S-1.** § 2.4 recommande `a-propos`, `equipe/williams`
   et la page visée. Le contrat S-1 (`ROUTES_AVEC_INFOGRAPHIES`) contient déjà ces deux pages et
   refuse tout chemin hors liste : la règle est donc portée par ce contrat, sans second contrôle
   dans la réception. Aucune autre personne n'est possible (`PERSONNES` = `aucune | williams`).
5. **`photographerUrl` = URL de la photo.** Le tableau du § 2.3 disait « nom et page du
   photographe ». Le contrat S-1 ne porte qu'une URL de photo (`source.urlPhoto`) : elle est
   écrite dans `photographerUrl` ET `sourceUrl` (c'est aussi la page où figure le photographe).
6. **`?v=` = empreinte de l'original.** Le § 4.7 annonçait un `?v=` calculé sur le fichier final
   (XMP compris). Le code livré garde la règle de la banque : `fileHash` est le SHA-256 de
   l'ORIGINAL reçu, et `?v=` en reprend les 12 premiers caractères. Le XMP étant déterministe
   pour une même source, deux envois identiques donnent la même adresse.

**Porte « import synchrone » : mesurée, NON passée (décision du propriétaire du projet requise).**
`scripts/epingles/mesurer-import.mts`, 10 `importImage` d'un PNG 1000×1500 **bruité** (pire cas de
l'AVIF) sur un bac à sable de 4 vCPU où Sharp travaille sur un seul cœur : **p50 ≈ 44 s, p95 ≈
45 s**, contre 6 s au p95 exigés par § 2.2 et 10 s de délai côté Studio. Réserves honnêtes : un
bruit aléatoire est incompressible, une vraie infographie (aplats, texte) est bien plus rapide, et
ce n'est pas la machine de production. Mais l'ordre de grandeur (×7) interdit de conclure sans
mesure sur le VPS avec de vraies images. S-2 livre la voie synchrone du plan, éteinte (503) : elle
n'est **pas** à allumer avant cette mesure. Garde-fous déjà là : un seul import à la fois
(`503 import_en_cours`, `Retry-After: 60`) et le rejeu `deja-recu` qui fait converger un Studio
dont le délai de 10 s a expiré.

**Remesure après le profil « épingle »** (AVIF effort 2, pas de variante og ; 4 vCPU, 5 imports) :
bruit 1000×1500 p50 47,2 s → 1,7 s, p95 49,7 s → 2,0 s ; infographie réaliste (aplats, dégradé,
texte) p50 8,8 s → 0,65 s, p95 9,8 s → 0,69 s. Sous les 6 s exigés sur ce bac à sable ; la mesure
sur le VPS avec de vraies images reste à faire avant d'allumer la voie. Si la mesure de production dépasse 6 s : import asynchrone avec
statut, ou délai de 30 s propre à ce client (§ 2.2) — dans une PR qui ne crée aucune forme de
tâche vue par l'ancien worker.

---

## 3. Le composant du site et les pages concernées

### 3.1 `InfographiesDeLaPage` (composant serveur, zéro JavaScript client)

Fichier : `src/components/epingles/InfographiesDeLaPage.tsx`, **sans `"use client"`**.

```tsx
// Lecture : prisma.epingleSurPage.findMany({ where: { chemin, retireeLe: null }, include: { imageAsset } })
// par unstable_cache, étiquette `epingles-page:${chemin}` ; la page reste en ISR (§ 2.5).
<section aria-labelledby="infographies-titre">
  <h2 id="infographies-titre">Infographies</h2>
  <figure data-epingle={visuelId /* + "#index" pour un carrousel */}>
    <img
      src="https://axion-ia.com/image-bank/<uuid>/<nom>-lg.webp?v=<sha12>"
      srcSet="…<nom>-sm.webp 640w, …<nom>-md.webp 960w, …<nom>-lg.webp 1000w"
      sizes="(max-width: 768px) 100vw, 480px"
      width={1000}
      height={1500}
      style={{ height: "auto" }}
      loading="lazy"
      decoding="async"
      alt={texteAlt}
    />
    <figcaption>
      {legende} · {credit /* liens cliquables pour un fond de tiers */}
    </figcaption>
  </figure>
  {texteInfographie && <div className="texte-infographie">{texteInfographie}</div>}
  <JsonLd data={imageObject} />
</section>
```

- `srcSet` : la largeur annoncée est **la largeur réelle** de la variante. Les variantes WebP
  visent 640, 960, 1200 et 1920 px (`constants.ts:83-86`), mais l'import redimensionne avec
  `withoutEnlargement` et `Math.min(v.width, largeur)` (`image-import.service.ts:115`) : pour une
  source de 1000 px, `lg` et `xl` font **1000 px**. Écrire `1200w` ferait mentir le navigateur ;
  on écrit `1000w` et on ne liste pas `xl` (même fichier). Le composant calcule ces largeurs
  depuis la largeur de l'`ImageAsset`.
- `width`/`height` de l'`ImageAsset` **et** `height: auto` en CSS : le ratio est réservé (CLS 0)
  sans que l'image se déforme quand la largeur est contrainte.
- `credit` : « Infographie `IDENTITE_LEGALE.legalName` (Axion IA SAS), licence CC BY 4.0 » pour
  une image maison sans personne ; « Axion IA SAS, tous droits réservés » pour une image où
  apparaît une personne ; pour un fond de tiers, « Photo : <photographe> / Unsplash · mise en page
  Axion IA SAS », où **le photographe et Unsplash sont des liens cliquables** (page du
  photographe, page de la photo). Les **photos Unsplash+ sont exclues** (licence différente).
- Le texte de l'infographie est rendu **en HTML** sous la figure (§ 4.6).
- `<img>` natif, sans `next/image`. Jamais de `priority`, `fetchPriority="high"` ni
  préchargement.
- Rien n'est rendu (même pas le `<h2>`) s'il n'y a aucune image, si l'interrupteur est éteint,
  si la base est le bouchon, ou en cas d'erreur de lecture (attrapée, journalisée).
- Au plus **8 images par page**, les plus récentes (D5, décision W4 = A) : toutes sont
  affichées jusqu'à 8, **chargées en différé** (`loading="lazy"`), en bas de page. Le sitemap
  (§ 4.2) et le JSON-LD (§ 4.1) listent **exactement** les images affichées, ni plus ni moins.
  Placé **en bas de page, avant le dernier appel à l'action**, sous la ligne de flottaison.
- **Page mince** : sur une page courte comme le hub `/fr/secteurs` (220 lignes, peu de blocs), le
  bloc ne doit pas devenir le contenu principal. Test : sur ce hub, le bloc est après le dernier
  bloc éditorial, et une page de rendu de test vérifie qu'il n'est pas dans la première hauteur
  d'écran (768 px).

### 3.2 Pages concernées et emplacement

La liste couvre les pages de l'audit (55 pages, audit) que le code permet d'identifier. C'est
une **liste fermée** (décision W3 = A), **élargie** par rapport aux lots S-3 aux pages des
**villes**, **secteur × activité**, **guides** et **mots** (glossaire), et à la **page propre de
la ville d'origine**. Toute page de l'audit encore absente est ajoutée par le lot **S-6** (côté
site, § 5), pas par la PR qui la « découvre » : une PR du Studio ne peut pas modifier le site. Une
épingle qui vise une page **hors liste** est **refusée avec un message clair et une alerte**
(§ 2.2), jamais en silence : le mode essai (St-4) en donne la liste avant tout envoi.

| Route                                                                                                          | Rendu actuel                                   | Emplacement                                                                        | Ce qu'il faut ajouter                                                                  |
| -------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- | ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `/fr/secteurs` (hub)                                                                                           | ISR 3600                                       | après le dernier bloc éditorial (page mince)                                       | test page mince (§ 3.1)                                                                |
| `/fr/secteurs/[secteur]`                                                                                       | ISR 3600                                       | avant la FAQ, après « Qui vous accompagne »                                        | —                                                                                      |
| `/fr/formations/secteurs`                                                                                      | ISR 3600                                       | avant le CTA final                                                                 | —                                                                                      |
| `/fr/blog/[slug]`                                                                                              | ISR 3600, `dynamicParams`, deux rendus         | ancien rendu : après `ArticleSources` ; V2 : prop `infographies` passée au gabarit | les deux rendus, un test chacun                                                        |
| `/fr/implementation` (hub)                                                                                     | ISR 3600                                       | avant le CTA final                                                                 | —                                                                                      |
| `/fr/implementation/{agents,chatbot,crm-erp,documents,ia-custom,integrations,no-code,processus,structuration}` | **statique au build**                          | `ImplementationSubPageExtras` (pied commun)                                        | `export const revalidate = 3600` sur les 9 pages (D7)                                  |
| `/fr/implementation/par-fonction` (hub)                                                                        | ISR 3600                                       | avant le CTA final                                                                 | —                                                                                      |
| `/fr/implementation/par-fonction/[slug]` (13 pages, `AUTOMATISATIONS`)                                         | **statique au build**, `dynamicParams = false` | avant le CTA final                                                                 | `export const revalidate = 3600` (D7) ; `dynamicParams` reste `false`                  |
| `/fr/sites-web-augmentes/chatbot-rag`                                                                          | ISR 3600                                       | avant le CTA final                                                                 | —                                                                                      |
| `/fr/sites-web-augmentes/recherche-semantique`                                                                 | ISR 3600                                       | avant le CTA final                                                                 | —                                                                                      |
| `/fr/roi`                                                                                                      | ISR 3600 (ne lit pas la base)                  | avant le CTA final                                                                 | —                                                                                      |
| `/fr/a-propos`                                                                                                 | ISR **86400**                                  | après la carte de Williams                                                         | `unstable_cache` + `revalidatePath` suffisent ; pas de changement de `revalidate`      |
| `/fr/equipe/williams` (branche `slug === "williams"` de `equipe/[slug]`)                                       | ISR **86400**, `dynamicParams = true`          | après la bio                                                                       | idem ; le composant n'est rendu que dans la branche `williams`, jamais sur une persona |
| `/fr/journee-ia` (une épingle d'article sur quatre)                                                            | ISR 3600                                       | avant le CTA final                                                                 | —                                                                                      |

Fichiers : `src/app/[locale]/<route>/page.tsx`. `src/server/epingles/routes-avec-infographies.ts`
déclare les motifs ; un test lit chaque `page.tsx` et **échoue si le composant n'y est pas
importé**. Un `chemin` hors liste répond 422 (avec alerte).

### 3.3 Impact Web Vitals (mesurable)

| Seuil                              | Effet attendu                                                   | Comment on le mesure                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ---------------------------------- | --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| First Load JS ≤ 75 KB gz par route | **+0 octet** attendu : composant serveur                        | `pnpm bundle:check` ne mesure **que des sommes** (cliquet public 265 KB), pas le poids par route. Donc **mesure à la main**, avant et après S-3 : `next build --experimental-build-mode compile`, puis lecture de `.next/static/chunks/app/` pour chaque route du § 3.2, **en priorité les 9 + 13 pages d'implémentation qui passent en ISR**. Une passe suffit (les octets sont déterministes). Tableau avant/après dans la description de S-3. Test `infographies-sans-js-client.spec.ts` : ni `"use client"`, ni `next/image`, ni `useEffect` dans `src/components/epingles/**`. |
| LCP ≤ 1 800 ms                     | inchangé : image en `lazy`, sous la ligne de flottaison         | test qui refuse `priority`, `fetchPriority`, `preload`. `lhci` post-déploiement : une page secteur qui porte une épingle, lue en médiane sur 3 passages (D9).                                                                                                                                                                                                                                                                                                                                                                                                                       |
| CLS = 0                            | inchangé : `width`, `height`, `height: auto`                    | test qui refuse un `<img>` sans `width` ou `height` ; `lhci` post-déploiement.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| INP ≤ 100 ms                       | inchangé (aucun gestionnaire)                                   | —                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Poids HTML                         | ~+1,5 Ko par image (+ texte de l'infographie), 8 images au plus | lecture d'une page avant et après en préproduction                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |

---

## 4. Sitemap images, JSON-LD, visibilité

### 4.1 JSON-LD `ImageObject` (un par image affichée)

Nouveau constructeur `buildEpingleImageObject` dans `src/lib/seo/epingle-image.ts`. Il réutilise
les constantes de `src/lib/seo.ts` et **ne modifie pas** `buildImageObjectJsonLd` (#2698).

Image **maison** :

```json
{
  "@context": "https://schema.org",
  "@type": "ImageObject",
  "@id": "https://axion-ia.com/fr/secteurs/btp#infographie-vis_0b8e…",
  "contentUrl": "https://axion-ia.com/image-bank/<uuid>/<nom>-lg.webp?v=<sha12>",
  "url": "https://axion-ia.com/image-bank/<uuid>/<nom>-lg.webp?v=<sha12>",
  "width": 1000,
  "height": 1500,
  "encodingFormat": "image/webp",
  "caption": "<légende>",
  "description": "<texte alternatif>",
  "inLanguage": "fr",
  "license": "https://creativecommons.org/licenses/by/4.0/",
  "acquireLicensePage": "https://axion-ia.com/fr/licence-des-images",
  "creditText": "Axion IA SAS",
  "copyrightNotice": "© Axion IA SAS — CC BY 4.0",
  "author": {
    "@type": "Person",
    "@id": "<FOUNDER_PERSON_ID>",
    "name": "Williams Jullin",
    "url": "https://axion-ia.com/fr/equipe/williams"
  },
  "creator": { "@id": "https://axion-ia.com/#organization" },
  "copyrightHolder": { "@id": "https://axion-ia.com/#organization" },
  "uploadDate": "<recueLe ISO>",
  "isPartOf": { "@id": "https://axion-ia.com/fr/secteurs/btp" }
}
```

Image **de tiers** (fond Unsplash) : `license` = `https://unsplash.com/license`,
`acquireLicensePage` = la page Unsplash de la photo (`sourceUrl`), `creditText` =
« Photo : <photographe> / Unsplash », `copyrightHolder` et `creator` = `{ "@type": "Person",
"name": "<photographe>", "url": "<page du photographe>" }`, `copyrightNotice` = « © <photographe> »,
et `contributor` = la `Person` Williams Jullin (mise en page). **Jamais** CC BY 4.0.

Photo de Williams (`personne: "williams"`) : en plus, `about` = `{ "@id": "<FOUNDER_PERSON_ID>" }`, et
`license` = **l'URL de la page de licence du site** (« tous droits réservés », D3) au lieu de CC BY 4.0. **Une seule règle**, identique dans l'`ImageObject`, le sitemap (`image:license`) et le XMP (`WebStatement`).

- **`acquireLicensePage`** : la valeur actuelle (CGV, `seo.ts:2481`) mène à une page qui ne dit
  rien de la licence des images : Google peut l'ignorer. On crée une courte section « Licence des
  images » (CC BY 4.0 pour les images maison SANS PERSONNE ; les images avec Williams Jullin sont tous droits réservés, ce que le texte publié précise ; crédit demandé, contact pour les autres usages)
  sur une page existante, à décider par le propriétaire du projet (D2) ; par défaut, une ancre
  `/fr/mentions-legales#licence-des-images` plutôt qu'une page nouvelle. L'exemple ci-dessus
  montre l'emplacement, pas l'URL définitive.
- **`author` relié à `/fr/equipe/williams`** : `url` explicite, et l'`@id` est celui de
  `FOUNDER_PERSON_ID`, déjà déclaré sur la page `equipe/williams` (`williams-person.ts`) : les
  deux se rejoignent.
- `name`, `@id`, raison sociale : depuis `FOUNDER`, `FOUNDER_PERSON_ID` (`brand.ts`) et
  `IDENTITE_LEGALE.legalName` (« Axion IA SAS », décision W1 = A : crédit « Axion IA SAS » seul),
  jamais en dur ; **pas d'année** dans `copyrightNotice`. `creator` et `copyrightNotice`
  portent la raison sociale ; Williams Jullin reste `author` (`Person`).
- Un `ImageObject` par image **affichée** : au plus 8 par page (§ 3.1), exactement celles du
  sitemap.
- Chaque bloc a son `@context` (règle 5 du contrôle #2025) ; `width`/`height` en nombres.

### 4.2 `sitemaps/images-fr.xml`

Fichier exact : `src/app/sitemaps/images-fr.xml/route.ts`, plus une fonction pure
`entreesEpinglesSitemap(lignes)` dans `src/server/epingles/sitemap.ts`. **Ni**
`src/lib/seo/page-images.ts` (#2698, qui alimente `sitemap-images-services.xml`), **ni**
`src/app/sitemap.ts` (#2694).

```xml
<url>
  <loc>https://axion-ia.com/fr/secteurs/btp</loc>
  <image:image>
    <image:loc>https://axion-ia.com/image-bank/<uuid>/<nom>-lg.webp?v=<sha12></image:loc>
    <image:title><![CDATA[<légende>]]></image:title>
    <image:caption><![CDATA[<texte alternatif>]]></image:caption>
    <image:license>https://creativecommons.org/licenses/by/4.0/</image:license>
  </image:image>
</url>
```

- `image:license` suit la source : `https://unsplash.com/license` pour une image de tiers ; **l'URL de la page de licence du site** (« tous droits réservés ») pour la photo de Williams (`personne: "williams"`), comme dans l'`ImageObject` (§ 4.1) et le XMP (§ 4.7).
- Un seul `<url>` par page, avec **exactement** les images affichées (au plus 8, § 3.1) ; pages indexables seulement (`ROUTES_AVEC_INFOGRAPHIES`, pas de
  noindex, hors pages 301 de #2694).
- Au build (`stub.invalid`) : pas de branche ; repli vide sur erreur.
- La réception appelle `revalidatePath("/sitemaps/images-fr.xml")`.
- `sitemap-index.xml` inchangé ; `sitemap-hygiene.spec.ts` reste vert (prédicat propre).
- **Doublon possible avec `sitemap-images-services.xml`** : si #2698 ajoute une page de service
  au manifeste statique, la même page aura deux `<url>` dans deux fichiers, mais avec des images
  différentes : c'est permis. Un test vérifie qu'une même `image:loc` n'apparaît pas dans les
  deux fichiers.
- **Anglais** : `images-en.xml` **ne change pas**. Il reste vide et hors index tant que
  `EN_LOCALE_ENABLED` n'est pas `"true"` (`images-en.xml/route.ts:110`). Les épingles sont en
  français ; à la réactivation de l'anglais, rien n'est à faire pour elles.

### 4.3 Suites après réception (dans `after()`)

`revalidateTag("epingles-page:<chemin>")`, `revalidatePath(<chemin>)`,
`revalidatePath("/sitemaps/images-fr.xml")`, purge Cloudflare de ces URL (`revalidateAndPurge`),
IndexNow pour la page. Échec journalisé sans annuler la réception.

### 4.4 Ce que la page doit montrer pour être « conforme »

Un `<figure data-epingle="<visuelId>">` contenant un `<img>` dont le `src` contient
`/image-bank/`, avec `width`, `height`, `loading="lazy"`, un `alt` de 80 à 500 caractères (~150 quand le texte de l'infographie est déjà en HTML) et un
`<figcaption>`. Un `ImageObject` dont l'`@id` finit par `#infographie-<visuelId>`.

### 4.5 Branchement sur le contrôle avant départ (PR Studio #2025)

Règle **12 bis : l'image de CETTE épingle est sur la page**, **parmi les 8 au plus affichées** (§ 3.1) : une épingle plus ancienne que les 8 plus récentes de sa page n'est pas en faute, la règle la déclare « hors plafond » (avertissement) et non « absente » : `data-epingle="<visuelId>"` avec La règle 12 bis exige `license` dans l'`ImageObject` et l'accepte pour `personne:williams` (valeur = URL de la page de licence du site, jamais omise).
un `<img>` conforme au § 4.4, un `ImageObject` `#infographie-<visuelId>` portant `contentUrl`,
`width`, `height`, `caption`, `license`, `creditText` et `author` ; en option, l'`<image:loc>`
dans `images-fr.xml`. Avertissement d'abord, puis bloquant derrière
`publication.controle_epingle_image_sur_page_bloquant` (D6). Doute réseau = avertissement.

### 4.6 Visibilité dans Google Images et dans les IA

- **Texte de l'infographie en HTML**, sous la figure (`texteInfographie`) : Google et les IA
  lisent du texte, pas les pixels. C'est aussi ce qui rend l'image citable.
- **Nom de fichier parlant** : `<nom>-lg.webp` plutôt que `image-lg.webp` (ex.
  `ia-btp-chiffrage-chantier-lg.webp`). La route `src/app/image-bank/[id]/[file]/route.ts`
  n'accepte aujourd'hui que des noms de variantes fixes : S-2 ajoute une forme
  `<nom>-<variante>.<ext>` qui sert **le même fichier** (le nom est vérifié contre la base),
  sans nouveau fichier sur le disque.
- **llms.txt et llms-full.txt** : une ligne « Infographies » qui renvoie aux pages qui en portent
  et à `sitemaps/images-fr.xml`. À brancher **après #2709** (qui ajoute la section Blog dans
  `src/app/llms.txt/route.ts` et `llms-full.txt/route.ts`) pour éviter un conflit ; les tests
  `llms-sans-grenoble.spec.ts` et `textes-publics-positionnement.spec.ts` doivent rester verts.
- **robots.txt** : `/image-bank/` n'est pas bloqué et aucun robot d'IA n'est bloqué (constat
  § 1). S-2 ajoute un test dans `src/app/robots.spec.ts` : `/image-bank/` reste permis pour
  `*`, et donc pour Googlebot-Image, GPTBot, ClaudeBot, PerplexityBot.
- **Cloudflare** : les règles de pare-feu ne sont pas dans le dépôt. Vérification à faire en
  production (§ 8) : `curl -A "Googlebot-Image/1.0"` et `-A "GPTBot"` sur une URL
  `/image-bank/…` répondent 200 sans défi.

### 4.7 Crédit écrit dans le fichier (XMP / IPTC)

Sharp retire toutes les métadonnées (voulu pour le GPS). Le crédit doit donc être **réécrit**
après le retrait, sur chaque variante servie (WebP, AVIF), avec `withXmp()` (Sharp 0.35) :

| Champ IPTC (en XMP)                      | Image maison                                                                                                         | Image de tiers (Unsplash)                   |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| Creator (`dc:creator`)                   | Axion IA SAS                                                                                                         | <photographe> ; Axion IA SAS (mise en page) |
| Credit Line (`photoshop:Credit`)         | Axion IA SAS                                                                                                         | Photo : <photographe> / Unsplash            |
| Copyright Notice (`dc:rights`)           | © Axion IA SAS — CC BY 4.0 (« tous droits réservés » si une personne apparaît ; `license` = page de licence du site) | © <photographe> — licence Unsplash          |
| Web Statement (`xmpRights:WebStatement`) | page de licence (§ 4.1)                                                                                              | `https://unsplash.com/license`              |
| Licensor URL (`plus:Licensor`)           | page de licence                                                                                                      | page de la photo                            |

- Aucune autre donnée : ni GPS, ni appareil, ni `DigitalSourceType`.
- « Axion IA SAS » vient de `IDENTITE_LEGALE.legalName`, sans année (décision W1 = A).
- **XMP écrit une seule fois, à l'import** : pas de réencodage après, sinon les métadonnées
  disparaîtraient (Sharp les retire). Le `?v=` de l'URL est calculé sur le **fichier final** (XMP
  compris) et reste cohérent avec l'URL servie.
- Test : on relit le fichier produit (`sharp().metadata().xmp`) et on vérifie les cinq champs, et
  l'absence du tag GPS (même photo de test que `image-import.service.ts:74`).
- Fonction pure `xmpCredit(source)` dans `src/server/epingles/xmp.ts` ; l'appel se fait dans la
  route de réception, **après** `importImage()`, sans toucher au pipeline commun de la banque.

---

## 5. Découpage en PR courtes

**S = site** (`axion-ia`, depuis `main`), **St = Studio** (depuis `master`). Chaque PR est
ouverte en brouillon, passée en « prête » une seule fois (CI-LOT1), commence par un test rouge
nommé dans sa description, et ne fusionne pas sans relecture.

| #        | Dépôt  | Contenu                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Tests qui rougissent d'abord                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Relecture                                                                         | Retour arrière                                |
| -------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | --------------------------------------------- |
| **S-1**  | site   | Migration additive `EpingleSurPage` (clé `visuelId`+`index`, `type`) et `EpingleReception`. Contrat pur `src/server/epingles/contrat.ts` (Zod, `BORNES_PAR_TYPE`, source, personne, `ROUTES_AVEC_INFOGRAPHIES`, calcul du chemin depuis `lienZernio` avec la table des 301 de #2694). `textes-interdits.ts` (§ 2.7). `"epingle"` ajouté à `SOURCE_TYPES`. Exemples JSON dans `docs/epingles/contrat/`.                                                                                                                                                       | `contrat.spec.ts` (bornes par type, `type` autre qu'épingle refusé, source tiers incomplète, personne), `textes-interdits.spec.ts` (fichier d'exemples partagé), `routes-avec-infographies.spec.ts` (`todo` jusqu'à S-3)                                                                                                                                                                                                                                                                                        | **Concepteur Opus + auditeur Opus** (données, migration)                          | table laissée vide ; jamais de `DROP`         |
| **S-2**  | site   | Route `POST/DELETE /api/interne/epingles` et `GET …/etat`, via `controlerEntree`. Téléchargement borné depuis l'hôte figé (sans redirection, ≤ 20 Mo, sha256). `importImage()` en direct, **sans file BullMQ**. Licence selon la source. XMP (§ 4.7). Nom de fichier parlant dans la route `image-bank`. Verrou contre deux envois simultanés de la même clé. Mesure de l'import synchrone face aux 10 s (sinon asynchrone). `limitInputPixels`, vrai type du fichier. Purge des nonces **au fil des réceptions** (> 7 j). Test robots. Interrupteur éteint. | `reception.spec.ts` : deux `POST` parallèles de la même clé (une seule image), 401 signature/nonce, 503 interrupteur/bouchon, 422 hôte autre (SSRF), 502 sha, 200 `deja-recu`, changement de chemin, `DELETE` ; `licence-source.spec.ts` (tiers ≠ CC BY, jamais « Axion-IA » détenteur ; cas « personne: williams ⇒ all-rights-reserved, jamais CC BY (base, JSON-LD, sitemap, XMP) ») ; `aucune-mention-ia.spec.ts` (pas d'`ai_generated`, pas de file `image-bank-enrich`) ; `xmp.spec.ts` ; `robots.spec.ts` | **Concepteur Opus + auditeur Opus** (sécurité : SSRF, signature, écriture disque) | interrupteur éteint : 503                     |
| **S-3**  | site   | Composant, `buildEpingleImageObject`, pose sur toutes les routes du § 3.2, `revalidate = 3600` sur les 9 + 13 pages d'implémentation, section « Licence des images » (D2). Tableau avant/après du poids JS par route (§ 3.3).                                                                                                                                                                                                                                                                                                                                | `infographies-sans-js-client.spec.ts`, `infographies-rendu.spec.tsx` (lazy, width/height, `height:auto`, srcSet aux vraies largeurs, crédit selon la source, texte HTML, rien si vide), `page-mince-secteurs.spec.tsx`, `routes-avec-infographies.spec.ts` (vert), `pnpm bundle:check`                                                                                                                                                                                                                          | Sonnet (front) + **Opus** pour le JSON-LD                                         | interrupteur éteint : rien n'est rendu        |
| **S-4**  | site   | Branche épingles de `images-fr.xml` ; une page secteur avec épingle dans le `lhci` post-déploiement ; ligne « Infographies » dans llms.txt / llms-full.txt (après #2709).                                                                                                                                                                                                                                                                                                                                                                                    | `sitemap.spec.ts` (regroupement, licence selon la source, pas de doublon avec `sitemap-images-services.xml`, 301 exclues, rien au build) ; `sitemap-hygiene.spec.ts` vert ; tests llms existants verts                                                                                                                                                                                                                                                                                                          | Sonnet                                                                            | on retire la branche                          |
| **S-5**  | site   | Préchauffage : `POST /api/internal/revalidate/epingles` et son appel dans le job `warm` de `deploy-coolify.yml` (§ 2.5).                                                                                                                                                                                                                                                                                                                                                                                                                                     | `revalidate-epingles.spec.ts` (paquets de 30, secret), `deploy-warm-listes.spec.ts` vert, nouveau test qui exige l'appel dans `warm`                                                                                                                                                                                                                                                                                                                                                                            | **Opus obligatoire** (modifie `deploy-coolify.yml`)                               | on retire l'appel ; l'ISR rattrape en 1 h     |
| **S-6**  | site   | Ajout à la liste fermée (`ROUTES_AVEC_INFOGRAPHIES`) et pose du composant sur les pages manquantes : villes, secteur × activité, guides, mots, page de la ville d'origine, et toute page de l'audit encore absente (§ 3.2).                                                                                                                                                                                                                                                                                                                                  | `routes-avec-infographies.spec.ts` (chaque `page.tsx` listée importe le composant)                                                                                                                                                                                                                                                                                                                                                                                                                              | Sonnet                                                                            | on retire les entrées de la liste             |
| **S-7**  | site   | Action admin de retrait des orphelins (`ImageAsset` `epingle` désactivés > 30 j, dossiers du volume sans ligne), avec mode essai, jamais automatique (§ 2.3).                                                                                                                                                                                                                                                                                                                                                                                                | `orphelins.spec.ts` (essai sans écriture, jamais un fichier référencé)                                                                                                                                                                                                                                                                                                                                                                                                                                          | **Opus** (suppression de fichiers)                                                | action retirée ; rien n'est supprimé seul     |
| **St-1** | Studio | `eligible-site.ts` (§ 2.4), champs facultatifs `surSite`, `sourceImage` et `personne` dans `format-lot.ts`, liste partagée § 2.7 dans `mots-interdits-envoi.ts` (+ même fichier d'exemples), alt des épingles d'articles ≥ 80 caractères (`texte-epingle-article.ts:104`).                                                                                                                                                                                                                                                                                   | `eligible-site.test.ts` (photo de Williams acceptée et marquée, tiers sans source exclu, vidéo exclue, prix exclu, corbeille exclue, article éligible) ; `textes-interdits.test.ts` ; `pr6-import-lot` vert                                                                                                                                                                                                                                                                                                     | **Opus**                                                                          | module pur, sans effet                        |
| **St-2** | Studio | Client `src/fournisseurs/site/epingles.ts`, file `envoisEpinglesSite` (clé `visuelId:index`), tour `tourEpinglesSite`, paramètre `epingles.surSite` (éteint). Jeton de relais **de 15 min** pour ce seul usage (paramètre de durée ajouté à `creerJetonMediaBuffer`, défaut inchangé à 30 jours).                                                                                                                                                                                                                                                            | `client.test.ts`, `file.test.ts` (essais espacés, nouveau jeton à chaque essai, `refuse`), `jeton-court.test.ts` (expiré après 15 min, Buffer inchangé), `reseau-interdit` actif                                                                                                                                                                                                                                                                                                                                | **Opus**                                                                          | `epingles.surSite` éteint                     |
| **St-3** | Studio | Branchements (validation, corbeille, changement de lien ou d'image), calcul de `lienZernio`, état dans la fiche, comparaison quotidienne et action « Tout renvoyer » (§ 2.5).                                                                                                                                                                                                                                                                                                                                                                                | `branchements.test.ts`, `lien-zernio.test.ts` (lien chez Zernio prioritaire, cible 301), `ecart.test.ts` (écart → file + alerte)                                                                                                                                                                                                                                                                                                                                                                                | Sonnet ; **Opus** si `zernio.ts` est touché (à éviter)                            | interrupteur éteint                           |
| **St-4** | Studio | Rattrapage `rattraperEpinglesSurSite` en **mode essai** (listes du § 8 : éligibles, photo de Williams, tiers sans crédit, sujet faible (lien à vérifier), **sujet faible gardée** (recommandation « Pinterest seulement »), sans emplacement), puis réel sur action du propriétaire du projet. Règle 12 bis (après #2025).                                                                                                                                                                                                                                   | `rattrapage.test.ts` (essai sans écriture, rapatriée sans visuel « exclue : pas d'image », sujet faible « lien à vérifier d'abord ») ; `controle-epingle-avant-depart.test.ts` (12 bis)                                                                                                                                                                                                                                                                                                                         | **Opus**                                                                          | interrupteur éteint ; `DELETE` par `visuelId` |

**Ordre de fusion** : S-1 → S-2 → St-1 → St-2 → S-3 → S-4 → S-5 → S-6 → St-3 → St-4 → S-7.

**Mise en ligne** : depuis le 25/11/2026, le site est mis en ligne **dès que possible** après
la fusion (plus de créneaux à 12 h / 17 h / 22 h ; `AGENTS.md` décrit encore les créneaux : à
rafraîchir à part). Le site est mis en ligne par **la session `ec` seule**, le Studio par
**la session `0a`**. Aucune autre session ne lance de déploiement. On n'allume rien avant que S-1
à S-6 soient **en ligne** : vérifier l'en-tête `x-axion-build-sha`, pas la fusion.

**Fichiers réels du Studio gardés hors dépôt** : si une PR Studio touche un fichier dont le
serveur garde une version réelle hors dépôt (configuration, `deploiement/env.exemple`, listes de
référence), **prévenir le déployeur (`f4` / `0a`) avant la fusion**, sinon la garde de dérive
du déploiement bloque la mise en ligne. `SITE_EPINGLES_SECRET` est posé **hors dépôt** par le
déployeur, jamais écrit dans une PR.

**Étape 0, TOUT DE SUITE, avant le chantier** (décision W5 = A) : vérifier dans le Studio, **sur les 15 épingles au sujet faible** (audit), que **5 liens ont été corrigés le 02/12 (à vérifier) ; les 10 autres gardent leur lien**. Toute correction se fait **dans la fiche existante** (jamais par réimport, § 2.2),
en suivant § 2.6. Les 98 épingles partent ensuite **à leur date** sur Pinterest ; leur image arrive
**plus tard** sur la page, quand le chantier est en ligne.

- **(a) Les 5 déjà corrigées dans le Studio le 02/12 au soir** (`vis_ep2-0c828456`,
  `vis_ep2-1989bc38`, `vis_ep2-1c099196`, `vis_ep2-72ac9f1b`, `vis_ep2-82244648`) : l'étape 0
  **vérifie** que le lien a bien été changé **dans la fiche existante** (même `visuelId`, pas de
  réimport) et que leur post Zernio, **s'il existe déjà**, est **supprimé puis recréé** avec le
  nouveau lien ; sinon l'image irait sur l'ancienne page.
- **(b) Les 10 gardées faute de meilleure page** : le mode essai de St-4 les range dans une liste
  **« sujet faible, gardée »**, avec la recommandation **« Pinterest seulement »** tant que S-6
  n'a pas ouvert une page qui leur correspond. Cette recommandation est **écrite dans D11**. Le mode essai **liste ces 10** ; la liste est tenue hors dépôt.

**Mise en route (actions du propriétaire du projet, dans cet ordre)** :

1. Vérifier le volume (§ 2.3) et sa sauvegarde ; vérifier le comportement du relais (§ 2.2).
2. Vérifier Cloudflare pour Googlebot-Image et les robots d'IA (§ 4.6).
3. Poser les secrets des deux côtés (hors dépôt).
4. Allumer `EPINGLES_SUR_PAGES_ENABLED=true` sur l'app seulement.
5. Allumer `epingles.surSite`.
6. Lancer le rattrapage en mode essai, lire les listes, trancher D10, puis lancer en réel.
7. Après 7 jours sans refus inattendu, allumer la règle 12 bis en bloquant.

**Retour arrière global** : éteindre `epingles.surSite`, puis `EPINGLES_SUR_PAGES_ENABLED`. Les
images restent sur le volume, inertes.

---

## 6. Risques de conflit avec les PR ouvertes

| PR                                                       | Ce qu'elle touche                                                                                                                                                        | Risque                                                                                                                                                                                                                                   | Conduite                                                                                                                                                       |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **site #2694** (301 secteur × prestation vides, ouverte) | `next.config.ts`, `secteurs/[secteur]/page.tsx`, `secteurs/[secteur]/[activite]/page.tsx`, `src/app/sitemap.ts`, test `secteurs-prestations-vides.spec.ts`               | **Moyen** sur `secteurs/[secteur]/page.tsx` (S-3). S-1 a besoin de **sa table de 301** pour calculer le chemin.                                                                                                                          | Fusionner #2694 **avant** S-1. Si la table n'existe que dans `next.config.ts`, S-1 l'extrait dans un module partagé, importé par `next.config.ts`, sans copie. |
| **site #2698** (qualité des pages cibles, ouverte)       | `blog/[slug]/page.tsx`, `secteurs/[secteur]/page.tsx`, **`src/lib/seo/page-images.ts`** (manifeste de `sitemap-images-services.xml`), **crée** `src/lib/image-alt-fr.ts` | **Élevé** : mêmes pages, `altEstAnglais`. **Sitemap** : #2698 touche `page-images.ts`, ce plan touche `src/app/sitemaps/images-fr.xml/route.ts` : **pas le même fichier** ; seul risque, une même image dans deux sitemaps (test § 4.2). | Fusionner #2698 **avant** S-1. Ne toucher ni `buildImageObjectJsonLd` ni `page-images.ts`. Rebaser S-3 après #2698.                                            |
| **site #2709** (articles signés, llms.txt, ouverte)      | `blog/[slug]/page.tsx`, gabarits V2, `auteur-article.ts`, `src/app/llms.txt/route.ts`, `llms-full.txt/route.ts`, `src/app/_llms/blog.ts`                                 | **Moyen** : page blog, gabarits, et llms.txt (S-4).                                                                                                                                                                                      | Fusionner #2709 avant S-3 et S-4. Réutiliser son auteur pour `author`.                                                                                         |
| **Studio #2025** (contrôle avant départ)                 | `controle-avant-depart.ts`, `lecture-page-cible.ts`, `valider-entree.ts`, `zernio.ts`, `inscription.ts`, `registre.ts`                                                   | **Élevé** pour St-3 et St-4.                                                                                                                                                                                                             | St-3 et St-4 après la fusion de #2025. St-1 et St-2 en parallèle. Aucune PR de ce plan ne touche `zernio.ts`.                                                  |

---

## 7. Décisions du propriétaire du projet

| #       | Décision                                                                                                                                                                                                                                                                                                       | Recommandation                                                                                                                                                                                                                                                                                          |
| ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **D1**  | Option de transfert : C (relais et banque d'images du site) ou B (bucket public, à créer)                                                                                                                                                                                                                      | **C**.                                                                                                                                                                                                                                                                                                  |
| **D2**  | Licence : CC BY 4.0 **pour les images maison SANS PERSONNE** (les images avec Williams Jullin : tous droits réservés, le texte « Licence des images » le précise) ; licence d'Unsplash et crédit du photographe pour les images de tiers ; où publier la section « Licence des images » (`acquireLicensePage`) | CC BY 4.0 pour le maison ; jamais pour un tiers ; section dans `mentions-legales` (ancre), pas les CGV.                                                                                                                                                                                                 |
| **D3**  | Photo de Williams sur le site : sur quelles pages (a) `a-propos` et `equipe/williams` seulement, (b) aussi la page visée par l'épingle ; garantie « aucune autre personne » par déclaration (lot, genre) ; **licence** de toute image où il apparaît                                                           | **(b)**, avec `about` = Williams Jullin ; jamais dans le dépôt public ; clients et tiers toujours exclus. **Licence : « tous droits réservés » par défaut ; CC BY seulement pour les infographies sans personne** (provisoire, à confirmer) ; vérifier qui détient les droits de la photo.              |
| **D4**  | Les épingles apparaissent-elles aussi dans la galerie `/fr/galerie` ?                                                                                                                                                                                                                                          | Non au départ.                                                                                                                                                                                                                                                                                          |
| **D5**  | Nombre maximal par page, titre du bloc                                                                                                                                                                                                                                                                         | **8** (W4 = A : toutes affichées jusqu'à 8, chargées en différé), « Infographies ».                                                                                                                                                                                                                     |
| **D6**  | Règle 12 bis : avertissement puis bloquante, quand                                                                                                                                                                                                                                                             | Bloquante 7 jours après le rattrapage.                                                                                                                                                                                                                                                                  |
| **D7**  | `revalidate = 3600` sur les 9 sous-pages `implementation/<x>` **et** les 13 pages `implementation/par-fonction/[slug]`                                                                                                                                                                                         | Oui, après mesure du poids JS avant/après (§ 3.3).                                                                                                                                                                                                                                                      |
| **D8**  | Secrets hors dépôt, variables Coolify, volume en écriture et sauvegardé, Cloudflare, allumage, rattrapage réel                                                                                                                                                                                                 | Dans l'ordre du § 5.                                                                                                                                                                                                                                                                                    |
| **D9**  | Une page secteur avec épingle dans les URL du `lhci` post-déploiement                                                                                                                                                                                                                                          | Oui.                                                                                                                                                                                                                                                                                                    |
| **D10** | Sort des **60 épingles `vis_ep`** (titre inscrit sur l'image) et des **98 images / 55 pages** de l'audit : lesquelles vont sur le site                                                                                                                                                                         | Après le mode essai : maison → oui ; fond Unsplash → oui **seulement** avec photographe et URL retrouvés ; sans source retrouvée → Pinterest seulement.                                                                                                                                                 |
| **D11** | Épingles au sujet faible (15, audit) : sur les 15 épingles au sujet faible (audit), 5 liens ont été corrigés le 02/12 (à vérifier) ; les 10 autres gardent leur lien (étape 0). Les 98 épingles existantes sont toutes programmées, aucune publiée : le cas « déjà publiée » n'en concerne aucune              | Supprimer puis recréer chez Zernio, dans la fiche existante. Cas « publiée » : futur seulement, voir § 8. Les 5 déjà corrigées le 02/12 : vérifier lien et post Zernio ; les 10 gardées faute de meilleure page : **« Pinterest seulement »** tant que S-6 n'a pas ouvert une page qui leur correspond. |
| **D12** | Autres formats (Stories 9:16, carrousels 1:1 / 4:5, vidéos) : calendrier de la V4                                                                                                                                                                                                                              | Après 1 mois de V1 stable ; même table avec `type`.                                                                                                                                                                                                                                                     |
| **D13** | Liste partagée des textes interdits (§ 2.7) : la valider telle qu'écrite, et la page « Grenoble » exacte qui fait exception                                                                                                                                                                                    | Valider ; exception limitée à la page Grenoble des implantations.                                                                                                                                                                                                                                       |

### Décisions déjà retenues et en attente

| #      | Décision                                                     | État                                                                                                                         |
| ------ | ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| **W1** | Crédit visible : « Axion IA SAS » seul                       | **A, retenue**                                                                                                               |
| **W2** | Licence de la photo de Williams et des images où il apparaît | **Provisoire (B)** : « tous droits réservés » par défaut ; en attente de confirmation du propriétaire                        |
| **W3** | Pages futures : liste fermée mais élargie                    | **A, retenue** (lot S-6)                                                                                                     |
| **W4** | Plafond d'images par page                                    | **A, retenue** : 8, chargées en différé                                                                                      |
| **W5** | Calendrier : épingles à leur date, image plus tard           | **A, retenue** ; sur les 15 au sujet faible (audit), 5 liens corrigés le 02/12 (à vérifier), les 10 autres gardent leur lien |

## 8. Ce que ce plan n'a pas pu vérifier, et comment le trancher

- **Le recensement interne** des épingles du 02/12/2026 est hors dépôt. Le
  sort de ses chiffres :
  - **98 épingles existantes** (60 `vis_ep` + 38 `vis_ep2`, toutes programmées, aucune publiée) :
    mode essai de St-4. Une épingle **rapatriée de Zernio** n'a ni image ni lien dans le Studio :
    « exclue, pas d'image » ; réimport par lot JSON si le propriétaire le veut.
  - **60 épingles `vis_ep`** (audit : elles portent le titre inscrit sur l'image ; l'audit ne dit
    pas que ce sont des photos) : le mode essai les classe en « photo de Williams »,
    « fond de tiers avec crédit », « fond de tiers sans source » et « autre personne ». **Aucune
    ne part avant D10.** Pour celles à fond Unsplash, retrouver la photo (URL, photographe) : sans
    elle, pas de site.
  - **98 images / 55 pages** (audit) : les pages sont reportées au § 3.2 ; celles que le code n'a
    pas permis d'identifier seront ajoutées par le lot S-6 (liste fermée, § 3.2). Les images : même tri que
    ci-dessus.
  - **15 épingles au sujet faible** (audit) : sur les 15 épingles au sujet faible (audit), 5 liens ont été corrigés le 02/12 (à vérifier) ; les 10 autres gardent leur lien (étape 0 du § 5). Toute correction se fait dans la fiche existante, avant toute installation d'image, sinon l'image irait sur une page qui ne lui correspond pas. Conduite du § 2.6. Les 10 gardées : « Pinterest seulement » jusqu'à S-6 (D11) ; le mode essai les liste (liste tenue hors dépôt).
- **Pinterest et Zernio permettent-ils de changer le lien d'une épingle publiée ?** Le client
  Zernio du Studio connaît `PUT /v1/posts/{id}` et `DELETE /v1/posts/{id}`
  (`zernio-client.ts:357-359`), mais rien ne dit si un `PUT` sur un post **publié** change le
  lien chez Pinterest. À vérifier sur **une** épingle de test avant St-3 (documentation Zernio,
  puis essai réel décidé par le propriétaire du projet). Conduite : non publiée → supprimer puis recréer ; publiée et
  lien modifiable → modifier ; publiée et non modifiable → garder, et D11.
- **Le service de `/image-bank/*` en production**, le **montage en écriture** et la
  **sauvegarde** du volume : prérequis de S-2.
- **Cloudflare** : Googlebot-Image et robots d'IA sur `/image-bank/` (§ 4.6).
- **`unstable_cache`** (§ 2.5) : relire la doc de **cette** version de Next dans
  `node_modules/next/dist/docs/` (`AGENTS.md`) avant S-3 : le nom, la signature et l'interaction
  avec `revalidateTag` ont pu changer.
- **Relais du Studio et jeton de 15 min** : répond-il directement ou renvoie-t-il vers une URL R2
  signée ? (§ 2.2) — à trancher avant S-2.
- **Durée de l'import synchrone** (WebP + AVIF, 4 tailles) face au délai de 10 s du client du
  Studio (§ 2.2) — à mesurer avant S-2.
- **Droits de la photo de Williams** : qui détient les droits (photographe ?) avant toute licence
  libre (D3, W2).
- **La garde de dérive des fichiers réels du Studio** n'est pas visible dans le dépôt public :
  à confirmer auprès de `f4` / `0a` avant la première PR Studio.

## 9. Fiche d'avancement et REPRENDRE

- **Fiche d'avancement** : pas un fichier `.md` isolé. Elle suit le modèle du dépôt
  (`fiches.json` + `generer.mjs`) et sera **ajoutée dans la fiche Pinterest existante**, sous
  forme de **nouveaux lots S-x** (S-1 à S-7, St-1 à St-4), créée par S-1 et tenue à jour par
  chaque PR (site et Studio) : une ligne par PR (numéro, état, en ligne oui/non,
  `x-axion-build-sha`), une ligne par décision (D1-D13, W1-W5), une ligne par action de mise en
  route du § 5 (étape 0 comprise).
- **REPRENDRE** : dans cette fiche, un bloc « REPRENDRE » de **40 lignes au plus** : la dernière
  PR fusionnée, la suivante à ouvrir, ce qui bloque, la prochaine action du propriétaire du
  projet, et les pièges déjà rencontrés. Toute session qui reprend le chantier lit ce bloc
  d'abord, et le met à jour en partant.

---

## 10. Manques intégrés (relecture de complétude du 02/12/2026)

| #   | Manque                                                                                                                    | Où c'est traité                                    |
| --- | ------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| 1   | Photo de Williams autorisée sur le site, jamais dans le dépôt public                                                      | § 0 (5), § 1 (photo de Williams), § 2.4, § 4.1, D3 |
| 2   | Fonds Unsplash : source, crédit, licence adaptée, jamais CC BY ni Axion-IA détenteur                                      | § 0 (4), § 2.2, § 2.3, § 4.1, § 4.2, § 4.7, D2     |
| 3   | Sort des 60 épingles photo `vis_ep` et des 98 images / 55 pages de l'audit                                                | § 0 (6), § 8, D10                                  |
| 4   | Stories, carrousels, vidéos (V4) : `type`, bornes par type, table, lien avec les vidéos                                   | § 0 (10), § 2.2, § 2.3, § 2.8, D12                 |
| 5   | Clé = id du visuel, ancienne clé `ep2-` retirée du site                                                                   | § 0 (2), § 1 (clé d'épingle), § 2.2, § 2.3, § 4.4  |
| 6   | Épingles déjà chez Zernio avec l'ancien lien ; lien modifiable ?                                                          | § 2.2 (`lienZernio`), § 2.6, § 8, D11              |
| 7   | Tableau des pages complété (hubs, formations/secteurs, par-fonction, sites-web-augmentes, roi, a-propos, equipe/williams) | § 3.2                                              |
| 8   | Sur les 15 épingles au sujet faible, 5 liens corrigés le 02/12 (à vérifier), 10 gardés ; avant l'image                    | § 0 (6), § 5 (étape 0), § 8, D11                   |
| 9   | Visibilité Google Images / IA                                                                                             | § 4.6                                              |
| 10  | Champs IPTC/XMP réécrits après Sharp                                                                                      | § 1 (métadonnées), § 4.7                           |
| 11  | ISR tranché + préchauffage dans le job `warm`                                                                             | § 2.5, S-5                                         |
| 12  | Poids JS par route mesuré à la main                                                                                       | § 3.3, S-3, D7                                     |
| 13  | Mise en ligne dès que possible ; site par `ec`, Studio par `0a`                                                           | § 5                                                |
| 14  | Fichiers réels du Studio hors dépôt ; secret posé hors dépôt                                                              | § 2.2, § 5, § 8                                    |
| 15  | Liste partagée des textes interdits ; aucune mention IA ; « AXION IA SAS » sans année                                     | § 2.7, § 4.1, § 4.7, D13                           |
| 16  | `sourceType` (chaîne, pas une énumération) ; import sans tâche BullMQ                                                     | § 1 (`sourceType`, import), § 2.2, § 2.3           |
| 17  | Rattrapage d'écart, « Tout renvoyer », alerte ; volume seul exemplaire                                                    | § 2.3, § 2.5, St-3                                 |
| 18  | Relecture concepteur + auditeur Opus pour S-1 et S-2                                                                      | § 5                                                |
| 19  | Conflit #2698 sur le sitemap images : fichiers exacts                                                                     | § 4.2, § 6                                         |
| 20  | `images-en.xml` inchangé tant que l'anglais est éteint                                                                    | § 0 (8), § 4.2                                     |
| 21  | `srcSet` aux vraies largeurs, `height: auto`                                                                              | § 3.1                                              |
| 22  | Test du bloc sur une page mince (`/fr/secteurs`)                                                                          | § 3.1, § 3.2, S-3                                  |
| 23  | `acquireLicensePage` (les CGV ne parlent pas des images) ; `author` relié à `equipe/williams`                             | § 1 (JSON-LD), § 4.1, D2                           |
| 24  | Purge des nonces et des fichiers orphelins                                                                                | § 2.3, S-2                                         |
| 25  | Durée de vie du jeton du relais (30 jours → 15 min pour ce flux)                                                          | § 1 (stockage), § 2.1, § 2.5, St-2                 |
| 26  | Fiche d'avancement et REPRENDRE                                                                                           | § 9                                                |

### Relecture Opus du 02/12/2026 (verdict « à corriger »), tous points intégrés

| #   | Point                                                                                                                | Où c'est traité                       |
| --- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| 27  | Id d'une épingle importée = `vis_${cle}`, pas `vis_` + UUID ; ne jamais corriger un lien par réimport ; 98 = 60 + 38 | § 0 (2, 6), § 1, § 2.2, § 2.6, D11    |
| 28  | Crédit « Axion IA SAS » partout (légende, JSON-LD, XMP) ; « Estonie » interdit ; W1                                  | § 2.3, § 2.7, § 3.1, § 4.1, § 4.7, W1 |
| 29  | Plafond de 8 images par page ; sitemap et JSON-LD = images affichées ; règle 12 bis cohérente                        | § 3.1, § 4.1, § 4.2, § 4.5, D5, W4    |
| 30  | Liste fermée élargie ; lot S-6 ; refus avec alerte, jamais silencieux                                                | § 2.2, § 3.2, § 5, W3                 |
| 31  | Verrou contre deux envois simultanés ; import synchrone à mesurer ; `limitInputPixels` ; vrai type du fichier        | § 2.2, S-2, § 8                       |
| 32  | Calendrier réel : épingles à leur date ; 15 au sujet faible : 5 liens corrigés le 02/12 (à vérifier), 10 gardés      | § 0 (6), § 5, § 8, W5                 |
| 33  | Photo de Williams : tous droits réservés par défaut ; Unsplash : liens cliquables, Unsplash+ exclu                   | § 2.3, § 3.1, D3, W2                  |
| 34  | XMP écrit une seule fois ; ancienne image servie 30 jours ; alt ~150 si texte en HTML                                | § 2.2, § 4.4, § 4.7                   |
| 35  | Purge des nonces au fil des réceptions seulement ; action admin des orphelins = S-7                                  | § 2.3, § 5                            |
| 36  | Jeton 15 min et relais R2 signé ; `unstable_cache` ; S-5 relue par Opus ; fiche = `fiches.json` + `generer.mjs`      | § 2.2, § 5, § 8, § 9                  |
