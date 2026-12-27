# Portail 2027 : derniers écarts avec les maquettes

27/12/2026, branche `fix/portail-2027-ecarts-maquettes`, commit `e766ae15`. Site compilé en local en mode production, base jetable, personnes inventées, aucun envoi réel. Trois compilations : clé allumée (dans une copie de travail seulement), clé éteinte, et « avant » (mêmes sources sans la correction). Largeurs : 320 × 640, 390, 768, 1024 et 1440 px. Le bandeau cookies n'a jamais reçu de réponse : c'est le pire cas.

## Résultat par point

| Point | État | Preuve |
| --- | --- | --- |
| 1. En-tête public et éléments collants sur le portail 2027 | Corrigé | Cadre de signature accessible à 100 % sur les 10 mesures (émargement et devis, 5 largeurs), en haut, au centre et en bas de l'écran. Clé éteinte, à 320 × 640, quand le cadre arrive en haut de l'écran : 32 % à l'émargement, 37 % au devis |
| 2. Émargement : étiquettes et première demi-journée ouverte | Corrigé | [390 px](allumee-emarger-390.jpg), [demi-journées fermées](allumee-emarger-fermee-390.jpg). Mentions complètes affichées ; mêmes quatre champs envoyés avec et sans l'habillage |
| 3. Enquête : cinq cases | Corrigé | [390 px](allumee-enquete-note-choisie-390.jpg). Cases de 56 px de haut, flèches du clavier, mêmes champs envoyés |
| 4. « Saisir une autre adresse » (portail) | Corrigé | [390 px](allumee-demander-acces-envoye-390.jpg). Le même message pour toute adresse |
| 5. « Votre lien est parti » (espace ressources) | Corrigé | [390 px](allumee-ressources-lien-parti-390.jpg). Le même message pour toute adresse |
| 6. « Quitter » dans « Mes ressources » | **Non fait** | Voir plus bas |

## Pourquoi pas de bouton « Quitter »

`mes-ressources` s'ouvre avec la session de la console, pas avec celle de l'espace ressources. Le bouton existant ne ferme que la seconde : la personne croirait être sortie et resterait connectée. Aucune fermeture n'existe pour cet espace, donc rien n'a été créé.

Constat voisin, non corrigé : une personne connectée à l'espace ressources par lien e-mail ne peut pas ouvrir « Mes ressources ». La page la renvoie à la connexion, qui la renvoie à « Mes documents ». (Lu dans le code, non joué à l'écran.)

## Clé éteinte : rien ne bouge

11 états du portail aux 5 largeurs, soit 55 écrans comparés avant et après : HTML identique 55 fois sur 55, image identique 54 fois. Le dernier (`emarger-toutes-signees` à 320 px) diffère de 60 valeurs de couleur sur toute l'image, pour un HTML identique : bruit de rendu.

## Clavier et focus

Parcours à la touche Tab sur 6 pages, aux 5 largeurs : contour visible et aucun élément couvert. Un défaut trouvé et corrigé en route : sur l'espace stagiaire, à 390 et 768 px, des liens s'arrêtaient sous la barre d'onglets du bas. Après un envoi, le focus va au message ou au titre ; après « Saisir une autre adresse », au champ, vide.

Deux liens « Aller au contenu » se suivent (celui du site, celui du portail), comme avant.

## À savoir

- Le bandeau cookies est masqué sur le portail 2027. Aucun outil soumis au consentement ne s'y charge, et sans réponse le consentement reste « non donné ».
- Après une signature, la demi-journée suivante ne s'ouvre pas d'elle-même : son bouton « Signer » est affiché. Elle est ouverte d'avance au chargement suivant.
- Textes gardés : « (facultatif) » dans l'enquête, « Demande enregistrée » après la demande d'accès.

## Non vérifié

- Vrai téléphone et lecteur d'écran.
- Bulle de discussion : éteinte en local. Elle ne se charge déjà pas sur le portail ; la règle qui la masque n'est vue que par un test.
- Envoi d'une signature tracée : le tracé demande le stockage. L'envoi a été joué avec la signature par nom tapé.

## Fichiers

`allumee-*` : clé allumée, 5 largeurs. `eteinte-*` : clé éteinte, 320 et 1440 px. `outils/` : le script de recette, la comparaison et le semis modifié ; les autres outils sont ceux de `captures/recette-portail-2027-v3`.
