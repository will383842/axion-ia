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

## Suite (2026-12-03, `villes/integration-20-suite`)

Prose et FAQ de 28 fiches enrichies (repères locaux, zones d'activité, projets de l'agglomération, tirés des
documents `identite`, `enrichissement` et de recherches datées), textes « méta » retirés (relecture 2799) : toutes
les fiches enregistrées dépassent 270 mots propres. **Neuf villes de plus sont indexées** : Cannes, Créteil,
Montélimar, Nanterre, Poitiers, Roubaix, Saint-Chamond, Versailles, Vitry-sur-Seine (58 villes, 77 pages locales).
Leurs fiches galerie portent le lien `/fr/implantations/<région>/<ville>`.

Restent en attente (`en-attente.ts`), pages en `noindex` :

- **Saint-Marcellin** : aucune institution publique vérifiable sur la liste blanche (3 exigées) ; la gare est la seule
  candidate nette.
- **Rueil-Malmaison** : deux institutions (Rueil-sur-Seine, écoquartier de l'Arsenal) ne reposent que sur des sources
  secondaires (lesepl.fr, construction21.org) ; à remplacer par des pages officielles avant de l'enregistrer.

## Reprise après le refus de relecture (PR 2818, 2026-12-03)

Aucune source web exploitable n'a pu être lue en direct (sites officiels bloqués ; la recherche ne renvoie que des
extraits, parfois une simple invitation). Règle appliquée : **doute = fait retiré**. Tous les faits locaux nouveaux
sans source dans le bloc `identite` ou le document `docs/villes/identite/<slug>.md` ont été retirés des fiches
(événements datés, zones d'activité, ZAC, quartiers, spécialités, entreprises nommées, nombres en lettres sans
source). Les fiches ne gardent que : les champs chiffrés sourcés (Urssaf, geo.api.gouv.fr, Insee), les institutions
et leurs URL, les listes de communes de l'intercommunalité, et les repères déjà présents dans `identite`.
Corrigés : voisines fausses (Villeurbanne, Saint-Chamond), Sorbonne/Paris Cité présentées comme seules universités
de Paris, contradiction Roubaix/Tourcoing, phrases de déroulé variées d'une ville à l'autre, texte « méta » retiré,
fautes de français signalées, commentaires de `villes-indexees.ts` (77 pages) et du test de maillage (14 villes).
Le rôle de Montélimar Agglomération ne cite plus « 15 zones d'activités ».

## Grenoble, Rueil-Malmaison, Saint-Marcellin (2026-12-03, `villes/grenoble-et-restantes`)

- **Grenoble** : fiche locale `fiches-locales/grenoble.ts` (chiffres geo.api.gouv.fr et Urssaf de
  `donnees-grenoble.json`, institutions, repères sourcés dans `docs/villes/identite/grenoble.md`). Le nom
  « Grenoble » reste interdit dans toutes les autres fiches ; les tests (`fiches-locales`, `identite-locale`,
  `villes-sans-frais-ni-fausse-presence`) l'autorisent seulement pour `grenoble`. La page de Grenoble était déjà
  dans `VILLES_INDEXEES_SLUGS` (donc indexable) : ce qui bloquait sa **fiche d'image** était l'entrée
  `hero-ville-grenoble-consultant-ia-formation-pme` de `images-masquees.ts` (« 100 % gagnant », reprise de
  Bordeaux : l'image, ouverte, ne porte que des slogans) ; elle est retirée. **Inchangés** : `VILLES_HORS_MAILLAGE`,
  `exclureGrenobleDuHub` (le hub `/fr/galerie` garde son exclusion), `sansGrenobleHorsSaFiche` (images liées des
  autres fiches), `liensDeFiche` (qui ne rend pas de lien « Axion-IA à Grenoble »).
- **Rueil-Malmaison** et **Saint-Marcellin** : institutions remplacées par des pages officielles (Ville, RATP, CCI ;
  gare TER, intercommunalité, Territoire d'industrie ANCT), faits non sourcés retirés (Rueil-sur-Seine, vacance
  des bureaux, rue Gallieni, zones d'activités chiffrées, projet des Levées, Galicière), repères d'identité alignés
  sur les notes. Enregistrées dans `FICHES_LOCALES` et `villes-indexees.ts` (`en-attente.ts` est vide) : 60 villes,
  79 pages locales. Leurs fiches galerie portent le lien `/fr/implantations/<région>/<ville>`.
- Recherche : WebSearch fonctionne mais ne renvoie que des extraits ; aucun site n'a été ouvert en direct.
