# CONTROLES — maquette espace (v4.1, jury 2)

## 1. Contrôles par script sur le texte et la feuille de style

Rejoués sur `espace.html`. Texte visible = HTML hors `<script>` et `<style>`, plus les attributs `aria-label`, `title`, `alt`, `placeholder` et `data-toast`.

| Contrôle                                                                                                                                  | Attendu | Résultat |
| ----------------------------------------------------------------------------------------------------------------------------------------- | ------- | -------- |
| « Ma page » sans « web »                                                                                                                  | 0       | 0        |
| « indépendant »                                                                                                                           | 0       | 0        |
| « Grenoble »                                                                                                                              | 0       | 0        |
| « YouTube »                                                                                                                               | 0       | 0        |
| « reprise » (mot entier)                                                                                                                  | 0       | 0        |
| « prorata »                                                                                                                               | 0       | 0        |
| « Google Business » visible                                                                                                               | 0       | 0        |
| « Axion-IA » sans « .com »                                                                                                                | 0       | 0        |
| « ! » dans le texte visible                                                                                                               | 0       | 0        |
| Déclarations `font-size` / `font` sous 18 px (feuille, styles en ligne, rail, barre du haut, barre du bas, erreurs ; `.sr` passé à 18 px) | 0       | 0        |
| `min-height` sous 44 px                                                                                                                   | 0       | 0        |
| Points-virgules dans le texte visible                                                                                                     | 0       | 0        |

## 2. Contrôle au rendu (Chromium, Playwright, tous les écrans et tous les états)

Tailles calculées (SVG compris, mises à l'échelle du viewBox), débordement à droite du cadre, position des libellés de la barre du bas.

- **360 px** : aucun texte rendu sous 18 px, SVG compris (graphiques E-03 : 21 px de viewBox, plus de 18 px rendus). Seul relevé : le texte `.sr` (1 px, réservé aux lecteurs d'écran) qui héritait de 13,3 px ; corrigé depuis (18 px).
- **390 px** : même mesure sur E-03 (le cas relevé par le jury) : 0 texte sous 18 px.
- **1280 px** : même résultat ; le relevé `.sr` est le même.
- **Débordement** : aucune date ne déborde (E-02, E-04). Seuls éléments au-delà du cadre : les pastilles de secteur de E-04c (« Restauration », « Bâtiment », « Santé », « Services » à 360 px ; « Industrie » à 1280 px), une rangée à défilement horizontal voulu. Les onglets de rubrique défilent aussi par construction et sont exclus du relevé.
- **Barre du bas à 360 px** : libellés mesurés Accueil 7–70, Journée 75–143, Entreprises (pastille 203–226), Argent 248–304, Plus 314–349 ; sur une ligne chacun, sans chevauchement.

Limites : le contrôle au rendu est un script lancé à la main, pas celui du pied de page. Aucune capture à 360 px n'a été relue pour les collisions de libellés à l'intérieur des graphiques.
