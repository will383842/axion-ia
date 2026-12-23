# Intégration des 20 nouvelles villes (2026-12-03)

Sources reprises : fiches `villes/fiches-lot-A` à `D`, repères `villes/identite-20`
(`docs/villes/identite/<slug>.md`, `CONSIGNES.md`, `IDENTITE.md`). Le fichier de chiffres brut
`donnees-20-villes.json` (21 000 lignes) n'est pas repris : tous ses chiffres figurent déjà, avec leur URL,
dans les fiches.

## Champ optionnel `identite` (fiche locale)

`FicheLocale.identite?: { paragraphes: { texte, sources[] }[], consulteLe }`. Les blocs `prose.*` sont
plafonnés à 140 mots et comptent dans la porte de qualité : les repères locaux (spécialités, monuments, fêtes,
savoir-faire) y auraient rompu la longueur et les seuils. Le champ est rendu côté serveur par
`VilleFicheLocale`, sous la liste des institutions (titre « Les repères de <ville> », paragraphes, sources en
lien) : aucun `use client`, aucun JS ajouté. Il ne compte pas dans `textesEcrits` (porte de qualité,
doublons) : la mesure reste celle de la prose et de la FAQ.

**Pour une seconde PR (fiches existantes)** : ajouter `identite: { consulteLe, paragraphes: [...] }` à la fin
de la fiche, d'après `docs/villes/identite/<slug>.md` ; chaque paragraphe tisse 2 à 4 repères, avec les URL de
leurs sources ; aucune tournure reprise d'une ville à l'autre ; nombres de plus de trois chiffres avec espace
insécable. `identite-locale.spec.ts` contrôle sources, mots interdits et doublons de paragraphes.

## Décision d'indexation (porte de qualité : ≥ 250 mots propres, < 30 % de suites communes)

Mesure faite avec la fonction `villePasseLaPorte`, en ajoutant les fiches une à une (ordre alphabétique) et en
refusant toute fiche qui fait passer une autre fiche (Paris à 250, Caen, Villeurbanne, Reims, Montreuil…) ou
elle-même sous 250. Résultat : neuf fiches enregistrées et indexées ; onze écrites mais **en attente**
(`fiches-locales/en-attente.ts`, non importées par le site, pages ville toujours en `noindex`).

| Ville              | Statut      | Motif                                                            |
| ------------------ | ----------- | ---------------------------------------------------------------- |
| Asnières-sur-Seine | indexée     | passe la porte (288 mots propres)                                |
| Aubervilliers      | indexée     | passe la porte (283)                                             |
| Aulnay-sous-Bois   | indexée     | passe la porte (250, marge nulle)                                |
| Avignon            | indexée     | passe la porte (279)                                             |
| Colombes           | indexée     | passe la porte (252)                                             |
| Courbevoie         | indexée     | passe la porte                                                   |
| Dunkerque          | indexée     | passe la porte                                                   |
| Romans-sur-Isère   | indexée     | passe la porte                                                   |
| Tourcoing          | indexée     | passe la porte                                                   |
| Cannes             | non indexée | l'ajouter fait passer Montreuil sous 250                         |
| Créteil            | non indexée | tombe elle-même sous 250 et entraîne Montreuil, Aulnay, Colombes |
| Montélimar         | non indexée | l'ajouter fait passer Colombes sous 250                          |
| Nanterre           | non indexée | l'ajouter fait passer Colombes sous 250                          |
| Poitiers           | non indexée | l'ajouter fait passer Caen et Montreuil sous 250                 |
| Roubaix            | non indexée | l'ajouter fait passer Paris sous 250                             |
| Rueil-Malmaison    | non indexée | l'ajouter fait passer Colombes sous 250                          |
| Saint-Chamond      | non indexée | l'ajouter fait passer Montreuil sous 250                         |
| Saint-Marcellin    | non indexée | l'ajouter fait passer Colombes sous 250                          |
| Versailles         | non indexée | tombe elle-même sous 250 et entraîne Colombes                    |
| Vitry-sur-Seine    | non indexée | l'ajouter fait passer Aulnay sous 250                            |

Cause commune : les phrases d'ouverture sur les chiffres Urssaf (suites de 6 mots masquées
« n établissements et n n salariés »), la formule de l'encart « zone desservie » et la mention des repères
régionaux se retrouvent d'une fiche à l'autre. Les onze fiches en attente ont déjà vu leurs ouvertures, zones
et FAQ de localisation réécrites ; il reste à varier leurs phrases de chiffres. Les repères locaux (champ
`identite`) sont déjà rédigés pour les vingt villes, dont les onze en attente.

`src/generated/indexable-villes.ts` régénéré (49 villes indexées : 68 pages locales = hub + 18 régions + 49).

## Suite (2026-12-03, `villes/integration-20-suite`), état après la relecture de la PR 2818

Règle appliquée : **un fait local n'entre dans une fiche que s'il vient d'un champ chiffré (Urssaf, geo.api.gouv.fr),
d'une institution avec URL et date, ou d'un repère `identite` (URL et date dans le bloc et dans
`docs/villes/identite/<slug>.md`)**. Tout le reste a été retiré, sans condition. Aucune source web n'a pu être lue en
direct pendant cette reprise : rien n'a donc été ajouté.

- Les quatorze fiches déjà indexées avant la PR qui avaient été réécrites avec des faits nouveaux sans source (Boulogne-Billancourt,
  Caen, Colombes, Lille, Montreuil, Nice, Paris, Reims, Rennes, Rouen, Strasbourg, Tourcoing, Villeurbanne,
  Argenteuil) retrouvent le texte de `main` (prose et FAQ), moins le texte « méta » (renvois au « bas de page »,
  « relu avant publication », « sites officiels lus ») et deux voisines fausses (Villeurbanne, Paris).
