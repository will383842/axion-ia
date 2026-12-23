# R39 · Rapports « Améliorations » de la Search Console : la fiche navigateur

Une fois par mois, à la main. **Lecture seule** : ne jamais cliquer « Valider la correction »,
ne rien demander à Google, ne rien modifier dans la Search Console.

## Pourquoi à la main

L'API Search Console n'expose pas ces rapports. Seule l'inspection d'URL rend les résultats
enrichis, page par page. La console en fait une vue partielle (onglet Google, bloc « Rapports
Améliorations », éteint par défaut : `SEO_AMELIORATIONS_ENABLED`, voir R37).

## Ce qu'on relève

Ouvrir la Search Console, propriété du site, menu de gauche (« Expérience », « Améliorations »,
« Shopping » : Google déplace ces entrées). Un rapport absent du menu veut dire que Google n'a
détecté aucun élément de ce type : noter « absent », pas « 0 erreur ».

| Rapport               | Attendu                                       | Ce que nous mesurons de notre côté                  |
| --------------------- | --------------------------------------------- | --------------------------------------------------- |
| Fil d'Ariane          | présent, sans élément non valide              | inspection d'URL ; contrôle des données structurées |
| FAQ                   | résultat retiré par Google : souvent absent   | inspection d'URL                                    |
| Questions et réponses | doit disparaître (le site n'est pas un forum) | inspection d'URL                                    |
| Extraits d'avis       | noter ce qui est compté et sur quelles pages  | inspection d'URL                                    |
| Offres d'emploi       | pages carrières seulement                     | inspection d'URL ; contrôle des données structurées |
| Page de profil        | pages auteur                                  | inspection d'URL                                    |
| Métadonnées d'image   | galerie                                       | rien : la Search Console seule                      |
| Vidéos                | pages avec vidéo                              | inspection d'URL ; sondes vidéo                     |

## Pour chaque rapport

1. La date du jour.
2. « Valide » ou « non valide », et le libellé exact de chaque motif.
3. L'écart avec la colonne « Attendu » et avec la console.
4. S'il y a un export : bouton « Exporter » (CSV).

## Où ranger

Une note datée par rapport dans le **dépôt privé des plans**. Jamais de capture, de chiffre ni
d'adresse tirés de la Search Console dans le dépôt public.
