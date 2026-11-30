# État des villes S6 (30/11/2026, lu dans le dépôt, rien modifié)

## 1. Combien de villes

- **Indexées aujourd'hui : 40** (`villes-indexees.ts`), soit toutes les communes de 100 000 habitants et plus.
- **Ouvrables : 2 157** communes de 5 000 habitants et plus (14 fichiers `src/content/villes/data/*.ts`). 83 ont de 50 000 à 100 000 hab., 332 de 20 000 à 50 000, 1 703 moins de 20 000.
- La nouvelle porte de qualité des pages par-ville retient **38 villes** (`villes-publiables.ts`), mais son interrupteur `VILLES_PORTE_QUALITE_ACTIVE` est éteint dans le dépôt : l'état réel en production est **inconnu** (je ne peux pas le lire d'ici).

## 2. Les 8 PR S6

| PR                                                                                        | État                                                                            | Dépend de                                          |
| ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | -------------------------------------------------- |
| S6-1 maillage vers pages indexées                                                         | **Fusionnée** (#2461)                                                           | rien                                               |
| S6-2 textes FAQ géographique                                                              | **Fusionnée** (#2462)                                                           | rien                                               |
| S6-3 porte de qualité (test seul)                                                         | **Fusionnée** (#2463)                                                           | rien                                               |
| S6-4 fiches locales lot 2 (Paris + 9)                                                     | **À faire** : il y a toujours 10 fiches (`fiches-locales/`) ; aucune PR trouvée | S6-3                                               |
| S6-5 fiches lot 3 (10 villes)                                                             | **À faire**                                                                     | S6-4                                               |
| S6-6 fiches lot 4 (10 nouvelles villes, non indexées)                                     | **À faire**                                                                     | S6-5 + choix des 10 villes par Will                |
| S6-7 liens vers pages secteurs                                                            | **À faire**                                                                     | S6-4                                               |
| S6-8 passage à 50 villes                                                                  | **À faire**                                                                     | S6-6 + décision de Will sur la règle d'entrée (Q2) |
| (S6-9 mesure et S6-10 décision : à faire ; S6-9 attend les chantiers P2, P4, P8.)         |
| Aucune PR ouverte S6 vue dans la liste des PR ouvertes (je n'ai lu que les 30 premières). |

À côté du découpage S6, une voie parallèle a été fusionnée : porte de qualité par-ville (#2540), exemples d'usage de l'IA pour 39 villes (#2618), collecte de données ouvertes (#2619, #2626), catalogue de 148 usages (#2620). Elle n'est pas numérotée S6 ; le lien avec S6-4 à S6-6 n'est écrit nulle part.

## 3. Ce qui bloque plus de villes

- **Données locales sourcées** : le script de collecte existe, mais le dossier `data/villes-donnees-ouvertes/` n'est pas dans le dépôt. Je ne peux donc pas dire si la collecte a tourné : **inconnu**. Sans ces fichiers, la porte refuse toute ville (3 blocs de faits sourcés exigés).
- **Fiches locales** : 10 villes sur 40 indexées. 30 pages indexées restent des gabarits (risque de pages quasi identiques).
- **Exemples d'usage de l'IA** : 39 villes couvertes seulement ; il en faut pour chaque ville ouverte.
- **Générateur** : l'ancien générateur de données économiques s'appuie sur la mémoire du modèle (non sourcée). Le plan `DONNEES-PAR-VILLE.md` demande de le remplacer par les données ouvertes ; il n'est pas branché.
- **Règle d'entrée** : sous 100 000 hab., il faut l'accord écrit de Will (Q2 de S6-VILLES).
- **Porte de qualité** : aucun défaut de code relevé ; elle est éteinte, donc elle ne bloque rien aujourd'hui.

## 4. Trois vagues conseillées

Tarif lu dans le code : Sonnet 5.5 = 2 $ par million de jetons en entrée, 10 $ en sortie. La collecte de données ouvertes est gratuite (API publiques, 5 appels/s, environ 23 appels par ville, soit ~5 s par ville). Les fiches et exemples se rédigent sans appel payant automatisé (règle S6-4). Le seul coût en crédits est donc un éventuel appel de rédaction : 1 appel par ville, au plus 2 200 jetons en sortie, soit **au plus 0,022 $ de sortie par ville**. Le volume en entrée est **inconnu**.

1. **Vague A : 10 villes** (les plus peuplées sous 100 000 hab. : surtout Provence-Alpes-Côte d'Azur 9, Hauts-de-France 7, Nouvelle-Aquitaine 7 parmi les 83). Les 10 sont choisies par Will. Collecte ~1 min ; rédaction ≤ 0,22 $ de sortie ; durée : surtout la relecture, inconnue.
2. **Vague B : les 73 autres villes de 50 000 à 100 000 hab.**, région par région dans l'ordre : Provence-Alpes-Côte d'Azur, Hauts-de-France, Nouvelle-Aquitaine, Auvergne-Rhône-Alpes, Pays-de-la-Loire, Occitanie, Bretagne, Grand-Est, puis le reste. Collecte ~6 min ; rédaction ≤ 1,6 $ de sortie. Île-de-France (40 villes de cette tranche) en dernier.
3. **Vague C : 332 villes de 20 000 à 50 000 hab.**, par lots de 50. Collecte ~30 min ; rédaction ≤ 7,3 $ de sortie. À ne lancer que si la mesure (S6-9) montre que les vagues A et B tiennent.
   Les durées de relecture et de rédaction humaine ne sont pas chiffrées : **inconnu**.

## 5. Prochaine PR à lancer

**S6-4** (fiches locales du lot 2, en commençant par la ville la plus peuplée sans fiche). Elle réduit d'abord le risque des 30 pages indexées sans fiche, avant d'en ouvrir d'autres. En parallèle, Will peut trancher Q2 et choisir les 10 villes de S6-6.