- **Quatre villes de plus sont indexées** : Cannes, Montélimar, Poitiers, Saint-Chamond (53 villes, 72 pages locales =
  hub + 18 régions + 53). Leur fiche dépasse 250 mots propres avec les seuls champs sourcés.
- **Restent en attente (`en-attente.ts`), pages en `noindex`** : Créteil, Nanterre, Roubaix, Versailles et
  Vitry-sur-Seine (sous 250 mots propres une fois les faits sans source retirés : compléter par des faits sourcés,
  jamais par du remplissage), Saint-Marcellin (aucune institution publique vérifiable) et Rueil-Malmaison (deux
  institutions sur sources secondaires seulement).
- Les fiches galerie ne portent le lien `/fr/implantations/<région>/<ville>` que pour les quatre villes indexées.
- `src/generated/indexable-villes.ts` régénéré.

### Faits retirés (non sourcés)

Albert-Kahn, Murs à pêches, asperge, Braderie, Hub France IA, Carré de Soie, Thales, Europarc, Groues, Soubeyran,
Inovel, Poulenc, viaduc, Chaumont, l'Union, Grésillons, Arc Sportif (premier refus) ; hôtel de ville de Tony Garnier,
musées de Boulogne-Billancourt, Seine Ouest entreprise et emploi, stratégie IA de la Métropole du Grand Paris,
classement de GPSO par la CCI, Carnaval de Nice, carrière de Saint-André-de-la-Roche, étude de la CCI sur
l'économie bleue, Champs Libres, marché des Lices, Parlement de Bretagne, Vieille Bourse, EuraCreative/EuraMaterials
(Lille), ACI, IAC, Gratte-ciel, TNP, cap numérique de Rouen, French Tech Normandie, Armada, gypse d'Orgemont, Insee
sur Montélimar, campus d'HEC, brochure 2025 sur Bois-d'Arcy, marché Notre-Dame (Versailles), Satory, Ardoines, Fêtes du lilas,
Stelytec, campus Manufacture, Territoire d'industrie de Saint-Marcellin, zones d'activités de Saint-Marcellin,
Galicière, DREAL/Levées, CETI et sites Eura (Tourcoing, version PR), Seine-Arche, UPEC, EILCO, Prometée, Est Ensemble,
« troisième ville de la métropole » (Roubaix), Cintheaux, plasturgie et cuir de Romans.

### Tableau fait → source (faits locaux nouveaux conservés)

| Fait                                                                                  | Fiche                                                                                                     | Source                                                             |
| ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Effectifs, établissements, secteurs                                                   | toutes                                                                                                    | Urssaf (URL des champs `url*`), consultée le 2026-12-02            |
| Population, intercommunalité, liste des communes                                      | toutes                                                                                                    | geo.api.gouv.fr (URL des champs), consultée le 2026-12-02          |
| Rôle de chaque institution citée                                                      | toutes                                                                                                    | URL et date du champ `institutions`                                |
| Campus de Bastide Rouge (Université Côte d'Azur)                                      | Cannes                                                                                                    | https://univ-cotedazur.fr/visite-des-campus (champ `institutions`) |
| Palais des Festivals, Suquet, marché Forville, îles de Lérins                         | Cannes                                                                                                    | bloc `identite` et `docs/villes/identite/cannes.md`                |
| Campus du Futuroscope                                                                 | Poitiers                                                                                                  | bloc `identite` ; champ `institutions`                             |
| Nougat de Montélimar (IGP), château des Adhémar ; CCI Drôme, gare                     | Montélimar                                                                                                | bloc `identite` ; champ `institutions`                             |
| Fabrique Sirvanton, Novaciéries, aqueduc du Gier ; Mines, Jean Monnet, Cité du design | Saint-Chamond                                                                                             | bloc `identite` ; champ `institutions`                             |
| Repères d'identité des villes qui ont un bloc `identite`                              | Asnières, Aubervilliers, Aulnay, Avignon, Colombes, Courbevoie, Dunkerque, Romans, Rueil, Saint-Marcellin | bloc `identite` (URL et date) et `docs/villes/identite/<slug>.md`  |
| Communes de la Métropole citées dans les zones                                        | toutes                                                                                                    | liste `epci.communes` (geo.api.gouv.fr)                            |

Les commentaires de `villes-indexees.ts` (72 pages) et du test de maillage (14 villes d'Île-de-France) sont à jour.

## Grenoble (2026-12-03, `villes/grenoble-et-restantes`, relecture de la PR 2849)

- Fiche `fiches-locales/grenoble.ts` enregistrée dans `FICHES_LOCALES` (la page était déjà dans `villes-indexees.ts`). Le nom
  « Grenoble » reste interdit dans les autres fiches : le test `fiches-locales` ne l'autorise que pour `grenoble`.
- Ganterie retirée (sources : association et magazine non municipal, doute = fait écarté). Formule « plus de cinquante mille
  étudiants » retirée (la source n'emploie pas ces mots). Chartreuse : « au pied de la Chartreuse, à Voiron ».
- `zone` propre à Grenoble (communes et populations de `donnees-grenoble.json`, Inovallée), sans phrase de déroulé reprise d'une autre ville.
- Rueil-Malmaison et Saint-Marcellin : versions de la PR 2818 conservées (en attente, `noindex`), aucune phrase retirée n'est réintroduite.
