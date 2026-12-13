# Carte de visite des apporteurs : maquette validée contre carte réelle

Passe d'analyse du 13/12/2026, sur `origin/main`. **Aucun code de production modifié.**

## Méthode

- **Maquette** : `maquette-carte-visite.html` n'est pas dans `main` ; elle est sur la branche `origin/docs/maquettes-reference`, commit `227951871`, fichier `docs/maquettes-reference/carte/maquette-carte-visite.html`. Capturée avec Chromium (Playwright) à 300 dpi (85 × 55 mm = 1004 × 650 px), les exemples 1 (Léa, prune), 2 (Karim, neutre) et 3 (Karim, vert).
- **Réel** : `rendreCartePdf(modeleCarte(...), "complet")` pour trois cas, via un test vitest jetable (non commité), puis `pdftoppm -r 300`. Le fond perdu de 3 mm est rogné pour comparer carte à carte.
  - `f` : Léa Marchand, palette `collaboratrice`, page en ligne.
  - `m` : Karim Delorme, palette `collaborateur`, page en ligne.
  - `n` : Karim Delorme, neutre, sans page.
- Fichiers : `{f,m,n}-{recto,verso}-maquette-vs-reel.png` (maquette à gauche, réel à droite), plus `maquette-*.png` et `reel-*.png` séparés.
- Limites : le logo de la maquette (`img/logo-couleur.svg`) est remplacé par le SVG officiel du dépôt (même empreinte selon PLAN-EXECUTION § 1). Fraunces italique est chargée en statique (`public/fonts`), alors que la maquette demande `opsz 144 / SOFT 100` (police variable Google, hors ligne ici) : les différences de dessin de l'italique (« L », « K », « Transformez ») ne sont donc pas mesurables ici. Le cas « nom très long » (Dominique Vandenberghe-Lefebvre) n'a pas été rendu (trois cas demandés).

## Constat global

**Le PDF réel est très proche de la maquette** : fond, dégradés, halo, trame de points, arche, bulles, logo (même position, 25 mm), prénom 22 pt et trait ondulé, nom 13 pt, pilule inclinée, palettes des trois cas (couleurs identiques à la valeur près), géométrie du verso (phrase, boîte du QR de 26 mm, tache, pastille inclinée de 3°). Aucun écart de **fond, de dégradé, d'arche, d'initiale, de logo, de tailles de prénom/nom, de trame ou de couleurs par cas** n'est visible à l'œil. Il n'y a **aucun écart « visible à l'œil » de structure** : les écarts ci-dessous sont des textes voulus ou des réglages fins.

Si Will voit une carte qui « ne ressemble pas », voir la section « Pistes » plus bas : la cause la plus probable n'est pas le dessin, mais le choix de palette (neutre au lieu de prune/vert) et l'accord par défaut.

## Écarts

