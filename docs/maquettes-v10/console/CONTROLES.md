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
