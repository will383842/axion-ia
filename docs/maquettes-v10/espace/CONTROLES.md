# CONTROLES — maquette espace (v4.2, jury 3)

## 1. Contrôles par script sur le texte et la feuille de style

Rejoués sur `espace.html` après les corrections. Texte visible = HTML hors `<script>`, `<style>` et SVG, plus les attributs `aria-label`, `title`, `alt`, `placeholder` et `data-toast`.

| Contrôle                                                                                                              | Attendu | Résultat |
| --------------------------------------------------------------------------------------------------------------------- | ------- | -------- |
| « Ma page » sans « web » (insensible à la casse ; « Ma page Facebook pro » est exclue, voir note)                     | 0       | 0        |
| « indépendant »                                                                                                       | 0       | 0        |
| « Grenoble »                                                                                                          | 0       | 0        |
| « YouTube »                                                                                                           | 0       | 0        |
| « reprise » (mot entier)                                                                                              | 0       | 0        |
| « prorata »                                                                                                           | 0       | 0        |
| « Google Business » visible                                                                                           | 0       | 0        |
| « Axion-IA » sans « .com »                                                                                            | 0       | 0        |
| « ! » dans le texte visible                                                                                           | 0       | 0        |
| « à valider », « provisoire » dans le texte visible                                                                   | 0       | 0        |
| Déclarations `font-size` / `font` sous 18 px (feuille et styles en ligne, rail, barre du haut, barre du bas, erreurs) | 0       | 0        |
| `min-height` sous 44 px                                                                                               | 0       | 0        |

Note : le contrôle « Ma page sans web » accepte « Ma page Facebook pro » et « Créer ma page Facebook », libellés imposés par le parcours « Bien démarrer ». La même exception est écrite dans le pied de la maquette (`/ma page(?! web| facebook)/gi`).

## 2. Contrôle au rendu (Chromium 158, tous les écrans, tous les états)

Le pied de la maquette mesure maintenant au rendu : barre du bas cachée à 768 px et plus, textes de « Mon activité en bref » qui se touchent (moins de 8 px), taille calculée sous 18 px. Rejoué sur les 31 écrans et tous leurs états à 360, 390, 640 et 1280 px : le pied affiche « 0 écart » dans chaque état.

- **1280 px** : barre du bas `display:none` (elle était `flex` avant correction, vérifié sur le fichier du jury).
- **Débordement à droite du cadre** (éléments visibles hors rangées à défilement) : E-04c, pastilles de secteur (rangée à défilement voulue) ; E-18 à 360 et 390 px, une illustration de bannière (`.bn.c`) rognée par sa carte (`overflow:hidden`), donc invisible mais comptée par la mesure.
- Capture relue : Accueil premier jour à 360 et 1280 px, Accueil rempli à 360 px, Mes supports à 390 px, E-18 à 360 px.

Limites : pas de relecture visuelle de chaque état à chaque largeur ; la barre du bas à 360 px a été relue sur capture (écart d'au moins 8 px entre libellés), pas mesurée état par état.