| # | Élément | Maquette | Réel | Gravité | Cause (fichier:ligne) | Correctif proposé |
|---|---|---|---|---|---|---|
| 1 | Mention (pilule du recto) | « Apporteuse d'affaires indépendante » / « Apporteur d'affaires indépendant » | « Collaboratrice / Collaborateur Axion-IA.com » | Visible, **voulu** (décision du 11/12, règle de fer) | `carte-visite-libelles.ts:201-203` | Aucun. Mettre à jour la maquette de référence pour ne plus induire en erreur. |
| 2 | Pastille sous le QR | « Ma page » (page en ligne) ; « La Journée IA » (neutre) | « Ma page web » ; « Axion-IA.com » | Visible, **voulu** (décision 08/12) | `carte-visite-libelles.ts:213-216` | Aucun. |
| 3 | Taille et marge blanche du QR | Modules gros : QR de la maquette (URL courte) à ras de la boîte, liseré blanc de 2,2 mm seul | Modules plus petits, marge blanche nettement plus grande autour | Visible à l'œil (le QR paraît plus petit et plus « perdu ») | `carte-visite-pdf.tsx:131` `calme = 2` ajoute 2 modules de silence en plus des 2,2 mm de la boîte (`:597`), et l'URL réelle `/c/<10 signes>` (33 signes) donne un QR version 3 (29 modules) contre un QR plus léger dans la maquette | Passer `calme` à 0 ou 1 (la boîte blanche de 2,2 mm fournit déjà la zone de silence) ; à valider par un scan papier (silence de 4 modules recommandé, 2,2 mm ≈ 2,3 modules à 26 mm/29). |
| 4 | Graisse de l'e-mail | 600 (SemiBold) | 700 (Bold) | Mineur | `carte-visite-pdf.tsx:546-551` (`fontWeight: 700`) ; la police SemiBold n'est pas dans `public/fonts` (Regular, Medium, Bold, ExtraBold seulement), `enregistrerPolices` `:53-71` | Enregistrer `Manrope-Medium.ttf` (déjà présent) en 600 pour l'e-mail, ou ajouter `Manrope-SemiBold.ttf`. |
| 5 | Bloc téléphone/e-mail, hauteur | `bottom: 10.5 mm` | `bottom` ≈ 11 mm de la carte (≈ 0,5 mm plus haut) | Mineur | `carte-visite-pdf.tsx:522` `bottom: cx(11)` | `cx(10.5)`. |
| 6 | Adresse du site, hauteur | `bottom: 4.3 mm` | 4,8 mm | Mineur | `carte-visite-pdf.tsx:561` `bottom: cx(4.8)` | `cx(4.3)`. |
| 7 | Bloc identité du recto, hauteur | `bottom: 12.2 mm` | 13 mm | Mineur (≈ 0,8 mm) | `carte-visite-pdf.tsx:389` `bottom: cx(13)` | `cx(12.2)` ; le trait ondulé suit (`:411`, maquette `bottom: -1.9 mm`, réel `-3.4 mm` en points → à recaler en même temps). |
| 8 | Phrase du verso, hauteur | `top: 4.8 mm` | ≈ 0,3 mm plus bas (interlignage du `Text` imbriqué) | Mineur | `carte-visite-pdf.tsx:501-507` (`lineHeight` 1.1 sur le bloc, corps 12,5 pt dans la ligne) | Affiner `top` de ≈ -0,3 mm après épreuve. |
| 9 | Apostrophe | « l’IA » (typographique) | « l'IA » (droite) | Mineur | `carte-visite-libelles.ts:200` | Écrire `l’IA` (le découpage de `Verso` `:484-488` fonctionne avec `'` ou `’` si l'expression régulière est adaptée : elle ne touche pas à l'apostrophe). |
| 10 | Ombres (arche, QR, pilules) | Flou CSS continu | 14 couches translucides (react-pdf sans flou) | Mineur (l'ombre est un peu plus nette/étagée à fort zoom) | `carte-visite-pdf.tsx:156-180` | Augmenter `couches` si un étagement se voit à l'impression ; sans enjeu à 300 dpi. |
| 11 | Coins arrondis | Aperçu à coins de 3 mm (option `#coins` de la maquette) | Carré, fond perdu jusqu'au bord | Aucun (normal : le coin arrondi est une option de découpe, pas du fichier) | Conforme à PLAN-EXECUTION § 3 / `plan.md` § 5 | Aucun. |
| 12 | Planche A4 | 10 cartes + traits de coupe | **Plus produite** : formats `recto`, `verso`, `complet` seulement | Écart de périmètre avec la maquette / PLAN-EXECUTION § 3 | `carte-visite.ts:19-20` | À confirmer avec Will si la planche A4 est abandonnée (le plan l'exigeait). |

Parité mesurée (RMSE normalisé carte maquette/carte réelle, recto : f 0,14, m 0,15, n 0,16 ; verso : 0,25 à 0,26) : le recto est proche, l'écart du verso vient surtout du QR (écart n° 3, motif différent) et des décalages de 0,5 mm.

## D'où vient le choix de palette

1. `src/features/apporteurs-reseau/carte-visite-donnees.ts:242-260` `lireContexteCarte(dossierId)` : lit `TeamMember` par `apporteurReseauId`, puis `resoudreFicheEquipe(slug)` ; `pageEnLigne` = fiche publiée de catégorie « apporteur » ; `palette = paletteDe(categoryAnswers)` seulement si la page est en ligne.
2. `src/lib/equipe/palette.ts:7-13` `paletteDe` : lit **uniquement** `categoryAnswers.commun.presenteeComme` (`"collaboratrice"` → prune/or ; `"collaborateur"` → vert/anis). Jamais le prénom. Toute autre valeur → `null`.
3. `carte-visite-palettes.ts:174-176` `clePalette(pageEnLigne, palette)` : `pageEnLigne && palette ? palette : "neutre"`.
4. Appelants : route PDF `supports/carte/pdf/route.ts:75-79` et aperçu `_vues/VueSupports.tsx:448`.

**Apporteur SANS page publique** (pas de fiche `TeamMember`, fiche non publiée, retirée, mauvaise catégorie, ou erreur base) : `REPLI` (`carte-visite-donnees.ts:239`) → palette **neutre** (brique et safran), accord « n » → la route prend `accord` du paramètre d'URL, sinon **« m »** (`route.ts:77`) : la carte porte « Collaborateur Axion-IA.com » tant que l'apporteuse n'a pas choisi « f » dans l'onglet. Pastille sous le QR « Axion-IA.com » ; le QR encode `/c/<code>`, qui redirige alors vers l'accueil `/fr`.

## Pistes pour « ne ressemble pas à la maquette »

1. **Palette neutre au lieu de prune/vert** : une page en ligne dont `commun.presenteeComme` est vide donne `null` → neutre, même si l'apporteur est une femme. C'est la cause la plus probable d'un « ce n'est pas la bonne couleur ».
2. **Défaut « Collaborateur »** pour toute personne sans fiche si l'accord n'est pas choisi.
3. **Mention et pastille** changées volontairement (écarts 1 et 2) : la maquette n'a pas été mise à jour.
4. **QR plus petit** (écart 3), seul écart de dessin franchement visible.
5. Autre piste non vérifiée ici : l'aperçu HTML de l'onglet Supports (`VueSupports.tsx`, copie CSS de la maquette) n'a pas été rendu dans cette passe ; il lit le même modèle, donc mêmes palettes.
