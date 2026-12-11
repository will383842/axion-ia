# Contrôles par script : maquette console (`console.html`)

Relancés après l'application des corrections du jury. Méthode : texte visible extrait du HTML (balises, `<style>`, `<script>`
et `<svg>` retirés, entités décodées) auquel s'ajoutent les attributs lisibles (`title`, `aria-label`, `placeholder`,
`alt`) ; tailles lues dans toutes les déclarations `font-size` et `font:` des feuilles de style et des `style=""` en ligne.
Le même contrôle tourne dans la page elle-même, en pied (bloc « Contrôle automatique de la maquette »).

| Contrôle                                                              | Résultat |
| --------------------------------------------------------------------- | -------- |
| « Ma page » non suivi de « web »                                      | **0**    |
| « indépendant »                                                       | **0**    |
| « Grenoble »                                                          | **0**    |
| « YouTube »                                                           | **0**    |
| mot « reprise » (« reprises » compris, « entreprise » non compté)     | **0**    |
| « prorata »                                                           | **0**    |
| « Google Business » visible                                           | **0**    |
| « Axion-IA » sans « .com »                                            | **0**    |
| « ! » dans le texte visible                                           | **0**    |
| déclarations de taille de police sous 15 px (rail, barre, erreurs, …) | **0**    |
| attributs SVG `font-size` sous 15                                     | **0**    |

Autres vérifications : le HTML est équilibré (aucune balise non fermée ni orpheline) ; aucun `id` ni `data-commande` en
double (les copies de tiroirs ont reçu de nouveaux numéros `B-CON-…`).

Cibles tactiles : les commandes du rail, de la barre du haut, du commutateur et des boutons font désormais 44 px de haut
au moins (le rail passait de 30 et 36 px à 44 px). Les pastilles d'état (`.badge`, 28 px), numéros et icônes décoratives ne sont
pas des commandes.

## Second tour (jury 2) : contrôles relancés

Texte visible extrait comme ci-dessus (balises, `<style>`, `<script>`, `<svg>` retirés ; attributs `title`, `aria-label`, `placeholder`, `alt` ajoutés).

| Contrôle                                                   | Résultat |
| ---------------------------------------------------------- | -------- |
| « Ma page » sans « web »                                   | **0**    |
| « indépendant »                                            | **0**    |
| « Grenoble »                                               | **0**    |
| « YouTube »                                                | **0**    |
| « reprise »                                                | **0**    |
| « prorata »                                                | **0**    |
| « Google Business » visible                                | **0**    |
| « Axion-IA » sans « .com »                                 | **0**    |
| « ! » visible (attributs lisibles compris)                 | **0**    |
| « Texte à fournir » / « Texte de Will » visible            | **0**    |
| déclarations de taille sous 15 px (feuilles et `style=""`) | **0**    |
| attributs SVG `font-size` sous 15                          | **0**    |

### Passe au rendu (Chromium, tailles calculées)

Chaque écran de la maquette est ouvert, tous les blocs repliés dépliés ; pour chaque nœud de texte (SVG compris, taille multipliée par le rapport largeur affichée / largeur du `viewBox`) :

| Largeur | Texte sous 15 px | Tableau qui dépasse son cadre (`.tw`, tous les onglets)         |
| ------- | ---------------- | --------------------------------------------------------------- |
| 390 px  | **0**            | non mesuré (cartes empilées)                                    |
| 1280 px | **0**            | **0** (Commissions 910 sur 910 ; Photos et Challenges corrigés) |

Avant correction : 134 textes SVG du Pilotage entre 14,5 et 14,6 px à 390 px ; Commissions 974 px dans un cadre de 910 px.
Les scripts de mesure restent hors du dépôt. Aucun débordement horizontal de page n'est relevé sur les écrans de la console à 390 et 1280 px.

## Troisième tour (jury 3) : contrôles relancés

Même méthode (texte visible extrait du HTML, attributs lisibles ajoutés ; « Ma page » désormais insensible à la casse ; déclarations `font-size` et `font:` des feuilles et des `style=""`).

| Contrôle                                                                      | Résultat |
| ----------------------------------------------------------------------------- | -------- |
| « Ma page » sans « web » (insensible à la casse)                              | **0**    |
| « indépendant »                                                               | **0**    |
| « Grenoble »                                                                  | **0**    |
| « YouTube »                                                                   | **0**    |
| « reprise »                                                                   | **0**    |
| « prorata »                                                                   | **0**    |
| « Google Business » visible                                                   | **0**    |
| « Axion-IA » sans « .com »                                                    | **0**    |
| « ! » visible                                                                 | **0**    |
| « (formule à valider » / « Texte à fournir » / « à valider par Will »         | **0**    |
| déclarations de taille sous 15 px (feuilles et style en ligne, font: compris) | **0**    |
| attributs SVG font-size sous 15                                               | **0**    |

### Passe au rendu (Chromium, tailles calculées, SVG compris)

24 écrans (état d'arrivée) ouverts à 360, 390 et 1280 px :

| Mesure                                             | Résultat                                                                 |
| -------------------------------------------------- | ------------------------------------------------------------------------ |
| Texte calculé sous 15 px                           | **0**                                                                    |
| Débordement horizontal du document                 | **0** (360, 390, 1280)                                                   |
| Élément qui dépasse la largeur hors zone défilante | **0**                                                                    |
| Commande du rail ou bouton sous 44 px de haut      | **0** (le lien de marque « Axion-IA.com » du rail, 33 px, passe à 44 px) |
| Fiche apporteur à 360 px                           | ne défile plus (document = 360 px)                                       |

Mots visibles à l'arrivée (1280 px) : Pilotage **226** (389 avant), Challenges et primes **89** (502 avant). Le même contrôle (tailles, commandes) tourne dans le pied de la page.
Les scripts de mesure restent hors du dépôt.
