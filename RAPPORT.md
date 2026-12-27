# Vérification à l'écran de dix pages 2027 (27/12/2026)

Site compilé en local (production, `next build --webpack`), PostgreSQL et Redis locaux jetables, personnes inventées, aucun e-mail, réseau extérieur coupé côté serveur. La clé `prestation-ville`, éteinte sur `main`, a été allumée dans la seule copie compilée.

Captures : `avant/` et `apres/` (contenu de page seul, sans en-tête ni pied ; barres fixes remises dans le flux). Nom : page, état, largeur.

## Page par page

| Page | États vus | Résultat |
|---|---|---|
| espace-formateur/mission/[token] | attente (chiffrée, simple), refus, acceptée, refusée, délai dépassé, retirée, lien non valide | Corrigée : bouton « Envoyer à l'organisme » en pilule |
| espace-formateur/seances/[id] | vide, remplie, onglets | Corrigée : débordement de 3 px et noms d'étapes recouverts à 320 px, intitulés de tailles différentes, blocs sans arrondi |
| espace-formateur/sessions/[id] | à venir (réponse, refus, sans inscrit), jour même, terminée (bilan, évaluation, émargement, relevé) | Corrigée : boutons différents du reste, choix au contour trop pâle, textes de 15 px au téléphone |
| avis/collaborateur/[id]/[jeton] | formulaire, expiré, retiré, utilisé, merci, non valide | Corrigée : contour des champs trop pâle, étoiles grises, rubriques en Fraunces, prénom connu sans fond |
| avis/donner/[id]/[jeton] | mêmes états, plus « Précisions » ouvertes | Corrigée : mêmes points (hors prénom) |
| audit, formations, implementation, sites-web-augmentes, un-a-un /par-ville/[ville] | Lyon pour les cinq ; Boulogne-Billancourt et une commune sans texte local pour l'audit | Corrigées (un seul gabarit) : héros, carte et cachet, étapes en cartes, tâches sur encre et safran, « En bref » encadré, autres prestations sur quatre colonnes avec flèche, appel final centré à bouton ivoire |

## Mesures après correction

176 écrans mesurés (320, 390, 768, 1440 px) : un seul H1, aucun débordement, aucune cible sous 44 px, aucune erreur de console, aucun emoji, aucun bleu. Focus visible contrôlé à 390 et 1440 px. Contraste : axe, plus un calcul sur canevas pour les couleurs qu'axe ne sait pas lire ; minimum 4,81:1 sur les pages de ville, 5,81:1 sur l'espace formateur.

## Écarts gardés avec la maquette

- Espace formateur : le code suit une idée visuelle plus poussée (billet, feuille de route, fil des livrables) que la maquette 56, volontaire d'après les commentaires du code. Structure non modifiée.
- Avis : le code n'a pas les chiffres « 3 minutes, 0 contrepartie » ni « Voir aussi » de la maquette : du texte, non ajouté.
- Pages de ville : cachet sans les mots « ville · chez vous » (texte) ; espacement vertical du socle commun, plus serré que la maquette.

## À reprendre ailleurs

- Tirets longs venant des données ou de textes métier : lieu de la proposition de mission, contact sur place, mentions de signature du relevé. Tirets courts entre deux heures.
- « garantit » et « certificat » dans les mentions légales de signature du relevé : texte juridique, non touché.
- Textes sous 14 px : feuillet de calendrier (12 et 13 px à 768 px, date répétée pour les lecteurs d'écran) et onglets du bas (12 px, `espace-formateur.css`, partagé par tout l'espace).
- Aucun défaut relevé dans `espaces-connectes.css`.
- Pour la session référencement : « gratuit, sans engagement » dans le code, « gratuit et sans engagement » dans la maquette ; « Pour commencer : la » passe à la ligne avant le deux-points (espace insécable manquante) ; une source locale de Boulogne-Billancourt est Wikipédia ; mot en italique de l'appel final : la ville dans le code, « parlons-en » dans la maquette.

## Limites

- Non vus : « page momentanément indisponible », bouton Google après un avis (aucun lien réglé), erreurs d'envoi des formulaires, bilan déjà terminé ou remis par un autre formateur, ville d'outre-mer (aucune dans les données).
- La dernière règle (marge intérieure des choix à 390 px) a été vue en l'injectant dans la page compilée, sans recompiler.
- « Terminée » : émargement et relevé non signés.
