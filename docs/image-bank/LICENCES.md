# Licence et crédit des images

## Licence d'une fiche

Dans `docs/image-bank/<lot>/fiches.json`, champ facultatif `licence`, à côté de `module` :

```json
{ "slug": "axion-ia-logo-…", "module": "logo", "licence": "all-rights-reserved-press" }
```

| Valeur                      | Ce que dit le site                                            | `licenseUrl` en base |
| --------------------------- | ------------------------------------------------------------- | -------------------- |
| `cc-by-4.0`                 | Licence CC BY 4.0, avec crédit                                | adresse CC BY 4.0    |
| `all-rights-reserved`       | Tous droits réservés                                          | vide                 |
| `all-rights-reserved-press` | Tous droits réservés, usage de presse et de citation autorisé | vide                 |

- **Champ absent** : `cc-by-4.0`. Pour un logo (`module: "logo"`) : `all-rights-reserved-press`.
  Pour une photo du fondateur : `all-rights-reserved`.
- **Refusé** : une valeur inconnue, ou un logo ou une photo du fondateur avec une autre valeur que
  la sienne. La fiche n'est pas créée ; l'import automatique refuse tout le passage dès l'essai à blanc.
- **Aucune migration** : `licenseType` est une colonne de texte, `licenseUrl` accepte le vide.
- La fiche, sa FAQ et le JSON-LD reprennent la même phrase (`droits-reserves.ts`). Pour une image
  réservée, le JSON-LD ne porte ni `license`, ni `acquireLicensePage`. Le plan du site d'images ne
  déclare aucune licence pour la galerie.

Le semis ne crée que des fiches absentes : changer `licence` ne modifie pas une image déjà en base.
Les anciens logos y restent notés `cc-by-4.0`, mais le site affiche tous les logos de la même façon :
« tous droits réservés, usage de presse et de citation autorisé » (`licenceAffichee`, règle
d'affichage : page, FAQ, JSON-LD, badges et fichiers téléchargés).

## Photos du fondateur

Décision du 22/12/2026 : toute photo où apparaît Williams Jullin est « tous droits réservés », sans
autorisation de presse ni de citation ajoutée, comme le disent les mentions légales. Hors de la galerie
(`/illustrations/…`), les pages et le plan d'images des services ne la déclarent pas non plus en CC BY.
Les photos sont nommées une par une dans `src/content/galerie/photos-fondateur.ts` ; aucune
reconnaissance de visage. **Pour en ajouter une** : son slug dans cette liste, puis ses fichiers hors
lot dans `fichiers-photos-fondateur.ts`, puis `crediter-lots.mts`. Une photo déposée par la console
reste en CC BY 4.0 tant que son slug n'est pas dans la liste (ou que « tous droits réservés » n'est
pas choisi au dépôt).

## Images faites par IA : aucune licence annoncée

Décision de décembre 2026 : les droits sur ces images ne sont pas prouvés. Pour la liste fermée de
`src/content/galerie/images-ia.ts`, le site n'annonce **rien** : ni CC BY, ni « tous droits
réservés », ni « © ». Le crédit « Axion-IA.com », la mention « Image créée avec une intelligence
artificielle » et le téléchargement restent.

- **Règle unique** : `licenceAffichee` (`droits-reserves.ts`) rend `no-license-announced` ;
  `estSousLicenceLibre` et `estSousDroitsReserves` sont faux. La colonne `licenseType` n'est pas
  réécrite (règle d'affichage).
- **JSON-LD** : ni `license`, ni `acquireLicensePage`, ni `copyrightNotice`, ni `copyrightHolder`,
  ni `copyrightYear` ; `creditText`, `creator` et `digitalSourceType` restent.
- **Fichiers** (téléchargement, carte de partage, dépôt, conversion) : créateur, crédit et source
  (`photoshop:Source`, la fiche). Ces fichiers sont dans les exclus du manifeste XMP.
- **Hors liste** : les visuels de `/illustrations/…`, même ressemblants, ne sont pas concernés.
- Les mentions légales nomment cette exception ; l'introduction et la FAQ de la galerie
  (« CC BY, hors logos et images réservées ») pas encore.

Corriger les fichiers de `public/images` (essai à blanc par défaut, aucun pixel changé) :

```bash
npx tsx scripts/image-bank/ecrire-xmp.mts --dir=public/images --retouche              # essai
npx tsx scripts/image-bank/ecrire-xmp.mts --dir=public/images --retouche --appliquer
```

## Titulaire et crédit

- **Titulaire des droits** : « Axion IA SAS » (`copyrightHolder`, `copyrightNotice`, « © »).
- **Ligne de crédit** : « Axion-IA.com » (`creditText`, crédit affiché, `photoshop:Credit`).
- Image d'un tiers : son nom aux deux endroits.

## Crédit dans les fichiers

```bash
npx tsx scripts/image-bank/crediter-lots.mts                          # essai, rien n'est écrit
npx tsx scripts/image-bank/crediter-lots.mts --appliquer --annee=2026
```

À lancer après l'ajout d'un lot. Le script écrit dans chaque `.webp`, `-thumb.webp` et `.avif` les champs IPTC au format XMP : titulaire (`plus:CopyrightOwner`, `dc:rights`), crédit
« Axion-IA.com » (`photoshop:Credit`), adresse de licence (`xmpRights:WebStatement`) et adresse de
la fiche. Pour une image réservée, les conditions d'usage (`xmpRights:UsageTerms`) remplacent
l'adresse de licence. Rien n'est ré-encodé. Un fichier déjà juste n'est pas
réécrit ; un ancien crédit est corrigé dans un WebP, son année gardée.

Il traite aussi les photos du fondateur hors lots (vignettes des portraits et espace presse, JPG compris).

Le JPG téléchargé d'une ancienne image CC BY porte le crédit « Axion-IA.com », même si son fichier
d'origine, non modifié, dit « Axion IA SAS ».

Le script met aussi à jour `empreintes-fichiers-lots.json` (SHA-256 de chaque fichier). Pour une image déjà
en base, `fileHash` se met à jour avec `scripts/image-bank/corriger-dimensions.cjs`.
