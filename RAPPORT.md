# Espace client, lot L7, écrans (R3) : captures

Branche de code : `feat/espace-client-l7-ecrans`. Données inventées (« Entreprise Exemple »). L'espace reste éteint.

- `ecrans/` : 26 états, en 320, 390, 768 et 1440 px (104 images). Vraies pages et vraie mise en forme, lectures en base doublées, feuilles de style du dépôt.
- `reel/` : les pages servies par `next dev` sur un vrai Postgres migré (1440 px, accueil aussi en 390 px). La pastille « N » est l'outil de développement de Next.

Mesuré sur les 104 : aucun débordement horizontal ; à 320 et 390 px, aucun texte de la page sous 16 px et aucune cible tactile sous 44 px (hors cartes, cliquables en entier).

## Écarts voulus avec les maquettes

| Maquette | Ici | Pourquoi |
|---|---|---|
| Rendez-vous, « Lire et signer », participants, livrables, satisfaction, personnes et invitation | absents | plan L7, § 7 |
| « Étape 2 sur 4 », frise complète | seulement l'accord signé, les dates, les certificats remis | rien d'autre n'est prouvé par une donnée |
| « Votre contact » | « Une question sur cette prestation ? » et « Nous écrire » | aucune source vérifiée |
| Filtre « Attestations » | « Certificats de réalisation » | seule pièce servie en V1 |
| « Bonjour Prénom » | « Bonjour Camille D. » | la session ne porte que ce nom |
| Titre d'un document | avec son numéro | donné par la lecture (R1) |
| Vide : « dès la signature de votre devis » | « Il en manque une ? Écrivez-nous. » | des pièces anciennes restent « disponibles sur demande » |

## États

Accueil : à signer, à venir, nombreuses, toutes, tronqué, terminées, vide, panne, panne de session.
Documents : liste, à signer, filtre, filtre vide, échec, tronqué, vide, lecteur, panne.
Prestation : à signer, en cours, terminée, sans étape, panne.
Compte : responsable, lecteur sans adresse, panne.
« Accès retiré » n'a pas d'image : la page renvoie vers « Recevoir mon lien » (`reel/acces-1440.png`).
