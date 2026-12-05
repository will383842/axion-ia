# Design.md — Axion-IA · Doctrine visuelle v4 « Terracotta éditorial »

> **Version v4 — PROPOSÉE, à valider par Williams.** Rédigée le 2026-12-05.
> **Référence unique de cette version : le rendu du hub `/fr/equipe` et des fiches `/fr/equipe/[slug]`**, jugé parfait par le dirigeant, qui devient la nouvelle charte. Les autres pages seront refaites ensuite, petit à petit (PAS dans ce lot : cette PR ne touche que de la documentation).
> **La couleur de marque est la terracotta. Jamais de bleu.**
> Version à regarder : `docs/design/charte-v4.html` (page autonome, lisible sans connaître le code).
> Le texte v3 complet est conservé en **Annexe A** (plus bas), sans modification. Rien n'a été retiré : là où v3 et v4 se contredisent, c'est écrit en section 2, **et ce n'est pas tranché**.
> Comment lire : « mesuré » = lu dans le code ou calculé à partir des jetons de `src/app/globals.css`. Aucune valeur n'est estimée. Quand une valeur n'a pas pu être vérifiée, c'est écrit.

## Sommaire

0. Ce que contient cette version
1. Ce qui change par rapport à v3
2. Contradictions rencontrées (NON tranchées)
3. Charte v4 — couleurs
4. Charte v4 — polices
5. Charte v4 — espacements, grilles, largeurs
6. Charte v4 — rayons, bordures, ombres, halos, dégradés
7. Charte v4 — animations et états (survol, focus)
8. Charte v4 — boutons
9. Charte v4 — cartes et pastilles
10. Charte v4 — carte de France
11. Charte v4 — FAQ et fil d'Ariane
12. Charte v4 — images et portraits
13. Charte v4 — mobile
14. Charte v4 — rythme des sections (règles d'alternance)
15. Charte v4 — recette d'une page (hub, fiche)
16. Fichiers qui font foi

Annexe A — doctrine v3 (texte d'origine, inchangé) · Fin du fichier — pages publiques à rattraper.

---

## 0. Ce que contient cette version

- Une **charte** tirée du code réel de : `src/app/[locale]/equipe/page.tsx` (hub), `src/app/[locale]/equipe/[slug]/page.tsx` (fiche) et tout ce qu'ils affichent (`src/components/equipe/**`, `FaqAccordion`, `Breadcrumbs`, `Container`, `Cta`, `Button`) + `src/app/globals.css`.
- Une **liste de ce qui change** par rapport à v3 (section 1) et de **ce qui se contredit** (section 2).
- Une **liste de pages à rattraper** (tout en bas).

⚠️ La fiche d'une personne n'a qu'**un seul gabarit** (`ProfilCollaborateur`). La fiche d'une persona éditoriale (ex. l'auteur IA) utilise encore l'ancien gabarit minimal (styles écrits en ligne, rayon 8 px) : elle n'est **pas** dans la référence v4 (voir section 2, point 19).

---

## 1. Ce qui change par rapport à v3

| #   | Sujet                   | v3 (Annexe A)                                                                 | v4 (équipe, mesuré)                                                                                                                                                                                                 |
| --- | ----------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Couleur de marque       | Bleu `#1a4dd9` = CTA primaire unique ; terracotta = accent « éditorial » rare | **Terracotta** = couleur de marque : bouton principal, liens, puces, disques, italiques. Le bleu n'apparaît nulle part sur ces pages (hors anneau de focus global, voir 2.1)                                        |
| 2   | Valeur du terracotta    | `#c24a1b`                                                                     | `#b23f16` (audit accessibilité du 2026-07-26, contraste 5,24:1 avec l'ivoire sur fond plein)                                                                                                                        |
| 3   | Texte tertiaire         | `--color-fg-muted` `#6b6155`                                                  | `#5a4f44`                                                                                                                                                                                                           |
| 4   | Jetons de couleur       | surfaces, fg, primary, terracotta, sage                                       | + `ochre` (3 tons) et `plum` (3 tons), qui servent de **couleurs de catégorie** (3.3), + `terracotta-on-mocha` `#eb8560` ; existent aussi `ink`, `mocha-fg-muted`, `border-field` (non utilisés sur ces deux pages) |
| 5   | Couleur par catégorie   | n'existe pas                                                                  | 5 catégories = 5 couleurs + 5 formes (rond, carré, triangle, losange, hexagone) ; la forme porte l'information, la couleur la redouble                                                                              |
| 6   | Fond foncé              | `bg-mocha-rich` (halos terracotta ET bleu)                                    | `bg-mocha` plat + halo **terracotta seul** (`HALO_TERRACOTTA`) ; un bandeau final `bg-terracotta-deep`                                                                                                              |
| 7   | Largeur du conteneur    | 1520 px                                                                       | 1366 px (`Container`), lecture à 768 px (`max-w-3xl`) sur le hub                                                                                                                                                    |
| 8   | Titre de page (H1)      | `.display-editorial` 88 px max (`clamp(3rem,7.5vw,5.5rem)`)                   | `.display-editorial` v3.3 : `clamp(2.5rem,4.5vw,4rem)` (40 → 64 px), interligne 1, graisse 500. Hub : H1 en sans (`clamp(2rem,4.5vw,3.25rem)`, semi-gras)                                                           |
| 9   | Titre de section (H2)   | Titre d'un thème                                                              | **Formulé en question**, en Fraunces `clamp(1.75rem,3.2vw,2.5rem)`, précédé d'un sur-titre terracotta en capitales, suivi d'une réponse directe                                                                     |
| 10  | Sur-titre (eyebrow)     | `fg-muted`, point de couleur devant, 13 px, tracking 0,16 em                  | **terracotta** (ou ivoire sur fond foncé), **sans point**, 12 px, tracking 0,14 em, graisse 600                                                                                                                     |
| 11  | Rayons                  | cartes 12 px ; > 12 px réservé aux grands blocs                               | `rounded-2xl` = **28 px** sur **toutes** les cartes, FAQ, encadrés ; pastilles et boutons `rounded-full`                                                                                                            |
| 12  | Ombres                  | cascade 5 couches ton chaud                                                   | **Pas d'ombre au repos** : une bordure 1 px. Au survol : `hover:shadow-sm` (ombre Tailwind par défaut) et −2 px de translation                                                                                      |
| 13  | Boutons                 | 7 variantes, `primary` bleu                                                   | Sur ces pages : variante `terracotta` (principal sur ivoire et sur mocha), `secondary` (principal sur le bandeau terracotta), `outline` ; toujours `pill`, taille `lg`                                              |
| 14  | Alternance des sections | « jamais 3 sections consécutives de la même surface »                         | Fiche : **jamais deux fonds foncés qui se touchent**, 1ᵉʳ fond = foncé (test `data-fond`), dernier = bandeau terracotta. Les fonds clairs alternent par habitude                                                    |
| 15  | Focus                   | anneau bleu 2 px partout                                                      | Fiche : contour **terracotta** 2 px (ou ivoire sur fond foncé). Le hub n'a pas encore ce contour (voir 2.1)                                                                                                         |
| 16  | Cartes de personnes     | n'existe pas                                                                  | Carte hub : portrait 96 px + pastille + nom + fonction + ville                                                                                                                                                      |
| 17  | Carte de France         | n'existe pas                                                                  | SVG en ligne, zéro JavaScript, points = formes de catégorie, regroupement « +N », encart outre-mer                                                                                                                  |
| 18  | Avatar à initiales      | n'existe pas                                                                  | Fond = couleur forte de la catégorie, lettres ivoire en Fraunces, deux formes géométriques translucides                                                                                                             |
| 19  | Fil d'Ariane            | une variante                                                                  | v1 conservé (12 px, `/`), posé dans un bandeau à bordure basse                                                                                                                                                      |

---

## 2. Contradictions rencontrées (NON tranchées)

> Règle de ce chapitre : **on liste, on ne choisit pas.** Chaque ligne dit ce que dit le code, ce que dit un document, et pourquoi cela pose question. La décision revient à Williams.

### 2.1 Bleu et focus

1. **Anneau de focus global = bleu.** `globals.css` : `:focus-visible { outline: 2px solid var(--color-primary) }` (`#1a4dd9`). Sur la **fiche**, presque chaque lien le remplace par un contour terracotta (`focus-visible:outline-terracotta`) et les boutons par un anneau terracotta ou ivoire (`ActionsFiche.tsx`, qui l'écrit : « jamais le bleu de `Button` »). Sur le **hub**, rien ne le remplace : le lien du nom dans une carte, les liens en terracotta souligné, le fil d'Ariane et les questions de la FAQ (`FaqAccordion`) **reçoivent donc l'anneau bleu**. Charte demandée : « jamais de bleu ».
2. **`Button` : variante par défaut = `primary` bleue**, anneau de focus `ring-primary`. Les pages équipe n'utilisent jamais le défaut, mais tout nouveau bouton posé sans variante sera bleu.
3. **Doctrine v3 (§2.3, §11, §12)** : « `#1a4dd9` est la seule couleur autorisée sur un CTA primaire » + « confirmé par grep CI ». Les boutons principaux de l'équipe sont terracotta. Le grep CI n'a pas été relancé ici.
4. **`FaqAccordion`** contient un lien « Page dédiée » en `text-primary` (bleu), non affiché sur le hub (la propriété `permalinkBase` n'y est pas posée) mais présent dans le composant.
5. Les halos globaux `.bg-halo-warm`, `.bg-halo-cool`, `.bg-mocha-rich` contiennent chacun un dégradé **bleu** (`rgba(26,77,217,…)`). Le hub utilise `bg-halo-warm` pour son titre (bleu à 6 % en bas à gauche) alors que la fiche utilise un halo terracotta seul : **le titre du hub n'est donc pas 100 % sans bleu**.
6. `--color-primary`, `--color-info`, `--color-accent-*` (violet, rose, vert vif, orange, jaune, rouge) restent déclarés dans `globals.css` (« Compatibilité v1/v2 ») et utilisés ailleurs sur le site.

### 2.2 Valeurs de couleur

7. **Terracotta** : v3 dit `#c24a1b`. `globals.css` dit `#b23f16`. Restent à l'ancienne valeur : `--color-warning: #c24a1b`, `rgba(194, 74, 27, …)` dans `HALO_TERRACOTTA` (le halo du héros et des sections foncées), dans `.bg-halo-warm` et `.bg-mocha-rich`. Le halo du héros est donc dessiné avec l'**ancien** terracotta, le texte et les boutons avec le **nouveau**. `--shadow-cta-terracotta` (`rgba(205, 107, 72, 0.6)`) est déclaré « volontairement différent ». Le commentaire du `viewport.themeColor` de `layout.tsx` demande une copie manuelle du hex (non lue ici).
8. **`--color-fg-muted`** : v3 `#6b6155` (et `--color-gray-600` le garde) ; code `#5a4f44`.
9. **Rapports de contraste de v3 (§13) périmés.** v3 : `fg` sur `bg` ≈ 14,0:1 ; mesuré avec les jetons actuels **16,69:1**. v3 : `mocha-fg` sur `mocha` ≈ 12,5:1 ; mesuré **13,70:1** (et `globals.css` annonce « 18,3:1 » pour `mocha-fg` sur `ink`, autre fond). v3 : terracotta sur `bg` ≈ 4,8:1 « texte large uniquement » ; mesuré **5,47:1**, donc valable pour du texte courant. v3 : `fg-muted` sur `bg` 5,9:1 ; mesuré **7,50:1**.
10. **Couleurs ocre et prune** : le commentaire de `globals.css` dit « ne PAS réutiliser hors du système de cartes services sans arbitrage Will ». L'équipe les utilise comme couleurs de catégorie (Apporteur, Spécialiste IA). Pas de trace d'arbitrage trouvée dans les fichiers lus.
11. **Mapping module → couleur de v3 §2.6** (Interventions bleu, Audit orange, Implémentation violet…) : n'a pas de pendant sur l'équipe, qui n'utilise que les 5 couleurs de catégories + terracotta.
12. **Contraste du terracotta sur sable** : 4,81:1 (mesuré), au-dessus du seuil AA de 4,5 mais près de la limite. Le hub pose des liens `text-terracotta` sur le sable (encadré de transparence).

### 2.3 Typographie

13. **H1 : trois valeurs.** v3 : 88 px max. Code : `.display-editorial` 40 → 64 px (« v3.3, 2026-07-19, Will » dans `globals.css`). Hub : H1 **sans** semi-gras 32 → 52 px (pas `display-editorial`). Fiche : H1 **Fraunces** 500, 40 → 64 px. Le hub et la fiche, jugés tous deux parfaits, n'ont donc **pas le même H1**.
14. **Sur-titre** : v3 = gris sourd avec point de couleur ; code = terracotta, sans point, tracking 0,14 em. Autres sur-titres mesurés dans le même gabarit : 0,12 em (libellés « Coût / Action / Gain » en 11 px, libellés de la grille « En bref » en 12 px), `tracking-wide` (pastille de catégorie). Cinq valeurs de tracking pour les capitales.
15. **Tailles hors échelle.** Le hub et la fiche écrivent `text-[15px]` (équivaut à `text-sm`, 15 px), `text-[11px]`, `tracking-[0.14em]`, `tracking-[0.12em]`, `clamp(…)` en dur. Aucun jeton n'existe pour 11 px, ni pour les `clamp` de H1 hub, H2 de question, chiffres clés.
16. **Graisses.** `layout.tsx` charge Manrope en **400 et 600** seulement, Fraunces en 400, 500, 600 (+ italiques). Le code demande aussi `font-medium` (500) et `font-bold` (700) sur Manrope (chips, « Gain », « Ce que vous obtenez ») : le navigateur retombe sur la face disponible la plus proche (le commentaire de `globals.css` dit que le 500 s'affiche en 400). Non mesuré à l'écran dans cette tâche.
17. **Inter** : v3 §12 le bannit ; `src/fonts/inter-latin-var.woff2` est chargé par la console admin. Hors périmètre équipe, signalé car la doctrine dit « seuls Manrope, Fraunces, Inconsolata ».

### 2.4 Rayons, ombres, structure

18. **Rayons.** v3 : cartes 12 px, « > 12 px autorisé seulement sur hero blocks et cards éditoriales premium ». Code : `rounded-2xl` = **28 px** (jeton `--radius-2xl` surchargé) sur chaque carte, ligne de FAQ, encadré, tuile. `rounded-xl` = 20 px sur les tuiles d'icônes de 40 px (ce qui les arrondit presque en cercle). Portrait : classes `rounded-3xl` (valeur Tailwind par défaut, 24 px, non surchargée) **et** `rounded-2xl` posées ensemble (`PortraitCollaborateur` + `CarteCollaborateur`) : laquelle gagne dépend de l'ordre du CSS généré, **non vérifié** (pas de build dans cette tâche). Le lint `pnpm radius:check` n'a pas été relancé.
19. **Fiche d'auteur persona** (type `auteur`, ex. l'auteur IA) : gabarit en styles écrits en ligne (`style={{…}}`, rayon 8 px, `fontSize: 14`, pas de conteneur de lecture), très différent du gabarit v4. Non couvert par la charte v4.
20. **Ombres.** `hover:shadow-sm` (carte « En bref », « Vous êtes ») est l'ombre Tailwind par défaut, non surchargée dans `@theme` : elle n'est pas dans les jetons `--shadow-*` ton chaud, et v3 §12 interdit les ombres « ton froid ». Valeur exacte non relevée ici.
21. **Alternance.** v3 : jamais 3 sections consécutives de même surface. Hub : titre (halo) puis **toutes** les sections sur le fond ivoire de page (6 sections ou plus, sans alternance), puis un encadré sable. Fiche : seul le cas « deux fonds foncés » est vérifié par test ; deux sections claires de même ton peuvent se suivre (ex. « En bref » ivoire puis, si « Vous êtes » est absent, « Avant / après » ivoire).
22. **FAQ : deux styles.** Hub = `FaqAccordion` (lignes à filet bas, pas de carte, « + » gris, réponse 15 px). Fiche = `FaqFiche` (carte blanche rayon 28 px, « + » terracotta, réponse 18 px, cible 44 px mini). Même contenu fonctionnel, deux dessins.
23. **Liens.** Hub : `text-terracotta underline` (souligné par défaut, décalage standard). Fiche : `text-terracotta` ou `text-terracotta-deep`, `underline-offset-4`, souligné seulement au survol, ou souligné permanent selon le composant. Pas de règle unique.
24. **Largeur de conteneur** : v3 (Annexe A §8.2, §14) = 1520 px. `Container.tsx` = 1366 px (« SSOT largeur 2026-06-03 »). Le Header et le Footer sont en `max-w-[1920px]` (« pleine page », 2026-06-08, selon le commentaire).
25. **Doc interne** : v3 §7 nomme l'easing `--ease-out-webflow` ; v3 §16.7 interdit ce nom ; le code a `--ease-out-editorial`. Le titre de `Design.md` v3 disait « Dernière synchro 2026-05-08 », avant plusieurs changements de jetons.
26. **Breakpoints.** v3 §8.1 : xs 479, md 768, lg 992, xl 1280. Code : + `sm` 640 (ajouté le 2026-08-10), + `nav` 1280, `navair` 1366. Le gabarit équipe s'appuie sur `sm`, `lg`, `xl`.
27. **Performance.** `AGENTS.md` fixe des budgets Web Vitals (CLS = 0, LCP ≤ 1 800 ms…). Les composants équipe sont des Server Components sans JavaScript client, mais les rapports de mesure de ces deux pages n'ont pas été consultés ici : on ne dit donc pas que la charte v4 respecte les budgets, on dit que son code n'ajoute aucun JavaScript client.

---

## 3. Charte v4 — couleurs

### 3.1 Surfaces

| Nom (jeton)                                  | Hex       | Où                                                                                                      |
| -------------------------------------------- | --------- | ------------------------------------------------------------------------------------------------------- |
| Ivoire `--color-bg`                          | `#faf8f3` | Fond de page, sections « claires » par défaut, contour des formes de la carte                           |
| Papier `--color-paper`                       | `#ffffff` | Cartes, lignes de FAQ, chips, carte d'identité « En bref », encoche outre-mer                           |
| Sable `--color-sand`                         | `#f0e9da` | Sections « crème » (Vous êtes, Journée IA, Partout en France), encadré de transparence, tuile « Mocha » |
| Mocha `--color-mocha`                        | `#2a2520` | Héros de la fiche, sections foncées (Rassurance, Citations), carte « mise en avant » des services       |
| Mocha doux `--color-mocha-soft`              | `#3d362f` | Puces de preuve du héros (60 %), tuiles de Rassurance (50 %)                                            |
| Terracotta profond `--color-terracotta-deep` | `#8c3010` | **Bandeau d'appel final** (fond), texte au survol, texte fort sur fond clair                            |
| Terracotta doux `--color-terracotta-soft`    | `#f5e3d8` | Fond de la colonne « Après », de la conclusion de méthode, tuile d'icône « Direction »                  |

### 3.2 Textes et traits

| Nom (jeton)                                        | Hex       | Où                                                                                  |
| -------------------------------------------------- | --------- | ----------------------------------------------------------------------------------- |
| Texte `--color-fg`                                 | `#1a1815` | Titres et texte principal sur fond clair                                            |
| Texte doux `--color-fg-soft`                       | `#524b41` | Paragraphes courants, réponses de FAQ, descriptions de cartes                       |
| Texte discret `--color-fg-muted`                   | `#5a4f44` | Dates, fil d'Ariane (12 px), libellés « Coût / Action », têtes de colonne « Avant » |
| Ivoire sur foncé `--color-mocha-fg`                | `#f7f3ea` | **Tout** le texte sur fond mocha ou terracotta profond (aucune opacité réduite)     |
| Terracotta `--color-terracotta`                    | `#b23f16` | Sur-titres, liens, puces, disques de frise, « + » de FAQ, bouton principal (fond)   |
| Terracotta sur mocha `--color-terracotta-on-mocha` | `#eb8560` | Nom en italique, icônes, gros chiffres et guillemets sur fond mocha                 |
| Bordure `--color-border`                           | `#e5ddc8` | Contour des cartes, fil d'Ariane, séparateurs de FAQ                                |
| Bordure forte `--color-border-strong`              | `#c8bda0` | Chips, boutons « outline », contour pointillé « Avant », pourtour de carte de ville |
| Bordure sur mocha `--color-border-on-mocha`        | `#4a4239` | Puces du héros, portrait du héros, filet des chiffres clés, tuiles de Rassurance    |

> Règle écrite dans le code : le terracotta **de marque** `#b23f16` donne 2,61:1 sur mocha, donc **jamais en texte sur fond foncé** ; on y utilise `terracotta-on-mocha` `#eb8560` (5,82:1 sur mocha).

### 3.3 Couleur par catégorie de collaborateur

Source : `src/lib/equipe/categories.ts` (jeton) et `src/components/equipe/couleurs-categorie.ts` (variante « forte »). **Trois informations par catégorie : couleur + forme + libellé** (jamais la couleur seule).

| Catégorie            | Jeton (forme / point)  | Forme    | Variante forte (texte sur ivoire, fond d'avatar) | Fond de tuile d'icône / texte de tuile                               |
| -------------------- | ---------------------- | -------- | ------------------------------------------------ | -------------------------------------------------------------------- |
| Direction            | `terracotta` `#b23f16` | rond     | `terracotta` `#b23f16`                           | `terracotta-soft` / `terracotta-deep`                                |
| Spécialiste IA       | `plum` `#7c4a63`       | carré    | `plum` `#7c4a63`                                 | `plum-soft` `#efe2ea` / `plum-deep` `#5a3348`                        |
| Développeur          | `sage` `#5e6c54`       | triangle | `sage` `#5e6c54`                                 | `sage-soft` `#e6ebe2` / `sage`                                       |
| Apporteur d'affaires | `ochre` `#b06a12`      | losange  | `ochre-deep` `#7d4a0a`                           | `ochre-soft` `#f6e7cf` / `ochre-deep`                                |
| Partenaire           | `mocha` `#2a2520`      | hexagone | `mocha` `#2a2520`                                | `sand` / `mocha` (Grille « En bref »), `sand` / `fg` (« Vous êtes ») |

Ordre d'affichage du hub : Direction (1), Spécialistes IA (2), Développeurs (3), Apporteurs d'affaires (4), Partenaires (5). Une catégorie vide n'a pas de section.

### 3.4 Contrastes mesurés (formule WCAG 2.x, jetons de `globals.css`)

| Paire (texte sur fond)                                                    | Rapport                           | Niveau                                         |
| ------------------------------------------------------------------------- | --------------------------------- | ---------------------------------------------- |
| `fg` sur ivoire / papier / sable                                          | 16,69 / 17,72 / 14,66             | AAA                                            |
| `fg-soft` sur ivoire / papier / sable                                     | 8,10 / 8,60 / 7,12                | AAA                                            |
| `fg-muted` sur ivoire / papier / sable                                    | 7,50 / 7,96 / 6,59                | AAA                                            |
| `terracotta` sur ivoire / papier / sable                                  | 5,47 / 5,81 / 4,81                | AA                                             |
| `terracotta-deep` sur ivoire / papier / sable                             | 7,77 / 8,25 / 6,83                | AAA                                            |
| `terracotta-deep` sur `terracotta-soft`                                   | 6,62                              | AA (≥ 4,5 ; AAA texte large)                   |
| `fg` sur `terracotta-soft`                                                | 14,22                             | AAA                                            |
| `mocha-fg` sur `mocha` / `mocha-soft`                                     | 13,70 / 10,73                     | AAA                                            |
| `mocha-fg` sur `terracotta-deep` (bandeau final)                          | 7,45                              | AAA                                            |
| `mocha-fg` sur `terracotta` (bouton principal)                            | 5,24                              | AA                                             |
| `terracotta-on-mocha` sur `mocha` / `mocha-soft`                          | 5,82 / 4,56                       | AA                                             |
| `terracotta` sur `mocha` (**interdit en texte**)                          | 2,61                              | échec                                          |
| `sage` sur ivoire / papier ; sur `sage-soft`                              | 5,28 / 5,60 ; 4,63                | AA                                             |
| `plum` sur ivoire ; `plum-deep` sur `plum-soft`                           | 6,56 ; 8,36                       | AA / AAA                                       |
| `ochre-deep` sur ivoire ; sur `ochre-soft`                                | 6,93 ; 6,04                       | AA                                             |
| `ochre` (forme seule) sur ivoire                                          | 4,02                              | ≥ 3 : OK pour une **forme**, pas pour du texte |
| Lettres ivoire sur avatar : terracotta / plum / sage / ochre-deep / mocha | 5,47 / 6,56 / 5,28 / 6,93 / 14,30 | AA et plus                                     |
| `border` / `border-strong` sur ivoire                                     | 1,28 / 1,76                       | décoratif (pas un seuil d'interface)           |
| `border-on-mocha` sur mocha                                               | 1,54                              | décoratif                                      |

> Calculés pour cette PR avec la formule WCAG (script jetable, résultat arrondi à 2 décimales). Les tests du dépôt `contraste-categories.spec.ts` et `contraste-gabarit.spec.ts` lisent `globals.css` et imposent ≥ 3:1 (forme) et ≥ 4,5:1 (texte) ; cette PR ne les a pas relancés.

### 3.5 Règles d'usage de la couleur

1. **Une seule couleur de marque : la terracotta.** Pas de bleu, pas de violet vif, pas de vert vif sur ces pages.
2. Terracotta = **action et signature** : bouton principal, lien, sur-titre, puces, disques numérotés, trait de frise, « + » de FAQ, italique du nom du dirigeant.
3. Sur fond foncé : texte `mocha-fg`, accents `terracotta-on-mocha`. Aucune opacité ne remplace une couleur de texte (le code écrit : « une opacité ne se calcule pas, donc elle ne se vérifie pas »).
4. Les couleurs de catégorie ne servent que : pastille (forme + libellé), points de carte, avatar, tuile d'icône de la fiche de cette catégorie, puces de compétences.
5. Pas de noir pur : `fg` `#1a1815` ; `mocha` `#2a2520`.

---

## 4. Charte v4 — polices

Polices chargées (`src/app/[locale]/layout.tsx`, `next/font/local`, fichiers dans `src/fonts/`) :

| Rôle   | Famille     | Graisses chargées                      | Variable CSS   | Repli (dans `globals.css`)                                                                                                                   |
| ------ | ----------- | -------------------------------------- | -------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Texte  | Manrope     | 400, 600 (un seul fichier variable)    | `--font-sans`  | « Manrope Fallback » (Arial / Liberation Sans, métriques recalées), puis `-apple-system`, `Segoe UI`, `system-ui`                            |
| Titres | Fraunces    | 400, 500, 600, + italiques 400/500/600 | `--font-serif` | « Fraunces Fallback » (Times / Liberation Serif), puis `Iowan Old Style`, `Palatino Linotype`, `Palatino`, `URW Palladio L`, `P052`, `serif` |
| Code   | Inconsolata | variable                               | `--font-mono`  | `ui-monospace`, `SFMono-Regular`, `Menlo`. **Non utilisée** sur le hub ni la fiche.                                                          |

Échelle Tailwind surchargée (`@theme`, v3.2) : `text-xs` n'est pas surchargé (12 px, valeur Tailwind) ; `text-sm` 15 px (interligne 1,55) ; `text-base` 18 px (1,7 ; −0,005 em) ; `text-lg` 20 px (1,55) ; `text-xl` 22 px (1,45) ; `text-2xl` 26 px (1,35 ; −0,015 em) ; `text-3xl` 32 px (1,2) ; `text-4xl` 40 px ; `text-5xl` 52 px ; `text-6xl` 64 px ; `text-7xl` 80 px.

> Les interlignes `leading-relaxed` (1,625), `leading-snug` (1,375), `leading-tight` (1,25), `leading-[1.1]` sont ceux de Tailwind, non surchargés ici.

### 4.1 Hiérarchie réellement utilisée

| Rôle                        | Police / graisse              | Taille (px)                                                       | Interligne / tracking                   | Couleur                                                                    | Où                                     |
| --------------------------- | ----------------------------- | ----------------------------------------------------------------- | --------------------------------------- | -------------------------------------------------------------------------- | -------------------------------------- |
| **H1 de la fiche**          | Fraunces 500                  | `clamp(2.5rem, 4.5vw, 4rem)` = 40 → 64                            | 1 ; −0,03 em (`.display-editorial`)     | `mocha-fg` ; nom de famille du dirigeant en `terracotta-on-mocha` italique | Héros de la fiche                      |
| **H1 du hub**               | Manrope 600 (semi-gras)       | `clamp(2rem, 4.5vw, 3.25rem)` = 32 → 52                           | 1,1 ; `tracking-tight` (−0,025 em)      | `fg`                                                                       | Titre du hub                           |
| Sous-titre du héros         | Manrope 600                   | 20 (`text-lg`)                                                    | défaut                                  | `mocha-fg`                                                                 | Fiche                                  |
| Réponse du héros (lead)     | Manrope 400                   | 22 → 26 (`text-xl sm:text-2xl`)                                   | `leading-snug` 1,375                    | `mocha-fg`                                                                 | Fiche, `max-w-2xl`                     |
| Réponse du hub              | Manrope 400                   | 20 (`text-lg`)                                                    | `leading-relaxed` 1,625                 | `fg`                                                                       | Hub                                    |
| **H2 « question »** (fiche) | Fraunces 400 (par défaut)     | `clamp(1.75rem, 3.2vw, 2.5rem)` = 28 → 40                         | `leading-tight` 1,25 ; `tracking-tight` | `fg` / `mocha-fg` ; `max-w-3xl`                                            | Chaque section de fiche                |
| H2 du bandeau final         | Fraunces 400                  | `clamp(2rem, 4vw, 3rem)` = 32 → 48                                | `leading-tight` ; `tracking-tight`      | `mocha-fg`                                                                 | Bandeau terracotta                     |
| **H2 du hub**               | Manrope 600                   | 26 (`text-2xl`)                                                   | `tracking-tight`                        | `fg`                                                                       | Sections du hub                        |
| Réponse de section          | Manrope 400                   | 20 → 22 (`text-lg sm:text-xl`)                                    | `leading-relaxed`                       | `fg-soft` (clair) / `mocha-fg` (foncé), `max-w-3xl`                        | Sous chaque H2 de fiche                |
| **H3 de carte** (fiche)     | Fraunces 400                  | 22 (`text-xl`) ; vedette 32 (`text-3xl`) ; frise 26 (`text-2xl`)  | `leading-snug`                          | `fg` / `mocha-fg`                                                          | Cartes « Vous êtes », services, étapes |
| H3 de carte (hub)           | Manrope 600                   | 20 (`text-lg`)                                                    | défaut                                  | `fg`                                                                       | Nom dans la carte de personne          |
| H3 de FAQ                   | Manrope 600                   | 18 (`text-base`)                                                  | `leading-snug`                          | `fg`                                                                       | Questions de la fiche                  |
| Corps                       | Manrope 400                   | 18 (`text-base`) ; 20 pour intros (`text-lg`)                     | 1,7 / 1,625                             | `fg-soft`                                                                  | Paragraphes                            |
| Texte de carte compact      | Manrope 400                   | 15 (`text-[15px]`)                                                | défaut / `leading-snug`                 | `fg-soft`                                                                  | Fonction, ville, lignes Coût/Action    |
| **Sur-titre**               | Manrope 600, capitales        | 12 (`text-xs`)                                                    | tracking 0,14 em                        | `terracotta` (clair) / `mocha-fg` (foncé)                                  | Au-dessus des H2 de fiche              |
| Pastille de catégorie       | Manrope 600, capitales        | 12 (`text-xs`)                                                    | `tracking-wide` (0,025 em)              | variante forte de la catégorie                                             | Hub, héros, légende                    |
| Libellé de grille           | Manrope 600, capitales        | 12 ; 11 (Coût/Action/Gain) ; 14 (titre de grille « Par taille… ») | 0,12 em                                 | `fg-muted`                                                                 | « En bref », « Vous êtes »             |
| Chiffre clé                 | Fraunces, chiffres tabulaires | `clamp(2.5rem, 5vw, 4rem)` = 40 → 64                              | 1 ; `tracking-tight`                    | `terracotta-on-mocha`                                                      | Rangée de chiffres du héros            |
| Citation principale         | Fraunces italique             | `clamp(1.5rem, 3vw, 2.25rem)` = 24 → 36                           | `leading-snug`                          | `mocha-fg`                                                                 | Section « Sur le terrain »             |
| Année de parcours           | Fraunces                      | 32 (`text-3xl`)                                                   | 1                                       | `terracotta`                                                               | Frise du parcours                      |
| Date « Mis à jour le »      | Manrope 400                   | 15 (`text-sm`)                                                    | défaut                                  | `fg-muted` (hub) / `mocha-fg` (fiche)                                      | Sous la réponse                        |
| Fil d'Ariane                | Manrope 400                   | 12 (`text-xs`)                                                    | défaut                                  | `fg-muted` ; page courante `fg`                                            | Haut de page                           |

> ⚠️ Toute classe `text-*` vaut la valeur de l'échelle surchargée ci-dessus, pas celle de Tailwind par défaut (ex. `text-3xl` = 32 px, pas 30).

---

## 5. Charte v4 — espacements, grilles, largeurs

Unité Tailwind v4 : 1 unité = 0,25 rem (4 px). Spacings fractionnaires déclarés : `0_25` 0,0625 rem, `0_5` 0,15 rem, `0_75` 0,2 rem, `1_5` 0,35 rem (hérités v1).

### 5.1 Conteneur

`Container` : `mx-auto w-full max-w-[1366px] px-4 sm:px-6 lg:px-10 xl:px-16` = marges latérales **16 / 24 / 40 / 64 px**. Sur le hub, le conteneur est resserré à `max-w-3xl` (**768 px**) pour la lecture ; la section de la carte garde 1366 px, avec la carte centrée à 768 px (`max-w-3xl`).

### 5.2 Hauteurs de sections

| Contexte                                                     | Padding vertical                            |
| ------------------------------------------------------------ | ------------------------------------------- |
| Fil d'Ariane (bandeau)                                       | `py-3` (12 px) + `border-b`                 |
| Titre du hub                                                 | `py-12 sm:py-16` (48 → 64 px)               |
| Sections du hub (carte, catégories, travail, rejoindre, FAQ) | `py-8 sm:py-10` (32 → 40 px)                |
| Encadré de fin du hub                                        | `pt-4 pb-16`                                |
| Héros de la fiche                                            | `py-14 sm:py-18 lg:py-24` (56 → 72 → 96 px) |
| Section de fiche (`SectionFiche`)                            | `py-16 sm:py-20 lg:py-24` (64 → 80 → 96 px) |
| Bandeau d'appel final                                        | `py-16 sm:py-20`                            |
| Pied de fiche (liens)                                        | `py-10`                                     |

Entre l'en-tête de section et son contenu : `mt-10` (mobile) / `lg:mt-14`. Sur-titre → H2 : `mt-3` (en-tête de fiche) ou `mt-2` (blocs « Vous êtes », « Partout »). H2 → réponse : `mt-4`.

### 5.3 Espacements fréquents

- Grilles de cartes : `gap-4` (16 px) pour « En bref », « Vous êtes », liste du hub ; `gap-5` (20 px) pour les services ; `gap-3` pour la FAQ de fiche ; `gap-10` / `lg:gap-6` pour les frises ; `gap-12` entre texte et portrait du héros.
- Rangées de chips : `gap-2` à `gap-2.5` ; boutons : `gap-4` ; liens du pied : `gap-3`.
- Retraits internes de carte : `p-4` (carte de personne), `p-4 sm:p-5` (« En bref »), `p-5` (« Vous êtes », avant/après, conclusion), `p-6` (service, rassurance), `p-8 sm:p-10` (service mis en avant).

### 5.4 Grilles

| Bloc                    | Colonnes (mobile → grand écran)                                       |
| ----------------------- | --------------------------------------------------------------------- |
| Héros fiche             | 1 colonne ; `lg` : `minmax(0,1.15fr) / minmax(0,0.85fr)`              |
| Chiffres clés           | 2 colonnes ; `lg` : 4 colonnes avec filets verticaux                  |
| « En bref »             | 1 ; `sm` 2 ; `lg` 3                                                   |
| « Vous êtes » (tailles) | 1 ; `sm` 2 ; `lg` 3                                                   |
| « Vous êtes » (métiers) | 1 ; `sm` 2 ; `lg` 3 ; `xl` 4                                          |
| Frise de 3 étapes       | 1 (trait vertical) ; `lg` 3 (trait horizontal)                        |
| Frise de 5 étapes       | 1 ; `sm` 2 ; `lg` 3 ; `xl` 5 (trait horizontal à partir de `xl`)      |
| Rassurance              | 1 ; `sm` 2 ; `lg` 3 ; `xl` 5                                          |
| Services (hors vedette) | 1 ; `sm` 2 ; `lg` 3 ou 4 selon le nombre (2 cartes → 2 colonnes)      |
| Citations secondaires   | 1 ; `lg` 2                                                            |
| Partout en France       | 1 ; `lg` : `minmax(0,2fr) / 3fr` ; la carte est **masquée sous `lg`** |
| Liste du hub            | 1 colonne, `gap-4`                                                    |

Points de rupture : `xs` 479, `sm` 640, `md` 768, `lg` 992, `xl` 1280 px.

---

## 6. Charte v4 — rayons, bordures, ombres, halos, dégradés

### 6.1 Rayons (valeur effective)

| Classe           | Valeur                  | Usage équipe                                                                                                                                                                      |
| ---------------- | ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `rounded-full`   | 9999 px                 | Boutons, pastilles de preuve, chips, pastilles de ville, disques de frise, pastille de catégorie sur le héros                                                                     |
| `rounded-2xl`    | **28 px**               | **Toutes les cartes**, lignes de FAQ de fiche, encadré de transparence, carte du hub, conclusion de méthode, cellules Avant/Après, tuiles de Rassurance, carte de France, service |
| `rounded-xl`     | 20 px                   | Tuiles d'icônes 40 px (« En bref », « Vous êtes »), tuile d'icône de service (44 px)                                                                                              |
| `rounded-3xl`    | 24 px (valeur Tailwind) | Portrait carré (`PortraitCollaborateur`, voir 2.18)                                                                                                                               |
| `rounded` du SVG | `rx="8"`                | Encoche outre-mer de la carte                                                                                                                                                     |

### 6.2 Bordures

- Carte standard : `border border-border` (1 px, `#e5ddc8`) sur fond `bg-paper`.
- Chip / bouton outline / pourtour des villes : `border-border-strong` (`#c8bda0`).
- Cellule « Avant » : `border border-dashed border-border-strong`, fond `bg-sand/70`.
- Cellule « Après » : `border border-terracotta/30`, fond `bg-terracotta-soft`.
- Fond foncé : `border-border-on-mocha` (`#4a4239`).
- Filets : fil d'Ariane `border-b border-border` ; chiffres clés `border-t border-border-on-mocha` ; frise mobile `border-l-2 border-terracotta/40` ; citations secondaires `border-l-4 border-terracotta-on-mocha`.

### 6.3 Ombres

- **Au repos : aucune ombre** sur les cartes de l'équipe.
- Survol des cartes « En bref » et « Vous êtes » : `hover:shadow-sm` (ombre Tailwind par défaut, voir 2.20) + `−0,5` unité de translation (−2 px).
- Survol des boutons : `.cta-lift` → `--shadow-card` (cascade de 5 couches, `rgba(42,37,32,…)`) + `translateY(-2px)`.
- Jetons disponibles : `--shadow-subtle`, `--shadow-card`, `--shadow-elevated`, `--shadow-inset-soft`, `--shadow-cta-terracotta` (non utilisés autrement par ces pages).

### 6.4 Halos et dégradés

| Nom                | Définition                                                                                                                                        | Où                                                                                |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `HALO_TERRACOTTA`  | `radial-gradient(at 85% 15%, rgba(194, 74, 27, 0.22) 0px, transparent 55%)` sur fond mocha uni                                                    | Héros de la fiche, sections foncées (Rassurance, Citations), service mis en avant |
| `.bg-halo-warm`    | ivoire + `radial-gradient(at 92% 8%, rgba(194,74,27,0.1), transparent 55%)` + `radial-gradient(at 8% 92%, rgba(26,77,217,0.06), transparent 60%)` | **Titre du hub** (contient du bleu : voir 2.5)                                    |
| Arcs du portrait   | 2 arcs SVG, trait 0,8, `stroke-terracotta`, opacité 50 %, dépassant de 20 px (`-inset-5`)                                                         | Autour du portrait du héros                                                       |
| Cercles du bandeau | 4 cercles concentriques (rayons 60/100/140/180, trait 1,5), `stroke-mocha-fg/10`, décalés en haut à droite (`-top-16 -right-16`, 288 px)          | Bandeau d'appel final                                                             |

Aucun dégradé linéaire. Jamais deux halos différents côte à côte.

---

## 7. Charte v4 — animations et états

### 7.1 Animations

| Élément                           | Effet                                                                                          | Durée / courbe                                                        |
| --------------------------------- | ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Boutons (`.cta-lift`)             | `translateY(-2px)` + ombre `--shadow-card` + changement de fond                                | 250 ms, `cubic-bezier(0.16, 1, 0.3, 1)`                               |
| Cartes « En bref », « Vous êtes » | −2 px + `shadow-sm` (`motion-safe`)                                                            | transition Tailwind par défaut                                        |
| Avant / Après                     | au survol de la ligne : fond `terracotta-deep`, texte ivoire (`motion-safe:transition-colors`) | par défaut                                                            |
| Liens de service                  | flèche : `translateX(4px)` (`motion-safe:group-hover`)                                         | par défaut                                                            |
| Points de la carte                | `scale(1,25)` au survol **et** au focus                                                        | 150 ms (`duration-150`), `motion-reduce:transition-none`              |
| « + » de la FAQ                   | rotation 45° ouverte                                                                           | `motion-safe:transition-transform` (fiche) ; sans `motion-safe` (hub) |

**Aucune animation** sur le H1, ni sur la réponse du héros (pour le LCP, écrit dans `HeroCollaborateur`). Aucun défilement animé, aucun carrousel, aucun JavaScript client sur ces pages.

`prefers-reduced-motion: reduce` : toutes les durées de transition et d'animation passent à 0 ms, le défilement doux est coupé, `.cta-lift:hover` ne translate plus.

### 7.2 États

| Élément                 | Survol                                      | Focus clavier                                                                                               |
| ----------------------- | ------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Bouton terracotta       | fond `terracotta-deep`, −2 px, ombre carte  | anneau `ring-2` ivoire (héros foncé) ou décalé ivoire/terracotta-deep (bandeau) ; terracotta sur fond clair |
| Bouton outline          | fond `paper`, bordure `fg`                  | idem                                                                                                        |
| Lien texte de fiche     | souligné, ou `terracotta-deep`              | contour 2 px terracotta (`outline-offset-2`)                                                                |
| Lien du hub             | souligné par défaut                         | **anneau bleu global** (voir 2.1)                                                                           |
| Nom dans carte du hub   | souligné au survol (`underline-offset-2`)   | anneau bleu global                                                                                          |
| Question de FAQ (fiche) | —                                           | contour terracotta, cible ≥ 44 px                                                                           |
| Point de carte          | agrandi 125 %                               | anneau mocha 2,5 (SVG), contour natif coupé (`focus:outline-none`)                                          |
| Chips de ville          | souligné + `terracotta-deep`, cible ≥ 44 px | contour terracotta                                                                                          |
| Sélection de texte      | —                                           | fond terracotta, texte ivoire (`::selection`)                                                               |

---

## 8. Charte v4 — boutons

Composant : `Cta` (enveloppe de `Button`), **toujours `shape="pill"`** (`rounded-full`), taille `lg` = `h-12 px-6 text-base`, semi-gras, `tracking-tight`, `gap-2`, flèche `ArrowRight` 16 px sur le bouton principal. Sur mobile, les boutons du héros sont **pleine largeur** (`[&>a]:w-full`), à partir de `sm` largeur automatique.

| Contexte                               | Bouton principal                                                                                                            | Bouton secondaire                                                                                                           |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Héros (fond mocha)                     | `terracotta` : fond `#b23f16`, texte `mocha-fg`, survol `terracotta-deep`                                                   | `outline` : bordure `border-strong`, texte `fg`, fond `paper` 60 %, flou d'arrière-plan ; survol fond `paper`, bordure `fg` |
| Ivoire / sable (Journée IA)            | `terracotta` (même bouton) ; lien secondaire en texte terracotta souligné                                                   | —                                                                                                                           |
| Bandeau final (fond `terracotta-deep`) | `secondary` : fond `fg`, texte `bg`, survol `mocha`                                                                         | `outline`                                                                                                                   |
| Liens-boutons « pilule »               | chip : `border-border-strong bg-paper text-fg`, `rounded-full`, `px-4` ou `px-5`, `min-h-11`, 15–16 px, semi-gras ou medium | —                                                                                                                           |

Hauteurs d'action tactile : ≥ 44 px (`min-h-11`) sur les chips, liens de FAQ, liens de villes ; boutons 48 px.

États `disabled` : `opacity-50`, `pointer-events-none` (hérités de `Button`, non vus sur ces pages).

---

## 9. Charte v4 — cartes et pastilles

### 9.1 Carte de personne (hub) — `CarteCollaborateur`

`article` : `border border-border bg-paper rounded-2xl p-4`, flex, `gap-4`. Gauche : portrait **96 px** (`h-24 w-24`, carré, `shrink-0`). Droite : pastille de catégorie, puis **nom en H3** (`text-lg`, semi-gras, `mt-1`, lien souligné au survol), puis fonction et ville en 15 px `fg-soft`. Un seul lien par carte. Liste en `grid gap-4`.

### 9.2 Pastille de catégorie

`inline-flex items-center gap-2`, 12 px, semi-gras, capitales, `tracking-wide`, texte dans la couleur **forte** de la catégorie, précédé de la **forme** SVG 12 × 12 (rond, carré, triangle, losange, hexagone) dans la couleur de la catégorie. Sur le héros : posée dans une capsule `bg-bg rounded-full px-3 py-1` (ivoire sur mocha).

### 9.3 Carte « En bref » (identité)

`dl` en grille. Carte : `border-border bg-paper rounded-2xl`, hauteur mini 4,5 rem, `p-4 sm:p-5`, **retrait gauche 4,5 rem** (5 rem dès `sm`) pour une **tuile d'icône** 40 × 40 (`rounded-xl`, fond doux de la catégorie, icône 20 px en couleur de texte de la catégorie) positionnée en absolu. Terme : 12 px capitales `fg-muted` ; valeur : 18 px semi-gras. Lien LinkedIn éventuel sous la grille (terracotta, souligné au survol).

### 9.4 Carte « Vous êtes… »

`border-border bg-paper rounded-2xl p-5`, icône ou silhouettes (1 à 3) dans une tuile 40 px, titre H3 Fraunces 22 px, puis 3 lignes **Coût → Action → Gain** : étiquette 11 px capitales `fg-muted` (largeur 3,5 rem), texte 15 px `fg-soft`, chevrons terracotta entre les lignes, ligne **Gain** en `terracotta-deep` gras.

### 9.5 Services

Carte mise en avant : fond **mocha** + halo terracotta, `rounded-2xl p-8 sm:p-10`, icône 40 px `terracotta-on-mocha`, H3 Fraunces 32 px, texte 20 px. Autres cartes : blanc, bordure, `p-6`, tuile d'icône 44 px `terracotta-soft`/`terracotta-deep`, H3 Fraunces 22 px, texte 18 px `fg-soft`, liens en bas (`mt-auto`), 15 px semi-gras terracotta souligné décalé 4 px.

### 9.6 Frise d'étapes

Disque **56 px** (`size-14`) terracotta, chiffre Fraunces 26 px ivoire, anneau de 8 px de la couleur du fond (ivoire ou sable) ; trait horizontal 2 px `terracotta/40` ; sur mobile, trait vertical à gauche et disques calés dessus. H3 Fraunces 26 px, texte 18 px `fg-soft`, puces avec marqueur terracotta, ligne « Ce que vous obtenez : » en `terracotta-deep` gras. Conclusion : flèche SVG 24 × 32 terracotta puis capsule `bg-terracotta-soft rounded-2xl p-5` semi-gras.

### 9.7 Avant / Après

Vrai tableau accessible. Colonne « Avant » : sable 70 %, bordure pointillée, icône « alerte » `fg-muted`. Colonne « Après » : fond `terracotta-soft`, bordure `terracotta/30`, icône « coche » `terracotta-deep`. Flèche `→` (ou `↓` sur mobile) terracotta 30 px entre les deux. Phrase de conclusion Fraunces 26 px.

### 9.8 Rassurance (fond foncé)

Tuiles `border-border-on-mocha bg-mocha-soft/50 rounded-2xl p-6`, icône 28 px `terracotta-on-mocha`, H3 18 px semi-gras ivoire, texte 18 px ivoire.

### 9.9 Citations (fond foncé)

Guillemets SVG 64 px `terracotta-on-mocha`, citation Fraunces italique 24 → 36 px (`max-w-4xl`), signature 18 px ; citations secondaires avec filet gauche 4 px `terracotta-on-mocha`, 20 px, en 2 colonnes dès `lg`.

### 9.10 Puces de preuve (héros) et chips

Preuve : `border-border-on-mocha bg-mocha-soft/60 text-mocha-fg rounded-full px-3.5 py-1.5 text-sm`, icône 16 px `terracotta-on-mocha`, 4 maximum. Chip (compétence, secteur, région) : `border-border-strong bg-paper text-fg rounded-full`, `px-4 py-2` (compétences, secteurs) ou `px-3 py-1.5` (régions, 15 px), medium.

### 9.11 Chiffres clés

Rangée de 2 à 4 chiffres (jamais un seul), dernière rangée du héros : icône 20 px ivoire, chiffre Fraunces `terracotta-on-mocha`, libellé 18 px ivoire ; filets verticaux dès `lg`.

### 9.12 Encadré de transparence (hub)

`border-border bg-sand text-fg-soft rounded-2xl p-4 text-sm leading-relaxed`, lien terracotta souligné.

---

## 10. Charte v4 — carte de France

Composant `CarteFrance` : **SVG en ligne, zéro JavaScript, zéro bibliothèque**.

- **Cadre** : `border border-border bg-bg rounded-2xl overflow-hidden`, `max-w-3xl`, ratio de la carte (largeur 1000 unités × hauteur dérivée des bornes géographiques).
- **Fond** : un seul tracé de la France métropolitaine (Corse comprise), rempli **`sage-soft`** `#e6ebe2`, contour `border` 1,5. Source : IGN Admin Express COG 2018, via `gregoiredavid/france-geojson`, Licence Ouverte (Etalab) ; fichier généré, ne pas modifier à la main.
- **Points** : une **forme par personne** (16 × 16 unités, cible tactile de 12 de rayon), dans la **forme et la couleur de sa catégorie**, avec un **contour ivoire** de 1,5 unité pour la détacher du fond. Les personnes d'un même lieu sont disposées en couronne.
- **Regroupement** : quand plusieurs personnes sont trop proches, un disque ivoire de 10 de rayon, contour mocha 2, texte « +N » mocha gras 9,5 ; il renvoie à la liste.
- **Outre-mer** : encoche papier (`rx` 8, contour `border`), 104 unités de haut, 76 par fente, libellés 11 unités `fg-soft`.
- **Légende** : liste centrée sous la carte (`gap-x-6 gap-y-2`, 15 px) : pastille de catégorie au pluriel + effectif.
- **Équivalent texte** : liste groupée **région → ville → noms** sous la carte (H3 16 px semi-gras ; lignes 15 px ; noms en liens `fg` soulignés), ancres `#equipe-liste`, `#equipe-region-…`.
- **Accessibilité** : chaque point est un lien avec `aria-label` « Nom, catégorie, lieu » et `<title>` ; anneau de focus mocha ; la carte n'est pas rendue s'il n'y a aucun point placé (le titre H2 non plus).
- **Règle** : le dirigeant principal n'a jamais de point, sauf si sa ligne facultative porte un lieu.
- **Carte de la fiche** (« Partout en France ») : variante plus simple, **visible dès `lg` seulement**, fond `paper`, contour `border-strong` 3, points terracotta de 11 de rayon, hauteur max 26 rem.

---

## 11. Charte v4 — FAQ et fil d'Ariane

### 11.1 FAQ — deux dessins (voir 2.22)

- **Fiche (`FaqFiche`)** : `details/summary`, fermés par défaut, sans JavaScript. Chaque question = carte `border-border bg-paper rounded-2xl`, résumé `px-5 py-4`, `min-h-11`, **question en H3** 18 px semi-gras, icône « + » 20 px terracotta qui tourne de 45° à l'ouverture ; réponse `px-5 pb-5`, 18 px `fg-soft`. Liste `gap-3`. Section : `SectionFiche` ton ivoire avec en-tête « question ».
- **Hub (`FaqAccordion`)** : `details/summary`, ligne à filet bas (`border-b border-border`), résumé `py-4` 18 px medium, « + » `fg-muted` 20 px, réponse 15 px `fg-soft`, `pb-5`. Questions rendues en H3 (`questionAs="h3"`). Conteneur 768 px.
- Les deux écrivent `data-faq-q` / `data-faq-a` (lu par la balise `speakable`).

### 11.2 Fil d'Ariane (`Breadcrumbs`, variante v1)

Posé dans un `Container` à `border-b border-border py-3`. `nav` 12 px `fg-muted` ; éléments `flex` `gap-x-2 gap-y-1` ; séparateur « / » masqué aux lecteurs d'écran ; page courante en `fg` avec `aria-current="page"` ; survol des liens : `fg`. Chemin du hub : Accueil / Équipe ; de la fiche : Accueil / Équipe / Prénom Nom. Le JSON-LD est émis par le graphe de la page (`emitJsonLd={false}`).

---

## 12. Charte v4 — images et portraits

- **Portrait** (`PortraitCollaborateur`) : conteneur **carré** (`aspect-square`, `overflow-hidden`) qui **réserve la place** (CLS 0) ; la vraie photo n'est affichée **que si elle porte un consentement daté**, sinon **avatar à initiales**.
- Photo : `next/image` en `fill`, `object-cover`, `alt` descriptif sur la fiche, `alt=""` sur la carte (nom écrit à côté) ; photos servies par `/api/equipe/photo/…` : **jamais** via l'optimiseur d'images (cache d'un an incompatible avec le retrait d'une photo).
- Héros : `priority`, `sizes="(min-width: 1024px) 420px, (min-width: 640px) 384px, 224px"`, bordure `border-border-on-mocha`, légende « Nom, fonction » 15 px ivoire (centrée, à gauche dès `lg`) ; figure `max-w-56` mobile, `sm:max-w-sm`, `lg:max-w-md` calée à droite.
- Carte du hub : `sizes="96px"`, 96 × 96.
- **Avatar** : SVG `viewBox 100`, fond = couleur **forte** de la catégorie ; cercle ivoire (centre 88/12, rayon 30, opacité 0,12) ; carré ivoire 44 pivoté de 20° (opacité 0,10) ; initiales **Fraunces** ivoire de 34 (2 lettres ou plus) ou 46 (1 lettre) unités, centrées. Rôle `img` + `aria-label` « Avatar de … » sauf si le nom est écrit à côté.
- Aucune autre image photographique, aucun fond illustré : les visuels sont des SVG en ligne (silhouettes de tailles d'entreprise, icônes `lucide-react`, arcs, cercles).
- Icônes : `lucide-react`, 16 à 40 px, `aria-hidden`, `focusable="false"`, trait `currentColor`.

---

## 13. Charte v4 — mobile

- **Ordre de lecture** : dans le héros, **le texte passe avant la photo** (la réponse est l'élément LCP) ; photo `max-w-56` (224 px) centrée.
- Boutons du héros : pleine largeur ; liens/chips ≥ 44 px de haut.
- Marges de page 16 px ; sections : 64 px (fiche) ou 32 px (hub) de haut.
- Grilles : 1 colonne partout jusqu'à `sm` (640 px).
- Frises : trait **vertical** à gauche avec disques calés dessus (≥ `lg` pour 3 étapes, ≥ `xl` pour 5 : trait horizontal).
- Avant / Après : le tableau se **empile** (cellules en bloc, en-têtes remplacés par des étiquettes), flèche `↓`.
- Carte de France : la carte reste affichée (largeur 100 %) ; le bloc « Partout en France » de la fiche **masque** sa carte sous `lg`, la liste de villes la remplace.
- Boutons du bandeau final : alignés en ligne avec retour (`flex-wrap`).
- Titres fluides (`clamp`) : H1 fiche 40 px au minimum, H1 hub 32 px, H2 28 px.

---

## 14. Charte v4 — rythme des sections (règles d'alternance)

### 14.1 Hub

Fil d'Ariane → **titre sur halo** → carte de France → une section par catégorie (fond ivoire de page) → « Comment l'équipe travaille avec vous » → « Rejoindre l'équipe » → FAQ → encadré sable. Les sections du hub n'alternent pas de fond (voir 2.21).

### 14.2 Fiche

Chaque `SectionFiche` pose `data-fond` = `clair`, `fonce` ou `terracotta`. Cinq tons :

| Ton          | Fond                      | Texte      | Utilisation observée                                                            |
| ------------ | ------------------------- | ---------- | ------------------------------------------------------------------------------- |
| `ivoire`     | `bg`                      | `fg`       | En bref, Avant/Après, Méthode, Services, FAQ, sections de catégorie (rang pair) |
| `creme`      | `sand`                    | `fg`       | Vous êtes, Journée IA, Partout en France, sections de catégorie (rang impair)   |
| `papier`     | `paper`                   | `fg`       | Parcours                                                                        |
| `fonce`      | `mocha` + halo terracotta | `mocha-fg` | Héros, Rassurance, Citations                                                    |
| `terracotta` | `terracotta-deep`         | `mocha-fg` | Bandeau d'appel final (unique)                                                  |

**Règles testées** (`r2d-gabarit.spec.tsx`) : la première section est `fonce` ; **deux fonds sombres (`fonce` ou `terracotta`) ne se touchent jamais**. Une section sans données n'est pas rendue (jamais un titre vide). Ordre des blocs : Héros → En bref → Vous êtes → Avant/Après → Rassurance → Méthode → Journée IA → Sections de catégorie → Services → Parcours → Citations → Partout en France → FAQ → Bandeau final → Pied (liens, fond ivoire).

---

## 15. Charte v4 — recette d'une page

**Hub (liste)** : fil d'Ariane ; titre de page (H1 sans) + réponse directe de 2-3 phrases + date de mise à jour ; carte ; sections de 768 px, chacune = H2 26 px + contenu ; FAQ ; encadré de transparence.

**Fiche (profil)** : fil d'Ariane ; héros foncé (pastille de catégorie, H1 Fraunces, sous-titre, réponse en 22-26 px, ≤ 4 puces de preuve, 2 boutons, date, portrait à droite, chiffres clés) ; sections de 1366 px avec en-tête « sur-titre + question en Fraunces + réponse » ; FAQ en cartes ; bandeau terracotta (titre Fraunces, texte, 2 boutons, 3 réassurances) ; liens du pied.

**Plan des titres** : un H1 ; un H2 par section ; des H3 pour les cartes, étapes et questions.

---

## 16. Fichiers qui font foi

`src/app/[locale]/equipe/page.tsx` · `src/app/[locale]/equipe/[slug]/page.tsx` · `src/components/equipe/**` (dont `visuels/**`) · `src/lib/equipe/categories.ts` · `src/components/equipe/couleurs-categorie.ts` · `src/components/marketing/FaqAccordion.tsx` · `src/components/nav/Breadcrumbs.tsx` · `src/components/layout/Container.tsx` · `src/components/marketing/Cta.tsx` · `src/components/ui/button.tsx` · `src/app/globals.css` · `src/app/[locale]/layout.tsx` (polices).

Miroir de couleurs pour PDF, e-mails et Calendly : `src/lib/brand/couleurs-marque.ts` (**non modifié**, pas plus que `globals.css`, les pages, les composants ou les chartes téléchargeables).

---

# Annexe A — doctrine v3 « Editorial Premium Light » (texte d'origine)

> Le texte ci-dessous est la version précédente de ce fichier, reproduite sans modification (seule la première ligne, le titre, a été reformulée pour ne pas avoir deux titres de niveau 1). Là où il contredit les sections 1 à 16 ci-dessus, voir la section 2 : la contradiction est listée, **pas arbitrée**. Les rapports de contraste et les valeurs de terracotta / `fg-muted` / conteneur de cette annexe sont périmés (voir 2.7, 2.8, 2.9, 2.24).

## Doctrine v3 — Axion-IA · Doctrine visuelle v3 « Editorial Premium Light »

> **Source de vérité visuelle officielle** depuis 2026-05-06.
> Dernière synchro avec le code : **2026-05-08** (typography hierarchy v3.2 — modular scale + hero cap, voir ADR 0007).
> Supersedes la direction Webflow-inspired v1 (historique non gardé en ADR — l'ADR 0001 réel est `docs/adr/0001-stack-initial.md`, le pivot v3 est tracé dans ADR 0002).
> Références ADR : `docs/adr/0002-design-pivot-editorial-v3.md`, `docs/adr/0004-typography-baseline-upgrade-v3-1.md`, `docs/adr/0007-typography-hierarchy-v3-2.md`. ADR 0003 (`0003-lift-formation-ban.md`) traite du vocabulaire commercial, pas du Button system v3 (qui n'a pas d'ADR dédié).
> Implémentation tokens : `src/app/globals.css` (directive `@theme`).

---

## 1. Positionnement visuel

**Cabinet IA opérationnel premium B2B** pour PME/ETI européennes (DSI, dirigeants, RH, opérationnels).

Référents visuels assumés : **Anthropic**, **Mistral**, **OpenAI**, **Stripe Press**, éditeurs éditoriaux à signature serif italique.

Anti-références : SaaS B2C grand public, dashboards techniques type Linear/Notion, sites « agence digitale » multicolores.

**Mots-clés directeurs** : éditorial, calme, opérationnel, pas de noir pur, italique terracotta en signature, surfaces ivoire chaud.

---

## 2. Palette canon

### 2.1 — Surfaces (4 tons éditoriaux, sans noir)

| Token                | Hex       | Usage                                             |
| -------------------- | --------- | ------------------------------------------------- |
| `--color-bg`         | `#faf8f3` | Canvas par défaut — ivoire chaud                  |
| `--color-paper`      | `#ffffff` | Cards, sections de contraste, modales             |
| `--color-sand`       | `#f0e9da` | Sections « intermissions », alternance Hero       |
| `--color-sand-deep`  | `#e6dcc4` | Bordures fortes, badges éditoriaux                |
| `--color-mocha`      | `#2a2520` | Sections premium (Footer, CTA dark) — PAS du noir |
| `--color-mocha-soft` | `#3d362f` | Gradients mocha → mocha-soft                      |
| `--color-mocha-fg`   | `#f7f3ea` | Texte sur fonds mocha                             |

### 2.2 — Foreground (texte sur surfaces claires)

| Token              | Hex       | Usage                                                   |
| ------------------ | --------- | ------------------------------------------------------- |
| `--color-fg`       | `#1a1815` | Texte principal — anthracite-brun (PAS noir)            |
| `--color-fg-soft`  | `#524b41` | Texte secondaire (descriptions, captions longs)         |
| `--color-fg-muted` | `#6b6155` | Texte tertiaire (eyebrow, dates, métadonnées) — WCAG AA |

> **Note 2026-05-07** : `fg-muted` a été assombri de `#80766a` → `#6b6155` pour passer WCAG AA sur paper et sand (cible 4.5:1 minimum). Toute référence à `#80766a` dans la doc ou le code est obsolète.

### 2.3 — Accent primary (Editorial Blue)

| Token                   | Hex       | Usage                                      |
| ----------------------- | --------- | ------------------------------------------ |
| `--color-primary`       | `#1a4dd9` | CTA primaire **unique**, links, focus ring |
| `--color-primary-hover` | `#0f3aae` | Hover CTA primaire                         |
| `--color-primary-fg`    | `#ffffff` | Texte sur primary                          |
| `--color-primary-soft`  | `#e8efff` | Halo très doux fond d'icônes, badges info  |

> **Règle stricte** : `#1a4dd9` est **la seule couleur** autorisée sur un CTA primaire (button bg, link underline, focus ring). Aucune autre couleur ne joue ce rôle. Confirmé par grep CI.

### 2.4 — Accent éditorial (terracotta brique)

| Token                     | Hex       | Usage                                                              |
| ------------------------- | --------- | ------------------------------------------------------------------ |
| `--color-terracotta`      | `#c24a1b` | Italiques signature `em.editorial`, divider footer, CTA dark hover |
| `--color-terracotta-soft` | `#f5e3d8` | Halo terracotta très doux (badges accent, illustrations)           |
| `--color-terracotta-deep` | `#8c3010` | Hover sur fonds clairs, focus ring sur fonds mocha                 |

> Le terracotta est l'accent **éditorial** : jamais sur un CTA primaire, toujours en signature (italique serif, dot indicator hero, divider, hover éditorial).

### 2.5 — Accent doux (vert sauge)

| Token               | Hex       | Usage                                                 |
| ------------------- | --------- | ----------------------------------------------------- |
| `--color-sage`      | `#5e6c54` | Module Cas concrets, badges proof, indicateurs succès |
| `--color-sage-soft` | `#e6ebe2` | Halo doux fonds de cards proof                        |

> Le sage **remplace** le `#00d722` v1 (trop SaaS) tout en conservant le mapping ADR 0001 « Module Cas concrets = vert ». **Note 2026-05-07** : valeur assombrie de `#7a8870` → `#5e6c54` pour atteindre WCAG AA 5.0:1 sur paper. L'ancienne valeur `#7a8870` est obsolète.

### 2.6 — Module-color mapping (CONSERVÉ depuis ADR 0001)

| Module                             | Accent         | Token                             |
| ---------------------------------- | -------------- | --------------------------------- |
| Module 1 Interventions             | Editorial Blue | `--color-primary` `#1a4dd9`       |
| Module 2 Audit                     | Orange         | `--color-accent-orange` `#ff6b00` |
| Module 3 Implémentation            | Purple         | `--color-accent-purple` `#7a3dff` |
| Cas concrets                       | Sage           | `--color-sage` `#5e6c54`          |
| Stack / accent secondaire (legacy) | Green          | `--color-accent-green` `#00d722`  |
| Blog / transversales               | Neutral        | —                                 |
| Légal                              | Neutral        | —                                 |

> **Discipline 1 couleur par section** : un module n'utilise son accent que sur les badges, l'eyebrow dot, l'illustration. Le CTA primaire reste **toujours** Editorial Blue. Aucune section ne combine 3+ couleurs.

> **Note sur les tokens `--color-accent-*`** : les accents `orange`, `purple`, `green`, `pink`, `yellow`, `red` sont définis dans `globals.css` sous le bloc « Compatibilité v1/v2 » mais sont **toujours load-bearing** (utilisés par `ProductHero.tsx`, `Hero.tsx`, `Eyebrow.tsx`, `badge.tsx`, `alert.tsx`, formulaires, calendrier — 14 fichiers au 2026-05-07). Ne pas les supprimer sans audit transverse.

### 2.7 — Tokens sémantiques (alerts, badges)

| Token             | Hex       | Mapping                           |
| ----------------- | --------- | --------------------------------- |
| `--color-success` | `#5e7050` | Vert sauge sombre (cohérent sage) |
| `--color-warning` | `#c24a1b` | = `--color-terracotta`            |
| `--color-error`   | `#b8341c` | Brique rouge (alerts critiques)   |
| `--color-info`    | `#1a4dd9` | = `--color-primary`               |

> Mapping volontairement sobre : pas de jaune/orange criards. Le terracotta sert à la fois d'accent éditorial **et** de warning (cohérence chromatique).

### 2.8 — Borders & dividers

| Token                     | Hex       | Usage                                       |
| ------------------------- | --------- | ------------------------------------------- |
| `--color-border`          | `#e5ddc8` | Bordures par défaut (cards, inputs)         |
| `--color-border-strong`   | `#c8bda0` | Focus ring sur fond clair, dividers marqués |
| `--color-border-on-mocha` | `#4a4239` | Bordures sur fonds mocha                    |

> Alias compat v1 : `--color-border-hover` = `--color-border-strong`, `--color-gray-300` = `#c8bda0`. Encore référencés dans certains composants legacy.

---

## 3. Typographie

### 3.1 — Familles

| Famille                | Variable       | Usage                                                       |
| ---------------------- | -------------- | ----------------------------------------------------------- |
| **Manrope** (sans)     | `--font-sans`  | Body, UI, eyebrow uppercase, navigation, forms              |
| **Fraunces** (serif)   | `--font-serif` | Titres éditoriaux (h1 home, hero), signature `em.editorial` |
| **Inconsolata** (mono) | `--font-mono`  | Technique, code, prix `tnum`, métriques chiffrées           |

Fallbacks : sans → `-apple-system, BlinkMacSystemFont, "Segoe UI", system-ui` ; serif → `"Iowan Old Style", Palatino, P052, serif` ; mono → `ui-monospace, SFMono-Regular, Menlo`.

### 3.2 — Échelle (mobile-first, scale clamp pour fluide)

> **v3.2 — 2026-05-08** : modular scale 2026 complète. Tailwind v4 `text-lg` à `text-7xl` overridés dans `@theme` pour lisser la pyramide (H3 ratio 1.22-1.44, H2 ratio 2.22-2.89). Hero capped 88 px (vs 112 px v3.1) pour ratio hero/body 4.89× (médiane 2026 = 4.4×). Voir ADR 0007 et `_AUDIT/AUDIT-TYPOGRAPHY-2026.md`.

> **v3.1 — 2026-05-07** : baseline corps montée de 16 → 18 px et `text-sm` 14 → 15 px (ADR 0004). Conservé en v3.2.

#### Échelle Tailwind (overridée dans `@theme`)

| Classe      | v3.2 (px)   | Line-height | Tracking | Usage doctrinaire           |
| ----------- | ----------- | ----------- | -------- | --------------------------- |
| `text-xs`   | 12 default  | 1.4         | —        | micro-labels                |
| `text-sm`   | **15** v3.1 | 1.55        | —        | caption, secondaire         |
| `text-base` | **18** v3.1 | 1.7         | -0.005em | body (corps de texte)       |
| `text-lg`   | **20** v3.2 | 1.55        | -0.005em | lead court, h6              |
| `text-xl`   | **22** v3.2 | 1.45        | -0.01em  | h5, h3 dans cards compactes |
| `text-2xl`  | **26** v3.2 | 1.35        | -0.015em | h4, h3 secondaire           |
| `text-3xl`  | **32** v3.2 | 1.2         | -0.02em  | h3 desktop, h2 mobile       |
| `text-4xl`  | **40** v3.2 | 1.1         | -0.025em | h2 standard                 |
| `text-5xl`  | **52** v3.2 | 1.05        | -0.03em  | h2 hero, h1 secondaire      |
| `text-6xl`  | **64** v3.2 | 1.02        | -0.035em | h1 standard                 |
| `text-7xl`  | **80** v3.2 | 1.0         | -0.04em  | h1 hero MAX cap             |

#### Tokens custom (`--text-*`)

| Token             | Taille                      | Line-height | Letter-spacing  | Famille                     | Usage                         |
| ----------------- | --------------------------- | ----------- | --------------- | --------------------------- | ----------------------------- |
| `--text-display`  | **5.5 rem (88 px)** v3.2    | 0.98        | -0.04em         | serif Fraunces              | token statique fallback       |
| `--text-section`  | **3 rem (48 px)** v3.2      | 1.08        | —               | serif ou sans selon section | h2 section heading            |
| `--text-sub`      | **2 rem (32 px)** v3.2      | 1.20        | —               | sans                        | h3                            |
| `--text-feature`  | **1.625 rem (26 px)** v3.2  | 1.30        | —               | sans                        | feature card title            |
| `--text-lead`     | **1.4375 rem (23 px)** v3.1 | 1.50        | —               | sans                        | description hero / lead intro |
| `--text-body`     | **1.125 rem (18 px)** v3.1  | 1.70        | -0.005em        | sans                        | body (= `text-base` Tailwind) |
| `--text-label-up` | 0.8125 rem (13 px)          | 1.30        | **0.16em**      | sans uppercase              | eyebrow, label form           |
| `--text-caption`  | **0.9375 rem (15 px)** v3.1 | 1.55        | —               | sans                        | caption, metadata             |
| `--text-badge-up` | 0.75 rem (12 px)            | 1.20        | uppercase       | sans                        | badge inline                  |
| `--text-micro-up` | 0.625 rem (10 px)           | 1.30        | 0.1em uppercase | sans                        | micro-label                   |

**Mesure de ligne cible** : 60-75 ch confort. Avec body 18 px : `max-w-2xl` (672 px) ≈ 75 ch ✓ ; éviter `max-w-3xl` (≈ 85 ch) sur les paragraphes éditoriaux longs.

**Ratios v3.2 (anchored body 18 px)** :

| Niveau        | Px  | Ratio body | Cible 2026 | Verdict  |
| ------------- | --- | ---------- | ---------- | -------- |
| Hero display  | 88  | **4.89×**  | ~4.4×      | ✓ aligné |
| H1 (text-6xl) | 64  | 3.56×      | 3.5-4×     | ✓        |
| H2 (text-4xl) | 40  | **2.22×**  | ≥2×        | ✓        |
| H2 hero (5xl) | 52  | 2.89×      | 2.5-3×     | ✓        |
| H3 (text-3xl) | 32  | **1.78×**  | ≥1.5×      | ✓        |
| H3 small (xl) | 22  | **1.22×**  | ≥1.2×      | ✓        |
| Lead          | 23  | 1.28×      | 1.2-1.4×   | ✓        |

> **⚠ Hero h1 = utility `.display-editorial`, pas le token `--text-display`** : la classe `.display-editorial` (appliquée automatiquement par `<Section titleAs="h1">`) utilise `clamp(3rem, 7.5vw, 5.5rem)` v3.2 + `letter-spacing: -0.035em` (fluide). Le token `--text-display` (statique 5.5 rem / -0.04em) sert uniquement de fallback hors-utility. **Ne pas confondre.**

### 3.5 — Hero Schemas (visuels colonne droite)

> **v3.2 — 2026-05-08** : harmonisation des 11 hero schemas via `.hero-schema` doctrine class (`globals.css` @utilities). Avant : 3 patterns concurrents (`max-w-xl` / `max-w-md` / `max-w-2xl lg:max-w-none`). Après : invariant **36rem (576px) sur tous breakpoints**, aligné gauche en lg+ pour matcher la grille hero `1fr 1fr` unifiée.

**Composants concernés** (tous dans `src/components/sections/*HeroSchema.tsx`) :
`AuditHeroSchema`, `CaseStudiesHeroSchema`, `MethodologyHeroSchema`, `ComparisonsHeroSchema`, `HelpHeroSchema`, `StackHeroSchema`, `DetailHeroSchema`, `BlogHeroSchema`, `InterventionsHeroSchema`, `ImplementationHeroSchema` (10 + variantes).

**Pages concernées** (8) : `/audit`, `/cas-concrets`, `/methodologie`, `/comparaisons`, `/centre-aide`, `/blog`, `/interventions`, `/stack-ia`, `/implementation`. Toutes utilisent désormais une grille hero `lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]` (avant : 3 pages utilisaient `1fr 1.2fr`).

**Règles d'usage** :

- Côté composant : default `className ?? "hero-schema"` (avec `pointer-events-none` ajouté pour les SVG orbital).
- Côté page : passer `className="hero-schema"` directement (jamais de `max-w-*` ad-hoc).
- Cas spécial (Implementation desktop-only) : `className="hero-schema pointer-events-none hidden lg:block"`.

### 3.3 — Signature éditoriale `em.editorial`

Classe globale dans `globals.css` :

```css
em.editorial {
  font-family: var(--font-serif);
  font-style: italic;
  color: var(--color-terracotta);
  font-weight: 500;
}
```

Utilisation : mise en exergue d'un mot dans un titre serif. Ex :

> _L'intelligence artificielle <em class="editorial">qui produit</em> du ROI mesurable en 90 jours._

### 3.4 — Eyebrow signature

- Pas de fond coloré (rupture v1 où eyebrow avait un bg primary 10%).
- Texte uppercase, taille `--text-label-up`, tracking 0.16em, color `--color-fg-muted`.
- **Dot indicator** 6×6 px en couleur module devant le texte (`mr-3 inline-block h-1.5 w-1.5 rounded-full bg-{module-color}`).

---

## 4. Radius

| Token           | v3        | Usage                                 |
| --------------- | --------- | ------------------------------------- |
| `--radius-xs`   | 2 px      | Inputs hairline, focus ring           |
| `--radius-sm`   | 4 px      | Buttons, badges, inputs               |
| `--radius-md`   | **8 px**  | Cards UI, modales                     |
| `--radius-lg`   | **12 px** | Cards éditoriales standard            |
| `--radius-xl`   | **20 px** | Cards hero, surfaces premium          |
| `--radius-2xl`  | **28 px** | Hero blocks, sections premium isolées |
| `--radius-full` | 9999 px   | Avatars, dots, pills                  |

> **Règle** : `border-radius > 12 px` autorisé seulement sur Hero blocks et cards éditoriales premium (xl/2xl). Linter `pnpm radius:check` passe.

---

## 5. Shadows — cascade 5 couches ton chaud

```css
--shadow-card:
  rgba(42, 37, 32, 0) 0px 84px 24px, rgba(42, 37, 32, 0.02) 0px 54px 22px,
  rgba(42, 37, 32, 0.05) 0px 30px 18px, rgba(42, 37, 32, 0.08) 0px 13px 13px,
  rgba(42, 37, 32, 0.09) 0px 3px 7px;
```

3 niveaux exposés :

- `--shadow-subtle` — éléments légers (badges, popovers fins).
- `--shadow-card` — cards par défaut (5 couches).
- `--shadow-elevated` — modales, hero floating, popovers majeurs.

Bonus : `--shadow-inset-soft: inset 0 1px 0 0 rgba(255,255,255,0.6)` pour cards éditoriales sur sand.

---

## 6. Halos signature

Trois utility classes :

```css
.bg-halo-warm {
  background-color: var(--color-bg);
  background-image:
    radial-gradient(at 92% 8%, rgba(194, 74, 27, 0.1) 0px, transparent 55%),
    radial-gradient(at 8% 92%, rgba(26, 77, 217, 0.06) 0px, transparent 60%);
}

.bg-halo-cool {
  background-color: var(--color-sand);
  background-image:
    radial-gradient(at 88% 88%, rgba(26, 77, 217, 0.08) 0px, transparent 55%),
    radial-gradient(at 12% 12%, rgba(122, 136, 112, 0.06) 0px, transparent 50%);
}

.bg-mocha-rich {
  background-color: var(--color-mocha);
  background-image:
    radial-gradient(at 80% 20%, rgba(194, 74, 27, 0.18) 0px, transparent 55%),
    radial-gradient(at 20% 80%, rgba(26, 77, 217, 0.14) 0px, transparent 55%);
}
```

Usage : Hero `home`/`module` par défaut → `bg-halo-warm`. Sections d'alternance → `bg-halo-cool`. Sections premium / Footer → `bg-mocha-rich` (gradient terracotta + primary radial sur fond mocha). Jamais 2 halos collés sans section neutre entre.

> **Important** : `<Section tone="mocha">` applique `bg-mocha-rich` (la version gradient), **pas** `bg-mocha` plat. De même `<Footer>` utilise `bg-mocha-rich`. Le token plat `bg-mocha` n'est utilisé qu'en cas de besoin explicite d'aplat (rare).

---

## 7. Animation signature

- `--ease-out-webflow: cubic-bezier(0.16, 1, 0.3, 1)` — easing identitaire (conservé du v1).
- `--duration-fast: 150ms`, `--duration-base: 250ms`, `--duration-slow: 400ms`.
- **Classe canonique `.cta-lift`** (signature v3) :
  ```css
  .cta-lift {
    transition:
      transform var(--duration-base) var(--ease-out-webflow),
      box-shadow var(--duration-base) var(--ease-out-webflow),
      background-color var(--duration-base) var(--ease-out-webflow);
  }
  .cta-lift:hover {
    transform: translateY(-2px);
    box-shadow: var(--shadow-card);
  }
  ```
- Animation `.title-flash` (pulse 800ms terracotta) sur les titres de calendrier qui changent — déclenchée par changement d'intervention.
- **`prefers-reduced-motion: reduce`** désactive **toutes** animations + transitions globalement (media query CSS dans `globals.css`), et neutralise les `transform` de hover.

> **Note migration 2026** : la signature v1 « slide latéral » (`translateX(6px)`) a été remplacée par « lift vertical » (`translateY(-2px)` + shadow growth) pour aligner sur la doctrine éditoriale (Stripe Press, Anthropic). Le commentaire dans `button.tsx` documente la transition.

---

## 8. Breakpoints & Container

### 8.1 — Breakpoints (CONSERVÉS depuis v1)

| Token | Min-width | Cible    |
| ----- | --------- | -------- |
| `xs`  | 479 px    | Mobile L |
| `md`  | 768 px    | Tablet   |
| `lg`  | 992 px    | Desktop  |
| `xl`  | 1280 px   | Wide     |

### 8.2 — Container (v3 — élargi vs v1)

`<Container>` (`src/components/layout/Container.tsx`) :

- **Max-width : `1520 px`** (vs 1280 px en v1). Plus aéré sur grands écrans tout en restant cadré.
- **Padding responsive progressif** : `16 / 24 / 40 / 64 px` (mobile / sm / lg / xl) — vs `16/24/32/48` v1.
- Classe : `mx-auto w-full max-w-[1520px] px-4 sm:px-6 lg:px-10 xl:px-16`.
- Polymorphe via prop `as` (`div` par défaut, accepte `section`, `article`, etc.).

> **Toute page doit passer par `<Container>`**. Les heros qui ont besoin de full-bleed background utilisent `<Section>` (qui contient `<Container>` en interne) avec décoration positionnée en `absolute inset-0`.

---

## 9. Selection & Focus

### Selection

```css
::selection {
  background: var(--color-terracotta);
  color: var(--color-mocha-fg);
}
```

Signature éditoriale : sélection en terracotta plutôt que primary.

### Focus visible

```css
:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
  border-radius: var(--radius-xs);
}
```

Sur fonds mocha : `outline: 2px solid var(--color-terracotta)`.

---

## 10. Surfaces & sections — règles d'alternance

Ordre conseillé sur une page longue (home, module listing) :

1. **Hero** — `bg-halo-warm` (ivoire + halos chauds).
2. **Trust bar** — `bg-bg` neutre.
3. **Modules / Features** — `bg-paper` blanc pur (contraste).
4. **Métriques** — `bg-halo-cool` (sand + halos froids).
5. **Méthode** — `bg-bg` neutre.
6. **Cas concrets** — `bg-sand` (pause éditoriale).
7. **ROI / proof** — `bg-bg` neutre.
8. **Témoignages** — `bg-sand-deep` léger.
9. **FAQ** — `bg-bg` neutre.
10. **CTA Block** — `bg-mocha-rich` (clôture premium, gradient terracotta + primary).
11. **Footer** — `bg-mocha-rich` (continuité CTA).

> **Règle** : jamais 3 sections consécutives de la même surface. Alterner `bg-bg` ↔ `bg-paper` ↔ `bg-sand` pour rythme visuel. Les blocs sombres (CTA Block, Footer) utilisent **`bg-mocha-rich`** (gradient), pas `bg-mocha` plat.

---

## 11. Composants signature

### Button — 7 variants (v3 final)

Implémentation : `src/components/ui/button.tsx` (cva). Toutes les variants utilisent `cta-lift` au hover (sauf `link`). Focus ring Tailwind : `focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2`.

| Variant       | Classes principales                                                                                     | Usage                                              |
| ------------- | ------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| `primary`     | `bg-primary text-primary-fg hover:bg-primary-hover cta-lift`                                            | CTA primaire **unique** par section                |
| `secondary`   | `bg-fg text-bg hover:bg-mocha cta-lift`                                                                 | CTA secondaire sombre (ex : « En savoir + »)       |
| `ghost`       | `text-fg hover:bg-sand cta-lift`                                                                        | Liens-action discrets                              |
| `outline`     | `border border-border-strong text-fg bg-paper/60 hover:bg-paper hover:border-fg cta-lift backdrop-blur` | CTA tertiaire éditorial sur surfaces claires       |
| `terracotta`  | `bg-terracotta text-mocha-fg hover:bg-terracotta-deep cta-lift`                                         | CTA éditorial signature (rare, hors pages produit) |
| `link`        | `text-primary underline-offset-4 hover:underline`                                                       | Lien inline mis en valeur                          |
| `destructive` | `bg-error text-primary-fg hover:opacity-90 cta-lift`                                                    | Actions destructives (rare, surtout admin)         |

**Tailles** : `sm` (h-9), `md` (h-11, défaut), `lg` (h-12), `xl` (h-14), `icon` (h-11 w-11).
**Shapes** : `rounded` (rounded-md, défaut formulaires) ou `pill` (rounded-full, défaut marketing via `<Cta>`).

**Focus ring** : `--color-primary` 2px + offset 2px sur fonds clairs. Sur fond mocha (`[data-tone="dark"]` wrapper), focus ring devient `--color-terracotta`.

> **Doctrine** : un CTA primaire **unique** par section, toujours en variant `primary` (Editorial Blue). Le variant `terracotta` est réservé aux signatures éditoriales rares (PressKit, signature footer). Le variant `dark` historique a été remplacé par `secondary` (qui est désormais sombre par défaut).

### Section / Hero — composant central

`<Section>` est le composant **canonique** pour toutes les sections de page (heros et sous-sections). Il porte 6 tones (`canvas | paper | sand | halo-warm | halo-cool | mocha`), gère eyebrow + dot terracotta + `titleEm` italic-editorial automatiquement, et applique `display-editorial` Fraunces géant quand `titleAs="h1"` est passé (avec décoration SVG `PageHeroDecoration` automatique : anneaux concentriques + halos + particules).

- **Page hero canonique** : `<Section titleAs="h1" tone="halo-warm" eyebrow="…" title="…" titleEm="…" description="…" />`. WCAG 2.4.6 enforced — chaque page a exactement un h1.
- **Hero manuel équivalent** (audit, interventions, cas-concrets, /audit/demande, /reserver) : section custom 2-cols avec `bg-halo-warm`, `display-editorial`, eyebrow + dot terracotta, `<h1>` Fraunces + italic terracotta. Permet d'embarquer un `HeroSchema` SVG narratif à droite. Les classes restent strictement les mêmes que celles que `<Section>` aurait appliquées.
- **Composant `<Hero>`** (`components/sections/Hero.tsx`) : variante alternative pré-câblée avec dot indicator + accent + titleEm. Utilisé sur les pages dev `/sections` ; les pages publiques préfèrent `<Section titleAs="h1">` ou hero manuel.

### Templates partagés

- `<ProductPageTemplate>` (Module 1/2/3, ~18 pages produits) : prop `isFr` **requise** (sinon FR leak sur EN sur fallbacks/bloc `ReserveBigCta`). Hérite alternance auto paper → sand → mocha → canvas → mocha.
- `<LegalPageTemplate>` (6 pages legal/policy) : prop `isFr` **requise**. Hero halo-warm h1 sobre (pas de `titleEm` — choix éditorial pour lisibilité juridique) + body paper sans-serif max-w-3xl.

### ProductHero — pages produit

`src/components/sections/ProductHero.tsx`. Hero produit signature :

- `bg-halo-warm` + `border-l-4` accent latéral + halo accent `before:bg-{accent}/20`.
- 4 accents possibles : `primary` (défaut), `purple` (Module 3), `orange` (Module 2), `green` (legacy/stack secondaire).
- Title Fraunces serif `clamp(2.5rem, 6vw, 5rem)` + `titleEm` italic terracotta optionnel.
- Slot `heroSchema` (Sprint Visual Rhythm 2026) pour SVG narratif à droite en lg+.
- Bloc AEO `answer` : 40-80 mots citables par LLMs, en body sans-serif.

### Footer

`src/components/nav/Footer.tsx`. Référence éditoriale Linear / Anthropic / Stripe / Vercel.

- Wrapper `data-tone="dark"` + `bg-mocha-rich` (gradient terracotta + primary, pas `bg-mocha` plat).
- Strip terracotta 1px en haut (`bg-terracotta/40` divider signature).
- **Logo** : « Axion » en `font-serif` medium + tiret muted + « IA » en `font-serif italic` couleur `text-terracotta-soft`. Taille `text-xl`.
- **Tagline** : `font-serif` `text-sm leading-snug`, max-w-xs, ex : « Le cabinet IA _qui vous fait gagner_. » avec `text-terracotta-soft italic` sur la portion italique.
- **Layout** : flex+grid combo (brand fixed-width 256 px à gauche, 4 colonnes link `flex-1` à droite). Évite le piège JIT `grid-cols-12` quand `--breakpoint-sm` n'est pas défini.
- **Links** : `text-mocha-fg/85 hover:text-terracotta-soft transition` + focus ring terracotta avec offset mocha.
- **Bottom strip** : single-line desktop, `text-xs text-mocha-fg/65`, séparé par `border-border-on-mocha border-t pt-5`. Contient © Axion-IA SAS, EU hosting, RGPD, sitemap, locale switcher.
- Form newsletter (si présent) : adapté automatiquement par les selectors `[data-tone="dark"] input` dans `globals.css` (background ivoire-on-mocha, focus terracotta-soft).

### Card

- Radius par défaut `--radius-lg` (12 px).
- Shadow `--shadow-subtle` au repos, `--shadow-card` au hover.
- Border `--color-border` 1px.
- Cards éditoriales premium : radius `--radius-xl` (20 px).

---

## 12. Anti-patterns interdits (linter CI)

- `#000000`, `#0a0a0a`, `#080808` — pas de noir pur, utiliser `--color-fg` (`#1a1815`) ou `--color-mocha` (`#2a2520`).
- `#ffffff` en bg principal — utiliser `--color-bg` (`#faf8f3`). Le blanc pur est réservé à `--color-paper`.
- `font-family: Inter, Geist, Newsreader, Helvetica` — bannis. Seuls Manrope, Fraunces, Inconsolata.
- `border-radius` en valeur littérale > 12 px hors hero blocks autorisés.
- `box-shadow` ton-froid `rgba(0,0,0,…)` — utiliser tokens shadows v3 ton chaud uniquement.
- `bg-primary 10%` en eyebrow — eyebrow doit être texte sur fond, pas bg coloré.

---

## 13. Conformité a11y

Contrastes WCAG calculés sur les paires les plus fréquentes (valeurs hex à jour 2026-05-07) :

- `--color-fg` (`#1a1815`) sur `--color-bg` (`#faf8f3`) : **~14.0:1** (AAA tous textes).
- `--color-fg-soft` (`#524b41`) sur `--color-bg` : **~7.2:1** (AAA tous textes).
- `--color-fg-muted` (`#6b6155`) sur `--color-bg` : **~5.9:1** (AA body, AAA texte large). **Mise à jour 2026-05-07** suite à l'assombrissement du token.
- `--color-fg-muted` sur `--color-paper` (`#ffffff`) : **~5.6:1** (AA body).
- `--color-fg-muted` sur `--color-sand` (`#f0e9da`) : **~5.4:1** (AA body).
- `--color-primary` (`#1a4dd9`) sur `--color-bg` : **~7.4:1** (AAA texte large, AA body).
- `--color-terracotta` (`#c24a1b`) sur `--color-bg` : **~4.8:1** (AA texte large uniquement — italiques signature, pas du body).
- `--color-sage` (`#5e6c54`) sur `--color-paper` : **~5.0:1** (AA body). **Mise à jour 2026-05-07** suite à l'assombrissement (`#7a8870` → `#5e6c54`).
- `--color-mocha-fg` (`#f7f3ea`) sur `--color-mocha` (`#2a2520`) : **~12.5:1** (AAA tous textes).
- `--color-terracotta-soft` (`#f5e3d8`) sur `--color-mocha` : **~10.6:1** (AAA) — utilisé pour links footer hover et logo.

> Linter `pnpm contrast:check` passe sur 12+ paires testées. Toute nouvelle paire couleur/texte doit passer **AA body (4.5:1)** au minimum, sauf signature éditoriale (terracotta italique) qui reste AA texte large.

---

## 14. Implémentation

Tokens CSS variables : `src/app/globals.css` directive `@theme`.
Tailwind v4 consomme via classes utilitaires (`bg-bg`, `text-fg`, `text-fg-muted`, `bg-mocha`, `text-mocha-fg`, `text-terracotta`, `bg-sand`, etc.).

Fichiers de référence :

- `src/components/layout/Container.tsx` — **max-w 1520**, padding 16/24/40/64 px (mobile/sm/lg/xl). Polymorphe via prop `as`.
- `src/components/layout/Section.tsx` — composant central : 6 tones (`canvas | paper | sand | halo-warm | halo-cool | mocha`), eyebrow + dot terracotta + titleEm italic-editorial, auto `display-editorial` + `PageHeroDecoration` (anneaux + halos + particules SVG) quand `titleAs="h1"`. `tone="mocha"` rend `bg-mocha-rich`.
- `src/components/sections/ProductPageTemplate.tsx` — orchestrateur Module 1/2/3 (alternance auto paper → sand → mocha → canvas → mocha). **Prop `isFr` requise**.
- `src/components/sections/LegalPageTemplate.tsx` — pages legal/policy. **Prop `isFr` requise**. Hero h1 sobre (sans titleEm) + body sans-serif max-w-3xl.
- `src/components/sections/ProductHero.tsx` — hero produit avec `border-l-4` accent + halo accent latéral. 4 accents : `primary | purple | orange | green`. Slot `heroSchema` pour SVG narratif.
- `src/components/sections/Hero.tsx` — variant alternative dot indicator + accent + titleEm (pages dev / cas spéciaux).
- `src/components/marketing/Cta.tsx` — wrapper `<Link>` ou `<a target="_blank">` qui passe par `<Button shape="pill">` (rounded-full) + tracking `data-cta`.
- `src/components/ui/button.tsx` — **7 variants v3** : `primary`, `secondary`, `ghost`, `outline`, `terracotta`, `link`, `destructive`. 5 tailles, 2 shapes.
- `src/components/nav/Header.tsx` — sticky + scroll behavior + mega-menus.
- `src/components/nav/Footer.tsx` — `bg-mocha-rich` + brand fixed-width + 4 colonnes flex-1 (services, resources, company, legal) + slim bottom strip.

**Règle parité** : toute nouvelle page doit utiliser `<Section titleAs="h1" tone="halo-warm">` ou un hero manuel reproduisant strictement les mêmes classes (`bg-halo-warm` + `display-editorial` + dot terracotta + italic-editorial). Toute string visible utilisateur doit être localisée FR/EN — `i18n:check` enforce la parité des clés.

---

## 15. Évolutions futures (hors scope ADR 0002)

- Mode sombre éditorial (mocha en bg principal, ivoire en fg) — différé Phase 2.
- Variante palette « hiver » (sage plus prononcé) — différé selon retours.
- Police titres serif alternative (Source Serif 4) — à benchmarker contre Fraunces post-launch.

---

## 16. Stack SEO / AEO / GEO 2026

> Synchronisée avec `_AUDIT/STRATEGIE-AEO-GEO-2026.md` — 2026-05-07.
> Cible : devenir #1 en France dans chaque ville et chaque région sur les requêtes IA opérationnelle B2B.

### 16.1 — Sources de vérité (centralisations)

| Domaine                      | Source unique                      | Fichier                                                      |
| ---------------------------- | ---------------------------------- | ------------------------------------------------------------ |
| URLs FR ↔ EN                 | `routing.pathnames`                | `src/i18n/routing.ts`                                        |
| Métadonnées + hreflang       | `buildProductMetadata`             | `src/lib/seo.ts`                                             |
| `SITE_URL`                   | `SITE_URL` exporté                 | `src/lib/seo.ts`                                             |
| Sitemap-index                | `generateSitemaps()` Next 16       | `src/app/sitemap.ts`                                         |
| Robots                       | `robots()` + `EXCLUDED_FROM_INDEX` | `src/app/robots.ts`                                          |
| Composant injection JSON-LD  | `<JsonLd data={...} />`            | `src/components/marketing/JsonLd.tsx`                        |
| `llms.txt` + `llms-full.txt` | Edge routes                        | `src/app/llms*.txt/route.ts`                                 |
| RSS feeds (3)                | Edge routes                        | `src/app/[locale]/{blog,cas-concrets,faq}/feed.xml/route.ts` |
| IndexNow Bing/Yandex         | API endpoint                       | `src/app/api/indexnow/route.ts`                              |
| OG images dynamiques         | `/api/og?title=...`                | `src/app/api/og/route.tsx`                                   |

### 16.2 — Factories JSON-LD disponibles dans `src/lib/seo.ts`

| Factory                    | Schema émis                                                                                | Usage cible                                     |
| -------------------------- | ------------------------------------------------------------------------------------------ | ----------------------------------------------- |
| `buildProductMetadata`     | `Metadata` Next.js + canonical + hreflang + OG + Twitter                                   | toutes pages                                    |
| `buildServiceJsonLd`       | `Service` + `Offer`                                                                        | interventions, audit, implementation            |
| `buildFaqJsonLd`           | `FAQPage`                                                                                  | FAQs basiques                                   |
| `buildFaqSpeakableJsonLd`  | `FAQPage` + `speakable`                                                                    | FAQs voice-first (Assistant + Alexa + Bixby)    |
| `buildBreadcrumbJsonLd`    | `BreadcrumbList`                                                                           | toutes pages > niveau 1                         |
| `buildOrganizationJsonLd`  | `Organization` (10 champs + slots `vatID` FR / `siren`)                                    | layout-level                                    |
| `buildWebsiteJsonLd`       | `WebSite` + `SearchAction`                                                                 | layout-level                                    |
| `buildPersonJsonLd`        | `Person` + worksFor + knowsAbout + sameAs                                                  | `/a-propos`, `/blog/auteur/[slug]`              |
| `buildArticleJsonLd`       | `Article` + `dateModified` + Person author + `wordCount` + `keywords` + `mainEntityOfPage` | `/blog/[slug]`, `/cas-concrets/[slug]`          |
| `buildLocalBusinessJsonLd` | `ProfessionalService` + areaServed + geo + openingHoursSpecification + parentOrganization  | pages villes / régions (chantier post-frontend) |
| `buildPlaceJsonLd`         | `Place` + geo + containedInPlace + population                                              | pages villes / régions                          |
| `buildItemListJsonLd`      | `ItemList` + numberOfItems                                                                 | catalogue stack-ia, listings villes/régions     |

### 16.3 — Empilement par type de page (cible)

- **Layout (toutes pages)** : `Organization` + `WebSite`.
- **Page produit (interventions, audit, implementation)** : `Service` + `Offer` + `Breadcrumb` + `FaqSpeakable`.
- **Page hub (cas-concrets, blog, FAQ, comparaisons)** : `ItemList` + `Breadcrumb`.
- **Page article blog** : `Article` (Person author + dateModified + wordCount) + `Breadcrumb`.
- **Page article presse** : `Article` + `Person` (auteur) + `Breadcrumb`.
- **Page `/a-propos`** : `Person` (Will fondateur, E-E-A-T 2026) + `Breadcrumb`.
- **Page ville (chantier post-frontend)** : `LocalBusiness` + `Place` (avec geo + population) + `Breadcrumb` + `FaqSpeakable` + `ItemList` (villes proches).
- **Page région** : `LocalBusiness` + `Place` + `ItemList` (top villes) + `Breadcrumb` + `FaqSpeakable`.
- **Hub `/implantations`** : `ItemList` (régions) + `Place` (FR) + `Breadcrumb`.

### 16.4 — Stratégie hreflang

- **V1 actuelle** : `hreflang="fr"` + `hreflang="en"` + `hreflang="x-default" = fr` (langue seule).
- **V2 future** (si expansion multi-pays confirmée) : `fr-FR`, `fr-BE`, `fr-CA`, `fr-CH`, `en-GB`, `en-US`, etc. — uniquement si contenu différencié par pays (sinon = duplicate content).
- **Pages villes/régions FR-only V1** : `hreflang="fr"` seul (ROI EN incertain, V2 conditionnelle).
- **Émis en 2 endroits cohérents** (source unique `routing.pathnames`) :
  - `<head>` HTML via `buildProductMetadata.alternates.languages`.
  - Sitemap entry via `alternateLanguages()` helper.

### 16.5 — Sitemap-index Next 16

- `/sitemap.xml` = sitemap-index (auto-généré par Next 16 via `generateSitemaps()`).
- 6 sous-sitemaps actuels : `/sitemap/{pages,blog,help,cas-concrets,comparaisons,implementation}.xml`.
- Limite Google : 50 000 URLs / sitemap. Largement respectée.
- Ajouter une nouvelle section = 1 entry dans `generateSitemaps()` + 1 builder. Pas de refactor.
- `lastModified` réel pour blog (via `BLOG_POSTS[].publishedAt`). Pour pages programmatiques, utiliser le champ `updatedAt?` typé du content.

### 16.6 — Anti-patterns interdits

- ❌ Redéclarer `SITE_URL` (anti-pattern, importer depuis `lib/seo`).
- ❌ Construire un JSON-LD inline si une factory existe (anti-pattern, utiliser la factory).
- ❌ Émettre 2 fois le même type d'entité sur une même page (ex: `Organization` layout + `Organization` page = ambigu Google).
- ❌ Hardcoder `hreflang` sur une page (utiliser `routing.pathnames` + `buildProductMetadata`).
- ❌ Créer un `data/villes.json` ou MDX par ville (le pattern est TS typé dans `src/content/`).
- ❌ Créer un sitemap parallèle hors `app/sitemap.ts`.
- ❌ Ajouter `hreflang="fr-FR"` si le contenu est identique à `hreflang="fr"` (= duplicate content).
- ❌ Émettre `Article` sans `dateModified` (signal AEO faible).

### 16.7 — Anti-données obsolètes

- Tarifs audit : toujours synchroniser avec `src/content/audit.ts` (pyramide actuelle Flash 490 € → Stratégique ETI 12 000 €+). Source unique pour tout texte mentionnant des tarifs.
- Couleurs : toujours `--color-primary` v3 `#1a4dd9` (jamais `#146ef5` ancien Webflow).
- Easings : `--ease-out-editorial` (jamais `--ease-out-webflow`).
- ADR Webflow `0001` est superseded par ADR `0002` (Editorial Premium v3). Aucun nouveau code ne doit référencer ADR 0001 ni la doctrine Webflow.

---

# Pages publiques à rattraper (proposition, à valider)

> **Ajouté avec la v4 (2026-12-05).** Les pages se refont **petit à petit**, jamais dans la même PR que la doctrine. Cette liste est une **proposition de priorité** : elle repose sur le rôle de chaque page (accès à la prise de contact, page d'entrée, preuve, contenu, légal). **Les statistiques de visites n'ont pas été consultées** : Williams peut réordonner.
> Les noms sont ceux des dossiers de `src/app/[locale]/` ; l'adresse publique peut différer (voir `src/i18n/routing.ts`). Déjà conformes à la v4 : `equipe` (hub) et `equipe/[slug]` (fiches). Pas listés : console admin `(admin)`, espaces connectés (`portail`, `mes-donnees`, `mes-ressources`, `espace-formateur`, `espace-ressources`), pages techniques ou de test (`__tests__`, `components`, `[...catchall]`, `design`, `error.tsx`, `not-found.tsx`).

**Méthode de chaque rattrapage (rappel)** : H1 + réponse directe ; sections avec sur-titre + H2 en question ; fond foncé `mocha` + halo terracotta seul ; bandeau terracotta final ; cartes `rounded-2xl` à bordure ; boutons `terracotta` pill `lg` ; focus terracotta ; **aucun bleu**.

## Priorité 1 — pages d'entrée et de décision (refaites en premier)

| Page (dossier)                   | Pourquoi                                                                                                      |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Accueil (`page.tsx`, `_accueil`) | Première impression ; porte vers toutes les offres                                                            |
| `journee-ia`                     | Porte d'entrée de l'offre (déjà citée dans les fiches équipe : cohérence immédiate)                           |
| `appel`                          | Prise de rendez-vous : cible de **tous** les boutons de la v4 (exception de budget `/appel` dans `AGENTS.md`) |
| `contact`                        | Seconde cible des boutons                                                                                     |
| `tarifs`                         | Décision d'achat                                                                                              |
| `implementation`                 | Offre principale (lien du pied de fiche)                                                                      |
| `formations` (+ `catalogue`)     | Offre principale (lien du pied de fiche)                                                                      |
| `audit`                          | Offre d'entrée                                                                                                |
| `interventions`                  | Offre                                                                                                         |
| `un-a-un`                        | Offre                                                                                                         |
| `demande-devis`                  | Conversion                                                                                                    |

## Priorité 2 — recrutement, réseau, confiance

| Page (dossier)                                                                                          | Pourquoi                                                       |
| ------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| `devenir-commercial-ia`, `apporteur-affaires`, `apporteur-affaires-independant-formation-ia-entreprise` | Liés depuis le hub équipe (apporteurs) ; mêmes visiteurs       |
| `carrieres`, `candidature`, `completer-ma-candidature`                                                  | Liés depuis le hub équipe (« Rejoindre l'équipe »)             |
| `a-propos`                                                                                              | Voisin direct de l'équipe (même discours d'autorité)           |
| `avis`, `cas-concrets`, `observatoire-ia`, `presse`                                                     | Preuve et confiance                                            |
| `implantations`                                                                                         | Carte et villes : doit reprendre la carte de France de la v4   |
| `certification-qualiopi`, `transparence`, `charte-editoriale`                                           | Confiance ; la page `transparence` est déjà liée au hub équipe |

## Priorité 3 — contenus et outils

| Page (dossier)                                                                                                                                       |
| ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `blog`, `actualites`, `guides`, `guide-ia`, `ressources`, `glossaire`, `connaissances`, `podcast`, `videos`, `livres`, `galerie`                     |
| `faq`, `centre-aide`, `methodologie`, `comparaisons`, `stack-ia`, `roi`, `secteurs`, `prix-audit-ia`, `sites-web-augmentes`, `visibilite-entreprise` |
| `simulateur`, `diagnostic`, `cartographie`, `recherche`                                                                                              |
| `questionnaire-barometre-ia-2027`, `equipe/questionnaire`, `equipe/retrait` (sous-pages de l'équipe, **non couvertes** par la référence v4)          |

## Priorité 4 — pages d'atterrissage et pages de service

| Page (dossier)                                                                                              | Remarque                                            |
| ----------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| `indeed`, `leboncoin`, `memo-isere`                                                                         | Atterrissages ciblés ; à qualifier avant de refaire |
| `confirmation`, `desabonnement`, `verifier-attestation`, `corrections`, `reclamations`, `vivier-opposition` | Pages de service ; sobres par nature                |

## Priorité 5 — pages légales et de conformité

`mentions-legales`, `conditions-generales`, `politique-confidentialite`, `politique-deplacement`, `cookies`, `preferences-cookies`, `rgpd`, `sous-processeurs`, `accessibilite`, `reglement-interieur`. Le gabarit `LegalPageTemplate` (v3 : titre sobre sans italique) est à réexaminer pour la v4 ; ne pas toucher en premier.

## À traiter avec les pages, pas à part

- La **fiche d'auteur persona** (gabarit minimal à styles en ligne) : voir 2.19.
- Le **Header** et le **Footer** (`src/components/nav/`) : la v4 n'a pas été relevée sur eux ; le Footer v3 est en `bg-mocha-rich` (avec halo bleu).
- Les halos globaux `.bg-halo-warm`, `.bg-halo-cool`, `.bg-mocha-rich` et la variante par défaut de `Button` (bleue) : décision à prendre **avant** de rattraper beaucoup de pages (voir 2.1).
